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
        saved = json.loads(call("save", language="python", source=source, name="RL"))
        assert call("run", toolId=saved["id"], input={"L": 200, "R": 100}) == "2.0"
        assert call("run", language="javascript", source="console.log(inputData * 2)", input=21) == "42"
        print("PASS MCP, Python, saved tool, JavaScript", flush=True)
    httpd.shutdown()
