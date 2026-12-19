"""글자의 겹침, 화면 밖, 가려짐, 빈 화면."""
from __future__ import annotations

from ..model import Issue
from . import Subject, add

MAX = 10  # 오래 보이는 것부터


@add("layout", at="seen")
def layout(s: Subject):
    for f in s.seen._find()[:MAX]:
        yield Issue("layout", _say(f), beat=f["beat"], at=round(f["at"], 1), dur=round(f["dur"], 1))


def _say(f: dict) -> str:
    def name(w) -> str:
        return f"{'식' if w.tex else '글자'} ‘{w.name[:24]}’({w.line}행)"

    def where(box) -> str:
        return f"가로 {box[0]:.1f}~{box[2]:.1f}, 세로 {box[1]:.1f}~{box[3]:.1f}"
    names = [name(w) for w in f["names"]]
    return {
        "out": lambda: f"{names[0]}: 화면 밖으로 나갑니다 [{where(f['boxes'][0])}]",
        "meet": lambda: f"{names[0]} [{where(f['boxes'][0])}] 와 {names[1]} [{where(f['boxes'][1])}] 가 겹칩니다",
        "line": lambda: f"{names[0]} [{where(f['boxes'][0])}] 위로 {f['made']}행의 선이 지나갑니다",
        "cover": lambda: f"{names[0]}: {f['made']}행의 면에 가려집니다",
        "small": lambda: f"{names[0]}: 너무 작아 읽기 어렵습니다",
        "empty": lambda: "화면이 비어 있습니다",
    }["meet" if f["kind"] == "pass" else f["kind"]]()
