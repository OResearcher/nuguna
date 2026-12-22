"""해설 관리: 만든 해설의 목록과 크기, 하나·여럿·모두 지우기, 지운 해설 되살리기, 옛 방식 해설 치우기.

지운 해설은 study/trash/<묶음>/<문제 id>/ 로 옮겨 두고 30일 뒤에 치운다. 문제, 맞고 틀린 표시, 바로잡은 답, 채팅, 형광펜은 건드리지 않는다.
옛 방식（v1.7 까지）의 해설 파일은 이제 읽지 않는다. 사용자가 단추를 눌러야 지운다.
"""
from __future__ import annotations

import datetime as dt
import re
import shutil
from pathlib import Path

from ..app.i18n import tr
from ..library import reader_files, store
from . import files
from .board import store as boards

OLD = ("lessons", "concepts.json", "media", "edits", "old")  # 옛 방식의 해설이 쓰던 것
TRASH_DAYS, TRASH_MAX = 30, 40
ACTIVE = ("queued", "running")
_BATCH = re.compile(r"\d{8}T\d{6}\d{3}")


def _size(path: Path) -> int:
    found = [path] if path.is_file() else path.rglob("*") if path.is_dir() else []
    total = 0
    for p in found:
        try:
            total += p.stat().st_size if p.is_file() else 0
        except OSError:
            pass
    return total


def _first(text) -> str:
    line = next((x.strip() for x in str(text or "").splitlines() if x.strip()), "")
    return line if len(line) <= 80 else line[:79] + "…"


def _old(ws) -> list[Path]:
    root = files.folder(ws)
    return [p for p in (root / name for name in OLD) if p.exists() and (p.is_file() or any(p.iterdir()))]


def _batches(ws) -> list[Path]:
    base = files.folder(ws) / "trash"
    return sorted(p for p in base.iterdir() if p.is_dir() and _BATCH.fullmatch(p.name)) if base.is_dir() else []


def dropped(ws) -> set[str]:
    """지워서 휴지통에 있는 해설의 문제 id."""
    return {p.name for b in _batches(ws) for p in b.iterdir() if files.is_pid(p.name)}


def inventory(ws, jobs: list[dict]) -> dict:
    """해설 관리 화면의 자료."""
    making = {j["key"]: j["state"] for j in jobs if j["kind"] == "lesson" and j["state"] in ACTIVE}
    rows = []
    for pid in sorted(boards.ids(ws)):
        board, m = boards.load(ws, pid) or {}, files.check_pid(pid)
        prob = files.problem(ws, pid) or {}
        rows.append({"problem": pid, "page": int(m.group(1)), "no": prob.get("no") or str(int(m.group(2))), "text": _first(prob.get("text")),
                     "title": board.get("title", ""), "steps": len(board.get("steps") or []), "at": board.get("at", ""), "model": (board.get("by") or {}).get("model", ""),
                     "versions": len(boards.history(ws, pid)), "bytes": _size(boards.folder(ws, pid)), "making": making.get(pid, "")})
    trash = [{"id": b.name, "problems": sorted(p.name for p in b.iterdir() if files.is_pid(p.name)), "at": _when(b.name)} for b in _batches(ws)]
    old = _old(ws)
    lessons = files.folder(ws) / "lessons"
    return {"lessons": rows, "making": sorted(making), "trash": trash, "trash_bytes": _size(files.folder(ws) / "trash"),
            "old": {"count": len(list(lessons.glob("p*.json"))) if lessons.is_dir() else 0, "bytes": sum(_size(p) for p in old), "any": bool(old)},
            "folder": str(files.folder(ws))}


def _when(batch: str) -> str:
    try:
        return dt.datetime.strptime(batch[:15], "%Y%m%dT%H%M%S").astimezone().isoformat(timespec="seconds")
    except ValueError:
        return ""


def drop(app, ws, problems, stop: bool = False) -> dict:
    """해설을 지운다（휴지통으로 옮긴다）. problems 는 문제 id 목록이거나 "all". stop 이면 만드는 중인 것도 멈추고 지운다."""
    have = boards.ids(ws)
    making = {j["key"] for j in app.study.list(ws.id) if j["kind"] == "lesson" and j["state"] in ACTIVE}
    want = sorted(have | (making if stop else set())) if problems == "all" else [str(p) for p in problems]
    for pid in want:
        files.check_pid(pid)
    if stop:
        app.study.cancel(ws.id, keys=[p for p in want if p in making])
    skipped = [] if stop else [p for p in want if p in making]
    moved, batch = [], ""
    with store.dir_lock(files.folder(ws)):
        for pid in want:
            src = boards.folder(ws, pid)
            if pid in skipped or not src.is_dir():
                continue
            if not batch:
                batch = _new_batch(ws)
            src.rename(files.folder(ws) / "trash" / batch / pid)
            moved.append(pid)
        _sweep(ws)
    return {"dropped": moved, "skipped": skipped, "batch": batch}


def _new_batch(ws) -> str:
    base = files.folder(ws) / "trash"
    now = dt.datetime.now()
    while True:
        name = now.strftime("%Y%m%dT%H%M%S") + f"{now.microsecond // 1000:03d}"
        try:
            (base / name).mkdir(parents=True)
            return name
        except FileExistsError:
            now += dt.timedelta(milliseconds=1)


def _sweep(ws) -> None:
    """오래된 휴지통을 치운다."""
    rows = _batches(ws)
    limit = (dt.datetime.now() - dt.timedelta(days=TRASH_DAYS)).strftime("%Y%m%dT%H%M%S")
    for path in rows[:-TRASH_MAX] + [p for p in rows[-TRASH_MAX:] if p.name[:15] < limit]:
        shutil.rmtree(path, ignore_errors=True)


def restore(ws, batch: str) -> dict:
    """지운 해설 묶음을 되돌린다. 그사이 새로 만든 해설이 있으면 새것을 두고 그 문제는 건너뛴다."""
    if not _BATCH.fullmatch(str(batch or "")):
        raise ValueError(tr("没有这一批删除记录"))
    base = files.folder(ws) / "trash" / batch
    back, kept = [], []
    with store.dir_lock(files.folder(ws)):
        if not base.is_dir():
            raise ValueError(tr("没有这一批删除记录"))
        for path in sorted(base.iterdir()):
            if not files.is_pid(path.name):
                continue
            to = boards.folder(ws, path.name)
            if to.exists():
                kept.append(path.name)
                continue
            to.parent.mkdir(parents=True, exist_ok=True)
            path.rename(to)
            back.append(path.name)
        if not any(base.iterdir()):
            base.rmdir()
    return {"restored": back, "kept": kept}


def clean(ws, what: str) -> dict:
    """아주 지운다. what: "old"（옛 방식의 해설）, "trash"（지운 해설）."""
    with store.dir_lock(files.folder(ws)):
        if what == "old":
            targets = _old(ws)
            work = files.folder(ws) / "work"
            targets += [p for p in work.glob("lesson-*")] if work.is_dir() else []
        elif what == "trash":
            targets = _batches(ws)
        else:
            raise ValueError(tr("不认识的操作：{op}", op=str(what)[:40]))
        freed = sum(_size(p) for p in targets)
        for path in targets:
            shutil.rmtree(path, ignore_errors=True) if path.is_dir() else path.unlink(missing_ok=True)
    return {"freed": freed}


def everywhere(app) -> dict:
    """모든 책의 해설 수（서재 전체에서 지우기 전에 보여 준다）."""
    books = []
    for ws in app.lib.all():
        if not (ws.root / files.STUDY).is_dir():
            continue
        n, old = len(boards.ids(ws)), sum(_size(p) for p in _old(ws))
        if n or old:
            meta = (ws.load("paper") or {}).get("meta") or {}
            books.append({"id": ws.id, "title": meta.get("title_zh") or meta.get("title_en") or ws.id, "lessons": n, "old_bytes": old})
    return {"books": books}


def reveal(ws) -> dict:
    """이 책의 study 폴더를 탐색기에서 연다."""
    folder = files.folder(ws)
    reader_files.reveal(folder)
    return {"folder": str(folder)}
