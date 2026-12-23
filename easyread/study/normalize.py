"""모델이 쪽에서 찾은 문제를 저장 형식으로 다듬는다.
모델은 틀린다. 못 쓰는 조각만 빼고 고칠 수 있는 것은 고친다.
좌표: 모델은 0~1000 정수, 저장은 쪽 비율 0~1(소수 넷째 자리)."""
from __future__ import annotations

import math
import re

KINDS = ("think", "calc", "memory")
_HEAD = re.compile(r"^\s*(?:[\u2460-\u2473\u2776-\u277f]|\(?\d{1,2}[.)](?=\s|$)|[(（]\d{1,2}[)）])\s*")


# ---------- 좌표 ----------

def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def box(v) -> list[float] | None:
    """0~1000 상자 → 쪽 비율 상자. 못 쓰면 None."""
    if not isinstance(v, (list, tuple)) or len(v) != 4 or not all(_num(c) for c in v):
        return None
    x0, y0, x1, y1 = (min(1000.0, max(0.0, float(c))) / 1000 for c in v)
    out = [round(c, 4) for c in (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))]
    return out if out[2] > out[0] and out[3] > out[1] else None


def snap(b: list[float], chars: list[list] | None) -> list[float]:
    """글자 상자가 있고 상자 안(0.01 넓힘)에 글자 중심이 5개 이상이면 그 글자들의 외곽 + 0.006으로 맞춘다."""
    if not chars:
        return b
    hit = []
    for c in chars:
        if not isinstance(c[0], str) or not c[0].strip() or not all(_num(v) for v in c[1:5]):
            continue
        cx, cy = (c[1] + c[3]) / 2, (c[2] + c[4]) / 2
        if b[0] - 0.01 <= cx <= b[2] + 0.01 and b[1] - 0.01 <= cy <= b[3] + 0.01:
            hit.append(c)
    if len(hit) < 5:
        return b
    m = 0.006
    return [round(max(0.0, min(c[1] for c in hit) - m), 4), round(max(0.0, min(c[2] for c in hit) - m), 4),
            round(min(1.0, max(c[3] for c in hit) + m), 4), round(min(1.0, max(c[4] for c in hit) + m), 4)]


# ---------- 문제 찾기 ----------

def _s(v, limit: int | None = None) -> str:
    s = "" if v is None or isinstance(v, (dict, list)) else str(v).strip()
    return s[:limit] if limit else s




def _int(v, default: int = 0) -> int:
    if isinstance(v, bool):
        return default
    if isinstance(v, int):
        return v
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, str) and re.fullmatch(r"\s*\d+\s*", v):
        return int(v)
    return default


def choice_text(c) -> str:
    return _HEAD.sub("", _s(c), count=1).strip()


def _items(raw) -> list[dict]:
    items = raw.get("problems") if isinstance(raw, dict) and "problems" in raw else raw
    items = [items] if isinstance(items, dict) else items
    return [p for p in items if isinstance(p, dict) and _s(p.get("text"))] if isinstance(items, list) else []


def _boxes(p: dict) -> list[list[float]]:
    return [b for b in (box(x) for x in (p.get("boxes") if isinstance(p.get("boxes"), list) else [])) if b]


def _problem(p: dict, n: int, boxes: list[list[float]]) -> dict:
    a = p.get("answer") if isinstance(p.get("answer"), dict) else {}
    ano = max(0, _int(a.get("no")))
    atext = _s(a.get("text"))
    return {
        "page": n, "no": _s(p.get("no")), "boxes": boxes, "text": _s(p.get("text")),
        "choices": [t for t in (choice_text(c) for c in (p.get("choices") or []) if isinstance(c, (str, int, float))) if t],
        "answer": {"no": ano, "text": atext, "box": box(a.get("box")), "from": "book" if ano > 0 or atext else ""},
        "kind": p.get("kind") if p.get("kind") in KINDS else "think",
        "topic": _s(p.get("topic"), 80), "source": _s(p.get("source"), 80), "figure": p.get("figure") is True,
    }


def scan(raw, n: int, chars: list[list] | None = None) -> list[dict]:
    """쪽 하나에서 찾은 문제들."""
    out = []
    for p in _items(raw):
        boxes = [snap(b, chars) for b in _boxes(p)]
        if boxes:
            out.append({"id": f"p{n:03d}-{len(out) + 1:02d}", **_problem(p, n, boxes)})
    return out


def read(raw, spot: dict, one: bool, to_page) -> list[dict]:
    """잘라 낸 그림에서 읽은 문제들（id 없음）. 문제가 하나면 자리는 사람이 잡은 그대로다. 여럿이면 그림 안의 상자를 to_page 로 책의 자리로 옮긴다.
    답의 상자는 그림 기준이라 쪽 좌표가 아니므로 버린다."""
    items = _items(raw)[:1] if one else _items(raw)
    out = []
    for p in items:
        boxes = spot["boxes"] if len(items) == 1 else [b for x in _boxes(p) for _, b in to_page(x)]
        if not boxes:
            continue
        q = _problem(p, spot["page"], boxes)
        q["answer"]["box"] = None
        if spot.get("more"):
            q["more"] = spot["more"]
        out.append(q)
    return out
