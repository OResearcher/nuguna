"""옛 "왜?" 기록을 채팅으로 옮기기, 채팅 요청에 문제 맥락 붙이기."""
import json
import os
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from easyread.app import config
from easyread.chat import chat_store
from easyread.server import server
from easyread.study import files, whys
from tests.study import sample

PID = sample.PID


def why(wid, text, hour, problem="p012-01"):
    return {"op": "why", "id": wid, "problem": problem, "scene": "put", "title": "장면", "text": text,
            "at": f"2026-12-18T{hour:02d}:00:00.000+09:00"}


class StudyChatTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        sample.make(Path(self.tmp.name))
        env = patch.dict(os.environ, {"EASYREAD_LIBRARY": self.tmp.name})
        env.start()
        self.addCleanup(env.stop)
        self.app = server.App(config.load())
        self.ws = self.app.lib.ws(PID)

    def test_old_questions_move_once_in_time_order(self):
        files.post_state(self.ws, [why("w3", "[[a|셋]]", 12), why("w2", "답 없는 질문", 11),
                                   why("gone", "지운 것", 13), {"op": "why_del", "id": "gone", "at": "2026-12-19T00:00:00.000+09:00"}])
        whys.move(self.ws)
        whys.move(self.ws)
        (thread,) = chat_store.threads(self.ws)
        msgs = thread["messages"]
        self.assertEqual([m["role"] for m in msgs], ["user", "assistant", "user", "user"])
        self.assertEqual([m.get("why") for m in msgs], ["w1", None, "w2", "w3"])
        self.assertEqual(msgs[0]["study"], {"problem": "p012-01", "scene": "concept/make"})
        self.assertNotIn("[[", msgs[1]["content"])
        self.assertIn("w1", files.load_state(self.ws)["whys"])  # 원래 기록은 남는다
        self.assertIn("w1", files.answers(self.ws))

    def test_deleted_thread_does_not_come_back(self):
        whys.move(self.ws)
        chat_store.delete(self.ws, ["twhy-p012-01"])
        whys.move(self.ws)
        self.assertEqual(chat_store.threads(self.ws), [])

    def test_a_seeing_api_model_gets_the_lesson_tools_in_chat(self):
        """화면이 받는 흐름까지: 모델 카드 → 능력 확인 → 도구 한 벌."""
        from easyread.engines import catalog
        cfg = {"engine": "openai", "openai": {"base_url": "http://127.0.0.1:9", "model": "m", "api_key": "k", "vision": False}}
        card = {"id": "m1", "engine": "openai", "model": "m", "base_url": "http://127.0.0.1:9"}
        kits = []
        before = getattr(server.Handler, "app", None)
        server.Handler.app = self.app
        self.addCleanup(setattr, server.Handler, "app", before)
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        for sees in (True, False):
            req = urllib.request.Request(f"http://127.0.0.1:{httpd.server_address[1]}/api/p/{PID}/chat",
                                         data=json.dumps({"text": "고쳐 줘", "study": {"problem": "p012-01"}}).encode(), headers={"X-Token": self.app.token})
            with patch("easyread.server.chat_handler.chat_models.engine_cfg", side_effect=lambda *a: (json.loads(json.dumps(cfg)), card)), \
                    patch.object(catalog, "find", return_value={"vision": sees}), patch.object(self.app.board_room, "open", return_value=True), \
                    patch("easyread.server.server.chat.stream", side_effect=lambda ecfg, *a, mcp=None, **k: kits.append((ecfg, mcp)) or iter(["답"])):
                with urllib.request.urlopen(req, timeout=20) as res:
                    res.read()
        (seeing, kit), (_, none) = kits
        self.assertTrue(seeing["openai"]["vision"])
        self.assertEqual(kit["call"]("problem", {})["error"], False)
        self.assertIsNone(kit["go_on"])
        self.assertIsNone(none)

    def test_chat_request_carries_the_problem(self):
        server_before = getattr(server.Handler, "app", None)
        server.Handler.app = self.app
        self.addCleanup(setattr, server.Handler, "app", server_before)
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        problem = files.problem(self.ws, "p012-01")

        def ask(study):
            body = {"text": "왜요?", "study": study, "study_label": "12쪽 1번"}
            req = urllib.request.Request(f"http://127.0.0.1:{httpd.server_address[1]}/api/p/{PID}/chat",
                                         data=json.dumps(body).encode(), headers={"X-Token": self.app.token})
            with patch("easyread.server.server.chat.stream", side_effect=lambda *a, **k: iter(["답"])) as stream:
                with urllib.request.urlopen(req, timeout=20) as res:
                    events = [json.loads(line) for line in res.read().decode("utf-8").splitlines()]
            self.assertTrue(events[-1].get("done"), events)
            user = chat_store.get(self.ws, events[0]["thread"])["messages"][0]
            return stream.call_args.args[1], user

        prompt, user = ask({"problem": "p012-01", "step": "slow", "values": {"L": 0.2, "x": "글"}, "picked": "틀린 보기"})
        self.assertIn(problem["text"][:4], prompt)
        self.assertEqual((user["study"], user["study_label"]), ({"problem": "p012-01", "step": "slow", "values": {"L": 0.2}, "picked": "틀린 보기"}, "12쪽 1번"))
        prompt, user = ask({"problem": "../x"})
        self.assertNotIn("지금 보는 문제", prompt)
        self.assertIn("논문을 읽는 사람", prompt)
        self.assertNotIn("study", user)
        self.assertEqual(user["mode"], "paper")


if __name__ == "__main__":
    unittest.main()
