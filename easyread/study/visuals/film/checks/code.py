"""장면 코드를 돌리지 않고 읽어 본다: 문법, 장의 차례, 쓸 수 없는 것, 빠진 measure."""
from __future__ import annotations

import ast

from ..model import Issue
from . import Subject, add

_NO_LATEX = {"Tex", "MathTex", "DecimalNumber", "Integer", "get_axis_labels"}
_NO_MODULES = {"os", "subprocess", "socket", "urllib", "requests", "shutil"}
_MOVES = {"play", "wait", "wait_until", "move_camera", "zoom"}


def _issue(what: str, **kw) -> Issue:
    return Issue("code", what, **kw)


def _self_call(node: ast.AST, *names: str) -> bool:
    return (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr in names
            and isinstance(node.func.value, ast.Name) and node.func.value.id == "self")


def _literal(node: ast.AST) -> str | None:
    return node.value if isinstance(node, ast.Constant) and isinstance(node.value, str) else None


def _calls(node: ast.AST) -> list[ast.Call]:
    """node 안의 호출들을 적힌 차례로. 안에 정의한 도우미의 몸통은 부르는 자리에서 셈하므로 뺀다."""
    found = []
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            continue
        if isinstance(child, ast.Call):
            found.append(child)
        found += _calls(child)
    return sorted(found, key=lambda c: (c.lineno, c.col_offset))


def _forbidden(tree: ast.Module):
    bad: dict[str, int] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id in _NO_LATEX or isinstance(node, ast.Attribute) and node.attr in _NO_LATEX:
            bad.setdefault(node.id if isinstance(node, ast.Name) else node.attr, node.lineno)
        elif isinstance(node, ast.keyword) and node.arg == "include_numbers" and getattr(node.value, "value", None) is True:
            bad.setdefault("include_numbers=True", node.value.lineno)
        elif isinstance(node, ast.Dict):
            for key, value in zip(node.keys, node.values):
                if key is not None and _literal(key) == "include_numbers" and getattr(value, "value", None) is True:
                    bad.setdefault("include_numbers=True", key.lineno)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            modules = [a.name for a in node.names] if isinstance(node, ast.Import) else [node.module or ""]
            for m in modules:
                if m.split(".")[0] in _NO_MODULES:
                    bad.setdefault(f"import {m}", node.lineno)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "open":
            bad.setdefault("open()", node.lineno)
    for name, line in bad.items():
        yield _issue(f"{line}번째 줄의 ‘{name}’ 는 쓸 수 없습니다. 지우고 식은 Formula, 숫자와 이름표는 Tag 로, 파일·프로세스·통신 없이 그리세요")


def _chapters(tree: ast.Module, subject: Subject):
    lesson = next((n for n in ast.walk(tree) if isinstance(n, ast.ClassDef) and n.name == "Lesson"), None)
    construct = next((n for n in lesson.body if isinstance(n, ast.FunctionDef) and n.name == "construct"), None) if lesson else None
    if construct is None:
        yield _issue("class Lesson 의 construct 가 없습니다. class Lesson(Film) 안에 def construct(self) 를 쓰세요")
        return
    calls = _calls(construct)
    beats = [c for c in calls if _self_call(c, "beat")]
    # 도우미나 반복문에서 장을 열면 글만으로는 차례를 셀 수 없다
    looped = any(_self_call(c, "beat") for loop in ast.walk(construct) if isinstance(loop, (ast.For, ast.While)) for c in ast.walk(loop))
    if looped or sum(_self_call(n, "beat") for n in ast.walk(tree)) != len(beats):
        return
    names = [_literal(c.args[0]) if c.args else None for c in beats]
    if subject.script and None not in names:
        want = [c.name for c in subject.script.chapters()]
        if names != want:
            yield _issue(f"self.beat 의 장이 {names} 인데 대본은 {want} 입니다. 대본의 이름과 차례대로 {len(want)}번 부르세요")

    def moves(node: ast.AST) -> bool:
        return any(_self_call(n, *_MOVES) for n in ast.walk(node))

    helpers = {n.name for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n is not construct and moves(n)}
    starts = [i for i, c in enumerate(calls) if _self_call(c, "beat")]
    for number, (start, end) in enumerate(zip(starts, [*starts[1:], len(calls)]), 1):
        body = calls[start + 1:end]
        if not any(_self_call(c, *_MOVES) or getattr(c.func, "attr", getattr(c.func, "id", "")) in helpers for c in body):
            yield _issue(f"{number}장에 self.play 나 self.wait 가 없어 화면에 남지 않습니다. 그 장의 움직임이나 self.wait 를 넣으세요",
                         beat=number)


def _unmeasured(tree: ast.Module, subject: Subject):
    if not subject.script:
        return
    calls = [n for n in ast.walk(tree) if _self_call(n, "measure")]
    ids = [_literal(c.args[0]) if c.args else None for c in calls]
    if None in ids:
        return
    for fact in subject.script.facts:
        if fact.id not in ids:
            yield _issue(f"‘{fact.id}’({fact.say}) 를 재지 않습니다. 그 값을 그린 곳에서 self.measure(\"{fact.id}\", 그림에서 읽은 값) 을 부르세요",
                         node=fact.node)


@add("code", at="code")
def code(s: Subject):
    try:
        tree = ast.parse(s.code)
    except (SyntaxError, ValueError) as error:
        yield _issue(f"{getattr(error, 'lineno', '?')}번째 줄 문법 오류: {getattr(error, 'msg', error)}. 그 줄을 고쳐 전체 코드를 다시 쓰세요")
        return
    yield from _forbidden(tree)
    yield from _chapters(tree, s)
    yield from _unmeasured(tree, s)
