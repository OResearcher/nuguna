import json
import unittest
from pathlib import Path

from easyread.study import svg_clean

FIX = Path(__file__).resolve().parent / "fixtures"
HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 388">'


def wrap(inner: str) -> str:
    return HEAD + inner + "</svg>"


class SvgCleanTest(unittest.TestCase):
    def test_fixture_svgs_pass(self):
        lesson = json.loads((FIX / "lesson.json").read_text(encoding="utf-8"))
        concept = json.loads((FIX / "concept.json").read_text(encoding="utf-8"))
        svgs = [s["fig"]["svg"] for s in lesson["scenes"] + concept["scenes"] if (s.get("fig") or {}).get("kind") == "svg"]
        self.assertEqual(len(svgs), 3)
        for svg in svgs:
            out = svg_clean.clean(svg)
            self.assertIsNotNone(out)
            self.assertTrue(out.startswith(HEAD))
            for tag in ("<path", "<text", "<circle"):  # 요소 수가 그대로
                self.assertEqual(out.count(tag), svg.count(tag))
            self.assertEqual(svg_clean.clean(out), out)  # 다시 걸러도 같다

    def test_dangerous_things_vanish(self):
        out = svg_clean.clean(wrap(
            '<script>alert(1)</script><path d="M0 0L9 9" onload="x()" style="fill:red" class="ln" href="javascript:alert(1)"/>'
            '<foreignObject><div>hi</div></foreignObject><image href="http://evil/x.png"/><use href="#a"/><a href="http://evil"><text x="1" y="2">글</text></a>'))
        self.assertEqual(out, HEAD + '<path d="M0 0L9 9" class="ln"/></svg>')
        for bad in ("script", "onload", "style", "href", "foreignObject", "image", "use", "javascript:", "evil", "<a"):
            self.assertNotIn(bad, out)

    def test_namespaced_attributes_dropped(self):
        src = ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 940 388">'
               '<text x="1" y="2" xlink:href="javascript:alert(1)">글</text></svg>')
        self.assertEqual(svg_clean.clean(src), HEAD + '<text x="1" y="2">글</text></svg>')

    def test_doctype_and_entity_rejected(self):
        self.assertIsNone(svg_clean.clean('<!DOCTYPE svg [<!ENTITY a "b">]>' + wrap("<text>&a;</text>")))
        self.assertIsNone(svg_clean.clean('<!ENTITY x "y">' + wrap("")))

    def test_too_big_or_broken(self):
        self.assertIsNone(svg_clean.clean(wrap('<path d="M0 0"/>' * 5000)))
        self.assertIsNone(svg_clean.clean("<svg"))
        self.assertIsNone(svg_clean.clean("<html></html>"))
        self.assertIsNone(svg_clean.clean(None))

    def test_only_allowed_classes_remain(self):
        out = svg_clean.clean(wrap('<path class="ln evil sa dr" d="M0 0"/><path class="evil" d="M1 1"/>'))
        self.assertIn('class="ln sa dr"', out)
        self.assertNotIn("evil", out)

    def test_data_step_kept_and_checked(self):
        out = svg_clean.clean(wrap('<g data-step="2"><path d="M0 0"/></g><g data-step="x"><path d="M1 1"/></g>'))
        self.assertIn('<g data-step="2">', out)
        self.assertNotIn("data-step=\"x\"", out)

    def test_attribute_values_checked(self):
        out = svg_clean.clean(wrap('<path d="M0 0 url(javascript:x)" /><path d="M0 0L5 5" transform="translate(5 5) rotate(30)"/>'
                                   '<path d="M1 1" transform="matrix(1 2 3 4 5 6)"/><rect x="1" y="2" width="abc" height="4" opacity="0.5"/>'))
        self.assertNotIn("url", out)
        self.assertIn('transform="translate(5 5) rotate(30)"', out)
        self.assertNotIn("matrix", out)
        self.assertNotIn("abc", out)
        self.assertIn('opacity="0.5"', out)

    def test_viewbox(self):
        self.assertIn('viewBox="0 0 100 50"', svg_clean.clean('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"/>'))
        self.assertIn('viewBox="0 0 940 388"', svg_clean.clean('<svg xmlns="http://www.w3.org/2000/svg" viewBox="a b c d"/>'))
        self.assertIn('viewBox="0 0 940 388"', svg_clean.clean('<svg xmlns="http://www.w3.org/2000/svg"/>'))

    def test_foreign_namespace_element_dropped(self):
        out = svg_clean.clean('<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><h:p>x</h:p><path d="M0 0"/></svg>')
        self.assertEqual(out, HEAD + '<path d="M0 0"/></svg>')


if __name__ == "__main__":
    unittest.main()
