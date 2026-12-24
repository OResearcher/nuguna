"""API 모델이 도구를 쓰며 일하는 길（engines/tool_loop.py）: 작은 HTTP 서버가 형식마다 정해 둔 답을 차례로 준다."""
import json
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

from easyread.engines import openai_api, tool_loop, usage
from easyread.engines.engines import Cancelled, EngineError

DEFS = [{"name": n, "description": n + "!", "inputSchema": {"type": "object", "properties": {}}} for n in ("look", "edit")]
SEEN, SCRIPT = [], []


def sse(*events):
    return "".join("data: " + json.dumps(e) + "\n\n" for e in events).encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        SEEN.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        step = SCRIPT.pop(0)
        if callable(step):
            step = step() or b""
        code, body = step if isinstance(step, tuple) else (200, step)
        self.send_response(code)
        self.send_header("Content-Type", "text/event-stream" if code == 200 else "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


# 형식마다: 도구 둘을 부르는 답과 글로 맺는 답
def chat(*deltas, end="stop", used=(100, 5)):
    return sse(*({"choices": [{"delta": d}]} for d in deltas), {"choices": [{"delta": {}, "finish_reason": end}]},
               {"choices": [], "usage": {"prompt_tokens": used[0], "completion_tokens": used[1]}})


def call(i, cid, name, *pieces, **more):
    return [{"tool_calls": [{"index": i, "id": cid, "type": "function", "function": {"name": name, "arguments": pieces[0]}, **more}]},
            *({"tool_calls": [{"index": i, "function": {"arguments": p}}]} for p in pieces[1:])]


CHAT = (chat({"reasoning_content": "음"}, {"content": "볼게요"}, *call(0, "a", "look", '{"st', 'ep":"s1"}', extra_content={"sig": "S"}), *call(1, "b", "edit", "{}"), end="tool_calls"),
        chat({"content": "끝"}))
_ITEMS = [{"type": "reasoning", "id": "r", "encrypted_content": "E", "summary": []},
          {"type": "function_call", "call_id": "a", "name": "look", "arguments": '{"step":"s1"}'}, {"type": "function_call", "call_id": "b", "name": "edit", "arguments": "{}"}]
_USED = {"input_tokens": 100, "output_tokens": 5}
RESPONSES = (sse({"type": "response.output_text.delta", "delta": "볼게요"}, *({"type": "response.output_item.done", "item": i} for i in _ITEMS),
                 {"type": "response.completed", "response": {"status": "completed", "usage": _USED, "output": []}}),
             sse({"type": "response.output_text.delta", "delta": "끝"}, {"type": "response.completed", "response": {"status": "completed", "usage": _USED, "output": []}}))
ANTHROPIC = (sse({"type": "message_start", "message": {"usage": {"input_tokens": 60, "cache_read_input_tokens": 40}}},
                 {"type": "content_block_start", "index": 0, "content_block": {"type": "thinking", "thinking": ""}},
                 {"type": "content_block_delta", "index": 0, "delta": {"type": "thinking_delta", "thinking": "음"}},
                 {"type": "content_block_delta", "index": 0, "delta": {"type": "signature_delta", "signature": "S"}},
                 {"type": "content_block_start", "index": 1, "content_block": {"type": "text", "text": ""}},
                 {"type": "content_block_delta", "index": 1, "delta": {"type": "text_delta", "text": "볼게요"}},
                 {"type": "content_block_start", "index": 2, "content_block": {"type": "tool_use", "id": "a", "name": "look", "input": {}}},
                 {"type": "content_block_delta", "index": 2, "delta": {"type": "input_json_delta", "partial_json": '{"step":'}},
                 {"type": "content_block_delta", "index": 2, "delta": {"type": "input_json_delta", "partial_json": '"s1"}'}},
                 {"type": "content_block_start", "index": 3, "content_block": {"type": "tool_use", "id": "b", "name": "edit", "input": {}}},
                 {"type": "message_delta", "delta": {"stop_reason": "tool_use"}, "usage": {"output_tokens": 5}}, {"type": "message_stop"}),
             sse({"type": "message_start", "message": {"usage": {"input_tokens": 100}}}, {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
                 {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "끝"}},
                 {"type": "message_delta", "delta": {"stop_reason": "end_turn"}, "usage": {"output_tokens": 5}}, {"type": "message_stop"}))
_META = {"promptTokenCount": 100, "candidatesTokenCount": 5}
GOOGLE = (sse({"candidates": [{"content": {"parts": [{"text": "음", "thought": True}, {"text": "볼게요"}]}}]},
              {"candidates": [{"content": {"parts": [{"functionCall": {"id": "a", "name": "look", "args": {"step": "s1"}}, "thoughtSignature": "S"},
                                                     {"functionCall": {"id": "b", "name": "edit", "args": {}}}]}, "finishReason": "STOP"}], "usageMetadata": _META}),
          sse({"candidates": [{"content": {"parts": [{"text": "끝"}]}, "finishReason": "STOP"}], "usageMetadata": _META}))


class LoopTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        SEEN.clear()
        SCRIPT.clear()
        self.calls, self.meter = [], usage.Meter("openai")
        wait = mock.patch.object(openai_api, "_sleep", lambda s, cancel: None)
        wait.start()
        self.addCleanup(wait.stop)

    def use(self, name, args):
        self.calls.append((name, args))
        return {"text": name + " ok", "images": ["QUJD"] if name == "look" else [], "error": name == "edit"}

    def run_loop(self, *script, api="chat", cancel=None, go_on=None, context=0, **more):
        SCRIPT.extend(script)
        o = {"base_url": f"http://127.0.0.1:{self.server.server_port}", "model": "m", "api": api, "api_key": "k", **more}
        kit = {"defs": DEFS, "call": self.use, "go_on": go_on}
        return "".join(tool_loop.run(o, "만들어", kit, cancel or threading.Event(), self.meter, [], context))

    def test_every_wire_uses_tools_and_gets_the_pictures_back(self):
        for api, script in (("chat", CHAT), ("azure", CHAT), ("responses", RESPONSES), ("anthropic", ANTHROPIC), ("google", GOOGLE)):
            with self.subTest(api):
                self.setUp()
                self.assertEqual(self.run_loop(*script, api=api, reasoning_effort="high"), "볼게요\n\n끝")
                self.assertEqual(self.calls, [("look", {"step": "s1"}), ("edit", {})])
                first, second = (json.dumps(b, ensure_ascii=False) for b in SEEN)
                self.assertIn("look!", first)
                self.assertIn("high", first)
                self.assertIn("QUJD", second)
                self.assertIn("look ok", second)
                self.assertEqual((self.meter.data["calls"], self.meter.data["input"], self.meter.data["output"]), (2, 200, 10))

    def test_what_the_model_must_get_back_is_kept(self):
        self.run_loop(*CHAT)
        said = SEEN[1]["messages"]
        self.assertEqual([m["role"] for m in said], ["user", "assistant", "tool", "tool", "user"])
        self.assertEqual(said[1]["reasoning_content"], "음")
        self.assertEqual(said[1]["tool_calls"][0], {"id": "a", "type": "function", "function": {"name": "look", "arguments": '{"step":"s1"}'}, "extra_content": {"sig": "S"}})
        self.assertTrue(said[3]["content"].startswith("ERROR: "))
        self.setUp()
        self.run_loop(*RESPONSES, api="responses")
        self.assertEqual(SEEN[1]["input"][1:4], _ITEMS)
        self.setUp()
        self.run_loop(*ANTHROPIC, api="anthropic")
        said = SEEN[1]["messages"]
        self.assertEqual(said[1]["content"][0], {"type": "thinking", "thinking": "음", "signature": "S"})
        self.assertEqual([(b["tool_use_id"], b.get("is_error", False)) for b in said[2]["content"]], [("a", False), ("b", True)])
        self.assertIn("cache_control", said[2]["content"][-1])
        self.assertNotIn("cache_control", json.dumps(said[1]))
        self.setUp()
        self.run_loop(*GOOGLE, api="google")
        self.assertEqual(SEEN[1]["contents"][1]["parts"][2]["thoughtSignature"], "S")

    def test_a_model_that_stops_early_is_told_to_go_on(self):
        left = ["더 하세요", ""]
        self.assertEqual(self.run_loop(chat({"content": "다 했어요"}), chat({"content": "정말로"}), go_on=lambda: left.pop(0)), "다 했어요\n\n정말로")
        self.assertEqual(SEEN[1]["messages"][-1], {"role": "user", "content": "더 하세요"})

    def test_a_cut_off_call_is_explained_and_never_sent_back_broken(self):
        self.run_loop(chat(*call(0, "a", "edit", '{"source": "반쯤'), end="length"), chat({"content": "끝"}))
        self.assertEqual(self.calls, [])
        self.assertEqual(SEEN[1]["messages"][1]["tool_calls"][0]["function"]["arguments"], "{}")
        self.assertIn("cut off", SEEN[1]["messages"][2]["content"])
        with self.assertRaises(EngineError):  # 이어 시킬 사람이 없는 질문에서는 잘렸다고 알린다
            self.run_loop(chat({"content": "반"}, end="length"))

    def test_unknown_tools_and_missing_ids_are_handled(self):
        script = chat({"tool_calls": [{"function": {"name": "rm", "arguments": {"a": 1}}}]}, {"tool_calls": [{"function": {"name": "look", "arguments": "{}"}}]}, end="tool_calls")
        self.run_loop(script, chat({"content": "끝"}))
        self.assertEqual(self.calls, [("look", {})])
        said = SEEN[1]["messages"]
        ids = [c["id"] for c in said[1]["tool_calls"]]
        self.assertEqual((len(set(ids)), [m["tool_call_id"] for m in said[2:4]]), (2, ids))
        self.assertIn("unknown tool: rm", said[2]["content"])

    def test_short_trouble_is_tried_again_but_a_refusal_is_not(self):
        self.assertEqual(self.run_loop((429, b"{}"), (503, b"{}"), chat({"content": "끝"})), "끝")
        with self.assertRaises(EngineError):
            self.run_loop((401, b"no"))
        self.assertEqual(SCRIPT, [])

    def test_a_broken_answer_is_not_repeated_after_the_reader_saw_it(self):
        half = sse({"choices": [{"delta": {"content": "반"}}]})
        with self.assertRaises(EngineError):
            self.run_loop(half)
        self.assertEqual(self.run_loop(half, chat({"content": "끝"}), go_on=lambda: ""), "반끝")

    def test_old_pictures_go_when_the_talk_gets_too_long(self):
        look = [chat(*call(0, f"c{i}", "look", "{}"), end="tool_calls", used=(900, 1)) for i in range(6)]
        self.run_loop(*look, chat({"content": "끝"}), context=1000)
        self.assertEqual(json.dumps(SEEN[-1]).count("QUJD"), tool_loop.KEEP_PICTURES)
        self.setUp()
        self.run_loop(*look, (400, b"maximum context length is 1000 tokens"), chat({"content": "끝"}))
        self.assertEqual((json.dumps(SEEN[-2]).count("QUJD"), json.dumps(SEEN[-1]).count("QUJD")), (6, tool_loop.KEEP_PICTURES))

    def test_stop_works_while_the_model_is_silent(self):
        cancel, gate = threading.Event(), threading.Event()
        self.addCleanup(gate.set)
        threading.Timer(.3, cancel.set).start()
        began = time.monotonic()
        with self.assertRaises(Cancelled):
            self.run_loop(lambda: gate.wait(10) and None, cancel=cancel)
        self.assertLess(time.monotonic() - began, 3)

    def test_the_same_error_again_and_again_stops_the_work(self):
        same = chat(*call(0, "a", "edit", "{}"), end="tool_calls")
        with self.assertRaises(EngineError):
            self.run_loop(*[same] * 9)
        self.assertEqual(len(self.calls), tool_loop.SAME_ERROR)
        self.setUp()
        look = chat(*call(0, "a", "look", "{}"), end="tool_calls")
        self.assertEqual(self.run_loop(*[same, same, same, look] * 2, chat({"content": "끝"})), "끝")  # 사이에 된 일이 있으면 새로 센다

    def test_a_model_going_in_circles_is_stopped(self):
        with mock.patch.object(tool_loop, "ROUNDS", 3), self.assertRaises(EngineError):
            self.run_loop(*[chat(*call(0, "a", "look", "{}"), end="tool_calls")] * 3)


if __name__ == "__main__":
    unittest.main()
