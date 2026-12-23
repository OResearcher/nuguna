"""문제집 모드의 저장소: 논문 폴더 안 study/ 의 파일 읽기·쓰기. 화면 기록(ops) 합치기는 ops.py.
해설（보드）의 저장은 board/store.py. 모든 쓰기는 study/ 폴더 잠금 안에서 읽고 고쳐 write_json_atomic으로 쓴다."""
from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

from ..app.i18n import tr
from ..library import store
from ..translate import langs
from .ops import SCHEMA, apply_ops, empty_state  # noqa: F401  (files.apply_ops / files.empty_state로도 쓴다)

STUDY = "study"
_PID = re.compile(r"p(\d{3,6})-(\d{2,4})")
_PAGE = re.compile(r"page-(\d{3,6})\.json")


def folder(ws) -> Path:
    path = ws.root / STUDY
    path.mkdir(exist_ok=True)
    return path


def _sub(ws, name: str) -> Path:
    path = folder(ws) / name
    path.mkdir(exist_ok=True)
    return path


def _page_path(ws, n: int) -> Path:
    return folder(ws) / "pages" / f"page-{int(n):03d}.json"


def _page_files(ws) -> list[tuple[int, Path]]:
    pages = folder(ws) / "pages"
    found = [(int(m.group(1)), p) for p in pages.glob("page-*.json") if (m := _PAGE.fullmatch(p.name))] if pages.is_dir() else []
    return sorted(found)


def is_pid(pid) -> bool:
    return isinstance(pid, str) and _PID.fullmatch(pid) is not None


def check_pid(pid: str) -> re.Match:
    m = _PID.fullmatch(pid) if isinstance(pid, str) else None
    if not m:
        raise ValueError(tr("题目编号不对：{id}", id=str(pid)[:40]))
    return m


# ---------- 문제 ----------

def load_page(ws, n: int) -> dict | None:
    return store.read_json(_page_path(ws, n))


def scanned(ws, n: int) -> bool:
    """이 쪽 전체를 찾은 적이 있나. 손으로 넣은 문제만 있는 쪽은 at 이 비어 있다."""
    return bool((load_page(ws, n) or {}).get("at"))


def write_page(ws, n: int, problems: list[dict], by: dict, at: str) -> dict:
    """잠금은 부른 쪽이 쥔다. problems 의 차례가 곧 책에서 읽는 차례다（id 의 번호가 아니다）."""
    data = {"schema": SCHEMA, "page": int(n), "at": at, "by": by, "problems": problems}
    _sub(ws, "pages")
    store.write_json_atomic(_page_path(ws, n), data)
    return data


def save_page(ws, n: int, problems: list[dict], by: dict) -> dict:
    with store.dir_lock(folder(ws)):
        return write_page(ws, n, problems, by, store.now_iso())


def with_fix(p: dict, fix: dict | None, lesson: bool = False) -> dict:
    out = dict(p, lesson=lesson)
    for key, val in (fix or {}).items():
        if key == "answer":
            out["answer"] = {"no": val["no"], "text": val["text"], "box": None,
                             "from": "user" if val["no"] or val["text"] else ""}
        elif key == "hidden":
            if val:
                out["hidden"] = True
        elif key == "changed":
            out["changed"] = max(val, p.get("changed") or "")
        elif key != "at":
            out[key] = val
    no = (out.get("answer") or {}).get("no", 0)
    if "choices" in (fix or {}) and 0 < no <= len(out["choices"]):  # 보기를 고쳤으면 답의 글도 그 보기로
        out["answer"] = {**out["answer"], "text": out["choices"][no - 1]}
    return out


def _lesson_ids(ws) -> set[str]:
    from .board import store as boards
    return boards.ids(ws)


def _older(ws, pid: str, changed: str) -> bool:
    """해설이 문제를 고치기 전에 만든 것인가."""
    from .board import store as boards
    try:
        return datetime.fromisoformat((boards.load(ws, pid) or {}).get("at") or "") < datetime.fromisoformat(changed)
    except (ValueError, TypeError):
        return False


def _all(ws, hidden: bool | None) -> list[dict]:
    """쪽 순, 쪽 안에서는 책에서 읽는 순（seq）. hidden: False 는 보이는 것, True 는 숨긴 것, None 은 모두."""
    fixes = load_state(ws).get("fixes") or {}
    lessons = _lesson_ids(ws)
    out = []
    for _, path in _page_files(ws):
        for seq, p in enumerate((store.read_json(path, {}) or {}).get("problems") or [], 1):
            q = with_fix(p, fixes.get(p.get("id")), p.get("id") in lessons)
            if hidden is not None and hidden != bool(q.get("hidden")):
                continue
            q["seq"] = seq
            if q["lesson"] and q.get("changed") and _older(ws, q["id"], q["changed"]):
                q["stale"] = True  # 해설을 만든 뒤에 문제가 바뀌었다
            out.append(q)
    return out


def problems(ws) -> list[dict]:
    """쪽·책 순. fixes가 적용되고 hidden은 빠진다."""
    return _all(ws, hidden=False)


def problem(ws, pid: str) -> dict | None:
    """fixes가 적용된 문제 하나(숨긴 것도 찾는다)."""
    m = _PID.fullmatch(pid) if isinstance(pid, str) else None
    page = load_page(ws, int(m.group(1))) if m else None
    p = next((p for p in (page or {}).get("problems") or [] if p.get("id") == pid), None)
    if not p:
        return None
    return with_fix(p, (load_state(ws).get("fixes") or {}).get(pid), pid in _lesson_ids(ws))


def topics(ws) -> list[str]:
    seen: dict[str, None] = {}
    for p in _all(ws, hidden=None):
        if p.get("topic"):
            seen.setdefault(p["topic"])
    return list(seen)


def set_ai_answer(ws, pid: str, answer: dict) -> None:
    """책에 답이 없던 문제: 그 문제가 든 pages 파일의 answer를 from: "ai"로 바꾼다."""
    m = check_pid(pid)
    path = _page_path(ws, int(m.group(1)))
    with store.dir_lock(folder(ws)):
        page = store.read_json(path)
        p = next((p for p in (page or {}).get("problems") or [] if p.get("id") == pid), None)
        if not p:
            raise ValueError(tr("没有这道题：{id}", id=pid))
        p["answer"] = {"no": answer.get("no", 0), "text": answer.get("text", ""), "box": answer.get("box"), "from": "ai"}
        store.write_json_atomic(path, page)


# ---------- state, "왜?" 답 ----------

def load_state(ws) -> dict:
    state = store.read_json(folder(ws) / "state.json") or {}
    return {**empty_state(), **state}


def post_state(ws, ops: list[dict], client: str = "") -> dict:
    """잠금 안에서 읽고, ops를 합치고, 적용된 것이 있으면 저장한다."""
    with store.dir_lock(folder(ws)):
        state = load_state(ws)
        if apply_ops(state, ops):
            store.write_json_atomic(folder(ws) / "state.json", state)
    return {"rev": state["rev"], "state": state}


def answers(ws) -> dict[str, dict]:
    return (store.read_json(folder(ws) / "answers.json") or {}).get("answers") or {}


# ---------- GET study ----------

def target(ws) -> str:
    """해설과 답을 쓰는 언어."""
    return langs.reply_lang((ws.load("paper") or {}).get("meta"))


def target_name(ws) -> str:
    """target 과 같은 언어를 제 이름（한국어）으로."""
    return langs.reply_name((ws.load("paper") or {}).get("meta"))


def overview(ws, jobs: list[dict]) -> dict:
    """GET study의 응답. token은 server가 넣는다."""
    meta = (ws.load("paper") or {}).get("meta") or {}
    title = ((ws.load("item") or {}).get("meta_override") or {}).get("title") or meta.get("title_zh") or meta.get("title_en") or ws.id
    from . import reread
    done = {}
    for n, path in _page_files(ws):
        page = store.read_json(path, {}) or {}
        if not page.get("at"):  # 손으로 넣은 문제만 있는 쪽
            continue
        done[str(n)] = {"count": len(page.get("problems") or []), "at": page.get("at", ""), "by": page.get("by") or {}}
    return {"id": ws.id, "title": title, "pages": meta.get("pages") or [], "problems": problems(ws), "scanned": done,
            "hidden": _all(ws, hidden=True), "reads": reread.waiting(ws),
            "state": load_state(ws), "answers": answers(ws), "jobs": jobs, "target": langs.of_paper(meta)}
