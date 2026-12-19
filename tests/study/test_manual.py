"""내장한 Manim 설명서（manual.py）. 쪽을 읽는 시험은 Manim 이 없으면 건너뛴다."""
import sys
import unittest
from importlib.util import find_spec
from unittest.mock import patch

from easyread.study.visuals import manual


class ManualTest(unittest.TestCase):
    def test_manual_is_optional(self):
        with patch.dict(sys.modules, {"manim": None}):  # Manim 이 없는 곳
            self.assertEqual(manual.pages(["Brace"]), "")
            self.assertIsInstance(manual.about_error("NameError: Brace", "x = Brace(1)\n"), str)


@unittest.skipUnless(find_spec("manim"), "manim 이 없다")
class ManualPagesTest(unittest.TestCase):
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
