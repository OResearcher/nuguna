"""전기·길이 그리기 도구, 기계 검사, 살펴볼 그림, 본보기 두 편."""
from __future__ import annotations

import importlib.util
import re
import shutil
import tempfile
import unittest
from pathlib import Path

HAS_MANIM = importlib.util.find_spec("manim") is not None
VISUALS = Path(__file__).resolve().parents[2] / "easyread" / "study" / "visuals"


class FilmFileTest(unittest.TestCase):
    def test_compile_and_tags(self):
        for name, tags in (("coupling", "field, tape"), ("tau", "circuit, formula")):
            source = (VISUALS / "films" / f"{name}.film").read_text(encoding="utf-8")
            lines = source.splitlines()
            self.assertEqual(lines[0], f"# tags: {tags}")
            self.assertTrue(lines[1].startswith("# 묻는 것: "))
            compile(source, f"{name}.film", "exec")

    def test_guide_is_short_and_names_tools(self):
        guide = (VISUALS / "kit" / "GUIDE-physics.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(guide), 3500)
        for name in ("Tape", "Wire", "Resistor", "Coil", "Capacitor", "Source", "Load", "Switch", "Current",
                     "Swing", "CoilPic", "Flux"):
            self.assertRegex(guide, rf"\b{re.escape(name)}\(")


@unittest.skipUnless(HAS_MANIM, "manim 이 없습니다")
class KitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import manim

        from easyread.study.visuals.kit import circuit, field, stage, tape, theme

        cls.manim, cls.circuit, cls.field, cls.stage, cls.tape = manim, circuit, field, stage, tape
        cls.tmp = tempfile.mkdtemp()
        cls.old_config = {k: manim.config[k] for k in ("media_dir", "pixel_width", "pixel_height", "frame_rate",
                                                       "disable_caching", "verbosity", "progress_bar")}
        manim.config.update({"media_dir": cls.tmp, "pixel_width": 640, "pixel_height": 360, "frame_rate": 10,
                             "disable_caching": True, "verbosity": "ERROR", "progress_bar": "none"})
        theme.apply()

    @classmethod
    def tearDownClass(cls):
        cls.manim.config.update(cls.old_config)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_tape_length_and_grow(self):
        tape = self.tape.Tape([(20, "#FF9A3D", "20"), (20, "#FF6F98", "20"), (0, "#3FC7AE", "18")],
                              unit=0.1, at=[-3, 0, 0])
        self.assertAlmostEqual(tape.end()[0], 1.0, places=2)
        grow = tape.grow(2, 18)
        grow.begin()
        grow.interpolate(1)
        grow.finish()
        self.assertEqual(tape.values, [20, 20, 18])
        self.assertAlmostEqual(tape.end()[0], 2.8, places=2)
        self.assertAlmostEqual(tape.parts[2][0].width, 1.8, places=2)
        self.assertAlmostEqual(tape.parts[0][0].get_left()[0], -3, places=2)
        self.assertGreater(len(tape.brace("58").submobjects), 1)
        self.assertAlmostEqual(tape.ghost(40).width, 4, places=1)

    def test_parts_are_built(self):
        c = self.circuit
        for cls in (c.Resistor, c.Coil, c.Capacitor, c.Source, c.Load, c.Switch):
            part = cls([-2, 0, 0], [2, 0, 0], label="X")
            self.assertAlmostEqual(part.leads.get_left()[0], -2, places=2)
            self.assertAlmostEqual(part.leads.get_right()[0], 2, places=2)
            self.assertGreater(part.label.get_bottom()[1], part.body.get_top()[1], cls.__name__)
        self.assertIsNotNone(c.Switch([0, 0, 0], [2, 0, 0]).close_it())
        flow = self.manim.ValueTracker(0)
        dots = c.Current(c.Wire([0, 0, 0], [4, 0, 0]), count=4, speed=flow)
        slow = dots[0].get_fill_opacity()
        flow.set_value(1.5)
        dots.update(0.5)
        self.assertGreater(dots[0].get_fill_opacity(), slow)
        self.assertGreater(dots[0].get_x(), 0.5)
        self.assertEqual(len(c.Swing([[0, 0, 0], [4, 0, 0]], count=3)), 3)

    def test_flux(self):
        one, two = self.field.CoilPic([-2, 0, 0]), self.field.CoilPic([2, 0, 0], flip=True)
        flux = self.field.Flux(one, 1.0)
        self.assertEqual(len(flux), 6)
        self.assertLess(len(self.field.Flux(one, 0.3)), len(flux))
        self.assertGreater(flux.through(two, 0.9).get_right()[0], two.get_right()[0])
        self.assertEqual(len(flux.through(two, 0)), 0)


if __name__ == "__main__":
    unittest.main()
