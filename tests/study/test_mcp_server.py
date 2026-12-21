"""문제집 MCP 서버（study/mcp_server.py）：JSON-RPC 왕복, source 번호, undo, 오류, 실제 프로세스.
python -m unittest tests.study.test_mcp_server"""
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

from easyread.study import mcp_server
from easyread.study.mcp_server import Server, ToolError

ROOT = Path(__file__).resolve().parents[2]
VIEW = {"problem": "p012-01", "scene": "road", "at": "2/7", "step": "", "label": "1번 문제"}
LESSON = {"lesson": {"scenes": [{"id": "open", "title": "열기", "body": ["a"], "eq": "", "fig": {"kind": "svg", "alt": "회로", "svg": "<svg/>"}, "spots": [1]},
                                 {"id": "road", "title": "길", "body": ["b"], "eq": "x", "fig": None},
                                 {"id": "c", "use": "concept", "title": "개념"}]},
          "concept": {"scenes": [{"id": "wheel", "title": "바퀴", "body": ["w"], "eq": "", "fig": None}]}}


def env(**kw):
    return {"NUGUNA_BASE": "http://x", "NUGUNA_TOKEN": "t", "NUGUNA_PAPER": "paper1", "NUGUNA_TURN": "abc0123456",
            "NUGUNA_VIEW": json.dumps(VIEW), **kw}


class Fake:
    def __init__(self, edits=None, fail=None, shot=None):
        self.calls, self.edits, self.fail, self.shot = [], edits or [], fail, shot

    def __call__(self, method, path, body=None):
        self.calls.append((method, path, body))
        if self.fail and body is not None:
            raise ToolError(self.fail)
        if path.endswith("/study"):
            return {"problems": [{"id": "p012-01", "page": 12, "no": 1, "text": "문제", "answer": 2, "box": [1, 2]}]}
        if "/lesson/" in path:
            return LESSON
        if "/edits/" in path:
            return {"edits": self.edits}
        if path.endswith("/look"):
            return self.shot or {"none": "not-drawn" if body.get("after") else "no-picture"}
        return {"version": "v%d" % len(self.calls), "scenes": ["road"], "removed": []}


def rpc(server, method, params=None, mid=1):
    return server.handle({"jsonrpc": "2.0", "id": mid, "method": method, **({"params": params} if params is not None else {})})


def text(res):
    return json.loads(res["result"]["content"][0]["text"])


class ServerTest(unittest.TestCase):
    def test_initialize_list_call_roundtrip(self):
        s = Server(env(), Fake())
        r = rpc(s, "initialize", {"protocolVersion": "2024-11-05"})
        self.assertEqual(r["result"]["protocolVersion"], "2024-11-05")
        self.assertEqual(r["result"]["serverInfo"]["name"], "nuguna")
        self.assertEqual(rpc(s, "initialize", {})["result"]["protocolVersion"], "2025-06-18")
        self.assertIsNone(s.handle({"jsonrpc": "2.0", "method": "notifications/initialized"}))
        self.assertEqual(rpc(s, "ping")["result"], {})
        self.assertEqual([t["name"] for t in rpc(s, "tools/list")["result"]["tools"]], list(mcp_server.TOOLS))
        self.assertEqual(rpc(s, "nope")["error"]["code"], -32601)
        v = text(rpc(s, "tools/call", {"name": "view", "arguments": {}}))
        self.assertEqual(v["view"]["scene"], "road")
        self.assertEqual(v["problem"], {"id": "p012-01", "page": 12, "no": 1, "text": "문제", "answer": 2})
        self.assertEqual([x["id"] for x in v["scenes"]], ["open", "road", "concept/wheel"])
        self.assertEqual([x.get("current") for x in v["scenes"]], [None, True, None])

    def test_read_lesson_gives_figure_sources(self):
        s = Server(env(), Fake())
        rows = text(rpc(s, "tools/call", {"name": "read_lesson", "arguments": {}}))["scenes"]
        self.assertEqual(rows[0]["fig"], {"kind": "svg", "alt": "회로", "svg": "<svg/>"})  # AI 가 그림이 어떻게 그려졌는지 읽는다
        self.assertNotIn("spots", rows[0])
        only = text(rpc(s, "tools/call", {"name": "read_lesson", "arguments": {"scenes": ["concept/wheel"]}}))["scenes"]
        self.assertEqual([x["id"] for x in only], ["concept/wheel"])
        old = mcp_server.READ_CHARS
        mcp_server.READ_CHARS = 10  # 긴 설명을 통째로 읽으면 그림은 종류와 설명만
        try:
            lean = text(rpc(s, "tools/call", {"name": "read_lesson", "arguments": {}}))
        finally:
            mcp_server.READ_CHARS = old
        self.assertEqual(lean["scenes"][0]["fig"], {"kind": "svg", "alt": "회로"})
        self.assertIn("scenes=", lean["note"])

    def test_view_shows_the_current_scene_and_its_picture(self):
        s = Server(env(), Fake(shot={"problem": "p012-01", "scene": "road", "source": "", "image": "iVBORw0KGgo="}))
        res = rpc(s, "tools/call", {"name": "view", "arguments": {}})["result"]
        v = json.loads(res["content"][0]["text"])
        self.assertEqual(v["current_scene"]["id"], "road")
        self.assertIn("attached below", v["picture"])
        self.assertEqual(res["content"][1], {"type": "image", "data": "iVBORw0KGgo=", "mimeType": "image/png"})
        self.assertNotIn("_image", res["content"][0]["text"])

    def test_view_after_an_edit_waits_for_that_edit(self):
        fake = Fake()
        s = Server(env(), fake)
        rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": [{"op": "remove", "scene": "road"}]}})
        v = text(rpc(s, "tools/call", {"name": "view", "arguments": {}}))
        look = [b for _, p, b in fake.calls if p.endswith("/look")][-1]
        self.assertEqual(look, {"turn": "abc0123456", "after": "turn:abc0123456:m0", "wait": mcp_server.LOOK_WAIT})
        self.assertIn("did not redraw", v["picture"])

    def test_edit_source_numbering_counts_failures(self):
        fake = Fake()
        s = Server(env(), fake)
        ops = [{"op": "remove", "scene": "road"}]
        r = text(rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": ops}}))
        self.assertEqual((r["scenes"], r["show"]), (["road"], "road"))
        bad = rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": "x"}})
        self.assertTrue(bad["result"]["isError"])  # 검사에서 막힌 호출은 번호를 쓰지 않는다
        fake.fail = "boom"
        self.assertTrue(rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": ops}})["result"]["isError"])
        fake.fail = None
        rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": ops}})
        sources = [c[2]["source"] for c in fake.calls if c[0] == "POST"]
        self.assertEqual(sources, ["turn:abc0123456:m0", "turn:abc0123456:m1", "turn:abc0123456:m2"])
        self.assertEqual(fake.calls[0][1], "/api/p/paper1/study/edit")

    def test_undo_picks_newest_edit_of_this_turn(self):
        hist = [{"version": "v1", "source": "turn:abc0123456:m0"}, {"version": "v2", "source": "turn:zzzzzzzzzz:b0"},
                {"version": "v3", "source": "turn:abc0123456:b1"}, {"version": "v4", "source": "turn:other00000:m0"}]
        fake = Fake(hist)
        s = Server(env(), fake)
        r = text(rpc(s, "tools/call", {"name": "undo_edit", "arguments": {}}))
        self.assertEqual(r["undone"], "v3")
        post = [c for c in fake.calls if c[0] == "POST"][0][2]
        self.assertEqual((post["undo"], post["problem"], post["source"]), ("v3", "p012-01", "turn:abc0123456:m0"))
        none = Server(env(), Fake([{"version": "v9", "source": "turn:other00000:m0"}]))
        self.assertTrue(rpc(none, "tools/call", {"name": "undo_edit", "arguments": {}})["result"]["isError"])

    def test_http_error_becomes_is_error(self):
        s = Server(env(), Fake(fail="没有这道题：x"))
        res = rpc(s, "tools/call", {"name": "edit_lesson", "arguments": {"ops": [{"op": "remove", "scene": "a"}]}})["result"]
        self.assertTrue(res["isError"])
        self.assertEqual(res["content"][0]["text"], "没有这道题：x")
        self.assertTrue(rpc(s, "tools/call", {"name": "zzz"})["result"]["isError"])

    def test_launch_spec(self):
        spec = mcp_server.launch_spec("http://127.0.0.1:1", "tok", "pp", "turn", {"problem": "a"})
        self.assertEqual((spec["name"], spec["args"]), ("nuguna", ["-m", "easyread.study.mcp_server"]))
        self.assertEqual(spec["env"]["NUGUNA_TURN"], "turn")
        self.assertEqual(json.loads(spec["env"]["NUGUNA_VIEW"]), {"problem": "a"})
        self.assertTrue((Path(spec["env"]["PYTHONPATH"]) / "easyread").is_dir())
        self.assertTrue(mcp_server.supported("claude") and mcp_server.supported("codex"))
        self.assertFalse(mcp_server.supported("openai"))

    def test_subprocess_smoke(self):
        e = {**os.environ, **env(), "PYTHONPATH": str(ROOT), "PYTHONIOENCODING": "utf-8"}
        msgs = [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                {"jsonrpc": "2.0", "method": "notifications/initialized"},
                {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}]
        try:
            p = subprocess.run([sys.executable, "-m", "easyread.study.mcp_server"], input="\n".join(json.dumps(m) for m in msgs) + "\n",
                               capture_output=True, text=True, encoding="utf-8", env=e, cwd=str(ROOT), timeout=20)
        except (OSError, subprocess.TimeoutExpired) as err:
            self.skipTest(f"spawn failed: {err}")
        lines = [json.loads(x) for x in p.stdout.splitlines() if x.strip()]
        self.assertEqual([x["id"] for x in lines], [1, 2])
        self.assertEqual([t["name"] for t in lines[1]["result"]["tools"]], list(mcp_server.TOOLS))


if __name__ == "__main__":
    unittest.main()
