"""문제 다시 읽기. 다시 찾은 쪽, 다시 읽은 문제, 손으로 잡은 범위의 결과는 바로 넣지 않고 study/reads/<key>.json 에 둔다.
배우는 사람이 보고 고른 것만 pages/page-NNN.json 에 넣는다（take）. 처음 찾는 쪽만 바로 넣는다（found）.

해설·표시·채팅·형광펜은 모두 문제 id 로 이어진다. 그래서
- 같은 문제는 옛 id 를 그대로 물려받는다. 번호·글·자리로 짝을 짓는다（pair）.
- 새 문제에는 그 쪽에서 쓴 적이 없는 번호를 준다（해설이나 표시만 남은 번호도 피한다）.
- 쪽 파일에서 문제를 빼지 않는다. 빼고 싶은 문제는 숨긴다（fix.hidden）.
"""
from __future__ import annotations

import re
import time
import unicodedata
from difflib import SequenceMatcher

from ..app.i18n import tr
from ..library import store
from . import files
from .board import store as boards
from .ops import _boxes, _fix
from .pictures import spots

_KEY = re.compile(r"page-(\d{3,6})|p(\d{3,6})-\d{2,4}|new-(\d{3,6})-\d+")
_WRAP = re.compile(r"\\(?:text|textbf|mathrm|mathbf|operatorname)\{([^{}]*)\}")
_DROP = re.compile(r"\\[,;:! ]|\\(?:quad|qquad|left|right|displaystyle|rm)(?![a-zA-Z])|[\s$~]")
_ONE = re.compile(r"([\^_])\{(.)\}")
# 같은 글자를 어떤 때는 수식으로, 어떤 때는 글자 그대로 읽는다（"$10\\,\\Omega$" 과 "10 Ω"）
_SIGNS = {"Omega": "Ω", "mu": "μ", "pi": "π", "omega": "ω", "theta": "θ", "alpha": "α", "beta": "β", "phi": "φ", "varphi": "φ", "lambda": "λ",
          "rho": "ρ", "sigma": "σ", "tau": "τ", "eta": "η", "varepsilon": "ε", "epsilon": "ε", "zeta": "ζ", "Delta": "Δ", "times": "×", "cdot": "·",
          "div": "÷", "pm": "±", "le": "≤", "leq": "≤", "ge": "≥", "geq": "≥", "ne": "≠", "neq": "≠", "infty": "∞", "circ": "°", "angle": "∠", "%": "%"}
_SIGN = re.compile(r"\\(" + "|".join(sorted(_SIGNS, key=len, reverse=True)) + r")(?![A-Za-z])")
_SAME = str.maketrans({"\u2126": "Ω", "µ": "μ", "−": "-", "˚": "°", "ϕ": "φ", "ε": "ε"})
_UP, _DOWN = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ", "₀₁₂₃₄₅₆₇₈₉"
_SMALL = str.maketrans(_UP + _DOWN, "0123456789+-n0123456789")
CONTENT = ("no", "text", "choices", "answer", "boxes")
ENOUGH = 0.45  # 이만큼 닮아야 같은 문제로 본다（글 .5, 자리 .3, 번호 .2）
MAX_REGIONS = 3


# ---------- 견주기 ----------

def plain(s) -> str:
    """띄어쓰기와 수식 꾸밈만 다른 글은 같은 글로 본다. 글자·숫자·지수가 다르면 다른 글이다."""
    s = unicodedata.normalize("NFC", str(s or ""))
    s = _SIGN.sub(lambda m: _SIGNS[m[1]], s.translate(_SAME))
    s = re.sub(f"[{_UP}]+", lambda m: "^{" + m[0].translate(_SMALL) + "}", s)  # 10⁻³ 과 10^{-3}. 지수가 숫자에 붙어 103 이 되지 않게
    s = re.sub(f"[{_DOWN}]+", lambda m: "_{" + m[0].translate(_SMALL) + "}", s)
    s = _WRAP.sub(r"\1", re.sub(r"\\[dt]frac", r"\\frac", s))
    return re.sub(r"\^°", "°", _ONE.sub(r"\1\2", _DROP.sub("", s)))


def number(p: dict) -> str:
    return re.sub(r"[\s.)번]+$", "", str(p.get("no") or "").strip()).lstrip("0")


def alike(a: str, b: str) -> float:
    x, y = plain(a)[:300], plain(b)[:300]
    if not x or not y:
        return 0.0
    return 1.0 if x == y else SequenceMatcher(None, x, y, autojunk=False).ratio()


def _area(b) -> float:
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def overlap(p: dict, q: dict) -> float:
    """겹친 넓이 ÷ 작은 쪽의 넓이. 상자가 조금 크거나 작게 잡혔던 것은 같은 자리로 본다."""
    a, b = spots(p), spots(q)
    small = min(sum(_area(x) for _, x in a), sum(_area(x) for _, x in b))
    if small <= 0:
        return 0.0
    both = sum(_area([max(x[0], y[0]), max(x[1], y[1]), min(x[2], y[2]), min(x[3], y[3])]) for n, x in a for m, y in b if n == m)
    return min(1.0, both / small)


def _score(old: dict, new: dict) -> float:
    words, place = alike(old.get("text"), new.get("text")), overlap(old, new)
    same_no = bool(number(old)) and number(old) == number(new)
    if not (same_no or place >= .3 or words == 1.0):  # 모양이 닮은 옆 문제（"다음 식의 …은?"）를 같은 문제로 보지 않는다
        return 0.0
    return .5 * words + .3 * place + .2 * same_no


def pair(old: list[tuple[dict, dict]], new: list[dict]) -> dict[int, int]:
    """new 의 자리 → old 의 자리. old 는 (고친 것을 얹은 문제, 책에서 읽은 그대로). 가장 닮은 짝부터 정한다."""
    rows = sorted(((max(_score(a, q), _score(b, q)), i, j) for i, (a, b) in enumerate(old) for j, q in enumerate(new)), key=lambda r: (-r[0], r[1], r[2]))
    out: dict[int, int] = {}
    for score, i, j in rows:
        if score >= ENOUGH and j not in out and i not in out.values():
            out[j] = i
    return out


def _same_answer(a: dict, b: dict) -> bool:
    a, b = a or {}, b or {}
    if a.get("no") and b.get("no"):
        return a["no"] == b["no"]
    return plain(a.get("text")) == plain(b.get("text"))


def differs(now: dict, new: dict, exact: bool) -> list[str]:
    """뜻이 달라진 칸. exact 면（범위를 정해 읽은 것） 상자도 그대로 견준다."""
    out = [k for k in ("no",) if number(now) != number(new) and number(new)]
    if plain(now.get("text")) != plain(new.get("text")):
        out.append("text")
    if [plain(c) for c in now.get("choices") or []] != [plain(c) for c in new.get("choices") or []]:
        out.append("choices")
    if (new.get("answer") or {}).get("from") and not _same_answer(now.get("answer"), new["answer"]):
        out.append("answer")
    if (now.get("boxes"), now.get("more") or []) != (new.get("boxes"), new.get("more") or []) if exact else overlap(now, new) < .6:
        out.append("boxes")
    return out


# ---------- 확인을 기다리는 결과 ----------

def _path(ws, key: str):
    if not isinstance(key, str) or not _KEY.fullmatch(key):
        raise ValueError(tr("没有这份重新识别的结果"))
    return files.folder(ws) / "reads" / f"{key}.json"


def _page_of(key: str) -> int:
    return int(next(g for g in _KEY.fullmatch(key).groups() if g))


def hold(ws, key: str, kind: str, problems: list[dict], by: dict, hint: str = "") -> None:
    """kind: page（쪽을 다시 찾음） problem（문제 하나를 다시 읽음） add（손으로 잡은 범위를 읽음）."""
    path = _path(ws, key)
    doc = {"schema": 1, "key": key, "kind": kind, "page": _page_of(key), "at": store.now_iso(), "by": by, "hint": hint, "problems": problems}
    with store.dir_lock(files.folder(ws)):
        path.parent.mkdir(exist_ok=True)
        store.write_json_atomic(path, doc)


def _own(p: dict, fix: dict, kind: str) -> set[str]:
    """쪽을 다시 찾을 때 건드리지 않는 칸: 배우는 사람이 손으로 쓴 것."""
    if kind != "page":
        return set()
    return set(CONTENT) if p.get("hand") else {k for k in CONTENT if k in fix}


def _show(p: dict | None) -> dict | None:
    return p and {**{k: p.get(k) for k in ("page", "no", "text", "choices", "answer", "boxes")}, "more": p.get("more") or []}


def _compare(ws, doc: dict) -> list[dict]:
    """결과 한 줄씩: {row, state: same|changed|new|gone, id, fields, now, next}. gone 은 다시 찾았을 때 보이지 않은 옛 문제."""
    page = files.load_page(ws, doc["page"]) or {}
    fixes = files.load_state(ws).get("fixes") or {}
    old = [(files.with_fix(p, fixes.get(p["id"])), p) for p in page.get("problems") or []]
    if doc["kind"] == "problem":
        i = next((i for i, (_, p) in enumerate(old) if p["id"] == doc["key"]), None)
        found = {} if i is None else {0: i}
    else:
        found = pair(old, doc["problems"])
    rows = []
    for j, q in enumerate(doc["problems"]):
        if j not in found:
            rows.append({"row": f"n{j}", "state": "new", "id": "", "fields": [], "now": None, "next": _show(q)})
            continue
        now, raw = old[found[j]]
        own = _own(raw, fixes.get(raw["id"]) or {}, doc["kind"])
        fields = [k for k in differs(now, q, doc["kind"] == "problem") if k not in own]
        rows.append({"row": f"n{j}", "state": "changed" if fields else "same", "id": raw["id"], "fields": fields, "now": _show(now), "next": _show(q)})
    if doc["kind"] == "page":
        for i, (now, raw) in enumerate(old):
            if i not in found.values() and not now.get("hidden") and not raw.get("hand"):
                rows.append({"row": raw["id"], "state": "gone", "id": raw["id"], "fields": [], "now": _show(now), "next": None})
    return rows


def waiting(ws) -> list[dict]:
    """확인을 기다리는 결과들（먼저 온 것부터）."""
    base = files.folder(ws) / "reads"
    docs = [d for p in base.glob("*.json") if _KEY.fullmatch(p.stem) and (d := store.read_json(p))] if base.is_dir() else []
    return [{**{k: d.get(k) for k in ("key", "kind", "page", "at", "by", "hint")}, "rows": _compare(ws, d)} for d in sorted(docs, key=lambda d: d.get("at", ""))]


def leave(ws, key: str) -> None:
    """그대로 두기: 결과를 버린다."""
    path = _path(ws, key)
    with store.dir_lock(files.folder(ws)):
        path.unlink(missing_ok=True)


# ---------- 넣기 ----------

def _used(ws, n: int, problems: list[dict]) -> int:
    """이 쪽에서 쓴 가장 큰 번호. 해설·표시·휴지통에만 남은 번호도 센다: 새 문제가 남의 해설을 이어받지 않게."""
    from .manage import dropped
    state = files.load_state(ws)
    ids = {p["id"] for p in problems} | boards.ids(ws) | dropped(ws)
    for key in ("marks", "seen", "fixes"):
        ids |= set(state.get(key) or {})
    ids |= {w.get("problem") for w in (state.get("whys") or {}).values()}
    head = f"p{n:03d}-"
    return max((int(i[len(head):]) for i in ids if files.is_pid(i) and i.startswith(head)), default=0)


def _ids(ws, n: int, problems: list[dict]):
    k = _used(ws, n, problems)
    while True:
        k += 1
        yield f"p{n:03d}-{k:02d}"


def _place(rows: list[dict], p: dict) -> None:
    """책에서 읽는 자리에 끼운다: 왼쪽 단을 위에서 아래로, 그다음 오른쪽 단."""
    def spot(q):
        b = (q.get("boxes") or [[0, 0, 0, 0]])[0]
        return (b[0] >= .48, b[1])
    i = next((i for i, q in enumerate(rows) if spot(q) > spot(p)), len(rows))
    rows.insert(i, p)


def _renew(old: dict, new: dict, fields: list[str], at: str) -> dict:
    """옛 문제에 새로 읽은 것을 입힌다. id 와, 새로 읽은 곳에 없는 답은 그대로 둔다."""
    out = {**old, **{k: new[k] for k in ("no", "text", "choices", "boxes", "figure", "source") if new.get(k) or k == "choices"}}
    out.pop("more", None)
    if new.get("more"):
        out["more"] = new["more"]
    if "text" in fields:
        out.update(kind=new["kind"], topic=new.get("topic") or old.get("topic", ""))
    answer = new.get("answer") or {}
    if answer.get("from"):
        out["answer"] = answer
    no = (out.get("answer") or {}).get("no", 0)
    if 0 < no <= len(out["choices"]):  # 보기를 새로 읽었으면 답의 글도 그 보기로
        out["answer"] = {**out["answer"], "text": out["choices"][no - 1]}
    if set(fields) & {"text", "choices", "answer"}:
        out["changed"] = at
    out.pop("hand", None)
    return out


def found(ws, n: int, problems: list[dict], by: dict) -> str:
    """쪽 하나를 다 찾았다. 처음이면 바로 넣고（saved）, 이미 찾은 쪽이면 확인을 기다린다（held）."""
    page = files.load_page(ws, n) or {}
    if page.get("at") and page.get("problems"):
        hold(ws, f"page-{n:03d}", "page", problems, by)
        return "held"
    if not page.get("problems"):
        files.save_page(ws, n, problems, by)
        return "saved"
    with store.dir_lock(files.folder(ws)):  # 손으로 넣은 문제만 있던 쪽: 그것은 그대로 두고 나머지를 더한다
        old = (files.load_page(ws, n) or {}).get("problems") or []
        match, ids = pair([(p, p) for p in old], problems), _ids(ws, n, old)
        rows = [old[match[j]] if j in match else {**q, "id": next(ids)} for j, q in enumerate(problems)]
        for i, p in enumerate(old):
            if i not in match.values():
                _place(rows, p)
        files.write_page(ws, n, rows, by, store.now_iso())
    return "saved"


def take(ws, key: str, at: str, picked: list[str]) -> list[str]:
    """고른 줄만 넣는다. gone 을 고르면 그 문제를 숨긴다. → 바뀐 문제의 id 들."""
    path = _path(ws, key)
    if not isinstance(picked, list) or any(not isinstance(r, str) for r in picked):
        raise ValueError(tr("“{field}”必须是数组", field="rows"))
    with store.dir_lock(files.folder(ws)):
        doc = store.read_json(path)
        if not doc or doc.get("at") != at:
            raise ValueError(tr("结果已经更新，请重新确认"))
        page, state, now = files.load_page(ws, doc["page"]) or {}, files.load_state(ws), store.now_iso()
        old = {p["id"]: p for p in page.get("problems") or []}
        rows, ids, touched, order = _compare(ws, doc), _ids(ws, doc["page"], list(old.values())), [], []
        for r in rows:
            q = doc["problems"][int(r["row"][1:])] if r["next"] else None
            pid = r["id"]
            if r["state"] == "same" or r["row"] not in picked:
                order += [pid] if pid and q else []
                continue
            fix = state["fixes"].get(pid) or {}
            if r["state"] == "gone":
                state["fixes"][pid] = {**fix, "hidden": True, "at": now}
            elif r["state"] == "new":
                pid = next(ids)
                old[pid] = {**q, "id": pid}
            else:
                old[pid] = _renew(old[pid], q, r["fields"], now)
                if fix:  # 이 문제를 콕 집어 다시 읽었으면 전에 손으로 고친 그 칸도 새것으로. 쪽을 다시 찾은 것이면 손댄 칸은 fields 에 없다
                    drop = {"ok", *r["fields"], *(["more"] if "boxes" in r["fields"] else [])}
                    state["fixes"][pid] = {**{k: v for k, v in fix.items() if k not in drop}, "at": now}
            touched.append(pid)
            order += [pid] if q else []
        if doc["kind"] == "page":
            out = [old[pid] for pid in order]
            for pid, p in old.items():
                if pid not in order:
                    _place(out, p)
        else:
            out = [old[p["id"]] for p in page.get("problems") or []]
            for pid in order:
                if all(p["id"] != pid for p in out):
                    _place(out, old[pid])
        if touched:
            whole = doc["kind"] == "page"
            files.write_page(ws, doc["page"], out, doc["by"] if whole else page.get("by") or {}, doc["at"] if whole else page.get("at") or "")
            state["rev"] = int(state.get("rev", 0)) + 1
            store.write_json_atomic(files.folder(ws) / "state.json", state)
        path.unlink(missing_ok=True)
    return touched


# ---------- 손으로 잡은 범위 ----------

def regions(ws, raw, pid: str = "") -> dict:
    """화면에서 끌어 잡은 것 [{page, box}…] → {page, boxes, more}. 첫 쪽이 이 문제의 쪽이다."""
    pages = len(((ws.load("paper") or {}).get("meta") or {}).get("pages") or [])
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_REGIONS:
        raise ValueError(tr("一次最多 {n} 个范围", n=MAX_REGIONS))
    by_page: dict[int, list] = {}
    for r in raw:
        n = r.get("page") if isinstance(r, dict) else None
        if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= pages:
            raise ValueError(tr("页码不对：{page}", page=str(n)[:20]))
        (b,) = _boxes([r.get("box")])
        if b[2] - b[0] < .01 or b[3] - b[1] < .005:
            raise ValueError(tr("范围太小"))
        by_page.setdefault(n, []).append(b)
    first = int(files.check_pid(pid).group(1)) if pid else min(by_page)
    if first not in by_page:
        raise ValueError(tr("至少要有一个范围在第 {n} 页", n=first))
    return {"page": first, "boxes": by_page.pop(first), "more": [{"page": n, "boxes": by_page[n]} for n in sorted(by_page)]}


def asks(ws, body: dict) -> dict[str, dict]:
    """읽어 달라는 부탁 → {key: {kind, page, boxes, more, hint}}."""
    hint = " ".join(str(body.get("hint") or "").split())[:300]
    if body.get("regions") is not None:
        pid = str(body.get("problem") or "")
        if pid and not files.problem(ws, pid):
            raise ValueError(tr("没有这道题：{id}", id=pid[:40]))
        spot = regions(ws, body["regions"], pid)
        key = pid or f"new-{spot['page']:03d}-{time.time_ns() // 1_000_000}"
        return {key: {"kind": "problem" if pid else "add", **spot, "hint": hint}}
    out = {}
    for pid in body.get("problems") if isinstance(body.get("problems"), list) else []:
        p = files.problem(ws, pid)
        if not p or not p.get("boxes"):
            raise ValueError(tr("没有这道题：{id}", id=str(pid)[:40]))
        out[pid] = {"kind": "problem", "page": p["page"], "boxes": p["boxes"], "more": p.get("more") or [], "hint": hint}
    return out


def add(ws, body: dict) -> str:
    """AI 없이 손으로 넣는다: 범위와 {no, text, choices, answer}. → 새 id."""
    spot = regions(ws, body.get("regions"))
    raw = body.get("set") if isinstance(body.get("set"), dict) else {}
    got = {k: _fix(k, raw[k]) for k in ("no", "text", "choices", "answer") if k in raw}
    if not (got.get("text") or "").strip():
        raise ValueError(tr("请写下题目内容"))
    answer = got.get("answer") or {"no": 0, "text": ""}
    with store.dir_lock(files.folder(ws)):
        page = files.load_page(ws, spot["page"]) or {}
        rows = page.get("problems") or []
        pid = next(_ids(ws, spot["page"], rows))
        p = {"id": pid, "page": spot["page"], "no": got.get("no", ""), "boxes": spot["boxes"], "text": got["text"].strip(), "choices": got.get("choices", []),
             "answer": {**answer, "box": None, "from": "user" if answer["no"] or answer["text"] else ""}, "kind": "think", "topic": "", "source": "", "figure": False, "hand": True}
        if spot["more"]:
            p["more"] = spot["more"]
        _place(rows, p)
        files.write_page(ws, spot["page"], rows, page.get("by") or {}, page.get("at") or "")
    return pid
