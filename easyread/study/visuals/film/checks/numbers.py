"""화면에 나오는 수가 계산과 맞고, 자막과 답의 수가 어딘가에 근거를 두는지 본다."""
from __future__ import annotations

import ast
import math
import operator
import re

from ..model import Issue
from . import Subject, add

_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv, ast.Pow: operator.pow,
        ast.USub: operator.neg, ast.UAdd: operator.pos}
_FUNCS = {n: getattr(math, n) for n in ("exp", "sqrt", "sin", "cos", "tan", "log")} | {"abs": abs}
_CONSTANTS = {"pi": math.pi, "e": math.e}
_SPOTS = (0.3, 0.7, 1.3, 2.1, 3.7, -0.6, -1.9, 5.2)  # same 에 넣어 보는 값
_NUMBER = re.compile(r"(?<![A-Za-z\d._^])\d+(?:\.\d+)?")


class _Bad(ValueError):
    """셈할 수 있는 식이 아니다."""


def _parse(expr: str) -> ast.expr:
    try:
        return ast.parse(expr, mode="eval").body
    except (SyntaxError, ValueError):
        raise _Bad from None


def _value(node: ast.expr, names: dict) -> float:
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return float(node.value)  # 정수 거듭제곱이 끝없이 커지지 않게
    if isinstance(node, ast.Name):
        if node.id in names:
            return names[node.id]
        raise _Bad
    if isinstance(node, (ast.BinOp, ast.UnaryOp)) and type(node.op) in _OPS:
        args = [node.left, node.right] if isinstance(node, ast.BinOp) else [node.operand]
        return _OPS[type(node.op)](*(_value(a, names) for a in args))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS and not node.keywords:
        return _FUNCS[node.func.id](*(_value(a, names) for a in node.args))
    raise _Bad


def _evaluate(node: ast.expr, names: dict) -> float | None:
    """그 값에서 정해지지 않으면 None."""
    try:
        v = _value(node, names)
    except _Bad:
        raise
    except (ArithmeticError, ValueError, TypeError):
        return None
    return v if isinstance(v, float) and math.isfinite(v) else None


def _decimals(written: str) -> int:
    return len(written.partition(".")[2])


def _fits(true: float, shown: float, decimals: int) -> bool:
    """적힌 자릿수의 반올림이거나 0.5% 안."""
    return abs(true - shown) <= max(0.5 * 10 ** -decimals, 0.005 * abs(true)) * (1 + 1e-9)


def _numbers(text: str) -> list[tuple[str, float, bool]]:
    """(적힌 글, 값, % 인가)"""
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text)
    return [(m[0], float(m[0]), text[m.end():].lstrip(" \\").startswith("%")) for m in _NUMBER.finditer(text)]


def _wrong_facts(script):
    for fact in script.facts:
        try:
            true = _evaluate(_parse(fact.expr), _CONSTANTS)
        except _Bad:
            true = None
        if true is None:
            yield Issue("numbers", f"‘{fact.id}’ 의 expr ‘{fact.expr}’ 는 계산할 수 없는 식입니다. 숫자와 + - * / **, exp sqrt sin cos tan log pi e abs 만 쓰세요",
                        node=fact.node)
            continue
        written = repr(fact.value).removesuffix(".0")
        if not _fits(true, fact.value, _decimals(written)):
            yield Issue("numbers", f"‘{fact.expr}’ 은 {true:.4g} 인데 {written} 으로 적혀 있습니다. value 와 그 수를 쓴 자막을 {true:.4g} 로 고치세요",
                        node=fact.node)


def _different(script):
    for a, b in script.same:
        try:
            left, right = _parse(a), _parse(b)
            names = sorted({n.id for t in (left, right) for n in ast.walk(t) if isinstance(n, ast.Name)} - set(_FUNCS) - set(_CONSTANTS))
            for k in range(len(_SPOTS)):
                at = _CONSTANTS | {n: _SPOTS[(k + 3 * j) % len(_SPOTS)] for j, n in enumerate(names)}
                x, y = _evaluate(left, at), _evaluate(right, at)
                if x is not None and y is not None and not math.isclose(x, y, rel_tol=1e-6, abs_tol=1e-9):
                    where = ", ".join(f"{n}={at[n]}" for n in names)
                    yield Issue("numbers", f"‘{a}’ 와 ‘{b}’ 는 같지 않습니다({where} 에서 {x:.4g} 와 {y:.4g}). 틀린 쪽의 식을 고치세요")
                    break
        except _Bad:
            yield Issue("numbers", f"same 의 ‘{a}’, ‘{b}’ 는 계산할 수 없는 식입니다. 곱셈은 *, 거듭제곱은 ** 로 쓰세요")


def _unfounded(script):
    sources = [str(f.value) for f in script.facts] + [x.value for x in script.symbols] + [script.question]
    sources += [x.tex for x in script.formulas]
    if script.law:
        sources += [script.law["tex"], *(a for p in script.law["parts"] for a in p)]
    known = [v for text in sources for _, v, _ in _numbers(text)]
    for i, chapter in enumerate(script.chapters()):
        for written, value, percent in _numbers(chapter.say):
            if "." not in written and value <= 10:
                continue
            d = _decimals(written)
            # 버림이 아니라 반올림한 수는 같은 수로 본다
            founded = any(abs(k - value) <= 0.5 * 10 ** -d * (1 + 1e-9)
                          or percent and abs(k * 100 - value) <= 0.5 * 10 ** -d * (1 + 1e-9) for k in known)
            if not founded:
                yield Issue("numbers", f"{i + 1}장 자막의 {written} 은 근거가 없습니다. facts 에 expr 과 value 로 넣거나 자막에서 빼세요",
                            node=chapter.node, beat=i + 1)


def _missed_answer(script, answer: str):
    if not script.facts or re.search(r"[√^/×÷\\π]", answer):
        return
    found = _numbers(answer)
    if len(found) != 1:
        return
    written, value, percent = found[0]
    if re.search(rf"(?<![\w)])[-−]\s?{re.escape(written)}", answer):
        value = -value
    d = _decimals(written)
    if not any(_fits(f.value, value, d) or percent and _fits(f.value * 100, value, d) for f in script.facts):
        yield Issue("numbers", f"정답은 ‘{answer}’ 인데 facts 에 {written} 이 없습니다. 풀이를 다시 셈해 답과 같은 값의 fact 를 두세요")


@add("numbers", at="script")
def numbers(s: Subject):
    if not s.script:
        return
    yield from _wrong_facts(s.script)
    yield from _different(s.script)
    yield from _unfounded(s.script)
    yield from _missed_answer(s.script, s.answer)
