"""Bounded calculation snapshots. All strings are data, never executable markup."""
from __future__ import annotations

import hashlib
import json
import math
import re

KINDS = ("table", "series")      # Kinds a program asks for with "output".
STORED = (*KINDS, "picture")     # A picture comes along with a tool's own value.
PICTURE = ("title", "width", "height", "svg")
MAX_SVG = 48 * 1024
MAX_STDOUT = 64 * 1024  # Same UTF-8 limit as both desktop adapters.
MAX_BYTES = 256 * 1024  # Normalized JSON may expand exponent notation.
MAX_SESSION_BYTES = 1024 * 1024
MAX_ITEMS = 32
MAX_ROWS = 500
MAX_COLUMNS = 8


def _label(value, field, limit=80):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or not value.isprintable():
        raise ValueError(f"{field} must be plain text (1–{limit} characters)")
    return value.strip()


def _number(value):
    # JS numbers must preserve integer values across the reader boundary.
    return (type(value) is int and abs(value) <= 2**53 - 1 or
            type(value) is float and math.isfinite(value) and abs(value) <= 2**53 - 1)


def _encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")


def _decode(kind, text):
    if kind not in KINDS or len(text.encode("utf-8")) > MAX_STDOUT:
        raise ValueError("Expected a table or series of at most 64 KiB")
    try:
        obj = json.loads(text)
    except (json.JSONDecodeError, RecursionError):
        raise ValueError("Print one JSON object with title, columns and rows only") from None
    return _validate(kind, obj)


def _validate(kind, obj):
    if not isinstance(obj, dict) or obj.keys() != {"title", "columns", "rows"}:
        raise ValueError("Expected exactly title, columns and rows")
    title = _label(obj["title"], "title")
    columns, rows = obj["columns"], obj["rows"]
    if not isinstance(columns, list) or not 1 <= len(columns) <= MAX_COLUMNS:
        raise ValueError("Expected 1–8 column labels")
    columns = [_label(name, "column") for name in columns]
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_ROWS:
        raise ValueError("Expected 1–500 rows")
    if kind == "series" and (len(columns) != 2 or len(rows) < 2):
        raise ValueError("A series needs two columns and at least two rows")
    for i, row in enumerate(rows, 1):
        if not isinstance(row, list) or len(row) != len(columns):
            raise ValueError(f"Row {i} must have {len(columns)} cells")
        for v in row:
            if kind == "table" and isinstance(v, str) and len(v) <= 256 and v.isprintable():
                continue
            if not _number(v):
                raise ValueError(f"Row {i} needs finite numbers within the JS safe range or short table text")
        if kind == "series" and i > 1 and row[0] <= rows[i - 2][0]:
            raise ValueError(f"Row {i} must have an increasing x coordinate")
    return {"kind": kind, "title": title, "columns": columns, "rows": rows}


def _picture(obj):
    """The shape only. Tags and colours belong to the one drawing engine (js/study/board-picture.js),
    which the desktop runs before a result gets here and the page runs again when it draws."""
    if not isinstance(obj, dict) or obj.keys() != set(PICTURE):
        raise ValueError("A picture needs exactly title, width, height and svg")
    width, height, svg = obj["width"], obj["height"], obj["svg"]
    if type(width) is not int or type(height) is not int or not 100 <= width <= 1600 or not 60 <= height <= 1400:
        raise ValueError("The picture size is out of range")
    if not isinstance(svg, str) or not svg.strip() or len(svg.encode("utf-8", "replace")) > MAX_SVG or "{{" in svg or "<!" in svg or "<?" in svg:
        raise ValueError("The picture svg cannot be used")
    return {"kind": "picture", "title": _label(obj["title"], "title"), "width": width, "height": height, "svg": svg}


def _check(kind, obj):
    return _picture(obj) if kind == "picture" else _validate(kind, obj)


class Results:
    def __init__(self, board):
        self.items, self.size = {}, 0
        saved = board.get("results")
        if isinstance(saved, dict):
            for key, item in saved.items():
                if not isinstance(item, dict) or item.get("id") != key or item.get("kind") not in STORED:
                    continue
                try:
                    data = _check(item["kind"], {k: item.get(k) for k in (PICTURE if item["kind"] == "picture" else ("title", "columns", "rows"))})
                    self._put(data, expected=key)
                except ValueError:
                    # A damaged result is reported at its cell, without blocking unrelated edits.
                    continue

    def _put(self, data, expected=None):
        raw = _encoded(data)
        key = hashlib.sha256(raw).hexdigest()
        if expected is not None and key != expected:
            raise ValueError("Calculation result changed")
        if key not in self.items:
            if len(raw) > MAX_BYTES or self.size + len(raw) > MAX_SESSION_BYTES or len(self.items) >= MAX_ITEMS:
                raise ValueError("Calculation result budget exceeded. Reduce rows or columns.")
            self.items[key] = {"id": key, **data}
            self.size += len(raw)
        return key

    def add(self, kind, text):
        data = _decode(kind, text)
        key = self._put(data)
        return json.dumps(_summary(self.items[key]), ensure_ascii=False)

    def drawn(self, text):
        """A tool's answer with a picture: keep the picture, give the AI its cell and the other values. Else None."""
        if '"picture"' not in text:
            return None
        try:
            value = json.loads(text)
        except (ValueError, RecursionError):
            return None
        picture = value.pop("picture", None) if isinstance(value, dict) else None
        if not isinstance(picture, dict) or "svg" not in picture:
            return None
        key = self._put(_picture(picture))
        rest = json.dumps(value, ensure_ascii=False)
        return json.dumps({**_summary(self.items[key]), "value": value if len(rest) <= 12_000 else rest[:12_000] + "…"}, ensure_ascii=False)

    def attached(self, steps):
        # The board parser knows which lines are cells and which are code examples.
        ids = dict.fromkeys(key for step in steps for key in step.get("resultIds", []))
        if any(key not in self.items for key in ids):
            raise ValueError("Unknown calculation result")
        return {"results": {key: self.items[key] for key in ids}} if ids else {}


def _summary(item):
    if item["kind"] == "picture":
        words = [w.strip() for w in re.findall(r">([^<>]+)<", item["svg"])]
        return {"cell": "result " + item["id"], "kind": "picture", "title": item["title"], "width": item["width"],
                "height": item["height"], "labels": [w[:60] for w in words if w][:40]}
    rows = item["rows"]
    return {"cell": "result " + item["id"], "kind": item["kind"], "title": item["title"],
            "columns": item["columns"], "rowCount": len(rows), "first": rows[0], "last": rows[-1]}


def step_data(board, step):
    """Only send data the learner is viewing. Keep the prompt bounded for large tables."""
    ids = step.get("resultIds")
    if not ids:
        return []
    items = Results(board).items
    budget, out = 8000, []
    for key in ids:
        if not isinstance(key, str) or key not in items:
            continue
        item = items[key]
        entry = item if item["kind"] != "picture" and len(_encoded(item)) <= budget else _summary(item)
        size = len(_encoded(entry))
        if size > budget:
            break
        budget -= size
        out.append(entry)
    return out


def _tool_unused(board):
    """The learner asked for a saved tool by ID, and none of its runs gave a result."""
    log = board.get("log")
    if not isinstance(log, list):
        return False
    asked = set(re.findall(r"\b[0-9a-f]{64}\b", str(board.get("request") or "")))
    ran = {row.get("toolId") for row in log if isinstance(row, dict) and row.get("do") == "program"
           and row.get("action") in ("run", "verify") and "took" in row and not row.get("found")}
    return bool(asked - ran)


def playback(board):
    """Keep private logs and invalid saved data out of the reader."""
    if not board:
        return board
    view = {k: v for k, v in board.items() if k not in ("results", "log")}
    if "results" in board:
        view["results"] = Results(board).items
    if _tool_unused(board):
        view["toolUnused"] = True
    return view
