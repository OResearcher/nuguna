"""brief → 대본 → 코드 → 예행연습·고치기 → 렌더（visuals/director.py, manim.render）와 개념 영상. AI 와 실행기는 가짜다."""
import json
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.engines.engines import Cancelled
from easyread.library import store
from easyread.study import edits, files, generate, normalize, prompts, visuals
from easyread.study.jobs import StudyJobs
from easyread.study.visuals import director, manim, manim_run
from tests.study.test_study_jobs import MODEL, FakeLib, wait_for
from tests.study.test_visuals_manim import CODE, CODE2, DOC, PID, Base, fake_kind, fig

BRIEF = {"question": "왜 63% 인가", "show": "곡선", "goal": "시정수"}
PLAN = {"question": "왜", "picture": "곡선", "tools": ["plot", "nope"], "beats": [{"name": "하나", "say": "봐요"}]}
CODE3 = CODE.replace("wait(1)", "wait(3)")
EDIT = "고쳤습니다.\n<<<<\n{}\n====\n{}\n>>>>"


def plain(code):
    return manim_run.split_note(code)[0].strip()


def brief_fig():
    return {"kind": "manim", "alt": "그림", "brief": dict(BRIEF)}


class Ask:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def __call__(self, prompt, images=()):
        self.calls.append((prompt, list(images)))
        a = self.answers.pop(0)
        if isinstance(a, BaseException):
            raise a
        return a if isinstance(a, str) else json.dumps(a, ensure_ascii=False)


class FlowTest(Base):
    def setUp(self):
        super().setUp()
        self.out = files.media_dir(self.ws)
        self.ran, self.stages, self.bad, self.issues = [], [], set(), {}

        def run_scene(code, out_dir, name, cancel=None, timeout=0, mode=()):
            self.ran.append((mode, code))
            if plain(code) in self.bad:
                raise RuntimeError("boom")
            if mode:
                (Path(out_dir) / f"{name}.png").write_bytes(b"x")
                return {"dur": 3.0, "sections": [{"name": "하나", "at": 0, "dur": 3.0}], "nudges": {"3:가": [[0, 0.1, 0.0]]},
                        "issues": self.issues.get(plain(code), []), "sheet": f"{name}.png"}
            return {"file": f"{name}.mp4", "poster": "p.jpg", "dur": 3.0, "sections": [], "cues": []}

        p = patch.object(manim, "run_scene", run_scene)
        p.start()
        self.addCleanup(p.stop)

    def render(self, ask, f=None, see=True):
        self.seen = []

        def look(path):
            self.seen.append(path)
            self.assertTrue(path.is_file())
            return "첨부한 그림을 보세요.", [path]

        ctx = {"ask": ask, "see": look if see else (lambda p: None), "stage": self.stages.append, "about": "설명 글",
               "lang": "한국어", "scene": "concept/film"}
        return manim.render(self.ws, f or brief_fig(), self.out, ctx)

    def no_sheets(self):
        self.assertEqual(list(self.out.glob("*.png")) + list((self.out.parent / "work").glob("*.png")), [])

    def test_brief_to_done_and_ok(self):
        ask = Ask(PLAN, f"```python\n{CODE}```", "OK")
        out = self.render(ask)
        self.assertEqual(self.stages, ["plan", "code", "check", "render"])
        self.assertEqual([m for m, _ in self.ran], [("--check",), ()])  # 렌더는 한 번만
        self.assertEqual(manim_run.split_note(self.ran[-1][1])[1], {"nudges": {"3:가": [[0, 0.1, 0.0]]}, "beats": [3.0]})
        self.assertEqual((plain(out["code"]), out["plan"]["tools"], out["dur"]), (CODE.strip(), ["plot"], 3.0))
        self.assertEqual(set(out), {"file", "poster", "dur", "sections", "cues", "code", "plan"})
        self.assertIn("개념 영상: 4~6장", ask.calls[0][0])
        self.assertIn("설명 글", ask.calls[0][0])
        self.assertIn("class Lesson(Film)", ask.calls[1][0])
        self.assertEqual(ask.calls[2][1], self.seen)
        self.no_sheets()

    def test_review_fixes(self):
        out = self.render(Ask(PLAN, CODE, CODE2))
        self.assertEqual((plain(out["code"]), out["file"]), (CODE2.strip(), manim.key(fig(out["code"])) + ".mp4"))
        self.no_sheets()
        self.assertEqual(plain(self.render(Ask(PLAN, CODE, EDIT.format("self.wait(1)", "self.wait(3)")))["code"]), CODE3.strip())

    def test_broken_review_fix_keeps_the_first_code(self):
        self.bad = {CODE2.strip()}
        out = self.render(Ask(PLAN, CODE, CODE2, "?"))
        self.assertEqual(plain(out["code"]), CODE.strip())
        self.no_sheets()

    def test_left_issues_are_tidied_until_better(self):
        self.issues = {CODE.strip(): [{"beat": 1, "dur": 9, "what": "겹침"}], CODE2.strip(): [{"beat": 1, "dur": 2, "what": "겹침"}]}
        ask = Ask(PLAN, CODE, "OK", CODE2, CODE3)
        self.assertEqual(plain(self.render(ask)["code"]), CODE3.strip())
        self.assertEqual(ask.calls[3][1], [])  # 자리 문제만 고칠 때는 그림을 다시 보내지 않는다
        self.issues[CODE3.strip()] = [{"beat": 1, "dur": 5, "what": "겹침"}]
        self.assertEqual(plain(self.render(Ask(PLAN, CODE, "OK", CODE2, CODE3))["code"]), CODE2.strip())

    def test_apply_edits(self):
        code = "class Lesson(Film):\n    def construct(self):\n        a = 1\n        self.wait(1)\n        self.wait(1)\n"
        got = director.apply(code, EDIT.format("  3|         a = 1", "        a = 2\n        b = 3"))
        self.assertIn("        a = 2\n        b = 3\n        self.wait(1)", got)
        self.assertIn("        a = 5\n", director.apply(code, EDIT.format("a = 1", "a = 5")))  # 들여쓰기를 빠뜨린 답
        self.assertNotIn("a = 1", director.apply(code, EDIT.format("        a = 1", "")))
        for lost in ("        self.wait(1)", "        없는 줄"):  # 두 곳이거나 없으면 손대지 않는다
            self.assertIsNone(director.apply(code, EDIT.format(lost, "x")))
        self.assertIsNone(director.apply(code, "OK"))

    def test_blind_model_reviews_only_with_issues(self):
        ask = Ask(PLAN, CODE)
        self.render(ask, see=False)
        self.assertEqual(len(ask.calls), 2)
        asked = Ask("OK")
        result = {"issues": [{"beat": 1, "what": "겹침"}]}
        self.assertIsNone(director.review(CODE, PLAN, result, self.out, {"ask": asked, "see": lambda p: None}))
        self.assertIn("겹침", asked.calls[0][0])

    def test_fixes_three_times_then_fails(self):
        self.bad = {CODE.strip(), CODE2.strip()}
        self.assertEqual(plain(self.render(Ask(PLAN, CODE, CODE2, CODE3, "OK"))["code"]), CODE3.strip())
        self.bad.add(CODE3.strip())
        with self.assertRaisesRegex(RuntimeError, "boom"):
            self.render(Ask(PLAN, CODE, CODE2, CODE3, CODE2))

    def test_unusable_code_is_asked_once_more(self):
        self.assertEqual(plain(self.render(Ask(PLAN, "못 하겠습니다", CODE, "OK"))["code"]), CODE.strip())
        long = CODE + "#" * manim.MAX_CODE
        with self.assertRaises(RuntimeError):
            self.render(Ask(PLAN, long, long))

    def test_old_code_is_not_planned_or_reviewed(self):
        ask = Ask()
        out = self.render(ask, fig())
        self.assertEqual((ask.calls, self.stages, plain(out["code"])), ([], ["check", "render"], CODE.strip()))
        self.assertNotIn("plan", out)
        self.no_sheets()

    def test_cancel_and_bad_plan(self):
        with self.assertRaises(Cancelled):
            self.render(Ask(PLAN, CODE, Cancelled()))
        with self.assertRaises(RuntimeError):
            self.render(Ask("{깨진", {"beats": []}))


class SourceTest(Base):
    def test_brief_and_old_keys(self):
        self.assertEqual(manim.key(fig()), visuals.fingerprint("manim", CODE))
        self.assertEqual(manim.key({**fig(), "brief": BRIEF}), manim.key(fig()))
        self.assertNotEqual(manim.key(brief_fig()), manim.key({**brief_fig(), "brief": {**BRIEF, "goal": "x"}}))
        out = visuals.normalize({**brief_fig(), "brief": {"question": "가" * 300, "show": "나" * 500}, "plan": {}, "render": {}})
        self.assertEqual((len(out["brief"]["question"]), len(out["brief"]["show"]), out["brief"]["goal"]), (200, 400, ""))
        self.assertEqual(set(out), {"kind", "alt", "brief"})
        self.assertIsNone(visuals.normalize({"kind": "manim", "brief": {"show": "x"}}))

    def test_brief_scene_saves_plan_code_and_render(self):
        files.update_lesson(self.ws, PID, lambda d: (
            next(s for s in d["scenes"] if s["id"] == self.sid).update(fig=brief_fig()), d)[1])
        done = {"file": "m.mp4", "dur": 2.0, "sections": [], "cues": [], "code": CODE, "plan": PLAN, "sheet": "s.png"}
        with fake_kind(lambda *a: dict(done)):
            visuals.run(self.ws, PID, self.sid, {})
        got = self.get()
        self.assertEqual((got["code"], got["plan"], got["render"]["state"], got["render"]["key"]), (CODE, PLAN, "done", manim.key(got)))
        self.assertNotIn("sheet", got["render"])
        self.assertFalse(visuals.needs_render(got))

    def test_fresh_drops_made_source_and_gives_old_code_a_brief(self):
        visuals.fresh(self.ws, PID, self.sid)
        got = self.get()
        self.assertEqual((got["brief"]["question"], "code" in got), ("그림", False))


class FilmTest(Base):
    def setUp(self):
        super().setUp()
        self.cid = files.load_lesson(self.ws, PID)["concept"]

    def concept(self):
        return files.concepts(self.ws)[self.cid]

    def test_ensure_film_once_and_false(self):
        n = len(self.concept()["scenes"])
        self.assertTrue(visuals.ensure_film(self.ws, self.cid))
        self.assertFalse(visuals.ensure_film(self.ws, self.cid))
        film = self.concept()["scenes"][0]
        self.assertEqual((film["id"], len(self.concept()["scenes"]), film["title"]), ("film", n + 1, self.concept()["name"]))
        self.assertEqual(film["fig"]["brief"]["question"], self.concept()["one"])
        edits.apply(self.ws, PID, [{"op": "remove", "scene": "concept/film"}])
        self.assertIs(self.concept()["film"], False)
        self.assertFalse(visuals.ensure_film(self.ws, self.cid))
        self.assertTrue(visuals.ensure_film(self.ws, self.cid, force=True))
        self.assertNotIn("film", self.concept())

    def test_new_concept_film(self):
        scenes = [{"id": i, "title": i, "body": ["x"]} for i in ("film", "b", "c")]

        def made(extra):
            raw = {"new": {"name": "새 개념", "one": "뜻", "scenes": scenes, **extra}}
            return normalize._concept(raw, PID, {})[1]

        film = {"title": "왜", "body": ["a", "b", "c"], "alt": "그림", "brief": BRIEF}
        out = made({"film": film})
        self.assertEqual([s["id"] for s in out["scenes"]], ["film", "film2", "b", "c"])
        self.assertEqual((out["scenes"][0]["body"], out["scenes"][0]["fig"]["brief"], out["short"]["title"]), (["a", "b"], BRIEF, "film"))
        self.assertIs(made({"film": None})["film"], False)
        for extra in ({}, {"film": {"title": "x"}}):
            out = made(extra)
            self.assertEqual((len(out["scenes"]), "film" in out), (3, False))

    def test_prompt_asks_for_film_only_when_on(self):
        problem = files.problem(self.ws, PID)
        self.assertIn('"film"', prompts.lesson(problem, [], "", "한국어", film=True))
        self.assertNotIn("film", prompts.lesson(problem, [], "", "한국어"))

    def test_about_and_see(self):
        visuals.ensure_film(self.ws, self.cid)
        self.assertIn(self.concept()["name"], generate.about(self.ws, PID, "concept/film"))
        text = generate.about(self.ws, PID, self.sid)
        self.assertIn("문제", text)
        self.assertLessEqual(len(text), 4000)
        path = self.ws.root / "study" / "a.png"
        self.assertIsNone(generate.see(self.ws, {"engine": "other"}, path))
        self.assertEqual(generate.see(self.ws, {"engine": "codex"}, path)[1], [path])
        self.assertEqual(generate.see(self.ws, {"engine": "openai", "openai": {}}, path)[1], [path])


class QueueTest(Base):
    def setUp(self):
        super().setUp()
        self.cid = files.load_lesson(self.ws, PID)["concept"]
        self.other = "p012-02"
        files.save_lesson(self.ws, {**files.load_lesson(self.ws, PID), "id": self.other, "scenes": []}, None)
        files.update_lesson(self.ws, PID, lambda d: (next(s for s in d["scenes"] if s["id"] == self.sid).update(fig=None), d)[1])
        visuals.ensure_film(self.ws, self.cid)
        self.release, self.staged, self.ran = threading.Event(), threading.Event(), []
        self.addCleanup(self.release.set)

        def render(ws, f, out_dir, ctx):
            self.ran.append(ctx["scene"])
            ctx["stage"]("plan")
            self.staged.set()
            self.release.wait(5)
            return {"file": "a.mp4", "sections": []}

        for p in (fake_kind(render),
                  patch.object(StudyJobs, "_engine", lambda self, *a: ({"engine": "claude"}, {"model": "M", "effort": ""})),
                  patch("easyread.study.jobs.chat_models.models", lambda cfg: [MODEL]),
                  patch.object(generate, "scan_page", lambda *a, **k: None)):
            p.start()
            self.addCleanup(p.stop)
        self.jobs = StudyJobs(FakeLib(self.ws))

    def test_one_job_per_concept_with_stage_and_not_blocking(self):
        (job,) = self.jobs.render_pending(self.ws, PID)
        self.assertEqual((job["key"], job["concept"]), (f"{PID}/concept/film", self.cid))
        self.assertTrue(self.staged.wait(5))
        self.assertEqual(self.jobs.list(DOC)[0]["stage"], "plan")
        self.assertEqual(self.jobs.render_pending(self.ws, self.other), [])
        scans = self.jobs.submit(self.ws, "scan", ["12", "13"])
        for scan in scans:  # 영상이 도는 동안에도 다른 작업은 간다
            self.assertEqual(wait_for(self.jobs, DOC, scan["id"])["state"], "done")
        self.release.set()
        self.assertEqual(wait_for(self.jobs, DOC, job["id"])["stage"], "")
        self.assertEqual(self.ran, ["concept/film"])

    def test_queued_concept_job_is_shared(self):
        with patch.object(self.jobs.render_queue, "put", lambda item: None):
            (a,) = self.jobs.render_pending(self.ws, PID)
            (b,) = self.jobs.submit(self.ws, "render", [f"{self.other}/concept/film"])
        self.assertEqual(a["id"], b["id"])


if __name__ == "__main__":
    unittest.main()
