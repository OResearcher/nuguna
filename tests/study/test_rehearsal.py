"""예행연습（kit/watch.py, manim_run --check）과 나눠 그리기, 내장한 Manim 설명서（manual.py）. Manim 이 없으면 건너뛴다."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path
from unittest.mock import patch

from easyread.study.visuals import manim_run, manual

ROOT = Path(__file__).resolve().parents[2]
# 두 글자가 2초 동안 겹치고, 식은 바뀐 뒤에도 축 숫자 위에 있다. 장은 셋.
CROWDED = '''
class Lesson(Film):
    def construct(self):
        self.beat("하나", "처음")
        a = T("시간의 말").move_to([0, 2, 0])
        b = T("누르는 빠르기").move_to([0.4, 2.1, 0])
        self.play(FadeIn(a), FadeIn(b), run_time=0.5)
        self.wait(2)
        self.beat("둘", "가운데")
        axis = Plot(x=(0, 4, 1), y=(0, 1, 1), width=6, height=2, at=[0, -1, 0])
        f = Formula("e^{-t}").move_to(axis.p(2, 0) + DOWN * 0.3)
        self.play(FadeIn(axis), FadeIn(f), run_time=0.5)
        self.wait(1)
        g = Formula("e^{-st}").move_to(f)
        self.play(Morph(f, g), run_time=0.5)
        self.beat("셋", "끝")
        self.play(b.animate.move_to([0, 3, 0]), run_time=0.5)
        self.wait(1)
'''


def run(code, out, *mode):
    out = Path(out)
    work = Path(tempfile.mkdtemp(dir=out))
    (work / "lesson.py").write_text(code, encoding="utf-8")
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONPATH": str(ROOT)}
    done = subprocess.run([sys.executable, "-m", "easyread.study.visuals.manim_run", *mode, "lesson.py", str(out), "film"], cwd=work,
                          env=env, capture_output=True, text=True, encoding="utf-8", timeout=300)
    if done.returncode:
        raise RuntimeError(done.stderr[-1500:])
    return json.loads(done.stdout.strip().splitlines()[-1])


class NoteTest(unittest.TestCase):
    def test_note_round_trip(self):
        note = {"nudges": {"3:가": [[0, 0.1, 0.2]]}, "beats": [1.5]}
        code = manim_run.with_note(CROWDED, note)
        self.assertEqual(manim_run.split_note(code), (CROWDED.rstrip() + "\n", note))
        self.assertEqual(manim_run.with_note(code, note), code)  # 겹쳐 쌓이지 않는다
        self.assertEqual(manim_run.split_note(CROWDED), (CROWDED, {}))

    def test_shares_balance_the_longest(self):
        self.assertEqual(manim_run._shares([10, 10, 10, 30], 2), [(1, 3), (4, 4)])
        self.assertEqual(manim_run._shares([5, 5], 4), [(1, 1), (2, 2)])

    def test_draws_alone_when_parts_cannot_be_joined(self):
        def part(code_file, out, name, first=0, last=0):
            out.mkdir()
            (out / "part.mp4").write_bytes(b"alone")
            return {"file": "part.mp4", "dur": 4.0, "beats": [{"name": "하나", "at": 0.0}], "cues": []}

        with tempfile.TemporaryDirectory() as tmp:
            self.addCleanup(os.chdir, os.getcwd())
            os.chdir(tmp)
            Path("lesson.py").write_text(manim_run.with_note(CROWDED, {"beats": [2.0, 2.0]}), encoding="utf-8")
            with patch.object(manim_run, "_together", lambda *a: [(Path(tmp), {"file": "a"})] * 2), patch.object(manim_run, "part", part), \
                    patch.object(manim_run, "_join", side_effect=AttributeError("old PyAV")), patch.object(manim_run.os, "cpu_count", lambda: 8), \
                    patch("easyread.study.visuals.sheet.poster", lambda *a: None):
                done = manim_run.render(Path("lesson.py"), Path(tmp) / "out", "film")
            self.assertEqual(((Path(tmp) / "out" / "film.mp4").read_bytes(), done["dur"]), (b"alone", 4.0))
            os.chdir(ROOT)

    def test_manual_is_optional(self):
        with patch.dict(sys.modules, {"manim": None}):  # Manim 이 없는 곳
            self.assertEqual(manual.pages(["Brace"]), "")
            self.assertIsInstance(manual.about_error("NameError: Brace", "x = Brace(1)\n"), str)


@unittest.skipUnless(find_spec("manim"), "manim 이 없다")
class RehearsalTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.seen = run(CROWDED, cls.tmp.name, "--check")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_moves_crowded_letters_apart(self):
        nudges = self.seen["nudges"]
        self.assertEqual(self.seen["issues"], [])
        self.assertTrue({"5:시간의 말", "6:누르는 빠르기"} & set(nudges))
        self.assertIn("11:e^{-t}", nudges)                     # 식도 본다
        self.assertFalse([k for k in nudges if k.startswith("14:")])  # 바뀐 식은 앞 식을 따라간다
        self.assertFalse([k for k in nudges if k.startswith("10:")])  # 축의 숫자는 옮기지 않는다
        if "6:누르는 빠르기" in nudges:                       # 빈자리로 옮겨 간 뒤에는 그대로 둔다
            self.assertEqual(nudges["6:누르는 빠르기"][-1][1:], [0.0, 0.0])

    def test_sheet_has_the_chapters(self):
        from PIL import Image

        with Image.open(Path(self.tmp.name) / self.seen["sheet"]) as image:
            self.assertEqual(image.width, 1280)
        self.assertEqual([s["name"] for s in self.seen["sections"]], ["하나", "둘", "셋"])

    def test_parts_join_into_the_same_film(self):
        import av

        beats = [s["dur"] for s in self.seen["sections"]]
        films = [run(manim_run.with_note(CROWDED, {"nudges": self.seen["nudges"], **more}), self.tmp.name) for more in ({}, {"beats": beats})]
        self.assertEqual(films[0]["sections"], films[1]["sections"])
        self.assertEqual(films[0]["cues"], films[1]["cues"])
        with av.open(str(Path(self.tmp.name) / films[1]["file"])) as movie:
            frames = sum(1 for _ in movie.decode(video=0))
        self.assertAlmostEqual(frames / manim_run.FPS, films[1]["dur"], delta=0.1)

    def test_trace_survives_split_chapters(self):
        """앞 장에서 그은 자취는 남의 장을 건너뛴 프로세스에도 그대로 있어야 한다."""
        import av
        import numpy as np

        code = '''
class Lesson(Film):
    def construct(self):
        self.beat("하나", "긋기")
        dot = Dot([-3, 0, 0], color=GOLD)
        trail = TracedPath(dot.get_center, stroke_color=GOLD, stroke_width=20)
        self.add(trail, dot)
        self.play(MoveAlongPath(dot, ArcBetweenPoints([-3, 0, 0], [3, 0, 0], angle=-PI)), run_time=1)
        self.beat("둘", "남은 자취")
        self.wait(1)
'''
        lit = []
        for note in ({}, {"beats": [1.0, 1.0]}):
            done = run(manim_run.with_note(code, note) if note else code, self.tmp.name)
            with av.open(str(Path(self.tmp.name) / done["file"])) as movie:
                last = [f for f in movie.decode(video=0)][-1].to_ndarray(format="rgb24").astype(int)
            lit.append(int(np.count_nonzero(last[:, :, 0] - last[:, :, 2] > 60)))
        self.assertGreater(lit[0], 5000)
        self.assertAlmostEqual(lit[1], lit[0], delta=lit[0] * 0.05)

    def test_bottom_of_the_picture_is_free(self):
        """자막은 영상 밖 아래에 나온다: 화면 아래 끝 글자는 그대로 둔다."""
        seen = run(CROWDED.replace("[0, 2, 0]", "[0, -3.5, 0]"), self.tmp.name, "--check")
        self.assertFalse([k for k in seen["nudges"] if k.startswith("5:")])

    def test_left_issues_name_the_lines(self):
        stuck = CROWDED.replace("self.wait(2)", "c = Square(6).set_fill(GOLD, 1); self.add(c); self.wait(2); self.remove(c)")
        issues = run(stuck, self.tmp.name, "--check")["issues"]
        self.assertTrue(any("행): 8행의 면에 가려집니다" in i["what"] and i["beat"] == 1 for i in issues), issues)

    def test_errors_point_at_the_lesson_line(self):
        with self.assertRaisesRegex(RuntimeError, r'lesson\.py", line 7'):
            run(CROWDED.replace("FadeIn(a), FadeIn(b)", "FadeIn(a), FadeInn(b)"), self.tmp.name, "--check")


@unittest.skipUnless(find_spec("manim"), "manim 이 없다")
class ManualTest(unittest.TestCase):
    def test_every_listed_name_has_its_official_page(self):
        for name in manual.names():
            self.assertGreater(len(manual.pages([name])), 60, name)
        self.assertEqual(manual.pages(["없는것", "os", "a.b"]), "")

    def test_pages_are_short_and_free_of_latex(self):
        page = manual.pages(["Brace"])
        self.assertIn("class BraceExample", page)
        self.assertNotIn(".. manim::", page)
        for name in manual.names():
            page = manual.pages([name])
            self.assertLess(len(page), 2600, name)
            self.assertNotIn("MathTex(", page, name)

    def test_gallery_and_errors(self):
        self.assertIn("Intersection(", manual.gallery(["Intersection"])[0])
        code = "from manim import *\nx = Brace(1, foo=2)\n"
        self.assertIn("## Brace", manual.about_error('File "lesson.py", line 2, in <module>\nTypeError: foo', code))


if __name__ == "__main__":
    unittest.main()
