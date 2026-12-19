"""식에 나오는 기호가 기호표에 다 있고, 설명보다 먼저 쓰이지 않고, 자막이 그 뜻을 말하는지 본다."""
from __future__ import annotations

import re

from ..model import Issue
from . import Subject, add
from .words import homes

_GREEK = {"\\" + n for n in ("alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho varrho "
                             "sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Sigma Phi Psi Omega hbar ell").split()}
_ACCENTS = {"\\" + n for n in "dot ddot dddot hat widehat bar overline vec tilde widetilde".split()}
_QUIET = {"\\" + n for n in "text textrm textit textbf mathrm operatorname mbox begin end mathcal mathbb hspace vspace color textcolor phantom".split()}
# 아래·위첨자가 기호가 아니라 범위인 것
_OPERATORS = {"\\" + n for n in "sum int oint prod lim max min log sup inf".split()}


def _group(tokens: list[str], i: int) -> tuple[list[str], int]:
    """i 자리의 인자 하나({…} 또는 토큰 하나)와 그 다음 자리."""
    if i >= len(tokens) or tokens[i] != "{":
        return tokens[i:i + 1], i + 1
    depth, j = 0, i
    while j < len(tokens):
        depth += {"{": 1, "}": -1}.get(tokens[j], 0)
        if not depth:
            break
        j += 1
    return tokens[i + 1:j], j + 1


def _is_name(t: str) -> bool:
    return t in _GREEK or (len(t) == 1 and t.isascii() and t.isalpha())


def _walk(tokens: list[str], exponent: bool = False) -> list[tuple[str, str]]:
    """(몸, 아래첨자) 들."""
    out, i = [], 0
    while i < len(tokens):
        t = tokens[i]
        i += 1
        nxt = tokens[i] if i < len(tokens) else ""
        if t in _QUIET:
            i += nxt == "*"
            name, i = _group(tokens, i)
            if "".join(name) == "array":
                i = _group(tokens, i)[1]
            continue
        if t in _OPERATORS or t in "|]":
            while i < len(tokens) and tokens[i] in ("_", "^"):
                i = _group(tokens, i + 1)[1]
            continue
        if t == "_":
            i = _group(tokens, i)[1]
            continue
        base, sub = "", ""
        if t in _ACCENTS:
            arg, i = _group(tokens, i)
            inner = _walk(arg)
            if len(inner) != 1:
                out += inner
                continue
            base, sub = f"{t}{{{inner[0][0]}}}", inner[0][1]
        elif _is_name(t):
            # 상수(e, j, 지수의 i), 미분 기호 d, ‘Δt’ 의 Δ 는 표에 적을 기호가 아니다
            if (t in ("e", "j") or t == "i" and (exponent or nxt in ("\\omega", "\\theta", "\\pi"))
                    or t == "d" and (_is_name(nxt) or nxt == "^" or tokens[i:i + 3] == ["}", "{", "d"])
                    or t == "\\Delta" and _is_name(nxt)):
                if t == "e" and nxt == "^":
                    arg, i = _group(tokens, i + 1)
                    out += _walk(arg, exponent=True)
                continue
            base = t
        else:
            continue
        while i < len(tokens) and tokens[i] in ("_", "^", "'"):
            mark, i = tokens[i], i + 1
            if mark == "_":
                arg, i = _group(tokens, i)
                sub = "".join(a for a in arg if a not in _QUIET and a not in ("{", "}", "\\,"))
            elif mark == "^":
                arg, i = _group(tokens, i)
                if "".join(arg) not in ("T", "*", "\\circ", "\\prime"):
                    out += _walk(arg, exponent)
        out.append((base, sub))
    return out


def symbols_in(tex: str) -> list[str]:
    """식에서 기호만. ‘I_{L}’ 과 ‘I_L’ 은 같은 것이 된다."""
    tokens = re.findall(r"\\[A-Za-z]+|\\.|\d+|\S", tex)
    return list(dict.fromkeys(base if not sub else f"{base}_{sub}" if len(sub) == 1 else f"{base}_{{{sub}}}"
                              for base, sub in _walk(tokens)))


def _told(name: str, says: str) -> bool:
    """자막이 기호의 뜻을 말하나: 뜻의 낱말 절반이 자막에 나온다."""
    words = [w for w in re.findall(r"\w+", name) if len(w) > 1] or [name]
    return 2 * sum(w in says for w in words) >= len(words)


@add("symbols", at="script")
def symbols(s: Subject):
    script = s.script
    if not script:
        return
    at = homes(script)
    first: dict[str, int] = {}
    listed: set[str] = set()
    for symbol in script.symbols:
        names = symbols_in(symbol.tex)
        listed.update(names)
        empty = [k for k in ("name", "value", "where") if not getattr(symbol, k)]
        if empty:
            yield Issue("symbols", f"기호표의 ‘{symbol.tex}’ 에 {', '.join(empty)} 칸이 비었습니다. 뜻·값(또는 범위)·그림에서의 자리를 채우세요",
                        node=symbol.node)
        if symbol.node in at:
            for n in names:
                first[n] = min(at[symbol.node], first.get(n, at[symbol.node]))
        elif symbol.node and script.node(symbol.node) is None:
            yield Issue("symbols", f"기호표의 ‘{symbol.tex}’ 가 없는 노드 ‘{symbol.node}’ 를 가리킵니다. 있는 노드 id 로 고치세요")

    lines = [(line.tex, line.node) for line in script.formulas]
    if script.law:
        lines.append((script.law["tex"], ""))
    used = {n for tex, _ in lines for n in symbols_in(tex)}
    chapters = script.chapters()
    for symbol in script.symbols:
        if symbol.name and used.intersection(symbols_in(symbol.tex)):
            until = at.get(symbol.node, len(chapters) - 1)
            if not _told(symbol.name, " ".join(c.say for c in chapters[:until + 1])):
                yield Issue("symbols", f"기호 ‘{symbol.tex}’ 가 무엇인지({symbol.name}) 말하는 자막이 없습니다. 그 기호가 처음 나오는 장의 say 에서 뜻을 말하거나, "
                            "물음에 필요 없는 기호면 식에서 빼세요", node=symbol.node)

    missing, early = set(), set()
    for tex, node in lines:
        for n in symbols_in(tex):
            if n not in listed and n not in missing:
                missing.add(n)
                yield Issue("symbols", f"식 ‘{tex}’ 의 기호 ‘{n}’ 가 기호표에 없습니다. symbols 에 뜻·값·자리와 함께 넣으세요", node=node)
            elif node in at and first.get(n, 0) > at[node] and n not in early:
                early.add(n)
                yield Issue("symbols", f"기호 ‘{n}’ 를 설명하기 전에 식 ‘{tex}’ 에 씁니다. 이 장이나 앞 장에서 설명하도록 symbols 의 node 를 옮기세요",
                            node=node)
