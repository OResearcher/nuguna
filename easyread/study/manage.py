"""해설 관리: 만든 해설의 목록·크기·저장 위치, 캐시 비우기, 해설 지우기. 담당: W4.

study_api 의 GET study/manage, POST study/purge·drop·reveal 이 여기를 부른다.
지우기는 모두 study/ 폴더 안에서만, 폴더 잠금 아래에서 한다. pages/·state.json 은 여기서 지우지 않는다.
"""
from __future__ import annotations

import datetime as dt
import shutil
from pathlib import Path

from ..app.i18n import tr
from ..library import reader_files, store
from . import edits, files

PARTS = ("lessons", "concepts", "media", "work", "edits", "pages")
ACTIVE = ("queued", "running")


def _walk(path: Path) -> list[Path]:
    """파일 하나면 [path], 폴더면 그 밑의 모든 파일. 없으면 빈 목록."""
    if path.is_file():
        return [path]
    return [p for p in path.rglob("*") if p.is_file()] if path.is_dir() else []


def _size(path: Path) -> int:
    try:
        return path.stat().st_size
    except OSError:
        return 0


def _sum(paths: list[Path]) -> dict:
    return {"bytes": sum(_size(p) for p in paths), "files": len(paths)}


def _text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def _inside(root: Path, path: Path) -> Path:
    """path 가 root 밖이면 거부한다（심볼릭 링크·.. 까지 풀어서 본다）."""
    real = path.resolve()
    if real == root.resolve() or not real.is_relative_to(root.resolve()):
        raise ValueError(tr("题目编号不对：{id}", id=path.name[:40]))
    return real


def _mine(job: dict, pid: str) -> bool:
    """이 해설의 작업인가: 해설 만들기（key=pid）나 그 장면 그림（key=pid/장면）."""
    key = str(job.get("key") or "")
    return job.get("state") in ACTIVE and (key == pid or key.startswith(pid + "/"))


def _iso(path: Path) -> str:
    try:
        return dt.datetime.fromtimestamp(path.stat().st_mtime).astimezone().isoformat(timespec="milliseconds")
    except OSError:
        return ""


def _first(text) -> str:
    line = next((x.strip() for x in str(text or "").splitlines() if x.strip()), "")
    return line if len(line) <= 80 else line[:79] + "…"


def _model(lesson: dict) -> str:
    by = lesson.get("by") or {}
    if not isinstance(by, dict) or not by.get("model"):
        return ""
    return str(by["model"]) + (" · " + str(by["effort"]) if by.get("effort") else "")


def _saved_media_refs(root: Path) -> str:
    return "".join(_text(p) for folder in ("old", "edits") for p in _walk(root / folder))


def inventory(ws, jobs: list[dict]) -> dict:
    """해설 관리 화면의 자료."""
    root = files.folder(ws)
    lesson_files = sorted(_walk(root / "lessons"))
    concept_file = root / "concepts.json"
    media = _walk(root / "media")
    texts = {p: _text(p) for p in lesson_files}
    concept_text = _text(concept_file) + _saved_media_refs(root)
    concept_docs = files.concepts(ws)
    owned = {m for m in media if m.name in concept_text}  # 어떤 해설·개념이 쓰는 그림·영상
    rows = []
    for path in lesson_files:
        pid = path.stem
        lesson = store.read_json(path) or {}
        mine = [m for m in media if m.name in texts[path]]
        owned.update(mine)
        pb = files._PID.fullmatch(pid)
        if not pb:
            continue
        prob = files.problem(ws, pid) or {}
        cid = str(lesson.get("concept") or "")
        rows.append({
            "problem": pid, "page": int(pb.group(1)), "no": prob.get("no") or str(int(pb.group(2))),
            "text": _first(prob.get("text")), "scenes": len(lesson.get("scenes") or []),
            "concept": cid, "concept_name": str((concept_docs.get(cid) or {}).get("name") or ""),
            "made": str(lesson.get("at") or "") or _iso(path), "model": _model(lesson),
            "bytes": _size(path) + sum(_size(m) for m in mine),
            "edits": [{"version": h["version"], "source": h["source"], "at": h["at"]} for h in reversed(edits.history(ws, pid))],
            "busy": any(_mine(j, pid) for j in jobs or ()),
        })
    rows.sort(key=lambda r: (r["page"], int(r["problem"].rpartition("-")[2])))
    orphans = [m for m in media if m not in owned]
    parts = {
        "lessons": _sum(lesson_files), "concepts": _sum([concept_file] if concept_file.is_file() else []),
        "media": _sum(media), "work": _sum(_walk(root / "work")), "edits": _sum(_walk(root / "edits") + _walk(root / "old")),
        "pages": _sum(_walk(root / "pages")),
    }
    return {"folder": str(root), "total": sum(_size(p) for p in _walk(root)), "parts": parts, "orphans": _sum(orphans),
            "lessons": rows, "busy": any(j.get("state") in ACTIVE for j in jobs or ())}


def _remove(root: Path, targets: list[Path]) -> tuple[int, int]:
    """targets 의 파일（폴더면 통째로）를 지운다. 지운 (바이트, 파일 수)."""
    freed = count = 0
    for target in targets:
        real = _inside(root, target)
        found = [(p, _size(p)) for p in _walk(real)]
        if real.is_dir():
            shutil.rmtree(real, ignore_errors=True)
        else:
            real.unlink(missing_ok=True)
        gone = [n for p, n in found if not p.exists()]
        freed += sum(gone)
        count += len(gone)
    return freed, count


def purge(ws, what: str, problem: str = "", jobs: list[dict] = ()) -> dict:
    """캐시 비우기. what: work | orphans | history. jobs 는 이 논문의 작업 목록."""
    root = files.folder(ws)
    if what not in ("work", "orphans", "history"):
        raise ValueError(tr("题目编号不对：{id}", id=str(what)[:40]))
    if what == "orphans" and any(j.get("kind") == "render" and j.get("state") in ACTIVE for j in jobs or ()):
        raise ValueError(tr("正在生成图，稍后再清理"))
    if what == "history" and problem:
        files._check_pid(problem)
    with store.dir_lock(root):
        if what == "work":
            targets = list((root / "work").iterdir()) if (root / "work").is_dir() else []
        elif what == "history":
            bases = [root / "edits", root / "old"]  # 고친 기록, 다시 만들기 전의 해설
            targets = [b / problem for b in bases if (b / problem).exists()] if problem else [p for b in bases if b.is_dir() for p in b.iterdir()]
        else:  # 아무 해설·개념도 이름을 대지 않은 그림·영상
            text = "".join(_text(p) for p in _walk(root / "lessons")) + _text(root / "concepts.json") + _saved_media_refs(root)
            targets = [m for m in _walk(root / "media") if m.name not in text]
        freed, count = _remove(root, targets)
    return {"freed": freed, "files": count, "inventory": inventory(ws, list(jobs or ()))}


def drop(app, ws, problems: list[str]) -> dict:
    """해설 지우기（문제는 남는다）. 개념·그림은 두고, 안 쓰게 된 그림은 purge 가 치운다."""
    pids = [str(p) for p in dict.fromkeys(problems or ())]
    for pid in pids:
        files._check_pid(pid)
    jobs = app.study.list(ws.id)
    for pid in pids:
        if any(_mine(j, pid) for j in jobs):
            raise ValueError(tr("正在生成，稍后再删"))
    root = files.folder(ws)
    done = []
    with store.dir_lock(root):
        for pid in pids:
            _remove(root, [root / "lessons" / f"{pid}.json", root / "edits" / pid, root / "old" / pid, root / "work" / f"lesson-{pid}"])
            done.append(pid)
    return {"dropped": done, "inventory": inventory(ws, app.study.list(ws.id))}


def reveal(ws) -> dict:
    """study 폴더를 파일 탐색기로 연다."""
    path = files.folder(ws)
    reader_files.reveal(path)
    return {"ok": True, "path": str(path)}
