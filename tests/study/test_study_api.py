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
from easyread.study import files, reread
from easyread.study.board import session
from easyread.study.board import store as boards
from easyread.study.board.room import Room
from tests.study import sample
from tests.study.fake_room import SOURCE, FakeRoom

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
        cls.app.board_room = FakeRoom()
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
        self.assertEqual(set(data), {"id", "title", "token", "pages", "problems", "scanned", "state", "answers", "jobs", "target", "can_make", "hidden", "reads"})
        self.assertEqual(len(data["problems"]), 3)
        self.assertEqual(data["scanned"]["12"]["count"], 3)
        self.assertEqual(data["token"], self.app.token)
        self.assertEqual(data["target"], "ko")
        self.assertIsInstance(data["jobs"], list)

    def test_lesson(self):
        status, data = self.json(f"/api/p/{PID}/study/lesson/p012-01")
        self.assertEqual((status, data["lesson"]["id"], data["draft"]), (200, "p012-01", None))
        self.assertTrue(data["photo"]["src"].startswith(f"/p/{PID}/pages/"))
        self.assertIsNone(self.json(f"/api/p/{PID}/study/lesson/p012-02")[1]["lesson"])
        self.assertEqual(self.json(f"/api/p/{PID}/study/history/p012-01"), (200, {"versions": []}))
        self.assertEqual(self.json(f"/api/p/{PID}/study/back", {"problem": "p012-01"})[0], 400)

    def test_lesson_skips_made_ones_unless_asked_again(self):
        url = f"/api/p/{PID}/study/lesson"
        self.assertEqual(self.json(url, {"problems": ["p012-01"]}), (200, {"jobs": []}))
        with patch.object(self.app.study, "submit", return_value=[]) as submit:
            self.json(url, {"problems": ["p012-01"], "again": True, "request": "더 쉽게"})
        self.assertEqual((submit.call_args.args[2], submit.call_args.kwargs["request"]), (["p012-01"], "더 쉽게"))

    def test_tool_draft_uses_the_lesson_model_and_needs_the_token(self):
        body = {"request": "두 수의 합", "language": "python", "requestId": "0b6ed437-0612-48ef-80d4-71ac31966a92"}
        draft = {"name": "합", "source": "print(1)", "cases": [{"input": None, "expected": 1}]}
        with patch("easyread.study.tool_draft.engines.run", return_value=json.dumps(draft)) as run:
            self.assertEqual(self.json("/api/study/tool-draft", body, token=False)[0], 403)
            run.assert_not_called()
            self.assertEqual(self.json("/api/study/tool-draft", body), (200, {**draft, "language": "python", "model": "Claude Sonnet"}))
        self.assertEqual(run.call_args.args[0], {"engine": "claude"})
        self.assertEqual(self.json("/api/study/tool-draft", {**body, "language": "ruby"})[0], 400)
        self.assertEqual(self.json("/api/study/tool-draft-cancel", {"requestId": body["requestId"]}), (200, {"cancelled": False}))

    def test_lesson_needs_the_drawing_window(self):
        with patch.object(self.app.board_room, "opened", False):
            status, data = self.json(f"/api/p/{PID}/study/lesson", {"problems": ["p012-02"]})
            self.assertEqual((status, self.json(f"/api/p/{PID}/study")[1]["can_make"]), (400, False))
        self.assertTrue(data["error"])

    def test_tools_reach_the_open_session_only(self):
        url = f"/api/p/{PID}/study/tool"
        with session.Session(self.app.board_room, self.app.lib.ws(PID), "p012-02", "make", {}) as s:
            self.assertEqual(self.json(url, {"session": s.id, "name": "help"}, token=False)[0], 403)
            status, data = self.json(url, {"session": s.id, "name": "edit", "args": {"source": SOURCE}})
            self.assertEqual((status, data["error"]), (200, False))
        self.assertTrue(self.json(url, {"session": s.id, "name": "help"})[1]["error"])

    def test_manage_drop_restore(self):
        base = f"/api/p/{PID}/study/"
        self.assertEqual([r["problem"] for r in self.json(base + "manage")[1]["lessons"]], ["p012-01"])
        self.assertEqual(self.json(base + "drop", {"problems": ["p012-01"]}, token=False)[0], 403)
        for bad in ({}, {"problems": []}, {"problems": "p012-01"}, {"problems": ["../x"]}):
            self.assertEqual(self.json(base + "drop", bad)[0], 400, bad)
        status, got = self.json(base + "drop", {"problems": ["p012-01"]})
        self.assertEqual((status, got["dropped"]), (200, ["p012-01"]))
        self.assertIsNone(self.json(base + "lesson/p012-01")[1]["lesson"])
        self.assertEqual(self.json(base + "restore", {"batch": got["batch"]})[1]["restored"], ["p012-01"])
        self.assertEqual(self.json(base + "clean", {"what": "all"})[0], 400)

    def test_every_book_at_once(self):
        self.assertEqual([(b["id"], b["lessons"]) for b in self.json("/api/study/lessons")[1]["books"]], [(PID, 1)])
        self.assertEqual(self.json("/api/study/drop", {}, token=False)[0], 403)
        books = self.json("/api/study/drop", {})[1]["books"]
        self.assertEqual(books[0]["dropped"], ["p012-01"])
        self.assertEqual(self.json("/api/study/restore", {"books": books})[1]["books"][0]["restored"], ["p012-01"])
        self.assertEqual(self.json("/api/study/clean", {})[1], {"freed": 0})
        self.assertEqual(self.json("/api/study/nope", {})[0], 404)

    def test_board_room_routes(self):
        with patch.object(self.app, "board_room", Room()) as room:
            self.assertEqual(self.json("/api/board-room/next?wait=0")[1]["work"], None)
            got = []
            t = threading.Thread(target=lambda: got.append(room.run({"kind": "check"}, limit=10)))
            t.start()
            work = self.json("/api/board-room/next?wait=5")[1]["work"]
            self.assertEqual(self.json("/api/board-room/done", {"id": work["id"], "result": {}}, token=False)[0], 403)
            self.assertEqual(self.json("/api/board-room/done", {"id": work["id"], "result": {"title": "x"}})[1], {"ok": True})
            t.join(5)
        self.assertEqual(got, [{"title": "x"}])
        self.assertIn(b"board-room.js", self.request("/board-room")[2])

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

    def test_record_tells_who_made_it_and_the_lesson_itself_stays_light(self):
        ws = self.app.lib.ws(PID)
        now = boards.load(ws, "p012-01")
        boards.save(ws, "p012-01", now["source"], now["title"], now["steps"], {"model": "Claude Sonnet", "effort": "high"}, "make", seconds=90, log=[{"do": "edit", "at": 1, "took": 2}])
        status, data = self.json(f"/api/p/{PID}/study/record/p012-01")
        row = data["versions"][0]
        self.assertEqual((status, data["job"], row["model"], row["effort"], row["seconds"], row["log"][0]["do"]), (200, None, "Claude Sonnet", "high", 90, "edit"))
        self.assertNotIn("source", row)
        lesson = self.json(f"/api/p/{PID}/study/lesson/p012-01")[1]["lesson"]
        self.assertEqual((lesson["by"]["effort"], "log" in lesson), ("high", False))
        self.assertEqual(self.json(f"/api/p/{PID}/study/history/p012-01")[1]["versions"][0]["version"], row["version"] - 1)
        boards.back(ws, "p012-01")

    def test_scan_skips_scanned_page_and_queues_new(self):
        with patch("easyread.study.generate.scan_page", lambda *a, **k: None):
            self.assertEqual(self.json(f"/api/p/{PID}/study/scan", {"pages": [12]}), (200, {"jobs": []}))  # 12쪽은 이미 찾음
            status, data = self.json(f"/api/p/{PID}/study/scan", {"pages": [12, 13], "again": True, "effort": "low"})
            self.assertEqual(status, 200)
            self.assertEqual([j["key"] for j in data["jobs"]], ["12", "13"])
            self.assertEqual(data["jobs"][0]["effort"], "low")

    def test_read_again_take_leave_add(self):
        base = f"/api/p/{PID}/study/"
        ws = self.app.lib.ws(PID)
        with patch("easyread.study.generate.read_problem") as read:
            status, data = self.json(base + "read", {"problems": ["p012-01"], "hint": "보기에 그림이 있어요"})
            self.assertEqual((status, data["jobs"][0]["kind"], data["jobs"][0]["key"]), (200, "read", "p012-01"))
            self.assertEqual((data["jobs"][0]["ask"]["hint"], data["jobs"][0]["ask"]["page"]), ("보기에 그림이 있어요", 12))
            status, data = self.json(base + "read", {"regions": [{"page": 13, "box": [.1, .1, .5, .2]}]})
            self.assertTrue(data["jobs"][0]["key"].startswith("new-013-"))
            for _ in range(200):
                if all(j["state"] == "done" for j in self.app.study.list(PID) if j["kind"] == "read"):
                    break
                threading.Event().wait(.02)
            self.assertEqual(read.call_count, 2)
        for bad in ({}, {"problems": []}, {"problems": ["p012-77"]}, {"regions": []}, {"regions": [{"page": 99, "box": [.1, .1, .5, .2]}]}):
            self.assertEqual(self.json(base + "read", bad)[0], 400, bad)
        text = {"page": 12, "no": "1", "text": "다시 읽은 글", "choices": [], "boxes": [[.07, .095, .48, .225]], "answer": {"no": 0, "text": "", "box": None, "from": ""},
                "kind": "calc", "topic": "", "source": "", "figure": False}
        reread.hold(ws, "p012-02", "problem", [text], {})
        doc = self.json(f"/api/p/{PID}/study")[1]["reads"][0]
        self.assertEqual((doc["key"], doc["rows"][0]["state"]), ("p012-02", "changed"))
        self.assertEqual(self.json(base + "take", {"key": doc["key"], "at": "x", "rows": ["n0"]})[0], 400)
        self.assertEqual(self.json(base + "take", {"key": "../state", "at": "x", "rows": []})[0], 400)
        self.assertEqual(self.json(base + "leave", {"key": doc["key"]}, token=False)[0], 403)
        self.assertEqual(self.json(base + "leave", {"key": doc["key"]}), (200, {}))
        self.assertEqual(self.json(f"/api/p/{PID}/study")[1]["reads"], [])
        status, data = self.json(base + "add", {"regions": [{"page": 5, "box": [.1, .1, .5, .2]}], "set": {"text": "손으로"}})
        self.assertEqual((status, data), (200, {"problem": "p005-01"}))
        files.save_page(ws, 5, [], {})

    def test_lesson_passes_ahead(self):
        url = f"/api/p/{PID}/study/lesson"
        with patch.object(self.app.study, "submit", return_value=[]) as submit:
            for extra in ({"ahead": True}, {}, {"ahead": "true"}):
                self.assertEqual(self.json(url, {"problems": ["p012-02"], **extra})[0], 200)
        self.assertEqual([c.kwargs["ahead"] for c in submit.call_args_list], [True, False, False])

    def test_a_deleted_lesson_does_not_come_back_by_itself(self):
        url = f"/api/p/{PID}/study/"
        batch = self.json(url + "drop", {"problems": ["p012-01"]})[1]["batch"]
        self.addCleanup(self.json, url + "restore", {"batch": batch})
        with patch.object(self.app.study, "submit", return_value=[]) as submit:
            self.assertEqual(self.json(url + "lesson", {"problems": ["p012-01"], "ahead": True}), (200, {"jobs": []}))
            submit.assert_not_called()
            self.json(url + "lesson", {"problems": ["p012-01"]})  # 직접 누르면 만든다
        submit.assert_called_once()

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
