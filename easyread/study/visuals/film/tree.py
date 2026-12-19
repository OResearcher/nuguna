"""역지식트리의 셈. AI 를 부르지 않고 Script 만 본다.

  cycles(script)        needs 로 이어진 순환들
  arrange(script)       order 를 채운 새 Script
  merge_cycles(script)  순환을 노드 하나로 합친 새 Script
  problems(script)      AI 가 읽고 바로 고칠 수 있는 Issue 들

  DEPTH    물음에서 가장 먼 장까지의 깊이        WIDTH  한 노드(와 물음) 바로 아래의 수
  CHAPTERS 물음과 답을 뺀 장의 수
"""
from __future__ import annotations

from dataclasses import replace

from .model import Issue, Script

DEPTH, WIDTH, CHAPTERS = 3, 3, 5
_SHRINK = "가지를 자르지 말고 바꿔치기(swap)로 줄이고, 그래도 넘치면 물음을 좁힙니다"


def cycles(script: Script) -> list[list[str]]:
    """서로 먼저 알아야 하는 노드들(강한 연결 요소). 없으면 []. 안의 차례는 nodes 의 차례."""
    needs = {n.id: n.needs for n in script.nodes}
    place = {id: i for i, id in enumerate(needs)}
    index: dict[str, int] = {}
    low: dict[str, int] = {}
    stack: list[str] = []
    out: list[list[str]] = []

    def visit(v: str) -> None:
        index[v] = low[v] = len(index)
        stack.append(v)
        for w in needs[v]:
            if w not in needs:
                continue
            if w not in index:
                visit(w)
                low[v] = min(low[v], low[w])
            elif w in stack:
                low[v] = min(low[v], index[w])
        if low[v] == index[v]:
            group = stack[stack.index(v):]
            del stack[stack.index(v):]
            if len(group) > 1 or v in needs[v]:
                out.append(sorted(group, key=place.get))

    for id in needs:
        if id not in index:
            visit(id)
    return out


def arrange(script: Script) -> Script:
    """먼저 알아야 하는 것이 앞인 후위 순회. 같은 층은 AI 가 적은 order, 없으면 needs 에 적힌 차례."""
    nodes = {n.id: n for n in script.nodes}
    asked = {id: i for i, id in enumerate(script.order)}
    seen: set[str] = set()
    order: list[str] = []

    def ranked(ids: list[str]) -> list[str]:
        return sorted(ids, key=lambda id: asked.get(id, len(asked)))

    def visit(id: str) -> None:
        if id in seen or id not in nodes:
            return
        seen.add(id)
        for child in ranked(nodes[id].needs):
            visit(child)
        if nodes[id].chapter:
            order.append(id)

    for id in [*ranked(script.needs), *ranked(list(nodes))]:  # 뒤쪽은 어디서도 닿지 않는 노드
        visit(id)
    return replace(script, order=order)


def merge_cycles(script: Script) -> Script:
    """순환마다 맨 앞의 장(장이 없으면 맨 앞 노드) 하나만 남기고, 가리키던 곳을 옮긴다."""
    nodes = {n.id: n for n in script.nodes}
    into: dict[str, str] = {}
    for group in cycles(script):
        keep = next((i for i in group if nodes[i].chapter), group[0])
        into.update(dict.fromkeys(group, keep))
    if not into:
        return script

    def moved(ids: list[str], me: str = "") -> list[str]:
        return [i for i in dict.fromkeys(into.get(x, x) for x in ids) if i != me]

    out = []
    for n in script.nodes:
        if into.get(n.id, n.id) != n.id:
            continue
        inner = [x for id, keep in into.items() if keep == n.id for x in nodes[id].needs]
        out.append(replace(n, needs=moved([*n.needs, *inner], n.id)))
    return replace(script, nodes=out, needs=moved(script.needs), order=moved(script.order),
                   symbols=[replace(x, node=into.get(x.node, x.node)) for x in script.symbols],
                   facts=[replace(x, node=into.get(x.node, x.node)) for x in script.facts],
                   formulas=[replace(x, node=into.get(x.node, x.node)) for x in script.formulas])


def _depths(script: Script) -> dict[str, int]:
    """물음에서 닿는 노드의 가장 먼 깊이(바로 아래가 1)."""
    nodes = {n.id: n for n in script.nodes}
    depth: dict[str, int] = {}

    def visit(id: str, d: int, path: frozenset) -> None:
        if id not in nodes or id in path or d <= depth.get(id, 0):
            return
        depth[id] = d
        for child in nodes[id].needs:
            visit(child, d + 1, path | {id})

    for id in script.needs:
        visit(id, 1, frozenset())
    return depth


def problems(script: Script) -> list[Issue]:
    """상한, 끊긴 가지, 순환, 없는 노드를 가리키는 needs, 빈 칸."""
    out: list[Issue] = []

    def add(what: str, node: str = "") -> None:
        out.append(Issue("tree", what, node=node))

    ids = {n.id for n in script.nodes}
    depth = _depths(script)
    for who, needs in [("", script.needs), *((n.id, n.needs) for n in script.nodes)]:
        name = f"‘{who}’ 의" if who else "물음의"
        for gone in (x for x in needs if x not in ids):
            add(f"{name} needs 에 있는 ‘{gone}’ 노드가 없으니 그 노드를 nodes 에 넣거나 needs 에서 빼세요", who)
        if len(needs) > WIDTH:
            add(f"{name} needs 가 {len(needs)}개로 {WIDTH}개를 넘었습니다: {_SHRINK}", who)
    chapters = [n for n in script.nodes if n.chapter]
    deep = [n.id for n in chapters if depth.get(n.id, 0) > DEPTH]
    if deep:
        add(f"‘{deep[0]}’ 이(가) 물음에서 {depth[deep[0]]}단계 아래로 {DEPTH}단계를 넘었습니다: {_SHRINK}", deep[0])
    if len(chapters) > CHAPTERS:
        add(f"장이 되는 노드가 {len(chapters)}개로 {CHAPTERS}개를 넘었습니다: {_SHRINK}")
    for n in script.nodes:
        if n.how == "explain" and not n.needs:
            add(f"‘{n.id}’ 은(는) explain 인데 needs 가 없으니 이것이 floor·swap·film 중 무엇으로 끝나는지 노드를 적고 needs 에 넣으세요", n.id)
        if n.how != "explain" and n.needs:
            add(f"‘{n.id}’ 은(는) {n.how} 라서 가지의 끝이니 needs 를 비우거나 how 를 explain 으로 바꾸세요", n.id)
        if n.id not in depth:
            add(f"‘{n.id}’ 은(는) 물음에서 닿지 않으니 필요한 노드의 needs 에 넣거나 remove 로 빼세요", n.id)
        if n.chapter and not (n.say and n.change):
            add(f"‘{n.id}’ 은(는) 장인데 say 나 change 가 비었으니 자막과 그림에서 바뀌는 것 하나를 적으세요", n.id)
        if n.how == "swap" and not n.swap:
            add(f"‘{n.id}’ 은(는) swap 인데 swap 글이 비었으니 대신 보여 줄 쉬운 말이나 숫자를 적으세요", n.id)
    for group in cycles(script):
        add(f"{' → '.join([*group, group[0]])} 가 서로를 먼저 알아야 합니다: 뜻이 서로 물리면 ‘A(그림으로) → B → A(식으로)’로, "
            "돌고 도는 현상이면 시간 순서의 노드로 쪼개세요", group[0])
    return out
