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
from easyread.engines import engines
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


def draft_model(cfg, prompt, cwd, cancel):
    # Only the model is substituted. The HTTP transport, draft checks, IPC
    # and offline JavaScript runtime are the same ones used by the app.
    assert cfg["engine"] == "draft-test" and "triple" in prompt
    if prompt.startswith("NUGUNA_TOOL_PLAN"):
        data = json.loads(prompt.splitlines()[-1])
        assert len(data["tools"]) == 1 and data["tools"][0]["name"] == "Triple"
        tool = data["tools"][0]
        assert set(tool) <= {"key", "name", "checks", "revision", "language", "inputs", "outputs"}
        assert tool["inputs"] == tool["outputs"] == [{"key": "", "type": "number"}]
        if "previous" in data:
            assert "cases" not in data["previous"] and data["previous"]["step"] == 1
            return json.dumps({"name": "Triple + 1", "steps": [
                {"key": 1}, {"language": "javascript", "request": "increment after triple"}]})
        return json.dumps({"name": "Triple", "steps": [{"key": 1}], "cases": [{"input": 2, "expected": 7}]})
    if "increment after triple" in prompt:
        return json.dumps({"name": "Increment", "source": "console.log(inputData.amount + 1)",
                           "cases": [{"input": {"amount": 6}, "expected": 7}]})
    if "cancel-this" in prompt:
        cancel.wait(10)
        raise engines.Cancelled()
    if "failedCase" in prompt:
        return json.dumps({"source": "console.log(inputData * 3)", "cases": []})
    return json.dumps({"name": "Triple", "source": "console.log(inputData * 2)",
                       "cases": [{"input": 4, "expected": 12}],
                       "inputSchema": {"kind": "scalar", "fields": [{"key": "", "type": "number", "label": "N"}]}})


unexpected_jobs = []


def offline_submit(ws, kind, keys, *args, ahead=False, **kwargs):
    # Opening a saved lesson prefetches the next one through chat.agent,
    # independently of engines.run. Never launch an installed CLI from this fixture.
    if kind != "lesson" or not ahead:
        unexpected_jobs.append((kind, keys))
    return []


app.study.submit = offline_submit
app.study.drafts.engine = lambda: ({"engine": "draft-test"}, {"model": "Draft test"})
engines.run = draft_model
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
        assert report["failedCase"] == 1 and report["passed"] == 0 and report["repairsLeft"] == 2
        assert client.call("program", dict(action="save", language="python", source=wrong,
                                           name="Wrong", requireVerified=True))["isError"]
        assert client.call("program", dict(action="verify", language="python", source=wrong,
                                           cases=[{"input": {"L": 1, "R": 2}, "expected": 2}]))["isError"]
        report = json.loads(call("repair", language="python", source=source))
        assert report == dict(passed=2, total=2, failedCase=None, reason="")
        saved = json.loads(call("save", language="python", source=source, name="RL", requireVerified=True))
        assert saved["checks"] == 2 and saved["revision"] == 1
        page = json.loads(call("list", query="rl", limit=1))
        assert page["total"] == 1 and page["tools"][0]["id"] == saved["id"]
        revised = "print(round(inputData['L'] / inputData['R'], 2))"
        rounding = json.loads(call("verify", toolId=saved["id"],
                                   cases=[{"input": {"L": 1, "R": 3}, "expected": 0.33}]))
        assert rounding["language"] == "python" and rounding["nextAction"] == "repair"
        assert json.loads(call("repair", language="python", source=revised))["passed"] == 1
        child = json.loads(call("save", language="python", source=revised, name="Rounded", requireVerified=True))
        assert child["revision"] == 2 and child["baseId"] == saved["id"]
        matches = json.loads(call("suggest", task="Rounded"))
        inputs = matches["tools"][0].pop("inputs")
        assert [(f["key"], f["type"]) for f in inputs] == [("L", "number"), ("R", "number")], inputs
        assert matches["tools"] == [child] and matches["mode"] == "workspace"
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
        # A tool that draws: the examples hold only numbers, the run gives the AI a cell and the values.
        circuit = (Path(__file__).parents[1] / "fixtures/circuit_tool.py").read_text(encoding="utf-8")
        divider = {"circuit": "V1 a 0 12; R1 a b 2k; R2 b 0 4k", "frequency": 0}
        values = {"V(a)": 12, "V(b)": 8, "I(V1)": 0.002, "I(R1)": 0.002, "I(R2)": 0.002}
        assert json.loads(call("verify", language="python", source=circuit,
                               cases=[{"input": divider, "expected": values}]))["passed"] == 1
        loop = json.loads(call("run", language="python", source=circuit, input=divider))
        assert loop["value"] == values and loop["kind"] == "picture" and "R1 2 kΩ" in loop["labels"], loop
        broken = json.loads(call("run", language="javascript", source='console.log(JSON.stringify({n: 1, picture: '
                                 '{title: "Bad", width: 300, height: 200, svg: "<g>\\n<image/></g>"}}))'))
        assert broken["n"] == 1 and "line 2: <image>" in broken["picture"]["problem"], broken
        print("PASS tool picture: numbers compared, picture stored, fault explained", flush=True)
        chart = ('=== graph View\np = 1 in [0, 3] step 0.1\n\ntext Before\n---\nplot\n'
                 '  point (p, 1)\n  view x [0, 2] y [0, 2]\n')
        board = f"title Test\n=== data Results\n{table['cell']}\n{series['cell']}\n=== loop Circuit\n{loop['cell']}\n" + chart
        with Session(app.board_room, session.ws, session.pid, "chat", {}) as edit:
            # A reference cannot import data from another session.
            bad = edit.call("edit", {"source": board})
            assert bad["error"] and "Unknown calculation result" in bad["text"], bad
        written = session.call("edit", {"source": board})
        assert not session.problems and not written["error"], written
        draft = store.load_draft(session.ws, session.pid)
        assert len(draft["results"]) == 3
        shots = session.call("look", {"shots": [{"step": "data"}, {"step": "graph", "values": {"p": 2.3}},
                                               {"step": "data", "phone": True, "dark": True},
                                               {"step": "graph", "parts": 1, "values": {"p": 2.3}}]})
        assert not shots["error"] and len(shots["images"]) >= 4, shots["text"]
        rows = [line.split(":")[0] for line in shots["text"].splitlines() if ": height " in line]
        assert rows == ["data", "graph", "data", "graph"], shots["text"]
        assert shots["text"].count("check the plot at these values") == 1, shots["text"]
        assert any(item["kind"] == "visual" for item in session.trace.rows()[-1]["found"])
        drawn = session.call("look", {"shots": [{"step": "loop"}, {"step": "loop", "phone": True, "dark": True}]})
        assert not drawn["error"] and len(drawn["images"]) == 2, drawn["text"]
        assert not any(word in drawn["text"] for word in ("overlaps", "cut off")), drawn["text"]
        print("PASS ordered previews and exact slider feedback", flush=True)
        store.save(session.ws, session.pid, session.source, session.title, session.steps, {}, "make",
                   **session.results.attached(session.steps))
        store.drop_draft(session.ws, session.pid)
        assert store.load(session.ws, session.pid)["results"] == draft["results"]
        with Session(app.board_room, session.ws, session.pid, "chat", {}) as edit:
            changed = edit.call("edit", {"source": board.replace(table["cell"], "text Revised")})
            assert not changed["error"], changed
            assert len(store.load(session.ws, session.pid)["results"]) == 2
            assert store.back(session.ws, session.pid)["results"] == draft["results"]
        print("PASS MCP, Python, saved tool, JavaScript", flush=True)
        print("REPLAY", flush=True)
        assert sys.stdin.readline().strip() == "done"
        assert not unexpected_jobs, unexpected_jobs
    httpd.shutdown()
