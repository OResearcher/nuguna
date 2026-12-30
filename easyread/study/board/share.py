"""Which experiments of a saved lesson may be copied into other problems of the same book.

Only the reader page changes this (POST study/share). No AI tool does.
A permission names one exact content id, so a changed experiment starts without one. The file lives in the lesson's
own folder: deleting the lesson takes it along, and a lesson made again starts without it.
"""
from __future__ import annotations

import re

from ...app.i18n import tr
from ...library import store as disk
from .. import files
from . import store
from .results import Results

FILE = "shared.json"
SCHEMA = 1
MAX_KEPT = 64      # permissions kept for one lesson, the ones of its earlier versions included
MAX_LESSONS = 40   # lessons read for one search, the latest permission first
_ID = re.compile(r"[0-9a-f]{64}")


def _experiments(ws, pid: str) -> dict[str, dict]:
    """Checked again on every read: a damaged or changed experiment has no valid id and is left out."""
    return {k: v for k, v in Results(store.load(ws, pid) or {}).items.items() if v["kind"] == "artifact"}


def _allowed(ws, pid: str) -> list[str]:
    try:
        kept = disk.read_json(store.folder(ws, pid) / FILE)
    except ValueError:  # A damaged file permits nothing.
        return []
    if not isinstance(kept, dict) or type(kept.get("schema")) is not int or kept["schema"] != SCHEMA:
        return []
    ids = kept.get("results")
    if not isinstance(ids, list) or len(ids) > MAX_KEPT or not all(isinstance(x, str) and _ID.fullmatch(x) for x in ids):
        return []
    return ids


def shared(ws, pid: str) -> list[str]:
    """The shared experiments of the current saved lesson."""
    allowed = _allowed(ws, pid) if files.is_pid(pid) else []
    have = _experiments(ws, pid) if allowed else {}
    return [x for x in allowed if x in have]


def change(ws, pid: str, result, on) -> list[str]:
    """The learner's own choice. Withdrawing always works; sharing needs the experiment in the saved lesson."""
    files.check_pid(pid)
    if not isinstance(result, str) or not _ID.fullmatch(result) or type(on) is not bool:
        raise ValueError(tr("保存的讲解里没有这个实验"))
    with disk.dir_lock(files.folder(ws)):
        if on and result not in _experiments(ws, pid):
            raise ValueError(tr("保存的讲解里没有这个实验"))
        before = _allowed(ws, pid)
        after = [x for x in before if x != result] + ([result] if on else [])
        if after != before:
            disk.write_json_atomic(store.folder(ws, pid) / FILE, {"schema": SCHEMA, "results": after[-MAX_KEPT:]})
    return shared(ws, pid)


def others(ws, pid: str, only: str | None = None) -> tuple[dict[str, dict], bool]:
    """Experiments shared by the other problems of this book, by content id, and whether some lessons were not read."""
    found = []
    for path in store.root(ws).glob("p*/" + FILE):
        if files.is_pid(path.parent.name) and path.parent.name != pid:
            try:
                found.append((path.stat().st_mtime, path.parent.name))
            except OSError:  # Deleted just now.
                continue
    found.sort(reverse=True)
    out: dict[str, dict] = {}
    for _, other in found[:MAX_LESSONS]:
        allowed = _allowed(ws, other)
        if only is not None and only not in allowed:
            continue
        try:
            have = _experiments(ws, other) if allowed else {}
        except ValueError:  # Another problem's damaged lesson must not stop this one.
            continue
        if only is not None and only in have:
            return {only: have[only]}, False
        if only is None:
            out.update({x: have[x] for x in allowed if x in have})
    return out, len(found) > MAX_LESSONS
