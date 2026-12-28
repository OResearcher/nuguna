"""Serve a throwaway workbook and exercise the real MCP HTTP transport."""
import json
import os
import sys
import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from easyread.app import config
from easyread.server import server
from easyread.study import mcp_server
from easyread.study.board import store
from easyread.study.board.session import Session
from tests.study import sample


class TestHandler(server.Handler):
    protocol_version = "HTTP/1.0"

    def do_GET(self):
        if self.path.startswith("/api/engines"):
            return self._json(200, {})
        super().do_GET()


sample.make(Path(os.environ["EASYREAD_LIBRARY"]))
server.Handler.app = app = server.App(config.load())
with ThreadingHTTPServer(("127.0.0.1", 0), TestHandler) as httpd:
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{httpd.server_port}"
    print(base, flush=True)
    assert sys.stdin.readline().strip() == "ready"
    for _ in range(300):
        if app.board_room.open():
            break
        time.sleep(.1)
    with Session(app.board_room, app.lib.ws(sample.PID), "p012-02", "make", {}) as session:
        client = mcp_server.Server(mcp_server.launch_spec(base, app.token, sample.PID, session.id)["env"])

        def call(action, **data):
            reply = client.call("program", {"action": action, **data})
            assert not reply.get("isError"), reply
            return reply["content"][0]["text"]

        assert json.loads(call("list"))["mode"] == "workspace"
        source = "print(inputData['L'] / inputData['R'])"
        assert call("run", language="python", source=source, input={"L": 200, "R": 50}) == "4.0"
        examples = [{"input": {"L": 200, "R": 50}, "expected": 4}, {"input": {"L": 0, "R": 20}, "expected": 0}]
        wrong = source.replace("/", "*")
        report = json.loads(call("verify", language="python", source=wrong, cases=examples))
        assert report["failedCase"] == 1 and report["passed"] == 0
        assert client.call("program", dict(action="save", language="python", source=wrong,
                                           name="Wrong", requireVerified=True))["isError"]
        report = json.loads(call("verify", language="python", source=source, cases=examples))
        assert report == dict(passed=2, total=2, failedCase=None, reason="")
        saved = json.loads(call("save", language="python", source=source, name="RL", requireVerified=True))
        assert saved["checks"] == 2 and saved["revision"] == 1
        page = json.loads(call("list", query="rl", limit=1))
        assert page["total"] == 1 and page["tools"][0]["id"] == saved["id"]
        revised = "print(round(inputData['L'] / inputData['R'], 2))"
        assert json.loads(call("verify", language="python", source=revised,
                               cases=[{"input": {"L": 1, "R": 3}, "expected": 0.33}]))["passed"] == 1
        child = json.loads(call("save", language="python", source=revised, name="Rounded",
                                baseId=saved["id"], requireVerified=True))
        assert child["revision"] == 2 and child["baseId"] == saved["id"]
        assert json.loads(call("verify", toolId=child["id"], cases=examples))["passed"] == 2
        assert not session.results.items
        print("PASS mismatch, correction, checked save and revision reuse", flush=True)
        assert call("run", toolId=saved["id"], input={"L": 200, "R": 100}) == "2.0"
        js = "console.log(inputData * 2)"
        assert json.loads(call("verify", language="javascript", source=js,
                               cases=[{"input": 21, "expected": 42}]))["passed"] == 1
        assert call("run", language="javascript", source=js, input=21) == "42"
        table = json.loads(call("run", language="python", output="table",
                                source='import json; print(json.dumps(dict(title="Data", columns=["Label"], rows=[["<b>raw</b>"]])))'))
        series = json.loads(call("run", language="javascript", output="series",
                                 source='console.log(JSON.stringify({title:"Distance",columns:["s","m"],rows:[[0,0],[1,3],[2,6]]}))'))
        board = f"title Test\n=== data Results\n{table['cell']}\n{series['cell']}\n"
        with Session(app.board_room, session.ws, session.pid, "chat", {}) as edit:
            # A reference cannot import data from another session.
            bad = edit.call("edit", {"source": board})
            assert bad["error"] and "Unknown calculation result" in bad["text"], bad
        written = session.call("edit", {"source": board})
        assert not session.problems and not written["error"], written
        draft = store.load_draft(session.ws, session.pid)
        assert len(draft["results"]) == 2
        shots = session.call("look", {"shots": [{"step": "data"}, {"step": "data", "phone": True, "dark": True}]})
        assert not shots["error"] and len(shots["images"]) >= 2, shots["text"]
        store.save(session.ws, session.pid, session.source, session.title, session.steps, {}, "make",
                   **session.results.attached(session.steps))
        store.drop_draft(session.ws, session.pid)
        assert store.load(session.ws, session.pid)["results"] == draft["results"]
        with Session(app.board_room, session.ws, session.pid, "chat", {}) as edit:
            changed = edit.call("edit", {"source": board.replace(table["cell"], "text Revised")})
            assert not changed["error"], changed
            assert len(store.load(session.ws, session.pid)["results"]) == 1
            assert store.back(session.ws, session.pid)["results"] == draft["results"]
        print("PASS MCP, Python, saved tool, JavaScript", flush=True)
        print("REPLAY", flush=True)
        assert sys.stdin.readline().strip() == "done"
    httpd.shutdown()
