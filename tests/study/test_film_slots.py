"""화면의 자리(kit/slots.py): 한 자리에는 하나만 남는다. 그리지 않고(dry_run) 장면을 돌려 본다."""
import importlib.util
import os
import tempfile
import unittest


@unittest.skipUnless(importlib.util.find_spec("manim"), "manim 이 없습니다")
class SlotTest(unittest.TestCase):
    def play(self, body):
        import manim

        from easyread.study.visuals.kit.stage import Film

        class Lesson(Film):
            construct = body

        old = os.getcwd()
        with tempfile.TemporaryDirectory() as tmp:
            os.chdir(tmp)  # Formula 가 작업 폴더에 SVG 를 쓴다
            try:
                with manim.tempconfig({"dry_run": True, "disable_caching": True, "media_dir": tmp, "verbosity": "ERROR", "progress_bar": "none"}):
                    Lesson().render()
            finally:
                os.chdir(old)

    def test_one_per_slot_and_overlapping_slots(self):
        import manim

        def body(scene):
            law, a, b, c, d = (manim.Square(1) for _ in range(5))
            for name, mob in (("law", law), ("left", a), ("left", b), ("right", c)):
                scene.play(scene.put(name, mob))
            self.assertEqual(scene.mobjects, [law, b, c])
            scene.play(scene.put("stage", d))  # left 와 right 를 함께 내보낸다
            self.assertEqual(scene.mobjects, [law, d])
            scene.play(scene.put("stage", None))
            self.assertEqual(scene.mobjects, [law])
            scene.play(scene.put("note", None))  # 빈 자리를 비워도 play 가 된다

        self.play(body)

    def test_fits_the_slot_without_growing(self):
        import manim

        def body(scene):
            scene.slot("box", (1, 0, 3, 1))
            big, small = manim.Rectangle(width=8, height=2), manim.Square(0.5)
            scene.play(scene.put("box", big))
            self.assertAlmostEqual(big.width, 2)
            self.assertAlmostEqual(big.height, 0.5)
            self.assertEqual(list(big.get_center()), [2, 0.5, 0])
            scene.play(scene.put("box", small))
            self.assertAlmostEqual(small.width, 0.5)

        self.play(body)

    def test_formulas_morph_and_moved_or_removed_things(self):
        import manim

        from easyread.study.visuals.kit.formula import Formula, Morph

        def body(scene):
            one, two = Formula("a"), Formula("a", "+", "b")
            scene.play(scene.put("law", one))
            anim = scene.put("law", two)
            self.assertIsInstance(anim, Morph)
            scene.play(anim)
            self.assertEqual(scene.mobjects, [two])
            scene.play(scene.put("note", two))  # 같은 것은 옮길 뿐이다
            self.assertEqual(scene.mobjects, [two])
            self.assertLess(two.get_y(), -2.8)
            scene.play(manim.FadeOut(two))
            anim = scene.put("note", manim.Square(0.3))  # 장면이 치운 것은 다시 꺼내지 않는다
            self.assertIsInstance(anim, manim.FadeIn)

        self.play(body)


if __name__ == "__main__":
    unittest.main()
