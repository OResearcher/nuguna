"""그려 보는 방의 대역: 화면 없이 원고를 단계로만 나누고, BAD 가 든 줄을 오류로 돌려준다."""
from __future__ import annotations

import base64

from easyread.study.board.room import RoomError

PICTURE = base64.b64encode(b"jpeg").decode("ascii")
SOURCE = """title 물통이 새요
a = 1 in [1, 4]

=== leak 물이 줄어요
text
  물이 줄어요.

=== fast 빨리 새요
a = 2 in [1, 4]
plot
  y = e^(-a x)
"""


def steps(source: str) -> list[dict]:
    lines = source.rstrip("\n").split("\n")
    cuts = [i for i, x in enumerate(lines) if x.startswith("===")]
    out = []
    for a, b in zip(cuts, [*cuts[1:], len(lines)]):
        name, _, title = lines[a].lstrip("= ").partition(" ")
        out.append({"id": name, "title": title, "line": a + 1, "end": b, "symbols": [x.strip() for x in lines if x.startswith("  Q | ")] if "eq Q" in lines[a:b] else [], "sliders": [{"name": x.split(" ")[0]} for x in lines[a:b] if " in [" in x]})
    return out


def crowded(source: str) -> list[dict]:
    return [{"line": i, "message": "the text overlaps"} for i, x in enumerate(source.split("\n"), 1) if "TIGHT" in x]


class FakeRoom:
    def __init__(self, opened: bool = True):
        self.opened, self.works = opened, []

    def open(self) -> bool:
        return self.opened

    def run(self, work: dict, cancel=None, limit: float = 90) -> dict:
        if not self.opened:
            raise RoomError("no room")
        self.works.append(work)
        if work["kind"] == "look":
            return {"shots": [{"height": 500, "values": s["values"], "images": [PICTURE], "crowded": crowded(work["source"])} for s in work["shots"]]}
        lines = work["source"].split("\n")
        return {"title": lines[0].removeprefix("title "), "steps": steps(work["source"]),
                "crowded": crowded(work["source"]),
                "problems": [{"line": i, "message": "bad line"} for i, x in enumerate(lines, 1) if "BAD" in x],
                "unclear": [{"line": 1, "message": "read it in pieces", "making": True}] * ("eq P" in lines) + [{"line": 1, "message": "only single letters", "making": True, "once": True}] * ("eq O" in lines) + [{"line": i, "message": "what Q means"} for i, x in enumerate(lines, 1) if x == "eq Q" and "  Q | " not in work["source"]]}
