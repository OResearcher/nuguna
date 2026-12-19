"""장면 실행기(manim_run): 시운전, 장마다 함께 그리기, 그리며 본 것. Manim 이 없으면 건너뛴다."""
import json
import os
import pickle
import subprocess
import sys
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path
from unittest.mock import patch

from easyread.study.visuals import manim_run
from easyread.study.visuals.film import checks
from easyread.study.visuals.film.model import Fact, Script

ROOT = Path(__file__).resolve().parents[2]
# 첫 장: 글자 둘이 2초 겹치고, 눈금 숫자 위로 격자선이 지나간다. 둘째 장: 식과 잰 값.
CROWDED = '''
class Lesson(Film):
    def construct(self):
        self.beat("하나", "처음")
        a = T("시간의 말").move_to([0, 2, 0])
        b = T("누르는 빠르기").move_to([0.4, 2.1, 0])
        n = T("2").move_to([-4, -2, 0])
        self.add(Line([-6, -2, 0], [-2, -2, 0]))
        self.play(FadeIn(a), FadeIn(b), FadeIn(n), run_time=0.5)
        self.wait(2)
        self.beat("둘", "끝")
        self.play(FadeOut(a), FadeOut(b), FadeIn(Formula("e^{-t}")), run_time=0.5)
        self.measure("decay", 0.55)
        self.wait(1)
'''
SCRIPT = {"question": "왜", "nodes": [{"id": "a", "title": "하나"}],
          "facts": [{"id": "decay", "say": "남은 값", "expr": "exp(-1)", "value": 0.37}]}
# 앞 장에서 값을 따라 움직인 점의 자취가 다음 장에 남는다
TRACE = '''
class Lesson(Film):
    def construct(self):
        self.beat("하나", "긋기")
        t = ValueTracker(0)
        dot = always_redraw(lambda: Dot([-3 + 6 * t.get_value(), 2 * np.sin(PI * t.get_value()), 0], color=GOLD))
        self.add(TracedPath(dot.get_center, stroke_color=GOLD, stroke_width=20), dot)
        self.play(t.animate.set_value(1), run_time=1)
        self.beat("둘", "남은 자취")
        self.play(FadeIn(T("위").move_to([3, 3, 0]), T("아래").move_to([3.1, 3, 0])), run_time=0.2)
        self.wait(1)
'''


def run(code, out, *mode, files=None):
    out = Path(out)
    work = Path(tempfile.mkdtemp(dir=out))
    (work / "lesson.py").write_text(code, encoding="utf-8")
    for name, value in (files or {}).items():
        (work / name).write_text(json.dumps(value), encoding="utf-8")
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONPATH": str(ROOT), "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1"}
    done = subprocess.run([sys.executable, "-m", "easyread.study.visuals.manim_run", *mode, "lesson.py", str(out), "film"], cwd=work,
                          env=env, capture_output=True, text=True, encoding="utf-8", timeout=300)
    if done.returncode:
        raise RuntimeError(done.stderr[-1500:])
    assert "parts:" not in done.stderr, done.stderr[-1500:]  # 나눠 그리지 못해 혼자 그렸다
    return json.loads(done.stdout.strip().splitlines()[-1])


class RunnerTest(unittest.TestCase):
    def test_every_chapter_with_movement_is_one_job(self):
        jobs = manim_run._jobs([0, 3, 0, 5, 0])
        self.assertEqual([(a, b) for a, b, _ in jobs], [(1, 2), (3, 10 ** 6)])

    def test_draws_alone_when_parts_cannot_be_joined(self):
        def part(code_file, out, name, first=1, last=0):
            out.mkdir()
            (out / "part.mp4").write_bytes(b"alone")
            (out / "seen.pickle").write_bytes(pickle.dumps((watch.Watch(), [])))
            return {"file": "part.mp4", "dur": 4.0, "beats": [{"name": "하나", "at": 0.0}], "cues": []}

        if not find_spec("manim"):
            self.skipTest("manim 이 없다")
        from easyread.study.visuals.kit import watch

        with tempfile.TemporaryDirectory() as tmp:
            self.addCleanup(os.chdir, os.getcwd())
            os.chdir(tmp)
            Path("dry.json").write_text(json.dumps({"beats": [2.0, 2.0]}), encoding="utf-8")
            with patch.object(manim_run, "_together", lambda *a: [(Path(tmp), {"file": "a"})] * 2), patch.object(manim_run, "part", part), \
                    patch.object(manim_run, "_join", side_effect=AttributeError("old PyAV")), patch.object(manim_run.os, "cpu_count", lambda: 8), \
                    patch("easyread.study.visuals.sheet.poster", lambda *a: None):
                done = manim_run.render(Path("lesson.py"), Path(tmp) / "out", "film")
            self.assertEqual(((Path(tmp) / "out" / "film.mp4").read_bytes(), done["dur"]), (b"alone", 4.0))
            os.chdir(ROOT)

    def test_measured_value_is_compared_with_the_script(self):
        script = Script("왜", facts=[Fact("a", "남은 값", "", 0.6), Fact("b", "몫", "", 0.37), Fact("c", "안 잼", "", 1)])
        got = [{"id": i, "value": v, "beat": 2, "at": 3.0} for i, v in (("a", 0.55), ("b", 9.0), ("b", 0.3679))]
        issues = checks.run("seen", checks.Subject(script=script, seen=_Nothing(), measures=got))
        self.assertEqual([(i.what, i.beat) for i in issues], [("남은 값: 그림의 값은 0.55 인데 대본은 0.60 입니다", 2)])
        self.assertEqual(checks.run("seen", checks.Subject(seen=_Nothing(), measures=got)), [])


class _Nothing:
    snaps = []

    def _find(self):
        return []


@unittest.skipUnless(find_spec("manim"), "manim 이 없다")
class DryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        cls.seen = run(CROWDED, cls.tmp.name, "--dry", files={"script.json": SCRIPT})

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_finds_the_overlap_and_the_wrong_value(self):
        whats = [i["what"] for i in self.seen["issues"]]
        self.assertEqual(len(whats), 2, whats)  # 눈금 위의 선은 글자 테두리가 있어 문제가 아니다
        self.assertTrue(any("시간의 말’(5행)" in w and "누르는 빠르기’(6행)" in w for w in whats), whats)
        self.assertTrue(any("0.55 인데 대본은 0.37" in w for w in whats), whats)

    def test_sheet_and_chapters(self):
        from PIL import Image

        with Image.open(Path(self.tmp.name) / self.seen["sheet"]) as image:
            self.assertEqual(image.size, (1280, 360 + 28))
        self.assertEqual([s["name"] for s in self.seen["sections"]], ["하나", "둘"])
        self.assertEqual(self.seen["beats"], [2.5, 1.5])

    def test_errors_point_at_the_lesson_line(self):
        with self.assertRaisesRegex(RuntimeError, r'lesson\.py", line 9'):
            run(CROWDED.replace("FadeIn(n)", "FadeInn(n)"), self.tmp.name, "--dry")

    def test_every_sample_film_runs_to_the_end(self):
        films = sorted((ROOT / "easyread" / "study" / "visuals" / "films").glob("*.film"))
        self.assertGreaterEqual(len(films), 5)
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:  # 살펴볼 그림의 이름이 같다
            for film in films:
                with self.subTest(film.stem):
                    self.assertGreater(run(film.read_text(encoding="utf-8"), tmp, "--dry")["dur"], 10)


@unittest.skipUnless(find_spec("manim"), "manim 이 없다")
class RenderTest(unittest.TestCase):
    def test_trace_survives_split_chapters(self):
        """자취는 남의 장을 건너뛴 프로세스에도 그대로 있어야 한다. 본 것의 시각은 이어 붙인 영상의 것이다."""
        import av
        import numpy as np

        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            films, last = [], []
            for beats in ([2.2], [1.0, 1.2]):  # 혼자, 장마다
                done = run(TRACE, tmp, files={"dry.json": {"beats": beats}})
                with av.open(str(Path(tmp) / done["file"])) as movie:
                    frames = [f.to_ndarray(format="rgb24").astype(int) for f in movie.decode(video=0)]
                films.append(done)
                last.append(frames[-1])
                self.assertAlmostEqual(len(frames) / manim_run.FPS, done["dur"], delta=0.1)
        self.assertGreater(np.count_nonzero(last[0][:, :, 0] - last[0][:, :, 2] > 60), 5000)
        self.assertLess(np.count_nonzero(np.abs(last[0] - last[1]).max(axis=2) > 40), 200)
        self.assertEqual((films[0]["sections"], films[0]["cues"]), (films[1]["sections"], films[1]["cues"]))
        for done in films:
            self.assertEqual([(i["beat"], 1.0 <= i["at"] < 1.5) for i in done["issues"]], [(2, True)], done["issues"])


if __name__ == "__main__":
    unittest.main()
