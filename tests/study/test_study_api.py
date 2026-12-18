import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from easyread.app import config
from easyread.server import server
from easyread.study import visuals
from tests.study import sample

PID = sample.PID
T1 = "2026-12-20T10:00:00.000+09:00"


class StudyApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        sample.make(Path(cls.tmp.name))
        cls.old_env = os.environ.get("EASYREAD_LIBRARY")
        cls.old_app = getattr(server.Handler, "app", None)
        os.environ["EASYREAD_LIBRARY"] = cls.tmp.name
        server.Handler.app = cls.app = server.App(config.load())
        cls.engine = patch("easyread.study.jobs.StudyJobs._engine", cls.fake_engine)  # 실제 CLI를 부르지 않는다
        cls.engine.start()
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.httpd.server_address[1]}"

    @staticmethod
    def fake_engine(self, role="lesson", model="", effort=""):
        if effort not in ("", "low"):
            raise ValueError("Unsupported reasoning effort")
        return {"engine": "claude"}, {"model": "Claude Sonnet", "engine": "claude", "effort": effort}

    @classmethod
    def tearDownClass(cls):
        cls.engine.stop()
        cls.httpd.shutdown()
        cls.httpd.server_close()
        server.Handler.app = cls.old_app
        if cls.old_env is None:
            os.environ.pop("EASYREAD_LIBRARY", None)
        else:
            os.environ["EASYREAD_LIBRARY"] = cls.old_env
        cls.tmp.cleanup()

    def request(self, path, body=None, token=True):
        req = urllib.request.Request(self.base + path, method="POST" if body is not None else "GET",
                                     data=None if body is None else json.dumps(body).encode())
        if body is not None and token:
            req.add_header("X-Token", self.app.token)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                raw = resp.read()
                return resp.status, resp.headers.get("Content-Type", ""), raw
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get("Content-Type", ""), e.read()

    def json(self, path, body=None, token=True):
        status, _, raw = self.request(path, body, token)
        return status, json.loads(raw)

    def test_page_is_html(self):
        status, ctype, raw = self.request(f"/study/{PID}")
        self.assertEqual(status, 200)
        self.assertIn("text/html", ctype)
        self.assertIn(b"<html", raw.lower())
        self.assertIn(b"id=\"studyStageTpl\"", raw)  # reader.html 의 문제집 모드

    def test_overview(self):
        status, data = self.json(f"/api/p/{PID}/study")
        self.assertEqual(status, 200)
        self.assertEqual(set(data), {"id", "title", "token", "pages", "problems", "scanned", "concepts", "state", "answers", "jobs", "target"})
        self.assertEqual(len(data["problems"]), 3)
        self.assertEqual(data["scanned"]["12"]["count"], 3)
        self.assertEqual(data["token"], self.app.token)
        self.assertEqual(data["target"], "ko")
        self.assertIsInstance(data["jobs"], list)

    def test_lesson(self):
        status, data = self.json(f"/api/p/{PID}/study/lesson/p012-01")
        self.assertEqual(status, 200)
        self.assertEqual(data["lesson"]["id"], "p012-01")
        self.assertEqual(data["concept"]["id"], data["lesson"]["concept"])
        status, data = self.json(f"/api/p/{PID}/study/lesson/p012-02")
        self.assertEqual((status, data), (200, {"lesson": None, "concept": None, "can": {"film": False}}))

    def test_film(self):
        with patch.object(visuals.get("manim"), "available", lambda: True), \
                patch.object(self.app.study, "render_pending", lambda ws, pid, *a: [{"id": "j1"}]):
            self.assertEqual(self.json(f"/api/p/{PID}/study/film", {"problem": "p012-02"})[0], 400)
            self.assertTrue(self.json(f"/api/p/{PID}/study/lesson/p012-01")[1]["can"]["film"])
            status, data = self.json(f"/api/p/{PID}/study/film", {"problem": "p012-01"})
            self.assertEqual((status, data), (200, {"jobs": [{"id": "j1"}]}))
            data = self.json(f"/api/p/{PID}/study/lesson/p012-01")[1]
            self.assertEqual((data["concept"]["scenes"][0]["id"], data["can"]["film"]), ("film", False))

    def test_jobs_and_unknown_paths(self):
        status, data = self.json(f"/api/p/{PID}/study/jobs")
        self.assertEqual((status, list(data)), (200, ["jobs"]))
        self.assertEqual(self.request(f"/api/p/{PID}/study/nothing")[0], 404)
        self.assertEqual(self.request("/api/p/nodoc/study")[0], 404)

    def test_state_needs_token(self):
        ops = {"ops": [{"op": "seen", "problem": "p012-03", "n": 4, "at": T1}], "client": "t"}
        self.assertEqual(self.json(f"/api/p/{PID}/study/state", ops, token=False)[0], 403)
        status, data = self.json(f"/api/p/{PID}/study/state", ops)
        self.assertEqual(status, 200)
        self.assertEqual(data["state"]["seen"]["p012-03"], 4)
        self.assertEqual(data["rev"], data["state"]["rev"])
        self.assertEqual(self.json(f"/api/p/{PID}/study")[1]["state"]["seen"]["p012-03"], 4)

    def test_bad_op_is_400(self):
        status, data = self.json(f"/api/p/{PID}/study/state", {"ops": [{"op": "mark", "problem": "p012-01", "mark": "z", "at": T1}]})
        self.assertEqual(status, 400)
        self.assertIn("error", data)
        self.assertEqual(self.json(f"/api/p/{PID}/study/state", {"ops": "x"})[0], 400)

    def test_scan_bad_page_is_400(self):
        for pages in ([0], [14], ["x"], [True], [], [1, 2, 3, 4, 5, 6], "12"):
            status, _ = self.json(f"/api/p/{PID}/study/scan", {"pages": pages})
            self.assertEqual(status, 400, pages)

    def test_scan_skips_scanned_page_and_queues_new(self):
        with patch("easyread.study.generate.scan_page", lambda *a, **k: None):
            self.assertEqual(self.json(f"/api/p/{PID}/study/scan", {"pages": [12]}), (200, {"jobs": []}))  # 12쪽은 이미 찾음
            status, data = self.json(f"/api/p/{PID}/study/scan", {"pages": [12, 13], "again": True, "effort": "low"})
            self.assertEqual(status, 200)
            self.assertEqual([j["key"] for j in data["jobs"]], ["12", "13"])
            self.assertTrue(data["jobs"][0]["model"].endswith(" · low"))

    def test_lesson_passes_ahead(self):
        url = f"/api/p/{PID}/study/lesson"
        with patch.object(self.app.study, "submit", return_value=[]) as submit:
            for extra in ({"ahead": True}, {}, {"ahead": "true"}):
                self.assertEqual(self.json(url, {"problems": ["p012-02"], **extra})[0], 200)
        self.assertEqual([c.kwargs["ahead"] for c in submit.call_args_list], [True, False, False])

    def test_lesson_cancel_validation(self):
        self.assertEqual(self.json(f"/api/p/{PID}/study/lesson", {"problems": ["p012-99"]})[0], 400)
        self.assertEqual(self.json(f"/api/p/{PID}/study/why", {"id": "w1"})[0], 404)
        self.assertEqual(self.json(f"/api/p/{PID}/study/scan", {"pages": [13], "effort": "bogus"})[0], 400)
        status, data = self.json(f"/api/p/{PID}/study/cancel", {"job": "j999"})
        self.assertEqual(status, 200)
        self.assertIsInstance(data["jobs"], list)

    def test_clear_finished_jobs(self):
        with patch.object(self.app.study, "clear", return_value=[]) as clear:
            self.assertEqual(self.json(f"/api/p/{PID}/study/clear", {}), (200, {"jobs": []}))
            self.assertEqual(self.json(f"/api/p/{PID}/study/clear", {"job": "j3"}), (200, {"jobs": []}))
        self.assertEqual([c.args[1:] for c in clear.call_args_list], [("",), ("j3",)])


if __name__ == "__main__":
    unittest.main()
