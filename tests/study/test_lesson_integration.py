"""새 해설의 실제 생성 입구, 저장, 사용자 편집, 미디어 연결 검사."""
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.library.store import Workspace
from easyread.study import edits, files, generate, visuals
from easyread.study.meter import StudyMeter
from easyread.study.teach import experiments, laplace
from tests.study import sample
from tests.study.test_narrative import Fake, PROBLEM


class LessonIntegration(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.ws = Workspace(sample.make(Path(home.name)))
        lang = patch.object(generate, "_lang", return_value="韩语（한국어）")
        lang.start()
        self.addCleanup(lang.stop)

    def make(self, pid, teacher=None, cancel=None):
        def reply(cfg, prompt, cwd, images, flag, meter):
            self.assertIsNotNone(teacher, "reviewed RL should not invoke a model")
            meter.add(input=100, cached=25, output=15)
            return json.dumps(teacher(prompt, bool(images)), ensure_ascii=False)

        meter = StudyMeter("claude")
        with patch.object(generate.engines, "run", reply):
            generate.make_lesson(self.ws, pid, {"engine": "claude", "claude": {}}, {"model": "test"},
                                 cancel or threading.Event(), meter)
        return files.load_lesson(self.ws, pid), meter.report()

    def test_book_to_experiment_to_film_and_undo(self):
        doc, report = self.make("p012-01")
        self.assertEqual(report["usage"]["attempts"], 0)
        self.assertEqual(doc["goal"]["no"], 2)
        frames = doc["explanation"]["experiment"]["frames"]
        self.assertEqual([float(f["time"]) for f in frames], [4, 4, 2])
        self.assertEqual([float(f["height"]) for f in frames], [100, 200, 50])
        self.assertAlmostEqual(float(frames[0]["actual"]), 63.212, places=3)
        self.assertEqual(frames[0]["x"], frames[1]["x"])
        self.assertTrue(visuals.lesson_film(self.ws, doc["id"]))
        stored = files.load_lesson(self.ws, doc["id"])
        film = next(s for s in stored["scenes"] if s["id"] == "film")
        self.assertEqual(film["fig"]["rise"]["frames"], frames)
        op = {"op": "edit", "scene": doc["scenes"][0]["id"], "body": ["직접 고친 설명"]}
        edit = edits.apply(self.ws, doc["id"], [op])
        self.assertNotIn("experiment", edit["lesson"]["explanation"])
        self.assertFalse(visuals.has_film(edit["lesson"]))
        restored = edits.undo(self.ws, doc["id"], edit["version"])
        self.assertEqual(restored["lesson"]["explanation"], doc["explanation"])
        inverse, _ = self.make("p012-02")
        self.assertEqual(inverse["goal"]["no"], 4)
        self.assertEqual(inverse["explanation"]["values"]["L"], .5)

    def test_ordinary_problem_uses_three_calls_and_preserves_newer_edit(self):
        pid = "p012-03"
        p = {**files.problem(self.ws, pid), **PROBLEM}
        with patch.object(files, "problem", return_value=p):
            doc, report = self.make(pid, Fake())
            self.assertEqual(set(report["stages"]), {"plan", "write", "review"})
            self.assertEqual(report["usage"]["total"], 345)
            self.assertEqual(doc["scenes"][1]["fig"]["kind"], "lines")
            self.assertEqual(doc["explanation"]["basis"]["calc"]["needs"], ["rate"])

            def change(prompt):
                files.update_lesson(self.ws, pid, lambda old: {**old, "at": "user edit"})
                return {"issues": []}

            with self.assertRaisesRegex(ValueError, "changed"):
                self.make(pid, Fake(review_raw=change))
            self.assertEqual(files.load_lesson(self.ws, pid)["at"], "user edit")

    def test_rejected_manuscript_keeps_previous_lesson(self):
        pid = "p012-01"
        original = files.load_lesson(self.ws, pid)
        p = {**files.problem(self.ws, pid), **PROBLEM}
        issue = {"issues": [{"kind": "missing", "n": 2, "what": "근거 누락"}]}
        with patch.object(files, "problem", return_value=p):
            with self.assertRaisesRegex(ValueError, "근거 누락"):
                self.make(pid, Fake(review_raw=issue, repair_raw={"change": []}, recheck_raw=issue))
        self.assertEqual(files.load_lesson(self.ws, pid), original)
        work = files.folder(self.ws) / "work" / ("lesson-" + pid)
        self.assertEqual({path.stem for path in work.iterdir()}, {"plan", "feedback"})
        teacher = Fake()
        with patch.object(files, "problem", return_value=p):
            self.make(pid, teacher)
        self.assertEqual([s for s, _ in teacher.calls], ["write", "review"])
        self.assertIn("근거 누락", teacher.prompts[0][1])
        self.assertFalse(work.exists())

    def test_partial_fractions_share_web_and_movie_samples(self):
        pid = "p012-01"
        choices = ["$-0.25+0.5e^{-7t}+2.25e^{-8t}$", "$1.25+2e^{-7t}-2.25e^{-8t}$"]
        p = {**files.problem(self.ws, pid), "choices": choices, "answer": {"no": 2, "from": "book"},
             "text": r"$F(s)=\frac{(s+5)(s+14)}{s(s+7)(s+8)}$의 역 라플라스 변환은?"}
        with patch.object(files, "problem", return_value=p):
            doc, usage = self.make(pid)
        self.assertEqual(usage["usage"]["attempts"], 0)
        self.assertEqual(doc["goal"], {"no": 2, "text": choices[1]})
        trace = doc["explanation"]["experiment"]
        self.assertEqual(trace["frames"][0], [0, 1.25, 2, -2.25, 1])
        for x, a, b, c, total in trace["frames"]:
            self.assertAlmostEqual(a + b + c, total, delta=.00002)
        self.assertTrue(visuals.lesson_film(self.ws, pid))
        film = next(s for s in files.load_lesson(self.ws, pid)["scenes"] if s["id"] == "film")
        self.assertEqual(film["fig"]["rise"], trace)
        self.assertIsNone(laplace.build({**p, "choices": choices[::-1]}))
        self.assertIsNone(laplace.build({**p, "choices": [choices[1]] * 2}))
        self.assertIsNone(laplace.build({**p, "text": p["text"].replace("+8", "+7")}))
        variant = {**p, "text": r"\frac{(s+2)(s+3)}{s(s+1)(s+4)}의 역라플라스 변환은?",
                   "choices": [choices[0], "$1.5+0.166666e^{-4t}-0.666666e^{-1t}$"]}
        self.assertIsNone(laplace.build(variant))
        variant.update(text=r"\frac{(s+3)(s+4)}{s(s+1)(s+2)}의 역라플라스 변환은?",
                       choices=[choices[0], "$6+e^{-2t}-6e^{-1t}$"])
        text, _, _ = laplace.build(variant)
        self.assertEqual(text["mine"]["no"], 2)
        self.assertIn("$6+e^{-2t}-6e^{-1t}$", text["scenes"][0]["body"][0])

    def test_field_direction_uses_current_not_camera(self):
        details = {"rule": "narrative"}
        experiments.attach({"text": "코일의 전류와 자기장 방향은?"}, details, "한국어")
        self.assertEqual([s["right"] for s in details["experiment"]["frames"]], [True, False])
