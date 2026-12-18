"""모델이 돌려준 문제·설명을 저장 형식으로 다듬는다. 계약서 1.1~1.4절.
모델은 틀린다. 못 쓰는 조각만 빼고 고칠 수 있는 것은 고친다.
좌표: 모델은 0~1000 정수, 저장은 쪽 비율 0~1(소수 넷째 자리)."""
from __future__ import annotations

import math
import re

from ..library import store
from . import svg_clean

ROLES = ("a", "b", "c", "t", "")
KINDS = ("think", "calc", "memory")
MAX_STEPS = 4
_HEAD = re.compile(r"^\s*(?:[\u2460-\u2473\u2776-\u277f]|\(?\d{1,2}[.)](?=\s|$)|[(（]\d{1,2}[)）])\s*")


# ---------- 좌표 ----------

def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def box(v, crop_box: list[float] | None = None) -> list[float] | None:
    """0~1000 상자 → 쪽 비율 상자. crop_box가 있으면 v는 자른 그림 기준이다. 못 쓰면 None."""
    if not isinstance(v, (list, tuple)) or len(v) != 4 or not all(_num(c) for c in v):
        return None
    x0, y0, x1, y1 = (min(1000.0, max(0.0, float(c))) / 1000 for c in v)
    if x0 > x1:
        x0, x1 = x1, x0
    if y0 > y1:
        y0, y1 = y1, y0
    if crop_box:
        cx0, cy0, cx1, cy1 = crop_box
        x0, x1 = cx0 + x0 * (cx1 - cx0), cx0 + x1 * (cx1 - cx0)
        y0, y1 = cy0 + y0 * (cy1 - cy0), cy0 + y1 * (cy1 - cy0)
    out = [round(min(1.0, max(0.0, c)), 4) for c in (x0, y0, x1, y1)]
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


_BOLD = re.compile(r"\*\*(.+?)\*\*")


def _prose(v) -> str:
    """장면의 제목·글. 설명 화면은 마크다운을 그리지 않으므로 AI 가 습관처럼 쓴 **굵게** 는 글자만 남긴다."""
    return _BOLD.sub(r"\1", _s(v))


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


def scan(raw, n: int, chars: list[list] | None = None) -> list[dict]:
    items = raw.get("problems") if isinstance(raw, dict) else raw
    out = []
    for p in items if isinstance(items, list) else []:
        if not isinstance(p, dict):
            continue
        text = _s(p.get("text"))
        boxes = [snap(b, chars) for b in (box(x) for x in (p.get("boxes") if isinstance(p.get("boxes"), list) else [])) if b]
        if not text or not boxes:
            continue
        a = p.get("answer") if isinstance(p.get("answer"), dict) else {}
        ano = max(0, _int(a.get("no")))
        atext = _s(a.get("text"))
        out.append({
            "id": f"p{n:03d}-{len(out) + 1:02d}", "page": n, "no": _s(p.get("no")),
            "boxes": boxes, "text": text,
            "choices": [t for t in (choice_text(c) for c in (p.get("choices") or []) if isinstance(c, (str, int, float))) if t],
            "answer": {"no": ano, "text": atext, "box": box(a.get("box")), "from": "book" if ano > 0 or atext else ""},
            "kind": p.get("kind") if p.get("kind") in KINDS else "think",
            "topic": _s(p.get("topic"), 80), "source": _s(p.get("source"), 80), "figure": p.get("figure") is True,
        })
    return out


# ---------- 그림 ----------

def _pt(v) -> list[float] | None:
    return [float(v[0]), float(v[1])] if isinstance(v, (list, tuple)) and len(v) == 2 and all(_num(c) for c in v) else None


def _axis(a) -> dict | None:
    if not isinstance(a, dict) or not _num(a.get("max")) or a["max"] <= 0:
        return None
    return {"label": _s(a.get("label")), "max": a["max"], "ticks": [t for t in (a.get("ticks") or [])[:20] if _num(t)]}


def _item(it) -> dict | None:
    if not isinstance(it, dict):
        return None
    kind, role = it.get("type"), it.get("role") if it.get("role") in ROLES else ""
    out = {"type": kind}
    if kind == "curve":
        pts = [q for q in (_pt(p) for p in (it.get("points") or [])[:200]) if q]
        if len(pts) < 2:
            return None
        out.update(points=pts, role=role)
    elif kind == "line":
        a, b = _pt(it.get("from")), _pt(it.get("to"))
        if not a or not b:
            return None
        out.update({"from": a, "to": b, "role": role, "dash": it.get("dash") is True})
    elif kind == "point":
        at = _pt(it.get("at"))
        if not at:
            return None
        out.update(at=at, role=role)
    elif kind == "note":
        if not _s(it.get("text")) or not _pt(it.get("at")):
            return None
        out.update(at=_pt(it["at"]), text=_s(it["text"]), role=role)
    else:
        return None
    if kind != "note":
        out["label"] = _s(it.get("label"))
        if kind != "point" and _pt(it.get("at")):
            out["at"] = _pt(it["at"])
    if _int(it.get("step")) >= 1:
        out["step"] = _int(it["step"])
    return out


def figure(fig) -> dict | None:
    if not isinstance(fig, dict):
        return None
    kind, alt = fig.get("kind"), _s(fig.get("alt"))
    from . import visuals  # 바깥 실행기로 만드는 그림（manim·archify）은 시각화 엔진이 검사한다
    if kind in visuals.names():
        return visuals.normalize(fig)
    if kind == "svg":
        svg = svg_clean.clean(fig.get("svg")) if isinstance(fig.get("svg"), str) else None
        return {"kind": "svg", "svg": svg, "alt": alt} if svg else None
    if kind == "road":
        return {"kind": "road", "full": True} if fig.get("full") else {"kind": "road"}
    if kind == "graph":
        x, y = _axis(fig.get("x")), _axis(fig.get("y"))
        items = [i for i in (_item(i) for i in (fig.get("items") or [])[:80]) if i]
        return {"kind": "graph", "alt": alt, "x": x, "y": y, "items": items} if x and y and items else None
    if kind == "table":
        rows = [[_s(c) for c in r[:5]] for r in (fig.get("rows") or [])[:12] if isinstance(r, list)]
        if not rows:
            return None
        head = [_s(c) for c in fig["head"][:5]] if isinstance(fig.get("head"), list) and fig["head"] else None
        right = _int(fig.get("right"), -1)
        return {"kind": "table", "head": head, "rows": rows, "right": right if 0 <= right < len(rows) else -1}
    if kind == "lines":
        lines = [{"tex": _s(x.get("tex")), "note": _s(x.get("note"))} for x in (fig.get("lines") or [])[:8] if isinstance(x, dict) and _s(x.get("tex"))]
        return {"kind": "lines", "lines": lines} if lines else None
    return None


# ---------- 설명 ----------
# 고치기 엔진（edits.py）도 장면 하나를 같은 규칙으로 검사한다: scene(raw, ids, keys, steps)

def _terms(raw, colors: dict[str, str] | None = None) -> list[dict]:
    """key는 a·b·c·t·"" 만, 같은 색은 앞의 것만. colors(sym → key)가 있으면 그 글자는 그 색을 따른다."""
    items = [t for t in (raw if isinstance(raw, list) else []) if isinstance(t, dict)]
    items = [{"key": t.get("key") if t.get("key") in ROLES else "", "sym": _s(t.get("sym")), "name": _s(t.get("name")), "note": _s(t.get("note"))}
             for t in items]
    items = [t for t in items if t["sym"] or t["name"]][:8]
    colors = colors or {}
    used: set[str] = set()
    for t in (t for t in items if t["sym"] in colors):  # 이미 있는 개념과 같은 글자를 먼저
        t["key"] = colors[t["sym"]] if colors[t["sym"]] not in used else ""
        used.add(t["key"])
    for t in (t for t in items if t["sym"] not in colors):
        if t["key"] in used:
            t["key"] = ""
        used.add(t["key"])
    return items


def _at(v, steps: int):
    if v in ("intro", "end"):
        return v
    k = _int(v)
    return k if 1 <= k <= steps else None


def _scene(raw, ids: set[str], keys: set[str], steps: int | None) -> dict | None:
    """steps가 None이면 개념 장면(at 없음)."""
    if not isinstance(raw, dict):
        return None
    sid = re.sub(r"[^a-z0-9_-]", "", _s(raw.get("id")).lower()) or "scene"
    if raw.get("use") == "concept":
        at = _at(raw.get("at"), steps or 0)
        if not steps or at is None or "concept" in ids:
            return None
        ids.add("concept")
        return {"id": "concept", "at": at, "use": "concept"}
    body = [_prose(b) for b in (raw.get("body") if isinstance(raw.get("body"), list) else [raw.get("body")]) if _s(b)][:2]
    fig = figure(raw.get("fig"))
    if steps is None and fig and fig["kind"] == "road":
        fig = None
    if not (_s(raw.get("title")) or body or fig):
        return None
    out = {"id": sid, "title": _prose(raw.get("title")), "body": body, "eq": _s(raw.get("eq")), "fig": fig,
           "spots": [k for k in (raw.get("spots") if isinstance(raw.get("spots"), list) else []) if isinstance(k, str) and k in keys]}
    if steps is not None:
        at = _at(raw.get("at"), steps)
        if at is None:
            return None
        out = {"id": sid, "at": at, **{k: v for k, v in out.items() if k != "id"}}
        if sid == "road" and (not fig or fig["kind"] != "road"):
            out["fig"] = {"kind": "road"}
        if sid == "whole" and (not fig or fig["kind"] != "road"):
            out["fig"] = {"kind": "road", "full": True}
    n, base = 2, sid
    while sid in ids:
        sid, n = f"{base}{n}", n + 1
    out["id"] = sid
    ids.add(sid)
    return out


def _concept(raw, pid: str, known: dict) -> tuple[str, dict | None]:
    """(쓸 개념 id 또는 "", 새로 만든 개념 또는 None)"""
    if not isinstance(raw, dict):
        return "", None
    if isinstance(raw.get("use"), str):
        return (raw["use"], None) if raw["use"] in known else ("", None)
    new = raw.get("new")
    name = _s(new.get("name"), 80) if isinstance(new, dict) else ""
    if not name:
        return "", None
    cid = "c-" + store.text_hash(name)
    if cid in known:
        return cid, None
    terms = _terms(new.get("terms"))
    keys = {t["key"] for t in terms if t["key"]}
    ids: set[str] = {"film"}  # 개념 영상의 자리
    scenes = [s for s in (_scene(s, ids, keys, None) for s in (new.get("scenes") if isinstance(new.get("scenes"), list) else [])) if s][:6]
    if len(scenes) < 3:
        return "", None
    short = _scene(new.get("short"), set(), keys, None) or dict(scenes[0])
    out = {"id": cid, "name": name, "one": _s(new.get("one")), "from": pid, "terms": terms, "short": short, "scenes": scenes}
    if "film" in new:
        if not new["film"]:
            out["film"] = False  # 보일 것이 없는 개념: 다시 만들지 않는다
        elif film := _film(new["film"], name):
            out["scenes"] = [film, *scenes]
    return cid, out


def _film(raw, name: str) -> dict | None:
    """개념 영상 장면. 쓸 brief 가 없으면 None."""
    from . import visuals
    if not isinstance(raw, dict):
        return None
    fig = visuals.normalize({"kind": "manim", "alt": raw.get("alt"), "brief": raw.get("brief")})
    if not fig:
        return None
    body = [_prose(b) for b in (raw.get("body") if isinstance(raw.get("body"), list) else [raw.get("body")]) if _s(b)][:2]
    return visuals.film_scene(_prose(raw.get("title")) or name, body, fig["alt"], fig["brief"])


def _goal(problem: dict, mine) -> dict:
    """책·사용자 답이 있으면 그것, 없으면 모델의 mine. 보기 번호면 그 보기 글. 번호(②)는 화면이 붙인다."""
    a = problem.get("answer") or {}
    if a.get("from") in ("book", "user") and (_int(a.get("no")) > 0 or _s(a.get("text"))):
        no, text = max(0, _int(a.get("no"))), _s(a.get("text"))
    elif isinstance(mine, dict):
        no, text = max(0, _int(mine.get("no"))), _s(mine.get("text"))
    else:
        no, text = 0, ""
    ch = problem.get("choices") or []
    if 0 < no <= len(ch):
        text = _s(ch[no - 1])
    return {"no": no, "text": text}


scene = _scene


def lesson(raw, problem: dict, crop_box: list[float], known_concepts: dict | list | None = None) -> tuple[dict, dict | None]:
    """(문제별 설명, 새로 만든 공통 개념 또는 None). at·by·schema·id는 부르는 쪽이 붙인다."""
    if not isinstance(raw, dict):
        raise ValueError("lesson is not an object")
    known = {c["id"]: c for c in known_concepts} if isinstance(known_concepts, list) else dict(known_concepts or {})
    cid, new = _concept(raw.get("concept"), problem["id"], known)
    src = new or known.get(cid) or {}
    colors = {t["sym"]: t["key"] for t in src.get("terms", []) if t.get("key") and t.get("sym")}
    terms = _terms(raw.get("terms"), colors)
    keys = {t["key"] for t in terms if t["key"]} | {"stem", "answer"}

    raw_steps = [s for s in (raw.get("steps") if isinstance(raw.get("steps"), list) else []) if isinstance(s, dict)]
    steps = [{k: _s(s.get(k)) for k in ("name", "plan", "need", "full", "scene", "ask", "answer")} for s in raw_steps]
    steps = [s for s in steps if s["name"] or s["plan"]][:MAX_STEPS]
    if not steps:
        raise ValueError("lesson has no steps")
    ids: set[str] = set()
    scenes = [s for s in (_scene(s, ids, keys, len(steps)) for s in (raw.get("scenes") if isinstance(raw.get("scenes"), list) else [])) if s]
    if cid == "":
        scenes = [s for s in scenes if s.get("use") != "concept"]
        ids.discard("concept")
    if not any(s.get("use") != "concept" for s in scenes):
        raise ValueError("lesson has no scenes")
    for s in steps:
        if s["scene"] not in ids and not (s["scene"] == "concept" and cid):
            s["scene"] = ""
    allowed = ids | ({"concept"} | {f"concept/{s['id']}" for s in src.get("scenes", [])} if cid else set())
    spots = []
    for sp in (raw.get("spots") if isinstance(raw.get("spots"), list) else []):
        b = box(sp.get("box"), crop_box) if isinstance(sp, dict) else None
        if not b or not isinstance(sp.get("key"), str) or sp["key"] not in keys:
            continue
        scene = sp["scene"] if isinstance(sp.get("scene"), str) and sp["scene"] in allowed else next((s["id"] for s in scenes if sp["key"] in s.get("spots", [])), "")
        if scene:
            spots.append({"key": sp["key"], "box": b, "scene": scene})
    check = {"same": raw.get("same") if isinstance(raw.get("same"), bool) else True,
             "mine": _s(raw["mine"].get("text") if isinstance(raw.get("mine"), dict) else raw.get("mine")), "note": _s(raw.get("note"))}
    return {"goal": _goal(problem, raw.get("mine")), "check": check, "terms": terms, "spots": spots, "steps": steps,
            "concept": cid, "scenes": scenes}, new
