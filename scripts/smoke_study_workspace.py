"""Run the lesson workflow with real desktop tools and a scripted model.

From the repository root run python scripts/smoke_study_workspace.py after
installing the desktop dependencies. No user library, model or API key required.
"""
from __future__ import annotations

import base64
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
PID = "p012-02"
BY = {"model": "workspace smoke test", "engine": "claude", "effort": ""}


def exercise(app, ws, captures):
    from easyread.study.board import agent, results, session, store

    example = json.loads((ROOT / "tests/fixtures/study/rotating-field.json").read_text(encoding="utf-8"))

    example["files"]["index.html"] = example["files"]["index.html"].replace(
        '<p class="note">', r'<p class="note"><span data-tex="n_s=\frac{120f}{P}">rpm formula</span> ')
    # Also runs in the fresh window used for recording.
    example["files"]["main.js"] += """
if (!document.querySelector('[data-tex] .katex-html .mfrac')) throw new Error('Missing typeset fraction');
"""

    def scripted_model(ecfg, text, cwd, stop, meter, kit, limit):
        def call(name, **args):
            res = kit["call"](name, args)
            if res["error"]:
                raise RuntimeError(f"{name}: {res['text'][:500]}")
            return res

        assert "workspace" in [tool["name"] for tool in kit["defs"]]
        call("workspace", action="write", files=example["files"])
        for actions, rpm in (([], 1800), (example["actions"], 1000)):
            preview = call("workspace", action="preview", libraries=example["libraries"], actions=actions)
            assert base64.b64decode(preview["images"][0], validate=True).startswith(b"\xff\xd8")
            assert f"{rpm} rpm" in preview["text"], preview["text"][:500]
            print(f"Preview verified at {rpm} rpm", flush=True)
        summary = call("workspace", action="publish", title=example["title"], description=example["description"])
        assert "Kept as a skill file" in summary["text"], summary["text"][:300]
        cell = re.search(r"result [0-9a-f]{64}", summary["text"])
        assert cell, summary["text"][:300]
        source = f"title 회전자계\n=== field 회전 속도\ntext\n  주파수가 60 Hz일 때 4극 자기장은 분당 1800번 돌아요.\n{cell[0]}\n"
        edited = call("edit", source=source)
        assert "without problems" in edited["text"], edited["text"][:300]
        viewed = call("look", shots=[{"step": "field"}, {"step": "field", "dark": True, "phone": True}])
        assert len(viewed["images"]) == 2, viewed["text"]
        if captures:
            for name, data in zip(("wide", "phone-dark"), viewed["images"]):
                (captures / f"{name}.jpg").write_bytes(base64.b64decode(data))
        call("finish")
        yield "Complete"

    with patch("easyread.chat.chat.agent", scripted_model):
        agent.make(app, ws, PID, {"engine": "claude", "claude": {}}, BY, threading.Event())
    board = results.playback(store.load(ws, PID))
    key, = board["results"]
    item = board["results"][key]
    assert item["files"] == example["files"] and item["libraries"] == ["three"]
    assert "log" not in board
    with session.Session(app.board_room, ws, PID, "chat", BY, threading.Event()) as again:
        loaded = again.call("workspace", {"action": "load", "resultId": key})
        assert not loaded["error"], loaded["text"]
    verify_reuse(app, ws, item)
    return item


def verify_reuse(app, ws, item):
    """A reader may share one saved experiment. A model in another problem can only copy it."""
    from easyread.study.board import session, store

    api = f"{app.base}/api/p/{ws.id}/study"
    ref = "shared:" + item["id"]

    def allow(on):
        data = json.dumps({"problem": PID, "result": item["id"], "on": on}).encode()
        headers = {"Content-Type": "application/json", "X-Token": app.token, "Origin": app.base}
        with urlopen(Request(api + "/share", data, headers), timeout=10) as response:
            assert json.load(response)["shared"] == ([item["id"]] if on else [])

    with session.Session(app.board_room, ws, "p012-01", "chat", BY, threading.Event()) as other:
        def call(action, **args):
            out = other.call("workspace", {"action": action, **args})
            assert not out["error"], out["text"]
            return json.loads(out["text"])

        def refs():
            found = call("search")
            assert found["experiments"] == "on", found
            return {x["ref"] for x in found["items"]}

        hit, = call("skills", query="3D")["skills"]
        assert hit["kind"] == "3d" and "steps" not in hit
        card = call("skill", id=hit["id"])["skill"]
        assert card["steps"] and "files" not in card
        assert ref not in refs()
        allow(True)
        assert ref in refs()
        assert call("fork", ref=ref)["libraries"] == ["three"]
        allow(False)
        assert ref not in refs()
        assert other.call("workspace", {"action": "fork", "ref": ref})["error"]
        assert other.workspace.files == item["files"]
        call("write", files={"main.js": "document.body.textContent = 'changed'"})
        assert store.load(ws, PID)["results"][item["id"]]["files"] == item["files"]
        assert other.call("workspace", {"action": "publish", "title": "Copy", "description": "Copy"})["error"]
    print("PASS reader permission, search, independent copy, withdrawal and preview guard", flush=True)


def run(tmp: Path):
    os.environ.update(EASYREAD_HOME=str(tmp), EASYREAD_LIBRARY=str(tmp / "library"), EASYREAD_LANG="ko",
                      NUGUNA_ROOM_KEY=secrets.token_hex(16), NUGUNA_STUDY_PROGRAMS="1")
    from easyread.app import config
    from easyread.library.store import Workspace
    from easyread.server import server
    from tests.study import sample

    ws = Workspace(sample.make(tmp / "library"))
    app = server.App(config.load())
    # Opening the lesson normally queues the next problem. This scripted check must never start a real model.
    app.study.submit = lambda *args, **kwargs: []

    class Handler(server.Handler):
        def handle(self):
            try:
                super().handle()
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                pass  # The preview queue aborts its long poll on desktop shutdown.

        def _get(self):
            if self.path.startswith("/api/board-room/next?"):
                self.path = "/api/board-room/next?wait=1"
            if self.path == "/web/tabs.html":
                # Real preload/IPC origin, no unrelated library or update requests.
                return self._send(200, b'<!doctype html><script>window.easyreadTabs = {}</script>'
                                       b'<iframe src="/board-room" width="420" height="720"></iframe>', "text/html")
            return super()._get()

    Handler.app = app
    class Server(ThreadingHTTPServer):
        # Wait for the reader's thumbnail requests to finish before removing its library on Windows.
        daemon_threads = False

    # The reader may render the current page, but do not pre-render the entire PDF in a background thread.
    with patch("easyread.pdf.pdfwork.warm_variants"), Server(("127.0.0.1", 0), Handler) as httpd:
        app.base = f"http://127.0.0.1:{httpd.server_port}"
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        exe = subprocess.check_output(["node", "-p", "require('electron')"], cwd=ROOT, text=True).splitlines()[-1]
        env = {**os.environ, "NUGUNA_ROOM_KEY": app.room_key, "SMOKE_BASE": app.base, "SMOKE_BOOK": ws.id}
        env.pop("ELECTRON_RUN_AS_NODE", None)
        with subprocess.Popen([exe, str(Path(__file__).with_suffix(".cjs"))], cwd=ROOT, env=env) as child:
            try:
                for _ in range(250):
                    if app.board_room.open():
                        break
                    try:
                        child.wait(timeout=0.1)
                    except subprocess.TimeoutExpired:
                        continue
                    raise RuntimeError(f"Desktop exited during startup ({child.returncode})")
                else:
                    raise TimeoutError("Desktop did not connect to the preview queue")
                captures = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
                if captures:
                    captures.mkdir(parents=True, exist_ok=True)
                item = exercise(app, ws, captures)
                saved = tmp / "result.tmp"
                saved.write_text(json.dumps(item), encoding="utf-8")
                saved.rename(tmp / "result.json")
                if child.wait(timeout=80) != 0:
                    raise RuntimeError("Desktop playback failed")
                assert (tmp / "lesson.webm").stat().st_size > 1000
                print("PASS saved lesson, consent, withdrawal, learning switch and WebM export through the reader", flush=True)
            finally:
                if child.poll() is None:
                    child.terminate()
                httpd.shutdown()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="nuguna-smoke-") as folder:
        run(Path(folder))
    print("PASS: preview, interaction, publishing, light and dark layout, reload and desktop playback")
