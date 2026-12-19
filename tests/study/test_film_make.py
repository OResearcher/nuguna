"""brief → 대본 → 코드 → 렌더를 잇는 곳(visuals/manim.py 의 Film)과 개념 영상. AI 와 실행기는 가짜다."""
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.engines.engines import Cancelled
from easyread.study import edits, files, generate, normalize, prompts, visuals
from easyread.study.jobs import StudyJobs
from easyread.study.visuals import manim
from easyread.study.visuals.film import checks, coding, scripting
from easyread.study.visuals.film.model import Issue, Script
from tests.study.test_study_jobs import MODEL, FakeLib, wait_for
from tests.study.test_visuals_manim import CODE, CODE2, DOC, PID, Base, fake_kind, fig

BRIEF = {"question": "왜 63% 인가", "show": "곡선", "goal": "시정수"}
PLAN = {"question": "왜", "nodes": [{"id": "a", "title": "하나", "say": "봐요", "change": "곡선"}]}
CODE3 = CODE.replace("wait(1)", "wait(3)")


def brief_fig():
    return {"kind": "manim", "alt": "그림", "brief": dict(BRIEF)}


def script(question="왜"):
    return Script.from_json({**PLAN, "question": question})


class FlowTest(Base):
    """대본·코드·검사·실행기를 모두 가짜로 두고 순서와 고르는 법만 본다."""

    def setUp(self):
        super().setUp()
        self.out = files.media_dir(self.ws)
        self.ran, self.stages, self.bad = [], [], set()
        self.issues = {}    # 코드나 대본의 물음 → 무게
        self.reviews, self.mends, self.sheets = [], [], []

        def run_scene(code, out_dir, name, cancel=None, timeout=0, mode=(), files=None):
            self.ran.append((mode, code, files))
            if code in self.bad:
                raise RuntimeError("boom")
            issues = [{"check": "layout", "what": "겹침", "dur": self.issues[code]}] if code in self.issues else []
            if mode:
                (Path(out_dir) / f"{name}-sheet.png").write_bytes(b"x")
                return {"dur": 3.0, "sections": [], "issues": issues, "sheet": f"{name}-sheet.png"}
            return {"file": f"{name}.mp4", "poster": "p.jpg", "dur": 3.0, "sections": [], "cues": [], "issues": issues}

        def review(code, script, issues, sheet, ctx):
            self.sheets.append(sheet)
            self.assertTrue(sheet.is_file())
            answer = self.reviews.pop(0)
            if isinstance(answer, BaseException):
                raise answer
            return answer

        def check(at, subject):
            weight = self.issues.get(subject.script.question) if at == "script" else 0
            return [Issue("numbers", "틀림", dur=weight)] if weight else []

        for target, name, fake in ((manim, "run_scene", run_scene), (checks, "run", check), (scripting, "write", lambda fig, ctx: script()),
                                   (scripting, "mend", lambda s, issues, ctx: script("고침")), (coding, "write", lambda s, ctx: CODE),
                                   (coding, "mend", lambda code, error, ctx: self.mends.pop(0) if self.mends else None), (coding, "review", review)):
            p = patch.object(target, name, fake)
            p.start()
            self.addCleanup(p.stop)

    def render(self, f=None):
        out = manim.render(self.ws, f or brief_fig(), self.out, {"ask": lambda *a: "", "stage": self.stages.append, "scene": "concept/film"})
        self.assertEqual(list(self.out.glob("*.png")) + list((self.out.parent / "work").glob("*.png")), [])
        return out

    def test_one_dry_run_and_one_render(self):
        self.reviews = [None]
        out = self.render()
        self.assertEqual(self.stages, ["plan", "code", "render"])
        self.assertEqual([m for m, *_ in self.ran], [("--dry",), ()])
        self.assertEqual(set(self.ran[-1][2]), {"script.json", "dry.json"})
        self.assertEqual((out["code"], out["plan"]["question"], out["issues"]), (CODE, "왜", []))
        self.assertIn("work", self.sheets[0].parts)

    def test_script_is_mended_once_when_it_gets_better(self):
        self.issues, self.reviews = {"왜": 3, "고침": 1}, [None, None]
        out = self.render()
        self.assertEqual((out["plan"]["question"], len(out["issues"])), ("고침", 1))  # 남은 문제는 화면까지 간다
        self.issues["고침"] = 3
        self.assertEqual(self.render()["plan"]["question"], "왜")

    def test_review_is_kept_only_when_it_runs_and_is_not_worse(self):
        self.reviews = [CODE2]
        self.assertEqual(self.render()["code"], CODE2)
        self.issues, self.reviews = {CODE: 2, CODE2: 5}, [CODE2]
        self.assertEqual(self.render()["code"], CODE)
        self.issues, self.bad, self.reviews = {}, {CODE2}, [CODE2, RuntimeError("모델 오류")]
        self.assertEqual(self.render()["code"], CODE)
        self.assertEqual(self.render()["code"], CODE)

    def test_errors_are_mended_twice_then_raised(self):
        self.bad, self.mends, self.reviews = {CODE, CODE2}, [CODE2, CODE3], [None]
        self.assertEqual(self.render()["code"], CODE3)
        self.bad.add(CODE3)
        self.mends = [CODE2, CODE3, CODE]
        with self.assertRaisesRegex(RuntimeError, "boom"):
            self.render()

    def test_old_code_is_only_drawn(self):
        out = self.render(fig())
        self.assertEqual((self.stages, out["code"], "plan" in out), (["code", "render"], CODE, False))

    def test_cancel_goes_through(self):
        self.reviews = [Cancelled()]
        with self.assertRaises(Cancelled):
            manim.render(self.ws, brief_fig(), self.out, {"ask": lambda *a: ""})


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
        done = {"file": "m.mp4", "dur": 2.0, "sections": [], "cues": [], "issues": [], "code": CODE, "plan": PLAN, "sheet": "s.png"}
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


class ContextTest(Base):
    def test_known_films_and_the_answer(self):
        mine = files.load_lesson(self.ws, PID)["concept"]
        files.save_lesson(self.ws, {**files.load_lesson(self.ws, PID), "id": "p012-02"}, {"id": "c-other", "name": "다른 개념", "one": "뜻", "scenes": []})
        self.assertEqual(generate.film_context(self.ws, PID, self.sid)["known"], [])
        for cid in (mine, "c-other"):
            visuals.ensure_film(self.ws, cid)
        got = generate.film_context(self.ws, PID, "concept/film")
        self.assertEqual(got, {"known": [{"id": "c-other", "name": "다른 개념", "one": "뜻"}], "answer": ""})
        with patch.object(files, "problem", lambda ws, pid: {"choices": ["3 A", "5.77 A"], "answer": {"no": 2, "text": ""}}):
            self.assertEqual(generate.film_context(self.ws, PID, self.sid)["answer"], "5.77 A")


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
