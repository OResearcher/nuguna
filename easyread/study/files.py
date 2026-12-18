"""문제집 모드의 저장소: 논문 폴더 안 study/ 의 파일 읽기·쓰기. 화면 기록(ops) 합치기는 ops.py.
계약서 1·3·5절. 모든 쓰기는 study/ 폴더 잠금 안에서 읽고 고쳐 write_json_atomic으로 쓴다."""
from __future__ import annotations

import re
from pathlib import Path

from ..app.i18n import tr
from ..library import store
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


def _check_pid(pid: str) -> re.Match:
    m = _PID.fullmatch(pid) if isinstance(pid, str) else None
    if not m:
        raise ValueError(tr("题目编号不对：{id}", id=str(pid)[:40]))
    return m


# ---------- 문제 ----------

def load_page(ws, n: int) -> dict | None:
    return store.read_json(_page_path(ws, n))


def save_page(ws, n: int, problems: list[dict], by: dict) -> dict:
    data = {"schema": SCHEMA, "page": int(n), "at": store.now_iso(), "by": by, "problems": problems}
    with store.dir_lock(folder(ws)):
        _sub(ws, "pages")
        store.write_json_atomic(_page_path(ws, n), data)
    return data


def _with_fix(p: dict, fix: dict | None, lesson: bool) -> dict:
    out = dict(p, lesson=lesson)
    for key, val in (fix or {}).items():
        if key == "answer":
            out["answer"] = {"no": val["no"], "text": val["text"], "box": None,
                             "from": "user" if val["no"] or val["text"] else ""}
        elif key == "hidden":
            if val:
                out["hidden"] = True
        elif key != "at":
            out[key] = val
    return out


def _lesson_ids(ws) -> set[str]:
    lessons = folder(ws) / "lessons"
    return {p.stem for p in lessons.glob("p*.json")} if lessons.is_dir() else set()


def _all(ws, hidden: bool) -> list[dict]:
    fixes = load_state(ws).get("fixes") or {}
    lessons = _lesson_ids(ws)
    out = []
    for _, path in _page_files(ws):
        for p in sorted((store.read_json(path, {}) or {}).get("problems") or [], key=lambda q: q.get("id", "")):
            q = _with_fix(p, fixes.get(p.get("id")), p.get("id") in lessons)
            if hidden or not q.get("hidden"):
                out.append(q)
    return out


def problems(ws) -> list[dict]:
    """쪽·id 순. fixes가 적용되고 hidden은 빠진다."""
    return _all(ws, hidden=False)


def problem(ws, pid: str) -> dict | None:
    """fixes가 적용된 문제 하나(숨긴 것도 찾는다)."""
    m = _PID.fullmatch(pid) if isinstance(pid, str) else None
    page = load_page(ws, int(m.group(1))) if m else None
    p = next((p for p in (page or {}).get("problems") or [] if p.get("id") == pid), None)
    if not p:
        return None
    return _with_fix(p, (load_state(ws).get("fixes") or {}).get(pid), (_lesson_path(ws, pid)).is_file())


def topics(ws) -> list[str]:
    seen: dict[str, None] = {}
    for p in _all(ws, hidden=True):
        if p.get("topic"):
            seen.setdefault(p["topic"])
    return list(seen)


def set_ai_answer(ws, pid: str, answer: dict) -> None:
    """책에 답이 없던 문제: 그 문제가 든 pages 파일의 answer를 from: "ai"로 바꾼다."""
    m = _check_pid(pid)
    path = _page_path(ws, int(m.group(1)))
    with store.dir_lock(folder(ws)):
        page = store.read_json(path)
        p = next((p for p in (page or {}).get("problems") or [] if p.get("id") == pid), None)
        if not p:
            raise ValueError(tr("没有这道题：{id}", id=pid))
        p["answer"] = {"no": answer.get("no", 0), "text": answer.get("text", ""), "box": answer.get("box"), "from": "ai"}
        store.write_json_atomic(path, page)


# ---------- 문제별 설명, 공통 개념 ----------

def _lesson_path(ws, pid: str) -> Path:
    return folder(ws) / "lessons" / f"{pid}.json"


def load_lesson(ws, pid: str) -> dict | None:
    return store.read_json(_lesson_path(ws, pid)) if isinstance(pid, str) and _PID.fullmatch(pid) else None


def save_lesson(ws, lesson: dict, concept: dict | None) -> None:
    """concept은 새로 만든 것만. 한 잠금 안에서 둘 다 쓴다. 같은 id의 개념이 이미 있으면 덮어쓰지 않는다."""
    _check_pid(lesson.get("id"))
    with store.dir_lock(folder(ws)):
        _sub(ws, "lessons")
        store.write_json_atomic(_lesson_path(ws, lesson["id"]), lesson)
        if concept:
            data = store.read_json(folder(ws) / "concepts.json") or {"schema": SCHEMA, "concepts": {}}
            if concept["id"] not in data["concepts"]:
                data["concepts"][concept["id"]] = concept
                store.write_json_atomic(folder(ws) / "concepts.json", data)


def update_lesson(ws, pid: str, fn) -> dict | None:
    """설명 하나를 잠금 안에서 읽고 fn(lesson) 으로 고쳐 쓴다. fn 이 돌려준 값을 쓰고 돌려준다（None 이면 쓰지 않는다）. 설명이 없으면 None."""
    _check_pid(pid)
    with store.dir_lock(folder(ws)):
        lesson = store.read_json(_lesson_path(ws, pid))
        if not lesson:
            return None
        out = fn(lesson)
        if out is not None:
            store.write_json_atomic(_lesson_path(ws, pid), out)
        return out


def update_concept(ws, cid: str, fn) -> dict | None:
    """공통 개념 하나를 잠금 안에서 고쳐 쓴다. 규칙은 update_lesson 과 같다."""
    with store.dir_lock(folder(ws)):
        data = store.read_json(folder(ws) / "concepts.json") or {"schema": SCHEMA, "concepts": {}}
        concept = data["concepts"].get(cid)
        if not concept:
            return None
        out = fn(concept)
        if out is not None:
            data["concepts"][cid] = out
            store.write_json_atomic(folder(ws) / "concepts.json", data)
        return out


def media_dir(ws) -> Path:
    """만든 동영상·다이어그램을 두는 곳（visuals 엔진）."""
    return _sub(ws, "media")


def concepts(ws) -> dict[str, dict]:
    return (store.read_json(folder(ws) / "concepts.json") or {}).get("concepts") or {}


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

def overview(ws, jobs: list[dict]) -> dict:
    """계약서 4절 GET study의 응답. token은 server가 넣는다."""
    from ..translate import langs
    meta = (ws.load("paper") or {}).get("meta") or {}
    title = ((ws.load("item") or {}).get("meta_override") or {}).get("title") or meta.get("title_zh") or meta.get("title_en") or ws.id
    scanned = {}
    for n, path in _page_files(ws):
        page = store.read_json(path, {}) or {}
        scanned[str(n)] = {"count": len(page.get("problems") or []), "at": page.get("at", ""), "by": page.get("by") or {}}
    return {"id": ws.id, "title": title, "pages": meta.get("pages") or [], "problems": problems(ws), "scanned": scanned,
            "concepts": [{"id": c.get("id", k), "name": c.get("name", ""), "one": c.get("one", "")} for k, c in concepts(ws).items()],
            "state": load_state(ws), "answers": answers(ws), "jobs": jobs, "target": langs.of_paper(meta)}
