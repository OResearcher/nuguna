"""Shared contract v1 for the interactive experiments of a lesson (docs/study-workspace-design.md).

Shapes and limits only. Nothing here runs code: Electron does, in its own isolated window.
Saved results and the working copy (workspace.py) go through the same checks.
"""
from __future__ import annotations

import base64
import re

VERSION = 1
FIELDS = ("version", "title", "description", "files", "libraries", "image")
MAIN = "main.js"
MAX_FILES = 12
MAX_FILE_BYTES = 65_536   # UTF-8 bytes of all contents together
MAX_ACTIONS = 6
MAX_VALUE = 128           # characters an input action may type
MAX_IMAGE = 131_072       # Base64 characters
MAX_TEXT = 2_000          # characters of diagnostics from one preview
MAX_TITLE = 80
MAX_DESCRIPTION = 240

# Bundled with the desktop app. Nothing is ever downloaded for an experiment.
PACKAGES = {
    "three": {"version": "0.188.0", "global": "THREE",
              "use": 'Pass libraries: ["three"] to preview, then use the global THREE in main.js. '
                     "Scripts are classic scripts, so do not import it. Only what THREE itself holds is available, without add-ons."},
}

_NAME = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,47}[.](?:html|css|js)")
_ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,47}")
_BASE64 = re.compile(r"[A-Za-z0-9+/]+={0,2}")
_JPEG = b"\xff\xd8\xff"


class Error(ValueError):
    """A request or an answer that breaks the contract. The model reads the text."""


def _size(text: str, what: str) -> int:
    try:
        return len(text.encode("utf-8"))
    except UnicodeEncodeError:
        raise Error(f"{what} holds characters that are not valid text") from None


def name(value) -> str:
    if not isinstance(value, str) or not _NAME.fullmatch(value):
        shown = f" {value[:60]!r}" if isinstance(value, str) else ""
        raise Error(f"file name{shown} is not allowed; use a plain name such as main.js, style.css or index.html "
                    "(a letter, then up to 47 letters, digits, _ or -)")
    return value


def files(value, *, runnable: bool = False) -> dict[str, str]:
    """A checked copy in name order, so equal files always give the same result id."""
    if not isinstance(value, dict):
        raise Error("files must map file names to text")
    if len(value) > MAX_FILES:
        raise Error(f"too many files; at most {MAX_FILES}")
    total = 0
    for key, text in value.items():
        name(key)
        if not isinstance(text, str):
            raise Error(f"{key} must be text")
        if "\0" in text:
            raise Error(f"{key} must not contain NUL")
        total += _size(text, key)
    if total > MAX_FILE_BYTES:
        raise Error(f"the files are too large: {total} bytes, at most {MAX_FILE_BYTES} together")
    if runnable and MAIN not in value:
        raise Error(f"{MAIN} is missing; it is the script that starts the experiment")
    return dict(sorted(value.items()))


def libraries(value) -> list[str]:
    if not isinstance(value, list) or any(not isinstance(x, str) or x not in PACKAGES for x in value):
        raise Error("libraries must be a list of built-in packages: " + ", ".join(PACKAGES))
    if len(set(value)) != len(value):
        raise Error("libraries must not repeat a package")
    return sorted(value)


def actions(value) -> list[dict]:
    if not isinstance(value, list) or len(value) > MAX_ACTIONS:
        raise Error(f"actions must be a list of at most {MAX_ACTIONS} steps")
    out = []
    for i, step in enumerate(value, 1):
        kind = step.get("type") if isinstance(step, dict) else None
        fields = {"click": {"type", "id"}, "input": {"type", "id", "value"}}.get(kind) if isinstance(kind, str) else None
        if fields is None or set(step) != fields:
            raise Error(f'action {i} must be {{"type":"click","id":…}} or {{"type":"input","id":…,"value":…}}')
        if not isinstance(step["id"], str) or not _ID.fullmatch(step["id"]):
            raise Error(f"action {i} needs the id of an element (a letter, then up to 47 letters, digits, _ or -)")
        if kind == "input":
            if not isinstance(step["value"], str) or len(step["value"]) > MAX_VALUE:
                raise Error(f"action {i} needs a text value of at most {MAX_VALUE} characters")
            _size(step["value"], f"action {i}")
        out.append(dict(step))
    return out


def image(value) -> str:
    """One bare Base64 JPEG. The page puts it into a data URL, so nothing else may pass."""
    if not isinstance(value, str) or not 0 < len(value) <= MAX_IMAGE or len(value) % 4 or not _BASE64.fullmatch(value):
        raise Error("the picture is not a Base64 JPEG within the limit")
    if not base64.b64decode(value).startswith(_JPEG):
        raise Error("the picture is not a JPEG")
    return value


def answer(res) -> tuple[str, str]:
    """The desktop's answer to a preview as (image, text). Not ok gives an empty image."""
    if not isinstance(res, dict) or not isinstance(res.get("ok"), bool) or not isinstance(res.get("text"), str):
        raise Error("the preview returned a bad experiment result")
    text = res["text"][:MAX_TEXT].encode("utf-8", "replace").decode("utf-8")
    return (image(res.get("image")) if res["ok"] else ""), text
