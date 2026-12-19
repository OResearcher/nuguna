"""장면 코드를 쓰는 AI 와의 주고받기(visuals/film/coding.py), 그리고 brief 그림·개념 영상의 저장과 작업 큐. AI 는 가짜다."""
import json
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.study import edits, files, generate, normalize, prompts, visuals
from easyread.study.jobs import StudyJobs
from easyread.study.visuals import manim
from easyread.study.visuals.film import coding
from easyread.study.visuals.film.model import Issue, Script
from tests.study.test_study_jobs import MODEL, FakeLib, wait_for
from tests.study.test_visuals_manim import CODE, CODE2, DOC, PID, Base, fake_kind, fig

BRIEF = {"question": "왜 63% 인가", "show": "곡선", "goal": "시정수"}
PLAN = {"question": "왜", "picture": "곡선"}
EDIT = "고쳤습니다.\n<<<<\n{}\n====\n{}\n>>>>"
SCRIPT = Script.from_json({"question": "왜 63% 인가", "answer": "남은 만큼만 채워서", "order": ["b", "a"],
                           "nodes": [{"id": "a", "title": "남은 만큼", "say": "남은 것만 채워요", "change": "토막이 준다"},
                                     {"id": "b", "title": "점 하나", "say": "점을 봐요", "change": "점이 오른다"}]})


def brief_fig():
    return {"kind": "manim", "alt": "그림", "brief": dict(BRIEF)}


class Ask:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def __call__(self, prompt, images=()):
        self.calls.append((prompt, list(images)))
        return self.answers.pop(0)


class CodingTest(unittest.TestCase):
    def test_write_lists_chapters_and_asks_once_more(self):
        ask = Ask("못 하겠습니다", f"```python\n{CODE}```")
        self.assertEqual(coding.write(SCRIPT, {"ask": ask}), CODE.strip())
        prompt = ask.calls[0][0]
        at = [prompt.index(line) for line in ('1. "물음" — 왜 63% 인가', '2. "점 하나" — 점을 봐요 — 점이 오른다',
                                              '3. "남은 만큼" — 남은 것만 채워요 — 토막이 준다', '4. "답" — 남은 만큼만 채워서')]
        self.assertEqual(at, sorted(at))
        with self.assertRaises(RuntimeError):
            coding.write(SCRIPT, {"ask": Ask("?", "class Lesson(Film):\n" + "#" * manim.MAX_CODE)})

    def test_mend_takes_edits_and_rejects_the_rest(self):
        fixed = coding.mend(CODE, 'lesson.py", line 3: boom', {"ask": Ask(EDIT.format("self.wait(1)", "self.wait(3)"))})
        self.assertIn("self.wait(3)", fixed)
        self.assertIsNone(coding.mend(CODE, "boom", {"ask": Ask("모르겠습니다")}))

    def test_apply_edits(self):
        code = "class Lesson(Film):\n    def construct(self):\n        a = 1\n        self.wait(1)\n        self.wait(1)\n"
        got = coding.apply(code, EDIT.format("  3|         a = 1", "        a = 2\n        b = 3"))
        self.assertIn("        a = 2\n        b = 3\n        self.wait(1)", got)
        self.assertIn("        a = 5\n", coding.apply(code, EDIT.format("a = 1", "a = 5")))  # 들여쓰기를 빠뜨린 답
        self.assertNotIn("a = 1", coding.apply(code, EDIT.format("        a = 1", "")))
        for lost in ("        self.wait(1)", "        없는 줄"):  # 두 곳이거나 없으면 손대지 않는다
            self.assertIsNone(coding.apply(code, EDIT.format(lost, "x")))
        self.assertIsNone(coding.apply(code, "OK"))

    def test_review_needs_a_picture_or_an_issue(self):
        blind = {"see": lambda p: None, "ask": Ask()}
        self.assertIsNone(coding.review(CODE, SCRIPT, [], Path("s.png"), blind))
        self.assertEqual(blind["ask"].calls, [])
        ask = Ask("OK")
        self.assertIsNone(coding.review(CODE, SCRIPT, [Issue("layout", "글자가 겹칩니다", beat=2)], None, {"ask": ask}))
        self.assertIn("글자가 겹칩니다", ask.calls[0][0])
        ask = Ask(CODE2)
        see = {"see": lambda p: ("첨부한 그림을 보세요.", [p]), "ask": ask}
        self.assertEqual(coding.review(CODE, SCRIPT, [], Path("s.png"), see), CODE2.strip())
        self.assertEqual(ask.calls[0][1], [Path("s.png")])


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
