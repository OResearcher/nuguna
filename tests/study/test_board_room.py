"""그려 보는 방의 일 줄, 계산기, MCP 서버, 채팅 스트림."""
import io
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from easyread.engines import chat_tools
from easyread.study import mcp_server
from easyread.study.board import calc, prompt, session
from easyread.study.board.room import Room, RoomError


class RoomTest(unittest.TestCase):
    def test_closed_until_the_app_asks(self):
        room = Room()
        self.assertFalse(room.open())
        with self.assertRaises(RoomError):
            room.run({"kind": "check"})
        self.assertIsNone(room.next(0))
        self.assertTrue(room.open())

    def answer(self, room, result, error=""):
        def app():
            work = room.next(5)
            room.done(work["id"], result, error)
        t = threading.Thread(target=app)
        t.start()
        self.addCleanup(t.join, 5)

    def test_work_goes_out_and_its_result_comes_back(self):
        room = Room()
        room.next(0)
        self.answer(room, {"title": "x"})
        self.assertEqual(room.run({"kind": "check"}, limit=5), {"title": "x"})
        self.answer(room, None, "no such step")
        with self.assertRaisesRegex(RoomError, "no such step"):
            room.run({"kind": "look"}, limit=5)
        self.assertFalse(room.done("gone", {}))

    def test_cancel_and_time_limit_take_the_work_back(self):
        room, stop = Room(), threading.Event()
        room.next(0)
        stop.set()
        for more in ({"cancel": stop}, {"limit": 0.01}):
            with self.assertRaises(RoomError):
                room.run({"kind": "check"}, **more)
        self.assertIsNone(room.next(0))


class CalcTest(unittest.TestCase):
    def test_laplace_names_and_errors(self):
        rows = calc.run(["F = 3/((s+1)*(s+4))", "apart(F, s)", "inverse_laplace(F)", "equal(laplace(e^(-t)-e^(-4*t)), F)", "equal(1/(s+1), F)", "__import__('os')", "(1).real", "N(0.2/50)"])
        self.assertEqual(rows[1]["value"].replace(" ", ""), "-1/(s+4)+1/(s+1)")
        self.assertEqual(rows[2]["value"].replace(" ", ""), "exp(-t)-exp(-4*t)")
        self.assertEqual((rows[3]["value"].lower(), rows[4]["value"].lower()), ("true", "false"))
        self.assertTrue(rows[5]["error"] and rows[6]["error"])  # 정한 이름과 모양만 읽는다
        self.assertIn("0.004", rows[7]["value"])

    def test_a_calculation_that_never_ends_is_stopped(self):
        with mock.patch.object(calc, "_command", lambda: ([sys.executable, "-c", "import time; time.sleep(30)"], None)):
            rows = calc.run(["1+1", "2+2"], limit=0.3)
        self.assertIn("too long", rows[0]["error"])
        self.assertIn("stopped", rows[1]["error"])


class McpTest(unittest.TestCase):
    def test_same_tools_everywhere(self):
        self.assertEqual(mcp_server.TOOLS, session.TOOLS)
        self.assertEqual(tuple(chat_tools.MCP_TOOLS), session.TOOLS)
        for d in mcp_server.DEFS:
            self.assertEqual(set(d), {"name", "description", "inputSchema"})

    def test_calls_pass_text_and_pictures_through(self):
        asked = []

        def request(name, args):
            asked.append((name, args))
            return {"text": "보세요", "images": ["AAAA"], "error": False} if name == "look" else {"text": "안 돼요", "error": True}
        server = mcp_server.Server({}, request)
        self.assertEqual(server.handle({"id": 1, "method": "initialize", "params": {"protocolVersion": "x"}})["result"]["protocolVersion"], "x")
        self.assertIsNone(server.handle({"method": "notifications/initialized"}))
        self.assertEqual(len(server.handle({"id": 2, "method": "tools/list"})["result"]["tools"]), 6)
        got = server.handle({"id": 3, "method": "tools/call", "params": {"name": "look", "arguments": {"step": "a"}}})["result"]
        self.assertEqual([c["type"] for c in got["content"]], ["text", "image"])
        self.assertTrue(server.call("edit", None)["isError"])
        with tempfile.TemporaryDirectory() as tmp:  # 도구 답의 사진을 못 보는 에이전트에는 파일로 준다
            server = mcp_server.Server({"NUGUNA_PICTURES": tmp}, lambda name, args: {"text": "ok", "images": ["QUJD", "REVG"]})
            server.call("look", {})
            text, = server.call("look", {})["content"]
            names = [Path(line) for line in text["text"].splitlines()[-2:]]
            self.assertEqual([p.read_bytes() for p in names], [b"ABC", b"DEF"])
            self.assertEqual(len(list(Path(tmp).iterdir())), 4)  # 앞에 본 사진을 덮어쓰지 않는다
        self.assertTrue(server.call("nope", {})["isError"])
        self.assertEqual(asked, [("look", {"step": "a"}), ("edit", {})])
        self.assertEqual(server.handle({"id": 4, "method": "x"})["error"]["code"], -32601)

    def test_stdio_loop_survives_bad_lines(self):
        out = io.StringIO()
        with mock.patch.object(sys, "stdin", io.StringIO('{"id":1,"method":"ping"}\nnot json\n\n{"id":2,"method":"ping"}\n')), mock.patch.object(sys, "stdout", out):
            self.assertEqual(mcp_server.main([]), 0)
        rows = [json.loads(x) for x in out.getvalue().splitlines()]
        self.assertEqual([(r["id"], "error" in r) for r in rows], [(1, False), (None, True), (2, False)])

    def test_unreachable_app_is_an_answer_not_a_crash(self):
        server = mcp_server.Server({"NUGUNA_BASE": "http://127.0.0.1:9", "NUGUNA_TOKEN": "t", "NUGUNA_PAPER": "p", "NUGUNA_SESSION": "s"})
        self.assertIn("cannot reach", server.call("problem", {})["content"][0]["text"])


class PromptTest(unittest.TestCase):
    def test_make_prompt_carries_the_syntax_the_cards_and_the_request(self):
        text = prompt.make("ko", "3D 로 보여 주세요", again=True)
        self.assertIn(prompt.cards()["board"], text)
        self.assertIn("3D 로 보여 주세요", text)
        self.assertIn("옛 원고", text)
        for name in set(prompt.cards()) - {"board"}:
            self.assertIn(f"- {name}: ", text)
        self.assertNotIn("새로 만듭니다", prompt.make("ko"))


if __name__ == "__main__":
    unittest.main()
