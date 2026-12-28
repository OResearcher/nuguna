"""문제집 모드 화면 기록(ops)을 state에 합친다. 계약서 3절.
store.apply_ops(reader.json)와 같은 방식: 멱등, at이 더 새로운 쪽이 이김(같으면 나중에 온 것), 적용된 것만 이름으로 돌려준다."""
from __future__ import annotations

import math
import re

from ..app.i18n import tr
from ..library.store import now_iso

SCHEMA = 1
LIMITS = {"text": 4000, "title": 200, "scene": 80, "problem": 80, "id": 80}
MARKS = ("o", "tri", "x")
KINDS = ("think", "calc", "memory")
ORDERS = ("concept", "book")
MAX_OPS = 500


def empty_state() -> dict:
    return {"schema": SCHEMA, "rev": 0, "settings": {}, "settings_at": {}, "at": {},
            "marks": {}, "seen": {}, "whys": {}, "fixes": {}}


def _newer(a: str | None, b: str | None) -> bool:
    return (a or "") >= (b or "")


def _str(src: dict, key: str, limit: int | None = None, required: bool = False) -> str:
    v = src.get(key)
    v = "" if v is None else v
    if not isinstance(v, str):
        raise ValueError(tr("“{field}”必须是文字", field=key))
    limit = limit or LIMITS.get(key, 80)
    if len(v) > limit:
        raise ValueError(tr("“{field}”太长，最多 {n} 个字", field=key, n=limit))
    if required and not v:
        raise ValueError(tr("缺少“{field}”", field=key))
    return v


def _int(v, field: str) -> int:
    if isinstance(v, bool) or not isinstance(v, int) or v < 0:
        raise ValueError(tr("“{field}”必须是不小于 0 的整数", field=field))
    return v


def _at(op: dict) -> str:
    at = op.get("at") or now_iso()
    if not isinstance(at, str) or len(at) > 40:
        raise ValueError(tr("时间格式不对"))
    return at


def _setting(key: str, v):
    if key in ("model", "effort", "scan_model", "scan_effort", "lesson_model", "lesson_effort"):
        if not isinstance(v, str) or len(v) > 80:
            raise ValueError(tr("设置值不对：{key}", key=key))
        return v
    if key == "order":
        if v not in ORDERS:
            raise ValueError(tr("设置值不对：{key}", key=key))
        return v
    if key == "follow":
        if not isinstance(v, bool):
            raise ValueError(tr("设置值不对：{key}", key=key))
        return v
    raise ValueError(tr("设置项不支持：{key}", key=key))


def _boxes(v) -> list:
    if not isinstance(v, list) or not 1 <= len(v) <= 3:
        raise ValueError(tr("修改值不对：{key}", key="boxes"))
    out = []
    for b in v:
        if not isinstance(b, (list, tuple)) or len(b) != 4 or any(
                isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 1 for x in b):
            raise ValueError(tr("修改值不对：{key}", key="boxes"))
        out.append([round(float(x), 4) for x in b])
    return out


def _more(v) -> list:
    """다른 쪽으로 이어지는 문제: [{page, boxes}]."""
    if not isinstance(v, list) or len(v) > 2 or any(not isinstance(m, dict) or _int(m.get("page"), "page") < 1 for m in v):
        raise ValueError(tr("修改值不对：{key}", key="more"))
    return [{"page": m["page"], "boxes": _boxes(m.get("boxes"))} for m in v]


def _fix(key: str, v):
    bad = ValueError(tr("修改值不对：{key}", key=key))
    if key in ("no", "topic"):
        if not isinstance(v, str) or len(v) > (80 if key == "no" else 200):
            raise bad
        return v
    if key == "text":
        if not isinstance(v, str) or len(v) > LIMITS["text"]:
            raise bad
        return v
    if key == "choices":
        if not isinstance(v, list) or len(v) > 12 or any(not isinstance(c, str) or len(c) > LIMITS["text"] for c in v):
            raise bad
        return list(v)
    if key == "answer":
        if not isinstance(v, dict):
            raise bad
        no, text = v.get("no", 0), v.get("text", "")
        if isinstance(no, bool) or not isinstance(no, int) or no < 0 or not isinstance(text, str) or len(text) > LIMITS["text"]:
            raise bad
        return {"no": no, "text": text}
    if key == "kind":
        if v not in KINDS:
            raise bad
        return v
    if key == "boxes":
        return _boxes(v)
    if key == "more":
        return _more(v)
    if key in ("hidden", "ok", "changed"):  # ok: "확인 필요"를 보고 맞다고 했다. changed: 뜻이 바뀌게 고쳤다
        if not isinstance(v, bool):
            raise bad
        return v
    raise ValueError(tr("修改项不支持：{key}", key=key))


def _set_dict(op: dict) -> dict:
    s = op.get("set")
    if not isinstance(s, dict):
        raise ValueError(tr("“{field}”必须是对象", field="set"))
    return s


def _op_settings(state: dict, op: dict, at: str) -> list[str]:
    clean = {k: _setting(k, v) for k, v in _set_dict(op).items()}
    out = []
    for k, v in clean.items():
        cur_at = state["settings_at"].get(k)
        if not _newer(at, cur_at) or (cur_at == at and state["settings"].get(k) == v):
            continue
        state["settings"][k], state["settings_at"][k] = v, at
        out.append(f"settings:{k}")
    return out


def _op_at(state: dict, op: dict, at: str) -> list[str]:
    page = op.get("page")
    if page is not None:
        page = _int(page, "page")
    new = {"mode": _str(op, "mode", 20), "problem": _str(op, "problem"), "scene": _str(op, "scene"), "page": page, "at": at}
    cur = state["at"]
    if not _newer(at, cur.get("at")) or new == cur:
        return []
    state["at"] = new
    return ["at"]


def _op_mark(state: dict, op: dict, at: str) -> list[str]:
    pid, mark = _str(op, "problem", required=True), op.get("mark")
    if mark not in MARKS:
        raise ValueError(tr("标记只能是 o、tri、x"))
    rows = state["marks"].get(pid) or []
    for row in rows:
        if row["at"] == at:
            if row["mark"] == mark:
                return []
            row["mark"] = mark
            break
    else:
        rows.append({"mark": mark, "at": at})
    rows.sort(key=lambda r: r["at"])
    state["marks"][pid] = rows
    return [f"mark:{pid}"]


def _op_mark_del(state: dict, op: dict, at: str) -> list[str]:
    pid = _str(op, "problem", required=True)
    rows = state["marks"].get(pid) or []
    kept = [r for r in rows if r["at"] != at]
    if len(kept) == len(rows):
        return []
    if kept:
        state["marks"][pid] = kept
    else:
        del state["marks"][pid]
    return [f"mark_del:{pid}"]


def _op_seen(state: dict, op: dict, at: str) -> list[str]:
    pid, n = _str(op, "problem", required=True), _int(op.get("n"), "n")
    cur = state["seen"].get(pid)
    if cur is not None and n <= cur:
        return []
    state["seen"][pid] = n
    return [f"seen:{pid}"]


def _op_why(state: dict, op: dict, at: str) -> list[str]:
    wid = _str(op, "id", required=True)
    new = {"problem": _str(op, "problem", required=True), "scene": _str(op, "scene"), "title": _str(op, "title"),
           "text": _str(op, "text", required=True), "at": at}
    cur = state["whys"].get(wid)
    if cur and (not _newer(at, cur.get("at")) or cur == new):
        return []
    state["whys"][wid] = new
    return [f"why:{wid}"]


def _op_why_del(state: dict, op: dict, at: str) -> list[str]:
    wid = _str(op, "id", required=True)
    cur = state["whys"].get(wid)
    if cur and (not _newer(at, cur.get("at")) or (cur.get("deleted") and cur.get("at") == at)):
        return []
    state["whys"][wid] = {**(cur or {}), "deleted": True, "at": at}
    return [f"why_del:{wid}"]


def _op_fix(state: dict, op: dict, at: str) -> list[str]:
    pid = _str(op, "problem", required=True)
    clean = {k: _fix(k, v) for k, v in _set_dict(op).items()}
    cur = state["fixes"].get(pid) or {}
    merged = {**cur, **clean, "at": at}
    if clean.get("changed"):
        merged["changed"] = at  # 이보다 먼저 만든 해설은 옛 문제의 해설이다
    if not _newer(at, cur.get("at")) or merged == cur:
        return []
    state["fixes"][pid] = merged
    return [f"fix:{pid}"]


def _op_simulation(state: dict, op: dict, at: str) -> list[str]:
    """A step's saved settings are one ordered list. Keep empty lists as deletion timestamps."""
    pid = _str(op, "problem", required=True)
    scene = _str(op, "scene", required=True)
    version = _int(op.get("version"), "version")
    rows = op.get("rows")
    if (not re.fullmatch(r"[a-z][a-z0-9-]{0,39}", scene) or "/" in pid or not 0 < version <= 2**53 - 1
            or not isinstance(rows, list) or len(rows) > 5):
        raise ValueError("Invalid simulation step or preset count")
    ids = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {"id", "values", "created", "speed"}:
            raise ValueError("Invalid simulation preset")
        key = _str(row, "id", required=True)
        values, speed = row["values"], row["speed"]
        if (not re.fullmatch(r"[A-Za-z0-9_-]+", key) or key in ids or
                _int(row["created"], "created") > 8640000000000000 or
                isinstance(speed, bool) or speed not in (0.25, 0.5, 1, 2) or
                not isinstance(values, dict) or not 1 <= len(values) <= 64):
            raise ValueError("Invalid simulation settings")
        ids.add(key)
        for name, value in values.items():
            if (not isinstance(name, str) or not re.fullmatch(r"[A-Za-z]\w{0,79}", name, re.ASCII)
                    or type(value) not in (int, float) or (isinstance(value, float) and not math.isfinite(value))):
                raise ValueError("Invalid slider value")
    scope = f"{pid}/{version}/{scene}"
    saved = state.setdefault("simulations", {})
    record = {"at": at, "rows": rows}
    old = saved.get(scope)
    if old and (old == record or not _newer(at, old["at"])):
        return []
    saved[scope] = record
    if len(saved) > 30:
        del saved[min(saved, key=lambda k: (saved[k]["at"], k))]
    return [f"simulation:{scope}"]


_OPS = {"simulation": _op_simulation, "settings": _op_settings, "at": _op_at, "mark": _op_mark, "mark_del": _op_mark_del, "seen": _op_seen,
        "why": _op_why, "why_del": _op_why_del, "fix": _op_fix}


def apply_ops(state: dict, ops: list[dict]) -> list[str]:
    """ops를 차례로 state에 합친다. 적용된 것의 이름을 돌려주고, 하나라도 있으면 rev를 올린다. 잘못된 것은 ValueError."""
    if not isinstance(ops, list) or len(ops) > MAX_OPS:
        raise ValueError(tr("ops 必须是数组"))
    for key, val in empty_state().items():
        state.setdefault(key, val)
    applied: list[str] = []
    for op in ops:
        if not isinstance(op, dict):
            raise ValueError(tr("操作必须是对象"))
        fn = _OPS.get(op.get("op"))
        if not fn:
            raise ValueError(tr("不认识的操作：{op}", op=str(op.get("op"))[:40]))
        applied += fn(state, op, _at(op))
    if applied:
        state["rev"] = int(state.get("rev", 0)) + 1
    return applied
