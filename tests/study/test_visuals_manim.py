"""Manim 종류와 그림 렌더 흐름. 실행기（manim）는 가짜라 manim 이 없어도 돈다."""
import dataclasses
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
from easyread.library.store import Workspace
from easyread.server import server
from easyread.study import files, generate, prompts, visuals
from easyread.study.jobs import StudyJobs, film_engine
from easyread.study.visuals import manim, manim_run
from tests.study import sample
from tests.study.test_study_jobs import MODEL, FakeLib, wait_for

DOC, PID = sample.PID, "p012-01"  # 문서 id, 문제 id
CODE = "class Lesson(Scene):\n    def construct(self):\n        self.wait(1)\n"
CODE2 = CODE.replace("wait(1)", "wait(2)")
DONE = {"file": "a-0.mp4", "sections": [{"name": "하나", "file": "a-1.mp4", "dur": 1.0}]}


def fig(code=CODE):
    return {"kind": "manim", "alt": "그림", "code": code}


def fake_kind(render):
    """manim 종류의 render 만 바꾼다."""
    visuals.names()
    return patch.dict(visuals._KINDS, {"manim": dataclasses.replace(visuals._KINDS["manim"], render=render)})


class Base(unittest.TestCase):
    def setUp(self):
        # 테스트는 Manim 이 깔린 컴퓨터처럼（실행기는 가짜）. 없는 컴퓨터는 UnavailableTest
        for target in (patch.object(visuals.get("manim"), "available", lambda: True), patch.object(manim, "available", lambda: True)):
            target.start()
            self.addCleanup(target.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ws = Workspace(sample.make(Path(self.tmp.name)))

        def put(lesson):
            self.scene = next(s for s in lesson["scenes"] if s.get("use") != "concept")
            self.scene["fig"] = fig()
            return lesson
        files.update_lesson(self.ws, PID, put)
        self.sid = self.scene["id"]

    def get(self, sid=None):
        lesson = files.load_lesson(self.ws, PID)
        return next(s for s in lesson["scenes"] if s["id"] == (sid or self.sid))["fig"]


class UnavailableTest(unittest.TestCase):
    def test_missing_manim_turns_the_kind_off(self):
        with patch.object(visuals.get("manim"), "available", lambda: False), patch.object(manim, "available", lambda: False):
            self.assertFalse(visuals.settings({})["manim"])
            self.assertNotIn("manim", visuals.guide({}, "한국어", want=True))
            with self.assertRaises(RuntimeError) as e:
                manim.render(None, fig(), Path("."), {})
            self.assertIn("Manim", str(e.exception))


class KindTest(Base):
    def test_normalize_key_needs_render(self):
        out = visuals.normalize({**fig(), "render": {"state": "done"}, "extra": 1})
        self.assertEqual(out, fig())
        for bad in ("x = 1", CODE + "#" * manim.MAX_CODE, None):
            self.assertIsNone(visuals.normalize({"kind": "manim", "code": bad}))
        self.assertNotEqual(manim.key(fig()), manim.key(fig(CODE2)))
        key = manim.key(fig())
        self.assertTrue(visuals.needs_render(fig()))
        for state in ("queued", "running", "done", "error"):
            self.assertFalse(visuals.needs_render({**fig(), "render": {"state": state, "key": key}}))
        self.assertTrue(visuals.needs_render({**fig(CODE2), "render": {"state": "done", "key": key}}))

    def test_guide_follows_settings_and_reaches_prompt(self):
        guide = visuals.guide({"visuals": {"manim": True, "archify": False}}, "한국어")
        self.assertIn('"brief"', guide)
        self.assertNotIn("class Lesson", guide)
        self.assertEqual(visuals.guide({"visuals": {"manim": False, "archify": False}}, "한국어"), "")
        problem = files.problem(self.ws, PID)
        self.assertIn(guide, prompts.lesson(problem, [], "", "한국어", guide))
        self.assertNotIn('"manim"', prompts.lesson(problem, [], "", "한국어"))

    def test_render_fixes_old_code(self):
        def run_scene(code, out_dir, name, cancel=None, timeout=0, mode=()):
            if manim_run.split_note(code)[0].strip() == CODE.strip():
                raise RuntimeError("NameError: x")
            return {"dur": 1.0, "sections": [], "nudges": {}, "issues": []} if mode else dict(DONE)

        asked = []
        ctx = {"ask": lambda p: asked.append(p) or f"```python\n{CODE2}```"}
        with patch.object(manim, "run_scene", run_scene):
            out = manim.render(self.ws, fig(), Path(self.tmp.name), ctx)
            self.assertEqual(manim_run.split_note(out["code"])[0].strip(), CODE2.strip())
            self.assertIn("NameError: x", asked[0])
            with self.assertRaisesRegex(RuntimeError, "NameError"):
                manim.render(self.ws, fig(), Path(self.tmp.name), {})


class RunTest(Base):
    def test_running_then_done_with_fixed_source(self):
        seen = []

        def render(ws, f, out_dir, ctx):
            seen.append((self.get()["render"]["state"], out_dir))
            return {**DONE, "code": CODE2}

        with fake_kind(render):
            visuals.run(self.ws, PID, self.sid, {})
        got = self.get()
        self.assertEqual(seen, [("running", files.media_dir(self.ws))])
        self.assertEqual((got["code"], got["render"]["state"], got["render"]["file"]), (CODE2, "done", "a-0.mp4"))
        self.assertEqual(got["render"]["key"], manim.key(got))

    def test_error_is_saved_and_raised(self):
        def render(ws, f, out_dir, ctx):
            raise RuntimeError("boom")

        with fake_kind(render), self.assertRaisesRegex(RuntimeError, "boom"):
            visuals.run(self.ws, PID, self.sid, {})
        self.assertEqual((self.get()["render"]["state"], self.get()["render"]["error"]), ("error", "boom"))

    def test_result_dropped_when_source_changed(self):
        def render(ws, f, out_dir, ctx):
            def change(lesson):
                next(s for s in lesson["scenes"] if s["id"] == self.sid)["fig"] = fig(CODE2)
                return lesson
            files.update_lesson(ws, PID, change)
            return dict(DONE)

        with fake_kind(render):
            visuals.run(self.ws, PID, self.sid, {})
        self.assertNotIn("render", self.get())

    def test_concept_scene(self):
        cid = files.load_lesson(self.ws, PID)["concept"]

        def put(concept):
            concept["scenes"][0]["fig"] = fig()
            return concept
        files.update_concept(self.ws, cid, put)
        sid = "concept/" + files.concepts(self.ws)[cid]["scenes"][0]["id"]
        self.assertIn(sid, visuals.claim(self.ws, PID))
        with fake_kind(lambda *a: dict(DONE)):
            visuals.run(self.ws, PID, sid, {})
        self.assertEqual(files.concepts(self.ws)[cid]["scenes"][0]["fig"]["render"]["state"], "done")


class JobsTest(Base):
    def setUp(self):
        super().setUp()
        self.release = threading.Event()
        self.addCleanup(self.release.set)

        def render(ws, f, out_dir, ctx):
            self.release.wait(5)
            return dict(DONE)

        for p in (fake_kind(render),
                  patch.object(StudyJobs, "_engine", lambda self, *a: ({"engine": "claude"}, {"model": "M", "effort": ""})),
                  patch("easyread.study.jobs.chat_models.models", lambda cfg: [MODEL])):
            p.start()
            self.addCleanup(p.stop)
        self.jobs = StudyJobs(FakeLib(self.ws))

    def test_render_pending_once_and_orphan_requeued(self):
        (job,) = self.jobs.render_pending(self.ws, PID)
        self.assertEqual((job["kind"], job["key"]), ("render", f"{PID}/{self.sid}"))
        self.assertEqual(self.jobs.render_pending(self.ws, PID), [])
        self.release.set()
        self.assertEqual(wait_for(self.jobs, self.ws.id, job["id"])["state"], "done")
        self.assertEqual(self.get()["render"]["state"], "done")

        def stale(lesson):  # 앱이 렌더 중에 꺼졌던 상태
            next(s for s in lesson["scenes"] if s["id"] == self.sid)["fig"]["render"]["state"] = "running"
            return lesson
        files.update_lesson(self.ws, PID, stale)
        (again,) = self.jobs.render_pending(self.ws, PID)
        wait_for(self.jobs, self.ws.id, again["id"])

    def test_film_effort_only_when_not_chosen(self):
        self.assertEqual(film_engine({"engine": "claude", "claude": {"model": "x"}})["claude"]["reasoning_effort"], "medium")
        for kept in ({"engine": "claude", "claude": {"model": "x", "reasoning_effort": "high"}},
                     {"engine": "claude", "claude": {"model": "haiku"}}, {"engine": "claude"}):
            self.assertIs(film_engine(kept), kept)

    def test_cancel_queued_marks_error(self):
        visuals.claim(self.ws, PID)
        with patch.object(self.jobs.render_queue, "put", lambda item: None):  # 꺼내 가지 않게
            (job,) = self.jobs.submit(self.ws, "render", [f"{PID}/{self.sid}"])
        self.jobs.cancel(self.ws.id, job["id"])
        self.assertEqual(self.get()["render"]["state"], "error")

    def test_lesson_job_queues_renders(self):
        self.release.set()
        with patch.object(generate, "make_lesson", lambda *a, **kw: None):
            (job,) = self.jobs.submit(self.ws, "lesson", [PID])
            wait_for(self.jobs, self.ws.id, job["id"])
        render = next(j for j in self.jobs.list(self.ws.id) if j["kind"] == "render")
        self.assertEqual(wait_for(self.jobs, self.ws.id, render["id"])["state"], "done")


class MediaTest(Base):
    def setUp(self):
        super().setUp()
        env = patch.dict(os.environ, {"EASYREAD_LIBRARY": self.tmp.name})
        env.start()
        self.addCleanup(env.stop)
        old = getattr(server.Handler, "app", None)
        self.addCleanup(setattr, server.Handler, "app", old)
        server.Handler.app = self.app = server.App(config.load())
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        self.base = f"http://127.0.0.1:{httpd.server_address[1]}/api/p/{self.ws.id}/study/"
        media = files.media_dir(self.ws)
        (media / "v.mp4").write_bytes(b"0123456789")
        (media / "d.html").write_text("<p>x</p>", encoding="utf-8")

    def fetch(self, path, headers=None, data=None):
        req = urllib.request.Request(self.base + path, data=data, headers=headers or {})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read()

    def test_range(self):
        status, head, body = self.fetch("media/v.mp4")
        self.assertEqual((status, body, head["Accept-Ranges"], head["Content-Type"]), (200, b"0123456789", "bytes", "video/mp4"))
        for asked, want, got in (("bytes=2-4", b"234", "bytes 2-4/10"), ("bytes=7-", b"789", "bytes 7-9/10"),
                                 ("bytes=-3", b"789", "bytes 7-9/10"), ("bytes=8-99", b"89", "bytes 8-9/10")):
            status, head, body = self.fetch("media/v.mp4", {"Range": asked})
            self.assertEqual((status, body, head["Content-Range"]), (206, want, got), asked)
        self.assertEqual(self.fetch("media/v.mp4", {"Range": "bytes=20-"})[0], 416)

    def test_html_sandbox_and_names(self):
        self.assertEqual(self.fetch("media/d.html")[1]["Content-Security-Policy"], "sandbox allow-scripts")
        for bad in ("media/..", "media/%2e%2e", "media/..%5Cstate.json", "media/%2e%2e%2fstate.json", "media/none.mp4"):
            self.assertEqual(self.fetch(bad)[0], 404, bad)

    def test_render_api(self):
        with patch.object(self.app.study, "render_pending", lambda ws, pid, *a: [{"id": "j1", "pid": pid}]):
            files.update_lesson(self.ws, PID, lambda d: (
                next(s for s in d["scenes"] if s["id"] == self.sid)["fig"].update(render={"state": "done"}), d)[1])
            status, _, body = self.fetch("render", {"X-Token": self.app.token},
                                         json.dumps({"problem": PID, "scene": self.sid}).encode())
        self.assertEqual((status, json.loads(body)["jobs"][0]["pid"]), (200, PID))
        self.assertNotIn("render", self.get())


if __name__ == "__main__":
    unittest.main()
