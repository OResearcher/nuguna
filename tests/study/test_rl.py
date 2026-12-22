import copy
import json
import random
import unittest
from decimal import Decimal, ROUND_HALF_UP, localcontext
from pathlib import Path

from easyread.study.teach import check, rl, write

FIXTURE = Path(__file__).parent / "fixtures" / "page-012.json"
PROBLEMS = {p["id"]: p for p in json.loads(FIXTURE.read_text(encoding="utf-8"))["problems"]}


def _assert_lesson_shape(test, out, problem):
    text, guide, explanation = out
    test.assertEqual(set(text), {"mine", "same", "note", "world", "colors", "scenes"})
    test.assertEqual(set(guide), {"steps", "end", "terms", "spots", "ids", "ideas", "why"})
    test.assertEqual(set(explanation), {"version", "rule", "values", "steps"})
    test.assertEqual((explanation["version"], explanation["rule"]), (1, "rl.series.tau@1"))
    test.assertEqual(set(explanation["values"]), {"R", "L", "tau"})
    test.assertTrue(all(isinstance(v, float) and v > 0 for v in explanation["values"].values()))
    test.assertEqual(list(explanation["steps"]), guide["ids"])
    test.assertEqual(len(guide["ids"]), len(text["scenes"]))
    test.assertTrue(all(sid.isascii() and sid.replace("-", "").isalpha() for sid in guide["ids"]))
    test.assertTrue(text["same"] and text["note"] == "")
    test.assertTrue(guide["terms"] and guide["why"]["q"])
    test.assertTrue(1 <= guide["why"]["n"] <= len(text["scenes"]))
    test.assertTrue(guide["end"] == len(text["scenes"]))
    test.assertTrue(all(s["full"] and s["ask"] and s["answer"] for s in guide["steps"]))
    test.assertTrue(all(1 <= s["n"] <= len(text["scenes"]) for s in guide["steps"]))
    for scene in text["scenes"]:
        test.assertEqual(set(scene), {"title", "body", "eq", "as", "picture"})
        test.assertEqual((scene["as"], scene["picture"]), ("none", ""))
        test.assertTrue(scene["title"] and scene["body"])
    test.assertEqual(text["scenes"][0]["eq"], "")
    test.assertNotIn("=", text["scenes"][0]["title"])
    test.assertTrue(all("=" not in para and "\\frac" not in para for para in text["scenes"][0]["body"]))
    for step in explanation["steps"].values():
        test.assertEqual(set(step), {"question", "reason", "conclusion", "more"})
        test.assertTrue(all(isinstance(step[k], str) and step[k] for k in step))
    lesson = write.lesson(problem, text, guide, [0, 0, 1, 1])
    test.assertEqual(len(lesson["scenes"]), len(text["scenes"]))
    test.assertTrue(all(s["fig"] is None for s in lesson["scenes"]))
    test.assertEqual(check.by_code(text["scenes"], guide["terms"]), [])
    return text, guide, explanation


def _round(d, sig=6):
    with localcontext() as c:
        c.prec = 50
        q = Decimal(1).scaleb(d.adjusted() - sig + 1)
        d = d.quantize(q, rounding=ROUND_HALF_UP)
    s = format(d.normalize(), "f")
    return Decimal(s.rstrip("0").rstrip(".") if "." in s else s)


def _fmt_dec(d):
    s = format(Decimal(d).normalize(), "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


class RlTest(unittest.TestCase):
    def test_fixtures_shape_and_content(self):
        p1 = PROBLEMS["p012-01"]
        t1, g1, e1 = _assert_lesson_shape(self, rl.build(p1, "한국어"), p1)
        self.assertEqual(e1["values"], {"R": 50.0, "L": 0.2, "tau": 0.004})
        self.assertEqual(t1["mine"]["no"], 2)
        self.assertNotIn("전류는 왜 멈추", str(e1))
        blob1 = json.dumps([t1, g1, e1], ensure_ascii=False)
        for s in ("0.2 H", "50 Ω", "200 mH", "5 V", "10 V", "예시", "63.2", "원문"):
            self.assertIn(s, blob1)
        p2 = PROBLEMS["p012-02"]
        t2, g2, e2 = _assert_lesson_shape(self, rl.build(p2, "한국어"), p2)
        self.assertEqual(e2["values"], {"R": 10.0, "L": 0.5, "tau": 0.05})
        self.assertEqual(t2["mine"]["no"], 4)
        blob2 = json.dumps([t2, g2, e2], ensure_ascii=False)
        for s in ("10 Ω", "0.05초", "0.5 H", "500 mH"):
            self.assertIn(s, blob2)
        for old in ("50 Ω", "50Ω", "0.004", "200 mH", "4밀리초", "0.2 H", "100 mH"):
            self.assertNotIn(old, blob2)
        self.assertIsNone(rl.build(PROBLEMS["p012-03"], "한국어"))
        self.assertIsNone(rl.build(p1, "en"))

    def test_rejections(self):
        base = copy.deepcopy(PROBLEMS["p012-01"])
        bad_texts = [
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결하고 전압이 5V일 때 시정수[s]는?",
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결한 회로의 시정수가 아닌 것은?",
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결했을 때 저항을 두 배로 하면 시정수[s]는?",
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결한 회로의 시정수가 감소하면?",
            "저항 $50\\,\\Omega$과 코일 $1/2\\,\\text{H}$를 직렬로 연결한 회로의 시정수[s]는?",
            "저항 $50\\,\\Omega$과 코일 $\\frac{1}{2}\\,\\text{H}$를 직렬로 연결한 회로의 시정수[s]는?",
            "저항 $-50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결한 회로의 시정수[s]는?",
            "저항 -50\\,\\Omega과 코일 200\\,\\text{mH}를 직렬로 연결한 회로의 시정수[s]는?",
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 병렬로 연결한 회로의 시정수[s]는?",
            "저항 $50\\,\\Omega$과 콘덴서 $200\\,\\text{mH}$를 직렬로 연결한 회로의 시정수[s]는?",
            "저항 $50\\,\\Omega$과 코일 $200\\,\\text{mH}$를 직렬로 연결한 회로의 시정수가 증가하는 비는?",
        ]
        for text in bad_texts:
            p = copy.deepcopy(base)
            p["text"] = text
            self.assertIsNone(rl.build(p, "한국어"), text)
        self.assertIsNone(rl.build(None, "한국어"))
        self.assertIsNone(rl.build(base, "日本語"))
        for mutate in (
            lambda p: p.update({"choices": []}),
            lambda p: p.update({"choices": ["$4 \\times 10^{-3}$", "$4 \\times 10^{-3}$", "$1$", "$2$"]}),
            lambda p: p.update({"choices": ["$1$", "$2$", "$3$", "$4$"]}),
            lambda p: p["answer"].update({"no": 1}),
            lambda p: p["answer"].update({"text": "$0.25 \\times 10^{-3}$"}),
            lambda p: p.update({"figure": True}),
            lambda p: p.update({"text": p["text"].replace("시정수[s]", "시정수는?")}),
            lambda p: p.update({"text": p["text"].replace("직렬로 ", "")}),
        ):
            p = copy.deepcopy(base)
            mutate(p)
            self.assertIsNone(rl.build(p, "한국어"))

    def test_unknown_resistance_and_units(self):
        rp = {"text": "코일 $200\\,\\text{mH}$와 시정수 $0.004$초인 RL 직렬 회로의 저항[$\\Omega$]은?",
              "choices": ["$25$", "$50$", "$100$", "$200$"], "answer": {"no": 2, "text": "$50$", "from": "book"}}
        t, g, e = _assert_lesson_shape(self, rl.build(rp, "한국어"), rp)
        self.assertEqual(e["values"], {"R": 50.0, "L": 0.2, "tau": 0.004})
        self.assertEqual(t["mine"]["no"], 2)
        cases = [
            ("저항 $2\\,\\text{k}\\Omega$과 코일 $3\\,\\text{H}$를 직렬로 연결한 회로의 시정수[ms]는?",
             ["$1.5$", "$15$", "$0.0015$", "$150$"], 1, {"R": 2000.0, "L": 3.0, "tau": 0.0015}),
            ("코일 $200\\,\\text{mH}$와 시정수 $4\\,\\text{ms}$인 RL 직렬 회로의 저항[k$\\Omega$]은?",
             ["$0.05$", "$5$", "$50$", "$500$"], 1, {"R": 50.0, "L": 0.2, "tau": 0.004}),
            ("저항 $10\\,\\Omega$인 RL 직렬 회로의 시정수가 $0.05$초일 때 코일의 인덕턴스[$\\mu$H]는?",
             ["$500$", "$5000$", "$500000$", "$50$"], 3, {"R": 10.0, "L": 0.5, "tau": 0.05}),
        ]
        for text, choices, no, values in cases:
            p = {"text": text, "choices": choices, "answer": {"no": no, "text": choices[no - 1], "from": "book"}}
            t, g, e = _assert_lesson_shape(self, rl.build(p, "한국어"), p)
            self.assertEqual(e["values"], values)
            self.assertEqual(t["mine"]["no"], no)
            if "k" in text and "시정수[ms]" in text:
                self.assertNotIn("작은 m", str(t))
                self.assertIn("2000 Ω", str(t))

    def test_repeating_value_rounding(self):
        p = {"text": "저항 $30\\,\\Omega$과 코일 $100\\,\\text{mH}$를 직렬로 연결한 회로의 시정수[ms]는?",
             "choices": ["$3.33$", "$3.34$", "$33.3$", "$0.333$"], "answer": {"no": 1, "text": "$3.33$", "from": "book"}}
        t, g, e = _assert_lesson_shape(self, rl.build(p, "한국어"), p)
        self.assertAlmostEqual(e["values"]["tau"], 0.1 / 30, places=12)
        self.assertEqual(t["mine"]["no"], 1)
        blob = json.dumps([t, g, e], ensure_ascii=False)
        self.assertIn("3.33밀리초", blob)
        self.assertNotIn("3.333333", blob)
        p2 = {"text": "코일 $500\\,\\text{mH}$와 시정수 $0.03\\,\\text{ms}$인 RL 직렬 회로의 저항[Ω]은?",
              "choices": ["$1670$", "$16700$", "$167000$", "$1670000$"], "answer": {"no": 2, "text": "$16700$", "from": "book"}}
        t2, g2, e2 = _assert_lesson_shape(self, rl.build(p2, "한국어"), p2)
        self.assertAlmostEqual(e2["values"]["R"], 0.5 / 0.00003, places=8)
        self.assertEqual(t2["mine"]["no"], 2)

    def test_bulk_variants(self):
        rnd = random.Random(11)
        r_units = [("Ω", Decimal("1")), ("kΩ", Decimal("1000"))]
        l_units = [("mH", Decimal("0.001")), ("H", Decimal("1")), ("μH", Decimal("0.000001"))]
        t_units = [("s", Decimal("1")), ("ms", Decimal("0.001"))]
        for k in range(150):
            target = ("tau", "L", "R")[k % 3]
            ru, rs = rnd.choice(r_units)
            lu, ls = rnd.choice(l_units)
            tu, ts = rnd.choice(t_units)
            if target == "tau":
                R_num, L_num = Decimal(rnd.choice([2, 5, 10, 15, 20, 30, 50, 100])), Decimal(rnd.choice([1, 25, 100, 150, 200, 300, 500]))
                R_si, L_si = R_num * rs, L_num * ls
                with localcontext() as c:
                    c.prec = 28
                    tau_si = L_si / R_si
                stem = f"저항 ${R_num} {ru}$과 코일 ${L_num} {lu}$를 직렬로 연결한 회로의 시정수[{tu}]는?"
                display = tau_si / ts
                exp_vals = (R_si, L_si, tau_si)
            elif target == "L":
                R_num = Decimal(rnd.choice([2, 10, 20, 30, 50, 100]))
                tau_raw = Decimal(rnd.choice(["0.002", "0.004", "0.01", "0.02", "0.05"])) * (Decimal(1000) if tu == "ms" else Decimal(1))
                R_si, tau_si = R_num * rs, tau_raw * ts
                L_si = tau_si * R_si
                stem = f"저항이 ${R_num} {ru}$인 RL 직렬 회로의 시정수가 ${tau_raw} {tu}$일 때 코일의 인덕턴스[{lu}]는?"
                display = L_si / ls
                exp_vals = (R_si, L_si, tau_si)
            else:
                L_num = Decimal(rnd.choice([1, 50, 100, 200, 300, 500]))
                tau_raw = Decimal(rnd.choice(["0.004", "0.005", "0.01", "0.02", "0.03", "0.05"])) * (Decimal(1000) if tu == "ms" else Decimal(1))
                L_si, tau_si = L_num * ls, tau_raw * ts
                with localcontext() as c:
                    c.prec = 28
                    R_si = L_si / tau_si
                stem = f"코일 ${L_num} {lu}$와 시정수 ${tau_raw} {tu}$인 RL 직렬 회로의 저항[{ru}]은?"
                display = R_si / rs
                exp_vals = (R_si, L_si, tau_si)
            right = _round(display, 3)
            wrongs = []
            for mult in (Decimal(10), Decimal("0.1"), Decimal(100)):
                v = _round(display * mult, 3)
                if v != right and v not in wrongs:
                    wrongs.append(v)
            vals = [right, *wrongs[:3]]
            rnd.shuffle(vals)
            idx = vals.index(right) + 1
            choices = [f"${_fmt_dec(v)}$" for v in vals]
            prob = {"text": stem, "choices": choices, "answer": {"no": idx, "text": choices[idx - 1], "from": "book"}}
            out = rl.build(prob, "한국어")
            self.assertIsNotNone(out, (target, prob))
            text, guide, exp = out
            self.assertEqual(text["mine"]["no"], idx, (target, prob))
            self.assertEqual(set(exp["steps"]), set(guide["ids"]))
            for key, want in zip(("R", "L", "tau"), exp_vals):
                self.assertAlmostEqual(exp["values"][key], float(want), places=9)
            self.assertEqual(text["scenes"][0]["eq"], "")
            self.assertEqual(check.by_code(text["scenes"], guide["terms"]), [])


if __name__ == "__main__":
    unittest.main()
