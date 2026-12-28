"""보드의 저장소: study/boards/<문제 id>/board.json 이 지금 판, v/0001.json… 이 이전 판이다."""
from __future__ import annotations

import re
import shutil
from pathlib import Path

from ...library import store
from .. import files

SCHEMA = 3
KEEP = 20  # 이전 판은 이만큼만 둔다
_VERSION = re.compile(r"(\d{4,})\.json")


def root(ws) -> Path:
    return files.folder(ws) / "boards"


def folder(ws, pid: str) -> Path:
    files.check_pid(pid)
    return root(ws) / pid


def ids(ws) -> set[str]:
    base = root(ws)
    return {p.parent.name for p in base.glob("p*/board.json")} if base.is_dir() else set()


def load(ws, pid: str) -> dict | None:
    if not files.is_pid(pid):
        return None
    board = store.read_json(folder(ws, pid) / "board.json")
    return board if isinstance(board, dict) and board.get("source") else None


def _versions(base: Path) -> list[tuple[int, Path]]:
    old = base / "v"
    return sorted((int(m.group(1)), p) for p in old.glob("*.json") if (m := _VERSION.fullmatch(p.name))) if old.is_dir() else []


def history(ws, pid: str) -> list[dict]:
    """이전 판들, 새것부터."""
    out = []
    for n, path in reversed(_versions(folder(ws, pid))):
        b = store.read_json(path) or {}
        out.append({"version": n, "at": b.get("at", ""), "title": b.get("title", ""), "from": b.get("from", ""), **made_by(b)})
    return out


def made_by(board: dict) -> dict:
    """누가 얼마나 걸려 만들었나. effort 를 적지 않던 때의 판은 ""."""
    by = board.get("by") or {}
    return {"model": by.get("model", ""), "effort": by.get("effort", ""), "seconds": board.get("seconds") or 0}


def records(ws, pid: str) -> list[dict]:
    """지금 판과 이전 판을 만든 기록, 새것부터. 원고는 빼고 준다."""
    boards = [load(ws, pid), *(store.read_json(p) for _, p in reversed(_versions(folder(ws, pid))))]
    return [{"version": b.get("version") or 0, "at": b.get("at", ""), "title": b.get("title", ""), "from": b.get("from", ""), **made_by(b),
             "steps": b.get("steps") or [], "request": b.get("request", ""), "usage": b.get("usage") or {}, "log": b.get("log")} for b in boards if isinstance(b, dict)]


def _steps(steps):
    return [{"id": s["id"], "title": s["title"], **({"resultIds": s["resultIds"]} if s.get("resultIds") else {})}
            for s in steps]


def save(ws, pid: str, source: str, title: str, steps: list[dict], by: dict, origin: str, **more) -> dict:
    """새 판을 쓴다. 지금 판은 이전 판으로 남긴다. origin 은 "make"（새로 만듦）, "chat"（채팅에서 고침）, "back"（되돌림）."""
    base = folder(ws, pid)
    with store.dir_lock(files.folder(ws)):
        now = store.read_json(base / "board.json") or {}
        old = _versions(base)
        n = max([int(now.get("version") or 0), *(k for k, _ in old)]) + 1
        base.mkdir(parents=True, exist_ok=True)
        if now.get("source"):
            (base / "v").mkdir(exist_ok=True)
            store.write_json_atomic(base / "v" / f"{int(now.get('version') or 0):04d}.json", now)
            for _, path in _versions(base)[:-KEEP]:
                path.unlink(missing_ok=True)
        board = {"schema": SCHEMA, "id": pid, "version": n, "at": store.now_iso(), "by": by, "from": origin, "title": title,
                 "steps": _steps(steps), "source": source, **more}
        store.write_json_atomic(base / "board.json", board)
    return board


def back(ws, pid: str, version: int = 0) -> dict | None:
    """이전 판（안 주면 바로 앞 판）으로 되돌린다. 지금 판도 이전 판으로 남으므로 다시 되돌릴 수 있다."""
    rows = _versions(folder(ws, pid))
    found = next((p for n, p in rows if n == version), None) if version else (rows[-1][1] if rows else None)
    board = store.read_json(found) if found else None
    if not board:
        return None
    more = {k: board[k] for k in ("usage", "seconds", "log", "request", "results") if k in board}
    return save(ws, pid, board["source"], board.get("title", ""), board.get("steps") or [], board.get("by") or {}, "back", **more)


# ---------- 만드는 중인 원고: 화면이 만드는 동안 보여 준다 ----------
def _draft(ws, pid: str) -> Path:
    files.check_pid(pid)
    return files.folder(ws) / "work" / f"board-{pid}" / "draft.json"


def save_draft(ws, pid: str, source: str, title: str, steps: list[dict], *, results=None) -> None:
    path = _draft(ws, pid)
    path.parent.mkdir(parents=True, exist_ok=True)
    draft = {"source": source, "title": title, "steps": _steps(steps), "at": store.now_iso()}
    if results:
        draft["results"] = results
    store.write_json_atomic(path, draft)


def load_draft(ws, pid: str) -> dict | None:
    return store.read_json(_draft(ws, pid)) if files.is_pid(pid) else None


def drop_draft(ws, pid: str) -> None:
    shutil.rmtree(_draft(ws, pid).parent, ignore_errors=True)
