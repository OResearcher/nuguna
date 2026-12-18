"""그리기 도구의 핵심（formula·rotor·plot·space）과 본보기 영상. manim 이 없으면 건너뛴다. 영상 전체는 렌더하지 않는다."""
import importlib.util
import os
import re
import tempfile
import unittest
from pathlib import Path

from easyread.study import visuals

HERE = Path(visuals.__file__).parent
FILMS = sorted(p.stem for p in (HERE / "films").glob("*.film"))


class TextTest(unittest.TestCase):
    def test_films_compile_and_say_what_they_ask(self):
        for name in FILMS:
            with self.subTest(name):
                code = (HERE / "films" / f"{name}.film").read_text(encoding="utf-8")
                first, second = code.splitlines()[:2]
                self.assertRegex(first, r"^# tags: \w+(, \w+)*$")
                self.assertRegex(second, r"^# 묻는 것: \S+")
                compile(code, name, "exec")

    def test_guide_fits_in_a_prompt(self):
        guide = (HERE / "kit" / "GUIDE.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(guide), 6000)
        for tool in ("Formula", "Morph", "Tag", "Rotor", "Vec", "Plot", "Floor", "Skin", "Disc", "drop"):
            self.assertRegex(guide, rf"`{tool}\(")


@unittest.skipUnless(importlib.util.find_spec("manim") and importlib.util.find_spec("ziamath"), "manim 이 없다")
class KitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import manim
        from easyread.study.visuals.kit import api
        cls.m, cls.k = manim, api

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())  # 폴더를 지우기 전에 나온다（나중에 넣은 것이 먼저 돈다）
        os.chdir(tmp.name)                      # Formula 가 작업 폴더에 SVG 를 쓴다
        keep = self.m.tempconfig({"media_dir": tmp.name, "dry_run": True, "pixel_width": 160, "pixel_height": 90,
                                  "frame_rate": 5, "progress_bar": "none", "verbosity": "ERROR"})
        keep.__enter__()
        self.addCleanup(keep.__exit__, None, None, None)

    def play(self, build, film="Film"):
        """build(scene) 을 construct 로 하는 장면을 돌린다."""
        scene = type("Lesson", (getattr(self.k, film),), {"construct": build})()
        scene.render()
        return scene

    def test_formula_parts_share_a_baseline(self):
        f = self.k.Formula("x", "=", r"\sqrt{3}", "y", "x", colors={"x": self.k.A})
        x, y = f["x"], f["y"]
        self.assertIs(f[0], x)
        self.assertAlmostEqual(x.get_bottom()[1], f[4].get_bottom()[1], places=3)
        self.assertLess(y.get_bottom()[1], x.get_bottom()[1] - 0.05)  # y 의 꼬리는 기준선 아래로
        lefts = [p.get_left()[0] for p in f]
        self.assertEqual(lefts, sorted(lefts))
        self.assertEqual(x[0].get_fill_color().to_hex(), self.k.A)

    def test_formula_keeps_the_old_single_form(self):
        self.assertAlmostEqual(self.k.Formula(r"\frac{1}{s}", height=1.5).height, 1.5, places=3)
        self.assertEqual(self.k.Formula("x", color=self.k.B, scale=2)[0][0].get_fill_color().to_hex(), self.k.B)

    def test_morph_leaves_one_whole_formula(self):
        k = self.k
        a, b = k.Formula("a", "+", "b"), k.Formula("b", "=", "c")
        c = k.Formula("c", r"\times", "7")

        def build(scene):
            dot = self.m.Dot()
            tag = k.Tag(dot, "7")
            scene.add(a, dot, tag)
            scene.play(k.Morph(a, b))
            scene.play(k.Morph(b, c, fly={"7": tag}))

        scene = self.play(build)
        self.assertIn(c, scene.mobjects)
        self.assertFalse({id(a), id(b), *map(id, a), *map(id, b), *map(id, c)} & set(map(id, scene.mobjects)))

    def test_tag_follows_and_rewrites(self):
        v = self.m.ValueTracker(1)
        line = self.m.Line([0, 0, 0], [2, 0, 0])
        tag = self.k.Tag(line, lambda: f"{v.get_value():.0f}", self.m.UP)
        word = tag[0]
        v.set_value(8)
        line.shift([3, 0, 0])
        tag.update()
        self.assertIs(tag[0], word)  # 같은 물체의 모양만 바뀐다
        self.assertEqual(tag._shown, "8")
        self.assertAlmostEqual(tag.get_center()[0], 4, places=2)
        self.assertGreater(tag.get_bottom()[1], 0.1)

    def test_rotor_turns_and_draws_its_wave(self):
        rotor = self.k.Rotor([-4, 0, 0], 2, arms=[(0, self.k.A, "가"), (self.m.PI, self.k.B, "")])
        wave = rotor.wave(0, 0, 4)
        rotor.turn.set_value(self.m.PI / 2)
        rotor.update(), wave.update()
        self.assertAlmostEqual(rotor.arm(0).get_end()[1], 2, places=3)
        self.assertAlmostEqual(rotor.hands[1].get_end()[1], -2, places=3)
        self.assertAlmostEqual(wave[0].get_end()[0], 1, places=3)
        self.assertAlmostEqual(wave[0].get_end()[1], 2, places=3)

    def test_plot_draws_inside_its_box(self):
        plot = self.k.Plot(x=(0, 4, 1), y=(0, 2, 1), width=8, height=4, x_name="s", y_name="넓이", x_marks={1: "하나"})
        curve = plot.curve(lambda x: 1 / x if x else float("inf"), self.k.G)
        self.assertLessEqual(curve.get_top()[1], plot.p(0, 2)[1] + 1e-3)
        self.assertAlmostEqual(plot.area(lambda x: 1, 1, 3).width, 4, places=2)
        self.assertAlmostEqual(plot.stack(2, [(0.5, self.k.A), (1, self.k.B)]).get_top()[1], plot.p(2, 1.5)[1], places=3)
        x = self.m.ValueTracker(1)
        dot = plot.dot(x, lambda v: v / 2, self.k.A)
        x.set_value(3)
        dot.update()
        self.assertAlmostEqual(dot[-1].get_center()[0], plot.p(3, 1.5)[0], places=2)

    def test_plot_resize_keeps_its_letters(self):
        plot = self.k.Plot(width=8, height=4)
        tall = plot.texts[0].height
        self.play(lambda scene: scene.play(plot.resize(0.5, [-3, -1, 0])))
        self.assertAlmostEqual(plot.p(0, 0)[0], -3, places=3)
        self.assertAlmostEqual(plot.texts[0].height, tall, places=3)

    def test_every_film_still_runs_on_the_kit(self):
        """본보기는 AI 가 보고 따라 쓴다. 도구의 쓰임새가 바뀌면 여기서 깨진다（초당 한 장, 작은 화면）."""
        import sys
        sys.modules.setdefault("nuguna_manim", self.k)
        for name in FILMS:
            with self.subTest(name), self.m.tempconfig({"frame_rate": 1}):
                space = {"__name__": "lesson"}
                exec(compile((HERE / "films" / f"{name}.film").read_text(encoding="utf-8"), name, "exec"), space)
                scene = space["Lesson"]()
                scene.render()
                self.assertGreaterEqual(len(scene.beats), 5)
                self.assertTrue(all(len(c["text"]) > 5 for c in scene.cues))

    def test_letters_never_bend_into_other_letters(self):
        m, k = self.m, self.k
        tag, six = k.T("쌓인 넓이 6"), k.Formula("6")
        for make in (k.ReplacementTransform, k.TransformFromCopy, k.Transform):
            self.assertIsInstance(make(tag.copy(), six.copy()), m.FadeTransform)
            self.assertNotIsInstance(make(m.Square(), m.Circle()), m.FadeTransform)  # 도형은 그대로 변형한다
            self.assertNotIsInstance(make(six.copy(), six.copy().scale(2).shift([3, 0, 0])), m.FadeTransform)
        self.assertIsInstance(k.ReplacementTransform(k.Formula("a", "=", "1"), k.Formula("a", "=", "2")), k.Morph)
        fly = k.Morph({1: tag}, k.Formula("=", "6"))
        self.assertTrue(any(isinstance(a, m.FadeTransform) for a in fly.animations))

    def test_only_the_number_leaves_the_label(self):
        def flies(label, part):
            return len(self.k.TransformFromCopy(self.k.T(label), self.k.Formula(part)[0]).mobject[0].submobjects)
        self.assertEqual(flies("넓이 6 그대로", "6"), 1)
        self.assertEqual(flies("쌓인 몫 1.5", "1.5"), 3)
        self.assertEqual(flies("쌓인 몫 1.5", "1"), 6)  # 1.5 의 1 은 아니다: 이름표 전체
        self.assertEqual(flies("적분 시간", "T_i"), 4)

    def test_letter_transform_keeps_what_manim_keeps(self):
        k, a, b, c = self.k, self.k.T("짐작 1"), self.k.T("실제 25"), self.k.T("끝")
        left = []

        def play(scene):
            scene.add(a)
            scene.play(k.Transform(a, b))
            left.append((a in scene.mobjects, b in scene.mobjects, round(a.width - b.width, 3)))
            scene.play(k.ReplacementTransform(a, c))
            left.append((a in scene.mobjects, c in scene.mobjects))
        self.play(play)
        self.assertEqual(left, [(True, False, 0), (False, True)])

    def test_plot_into_swaps_letters_instead_of_morphing(self):
        a, b = self.k.Plot(width=8, height=4), self.k.Plot(x=(-8, 4, 1), width=10, height=4)
        seen = []

        def play(scene):
            scene.add(a)
            scene.play(a.into(b))
            seen.extend(scene.get_mobject_family_members())
        self.play(play)
        self.assertIn(b.axes, seen)
        self.assertIn(b.texts[0], seen)
        self.assertNotIn(a.texts[0], seen)

    def test_space_pieces(self):
        def build(scene):
            scene.set_camera_orientation(phi=1, theta=-1)
            floor = self.k.Floor(4)
            skin = self.k.Skin(lambda x, y: 9 if abs(x) + abs(y) < 1.1 else 0.5, x=(-2, 2), y=(-2, 2), top=2, n=8)
            self.assertLess(len(skin), 64)  # 천장 위의 조각은 없다
            scene.add(floor, skin, self.k.Disc(0.5, [1, 1, 0]), self.k.drop([1, 1, 2]), floor.names(scene, "가로", "세로"))
            scene.wait(0.2)

        self.play(build, "Film3D")


if __name__ == "__main__":
    unittest.main()
