"""대본과 검사 결과의 모양. AI 의 JSON 은 from_json 이 너그럽게 읽고, 모자란 것은 검사가 잡는다."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field

HOWS = ("explain", "swap", "floor", "film")


def text(v, n: int) -> str:
    return " ".join(str(v).split())[:n] if isinstance(v, (str, int, float)) and not isinstance(v, bool) else ""


def number(v) -> float | None:
    if isinstance(v, bool):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _rows(v) -> list[dict]:
    return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []


def _ids(v) -> list[str]:
    return list(dict.fromkeys(t for x in v if (t := text(x, 40)))) if isinstance(v, list) else []


@dataclass
class Node:
    id: str
    title: str                 # 장의 이름
    how: str = "explain"       # HOWS
    needs: list[str] = field(default_factory=list)  # 이것보다 먼저 알아야 하는 노드들
    say: str = ""              # 자막
    change: str = ""           # 공용 그림에서 바뀌는 것 하나
    why: str = ""              # 그래서 납득되는 것
    swap: str = ""             # 바꿔치기한 말이나 숫자
    sec: float = 0             # 예상 길이

    @property
    def chapter(self) -> bool:
        return self.how == "explain" or self.how == "swap" and bool(self.change)


@dataclass
class Symbol:
    tex: str                   # 식에 나오는 그대로: x_1, \dot{x}_1, s
    name: str                  # 뜻
    value: str = ""            # 값(여럿이면 쉼표로). 정해지지 않는 양이면 움직이는 범위
    unit: str = ""
    color: str = ""
    where: str = ""            # 그림에서 무엇인가
    node: str = ""             # 처음 설명하는 노드. 물음 장이면 "open"


@dataclass
class Fact:
    id: str                    # 장면 코드가 self.measure(id, 값) 으로 그림의 값을 잰다
    say: str                   # 무엇의 값인가
    expr: str                  # 계산할 수 있는 식: exp(-1), 3.33*sqrt(3)
    value: float               # 화면에 나오는 값
    node: str = ""


@dataclass
class Line:
    tex: str                   # 화면에 나올 식
    node: str = ""
    source: str = ""           # 그림의 무엇이 옮겨 가서 이 식이 되나


@dataclass
class Edge:
    """처음(물음)과 끝(답)의 장."""
    title: str = ""
    say: str = ""
    change: str = ""
    sec: float = 0


@dataclass
class Chapter:
    node: str                  # 노드 id. 처음은 "open", 끝은 "close"
    name: str
    say: str
    change: str
    sec: float


@dataclass
class Script:
    question: str
    answer: str = ""
    picture: str = ""          # 끝까지 변형할 공용 그림 하나
    places: str = ""           # 화면의 어디에 무엇을 두나
    needs: list[str] = field(default_factory=list)  # 물음 바로 아래의 노드들
    nodes: list[Node] = field(default_factory=list)
    order: list[str] = field(default_factory=list)  # 장이 되는 노드의 차례(tree.arrange 가 정한다)
    open: Edge = field(default_factory=Edge)
    close: Edge = field(default_factory=Edge)
    symbols: list[Symbol] = field(default_factory=list)
    facts: list[Fact] = field(default_factory=list)
    same: list[list[str]] = field(default_factory=list)  # 같아야 하는 두 식 [["s**2+3*s+2", "(s+1)*(s+2)"]]
    formulas: list[Line] = field(default_factory=list)
    law: dict = field(default_factory=dict)          # 교재 공식 {"tex", "parts": [["조각", "그림에서 같은 색인 것"]]}
    tools: list[str] = field(default_factory=list)   # kit 의 도구(library.TOOLS)
    manim: list[str] = field(default_factory=list)   # 공식 설명서에서 고른 기능

    def node(self, id: str) -> Node | None:
        return next((n for n in self.nodes if n.id == id), None)

    def chapters(self) -> list[Chapter]:
        """영상의 장들. 코드는 이 차례와 이름대로 self.beat 를 부른다."""
        rest = [n.id for n in self.nodes if n.id not in self.order]
        middle = [n for i in [*self.order, *rest] if (n := self.node(i)) and n.chapter]
        return [Chapter("open", self.open.title or "물음", self.open.say or self.question, self.open.change, self.open.sec or 8),
                *(Chapter(n.id, n.title, n.say, n.change, n.sec or 14) for n in middle),
                Chapter("close", self.close.title or "답", self.close.say or self.answer, self.close.change, self.close.sec or 10)]

    def to_json(self) -> dict:
        return asdict(self)

    @classmethod
    def from_json(cls, raw) -> "Script | None":
        """쓸 수 없으면(물음이나 장이 없으면) None. 같은 id 는 앞의 것만 남는다."""
        if not isinstance(raw, dict) or not text(raw.get("question"), 200):
            return None
        nodes: dict[str, Node] = {}
        for x in _rows(raw.get("nodes")):
            id = text(x.get("id"), 40)
            if id and id not in nodes:
                nodes[id] = Node(id, text(x.get("title"), 40) or id, x.get("how") if x.get("how") in HOWS else "explain", _ids(x.get("needs")),
                                 text(x.get("say"), 160), text(x.get("change"), 300), text(x.get("why"), 300), text(x.get("swap"), 120),
                                 number(x.get("sec")) or 0)
        if not any(n.chapter for n in nodes.values()):
            return None

        def edge(x) -> Edge:
            x = x if isinstance(x, dict) else {}
            return Edge(text(x.get("title"), 40), text(x.get("say"), 160), text(x.get("change"), 300), number(x.get("sec")) or 0)
        law = raw.get("law") if isinstance(raw.get("law"), dict) else {}
        parts = [[text(a, 80) for a in p[:2]] for p in law.get("parts") or [] if isinstance(p, list) and len(p) >= 2]
        return cls(
            question=text(raw["question"], 200), answer=text(raw.get("answer"), 300), picture=text(raw.get("picture"), 400),
            places=text(raw.get("places"), 400), needs=_ids(raw.get("needs")), nodes=list(nodes.values()),
            order=[i for i in _ids(raw.get("order")) if i in nodes], open=edge(raw.get("open")), close=edge(raw.get("close")),
            symbols=[Symbol(*(text(x.get(k), n) for k, n in (("tex", 60), ("name", 80), ("value", 60), ("unit", 20), ("color", 20), ("where", 120), ("node", 40))))
                     for x in _rows(raw.get("symbols")) if text(x.get("tex"), 60)],
            facts=[Fact(text(x.get("id"), 40), text(x.get("say"), 120), text(x.get("expr"), 200), v, text(x.get("node"), 40))
                   for x in _rows(raw.get("facts")) if text(x.get("id"), 40) and (v := number(x.get("value"))) is not None],
            same=[[text(a, 200) for a in p[:2]] for p in raw.get("same") or [] if isinstance(p, list) and len(p) >= 2] if isinstance(raw.get("same"), list) else [],
            formulas=[Line(text(x.get("tex"), 300), text(x.get("node"), 40), text(x.get("source"), 200)) for x in _rows(raw.get("formulas")) if text(x.get("tex"), 300)],
            law={"tex": text(law.get("tex"), 300), "parts": parts} if text(law.get("tex"), 300) else {},
            tools=_ids(raw.get("tools")), manim=_ids(raw.get("manim")))


@dataclass
class Issue:
    """검사가 찾은 문제 하나. what 은 AI 와 사람이 그대로 읽는 한 문장."""
    check: str                 # 찾은 검사의 이름
    what: str
    node: str = ""             # 대본의 노드
    beat: int = 0              # 영상의 장(1부터)
    at: float = 0              # 초
    dur: float = 0             # 보이는 시간(초)

    def to_json(self) -> dict:
        return {k: v for k, v in asdict(self).items() if v not in ("", 0)}

    @classmethod
    def from_json(cls, raw: dict) -> "Issue":
        return cls(**{k: raw[k] for k in cls.__dataclass_fields__ if k in raw})


def weight(issues: list[Issue]) -> float:
    """문제의 무게. 화면 문제는 보이는 시간, 나머지는 하나에 1."""
    return sum(i.dur or 1 for i in issues)
