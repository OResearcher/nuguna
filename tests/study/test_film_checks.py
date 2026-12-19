"""기계 검증: 틀린 것은 잡고, 맞는 대본과 본보기 영상에는 말이 없어야 한다."""
import importlib.util
import json
import unittest
from pathlib import Path
from types import SimpleNamespace

from easyread.study.visuals.film import checks, scripting
from easyread.study.visuals.film.checks import Subject
from easyread.study.visuals.film.checks.formula import flaws
from easyread.study.visuals.film.checks.symbols import symbols_in
from easyread.study.visuals.film.model import Script

FILMS = Path(__file__).parents[2] / "easyread/study/visuals/films"


def script(**kw) -> Script:
    raw = {"question": "코일 전류는 왜 늦게 차오를까?", "needs": ["b"], "order": ["a", "b"],
           "nodes": [{"id": "a", "title": "남은 거리", "needs": ["len"], "say": "코일 전류는 시간마다 남은 만큼 채워요.", "change": "막대"},
                     {"id": "b", "title": "지수", "needs": ["a"], "say": "박자마다 지수 모양으로 줄어요. 0.37배예요.", "change": "곡선"},
                     {"id": "len", "title": "길이", "how": "floor"}],
           "symbols": [{"tex": "I_{L}", "name": "코일 전류", "value": "0~2", "where": "막대", "node": "a"},
                       {"tex": "t", "name": "시간", "value": "0~5", "where": "가로축", "node": "a"},
                       {"tex": r"\tau", "name": "박자", "value": "1", "where": "눈금", "node": "b"}],
           "facts": [{"id": "left", "say": "남은 비", "expr": "exp(-1)", "value": 0.37}],
           "same": [["(s+1)*(s+2)", "s**2+3*s+2"]],
           "formulas": [{"tex": r"I_L = e^{-t/\tau}", "node": "b"}]}
    return Script.from_json(raw | kw)


def whats(**kw) -> str:
    return "\n".join(i.what for i in checks.run("script", Subject(script=script(**kw), answer="약 0.37배")))


@unittest.skipUnless(importlib.util.find_spec("ziamath"), "ziamath 가 없다")
class FormulaTest(unittest.TestCase):
    def test_broken_or_literal_tex_is_caught(self):
        for tex in (r"\frac{a}", r"\left( x", r"\begin{bmatrix} 1", "", r"\foo{x}", r"\ct{s}", "frac{a}{b}", "\tau", "$x$",
                    r"x = \text{전류}"):
            self.assertTrue(flaws(tex), repr(tex))

    def test_good_tex_is_quiet(self):
        for tex in (r"\frac{d i_L}{dt} = -\frac{R}{L} i", r"V_{in} \sin(\omega t) \le \sqrt{3}\,\mathrm{V}", "=", r"RC\,\log x",
                    r"\operatorname{Re}(s)"):
            self.assertEqual(flaws(tex), [], tex)

    def test_formulas_made_while_running(self):
        found = checks.run("seen", Subject(seen=SimpleNamespace(formulas=[("frac{1}{2}", 12), ("x", 13)], snaps=[], _find=lambda: [])))
        self.assertTrue(any("12번째 줄" in i.what for i in found if i.check == "formula"))


class SymbolsTest(unittest.TestCase):
    def test_extracts_only_symbols(self):
        self.assertEqual(symbols_in(r"\dot{x}_1 = -\frac{I_{L}}{\sqrt{3}} + \sin(\omega t)\,\mathrm{A}"),
                         [r"\dot{x}_1", "I_L", r"\omega", "t"])
        self.assertEqual(symbols_in(r"\int_0^\infty e^{-st} \frac{d f}{dt}"), ["s", "t", "f"])
        self.assertEqual(symbols_in(r"\begin{bmatrix} a & b \end{bmatrix}"), ["a", "b"])


@unittest.skipUnless(importlib.util.find_spec("ziamath"), "ziamath 가 없다")
class ScriptTest(unittest.TestCase):
    def test_sound_script_is_quiet(self):
        self.assertEqual(whats(), "")

    def test_symbol_table(self):
        self.assertIn("‘R’", whats(formulas=[{"tex": "I_L R", "node": "b"}]))
        self.assertIn("설명하기 전", whats(formulas=[{"tex": r"\tau", "node": "a"}]))
        self.assertIn("없는 노드", whats(symbols=[{"tex": "t", "name": "시간", "value": "1", "where": "축", "node": "zz"}]))

    def test_symbol_is_told_in_a_caption(self):
        self.assertIn("‘t’ 가 무엇인지(걸린 시각)", whats(symbols=[{"tex": "t", "name": "걸린 시각", "value": "0~5", "where": "가로축", "node": "a"}]))

    def test_the_example_in_the_prompt_keeps_the_rules(self):
        self.assertEqual([i.what for i in checks.run("script", Subject(script=Script.from_json(json.loads(scripting.EXAMPLE))))], [])

    def test_pace(self):
        long = {"id": "a", "title": "남은 거리", "needs": ["len"], "say": "코일 전류는 시간마다 남은 만큼 채워요.", "change": "막대", "sec": 20}
        self.assertIn("2장이 20초", whats(nodes=[long, *({"id": "b", "title": "지수", "needs": ["a"], "say": "박자마다 줄어요. 0.37배예요.", "change": "곡선"},
                                                              {"id": "len", "title": "길이", "how": "floor"})]))
        seen = SimpleNamespace(snaps=[SimpleNamespace(at=0.0, dur=30.0)], formulas=[], _find=lambda: [])
        found = checks.run("seen", Subject(seen=seen, cues=[{"at": 0.0, "text": "짧다"}, {"at": 5.0, "text": "길다"}]))
        self.assertEqual([(i.check, i.at, i.dur) for i in found], [("pace", 5.0, 10.0)])

    def test_numbers(self):
        self.assertIn("0.3679", whats(facts=[{"id": "left", "expr": "exp(-1)", "value": 0.73}]))
        self.assertIn("계산할 수 없는", whats(facts=[{"id": "left", "expr": "__import__('os')", "value": 0.37}]))
        self.assertIn("같지 않", whats(same=[["(s+1)**2", "s**2+1"]]))
        self.assertIn("근거가 없", whats(facts=[]))
        self.assertIn("정답", whats(facts=[{"id": "x", "expr": "2", "value": 2}], symbols=[], formulas=[]))

    def test_hard_word_before_its_chapter(self):
        early = [{"id": "a", "title": "남은 거리", "say": "지수함수처럼 채워요. 휴지수", "change": "막대"},
                 {"id": "b", "title": "지수", "say": "줄어요.", "change": "곡선"}]
        self.assertIn("‘지수’", whats(nodes=early))
        self.assertNotIn("‘지수’", whats(nodes=[early[0] | {"say": "휴지수"}, early[1]]))
        # 장이 아닌 swap 은 그것을 needs 로 가진 장에서 다룬 것
        swapped = [early[0] | {"needs": ["c"]}, early[1] | {"title": "곡선"}, {"id": "c", "title": "지수", "how": "swap"}]
        self.assertNotIn("‘지수’", whats(nodes=swapped))
        # 모르는 말을 아는 바닥이라고 적어 지나가지 못한다
        self.assertIn("바닥이 아닙니다", whats(nodes=[swapped[0], swapped[1], swapped[2] | {"how": "floor"}]))


class CodeTest(unittest.TestCase):
    def code(self, body: str, sc: Script | None = None) -> str:
        source = "class Lesson(Film):\n    def construct(self):\n" + "".join(f"        {line}\n" for line in body.split("\n"))
        return "\n".join(i.what for i in checks.run("code", Subject(script=sc, code=source)))

    def test_chapters_and_measures(self):
        good = ('def grow():\n    self.play(x)\nself.beat("물음", "")\nself.wait()\nself.beat("남은 거리", "")\ngrow()\n'
                'self.beat("지수", "")\nself.measure("left", v)\nself.wait()\nself.beat("답", "")\nself.wait()')
        self.assertEqual(self.code(good, script()), "")
        self.assertIn("대본은", self.code(good.replace('"남은 거리"', '"다른 이름"'), script()))
        self.assertIn("2장", self.code(good.replace("\ngrow()\n", "\n"), script()))
        self.assertIn("‘left’", self.code(good.replace('"left"', '"right"'), script()))

    def test_forbidden_and_syntax(self):
        found = self.code("import os\nMathTex('x')\nAxes(axis_config={'include_numbers': True})\nopen('f')")
        for name in ("import os", "MathTex", "include_numbers", "open()"):
            self.assertIn(name, found)
        self.assertIn("문법 오류", self.code("self.beat("))

    def test_sample_films_are_clean(self):
        films = sorted(FILMS.glob("*.film"))
        self.assertTrue(films)
        for film in films:
            self.assertEqual(checks.run("code", Subject(code=film.read_text(encoding="utf-8"))), [], film.name)


if __name__ == "__main__":
    unittest.main()
