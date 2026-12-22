import copy
import unittest

from easyread.study.teach import narrative, write

PROBLEM = {
    "no": "1", "text": "저항 50 Ω과 코일 200 mH를 한 줄로 연결했어요. 시정수는 몇 초일까요?",
    "choices": ["0.5초", "0.004초", "0.5 mH"],
    "answer": {"no": 2, "text": "SECRET_BOOK_ANSWER", "from": "book"},
    "kind": "calc", "topic": "회로", "source": "p001-01",
}
PLAN = {
    "conditions": [{"id": "R", "text": "저항 50 Ω"}, {"id": "L", "text": "코일 200 mH = 0.2 H"}],
    "answer": {"no": 2, "text": "0.004초"},
    "steps": [
        {"id": "open", "question": "답은 무엇일까요?", "reason": "조건을 $L/R$에 넣으면 0.004초예요.",
         "conclusion": "답은 ② 0.004초예요.", "evidence": ["R", "L"], "needs": [], "more": "", "figure": ""},
        {"id": "rate", "question": "처음에 얼마나 빨리 늘까요?",
         "reason": "처음 빠르기는 $V/L$이고 마지막 높이는 $V/R$이에요. 직렬에서 두 전압의 합은 전원 전압이에요.",
         "conclusion": "높이를 빠르기로 나누면 $L/R$만 남아요.", "evidence": ["직렬에서 두 전압의 합은 전원 전압"],
         "needs": ["open"], "more": "전압을 두 배로 해도 같아요.", "figure": "lines"},
        {"id": "calc", "question": "문제의 숫자를 넣으면?", "reason": "$0.2 \\div 50 = 0.004$초예요.",
         "conclusion": "그래서 답은 ② 0.004초예요.", "evidence": ["$L = 0.2$ H, $R = 50$ Ω"],
         "needs": ["rate"], "more": "", "figure": "lines"},
    ],
    "wrong": [{"text": "① 0.5초", "why": "$R/L$로 뒤집어 나눴어요."}],
    "checks": ["전압을 바꿔도 시간이 같은 까닭은?"],
}
LINES_FIG = {"kind": "lines", "lines": [{"tex": "0.2 / 50 = 0.004", "note": "초"}]}
WRITE = {
    "world": "직렬 회로", "colors": {"a": "", "b": "", "c": "", "t": ""},
    "scenes": [
        {"n": 1, "id": "open", "idea": "답 미리 보기", "title": "첫 장면: 답을 먼저 봐요",
         "body": ["시정수는 0.004초예요.", "전류가 빨리 늘어나는 기준 시간이에요."], "eq": "",
         "question": "답은 무엇일까요?", "reason": "$L/R$에 조건을 넣으면 0.004초예요.",
         "conclusion": "답은 ② 0.004초예요.", "more": "", "fig": None},
        {"n": 2, "id": "rate", "idea": "높이와 빠르기", "title": "둘째 장면: 높이와 빠르기",
         "body": ["처음 빠르기는 $V/L$이고 마지막 높이는 $V/R$이에요.", "전압이 지워져 $L/R$만 남아요."], "eq": "",
         "question": "처음에 얼마나 빨리 늘까요?", "reason": "직렬에서 두 전압의 합은 전원 전압이라 $V$가 지워져요.",
         "conclusion": "높이를 빠르기로 나누면 $L/R$만 남아요.", "more": "전압을 두 배로 해도 같아요.",
         "fig": {"kind": "lines", "lines": [{"tex": "\\frac{V/R}{V/L}=\\frac{L}{R}", "note": "같은 전압이 지워져요"}]}},
        {"n": 3, "id": "calc", "idea": "숫자 넣기", "title": "셋째 장면: 숫자를 넣어요",
         "body": ["$0.2 \\div 50 = 0.004$초예요.", "$R/L$로 나누면 0.5초가 되어 틀려요."], "eq": "\\tau = 0.004",
         "question": "문제의 숫자를 넣으면?", "reason": "$0.2 \\div 50 = 0.004$이에요.",
         "conclusion": "그래서 답은 ② 0.004초예요.", "more": "", "fig": copy.deepcopy(LINES_FIG)},
    ],
    "steps": [
        {"n": 1, "name": "답 보기", "plan": "답을 먼저 봐요", "need": "", "full": "", "ask": "답은 무엇인가요?", "answer": "② 0.004초"},
        {"n": 2, "name": "왜 L/R인가", "plan": "높이와 빠르기를 나눠요", "need": "$V$", "full": "\\tau = \\frac{L}{R}",
         "ask": "전압을 바꿔도 시간이 같은 까닭은?", "answer": "$V$가 지워져요"},
    ],
    "end": 3,
    "terms": [{"key": "t", "sym": "\\tau", "name": "시정수", "note": "기준 시간", "n": 1},
              {"key": "", "sym": "L", "name": "", "note": "코일 값", "n": 1}],
    "spots": [],
    "why": {"q": "왜 전압이 지워질까요?", "n": 2},
}


class Work:
    """run.Work.step 과 같은 규칙의 메모리 대역. 같은 data 를 넘기면 재개한다."""

    def __init__(self, data=None):
        self.data = {} if data is None else data

    def load(self, name):
        return self.data.get(name)

    def step(self, name, make):
        if name not in self.data:
            self.data[name] = make()
        return self.data[name]


class Fake:
    """프롬프트의 출력 표시로 단계를 알아보고 준비한 답이나 예외를 준다."""

    def __init__(self, plan_raw=None, write_raw=None, review_raw=None, repair_raw=None, recheck_raw=None):
        self.answers = {
            "plan": copy.deepcopy(PLAN) if plan_raw is None else plan_raw,
            "write": copy.deepcopy(WRITE) if write_raw is None else write_raw,
            "review": {"issues": []} if review_raw is None else review_raw,
            "repair": {"change": []} if repair_raw is None else repair_raw,
            "recheck": {"issues": []} if recheck_raw is None else recheck_raw,
        }
        self.calls, self.prompts = [], []

    def __call__(self, prompt, with_page):
        marks = (("# 출력: 풀이 계획", "plan"), ("# 출력: 연결 원고", "write"), ("# 출력: 고칠 장면", "repair"),
                 ("# 출력: 재검토", "recheck"), ("# 출력: 독립 검토", "review"))
        stage = next((k for mark, k in marks if mark in prompt), "?")
        self.calls.append((stage, with_page))
        self.prompts.append((stage, prompt))
        got = self.answers[stage]
        if callable(got):
            got = got(prompt)
        if isinstance(got, Exception):
            raise got
        return copy.deepcopy(got)


def build(teacher, work=None, problem=None, flow=False):
    return narrative.build(problem or PROBLEM, teacher, "책 그림 보는 법", "한국어", flow, work or Work())


class NarrativeTest(unittest.TestCase):
    def test_happy_path_returns_lesson_parts_and_hides_book_answer(self):
        t = Fake()
        text, guide, exp = build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review"])
        self.assertEqual([p for _, p in t.calls], [True, True, False])
        plan_prompt = next(p for s, p in t.prompts if s == "plan")
        write_prompt = next(p for s, p in t.prompts if s == "write")
        self.assertNotIn("SECRET_BOOK_ANSWER", plan_prompt)  # 답을 가리고 계획
        self.assertIn("SECRET_BOOK_ANSWER", write_prompt)
        self.assertEqual(len(text["scenes"]), 3)
        self.assertTrue(all(s["as"] == "none" and s["picture"] == "" for s in text["scenes"]))
        self.assertEqual((text["mine"], text["same"]), ({"no": 2, "text": "0.004초"}, True))
        self.assertEqual(guide["ids"], ["open", "rate", "calc"])
        self.assertEqual(set(exp), {"version", "rule", "steps", "figures", "issues", "warnings", "conditions", "basis"})
        self.assertEqual(exp["basis"]["calc"]["needs"], ["rate"])
        self.assertEqual((exp["version"], exp["rule"], exp["issues"], exp["warnings"]), (1, "narrative", [], []))
        self.assertEqual(list(exp["steps"]), guide["ids"])
        for sid in guide["ids"]:
            self.assertEqual(set(exp["steps"][sid]), {"question", "reason", "conclusion", "more"})
        self.assertEqual(exp["steps"]["rate"]["more"], "전압을 두 배로 해도 같아요.")
        self.assertEqual(set(exp["figures"]), {"rate", "calc"})
        self.assertEqual({f["kind"] for f in exp["figures"].values()}, {"lines"})
        # write.lesson 에 그대로 넣을 수 있는 모양인지 확인한다
        lesson = write.lesson(PROBLEM, text, guide, [0, 0, 1, 1])
        self.assertEqual([s["id"] for s in lesson["scenes"]], ["open", "rate", "calc"])
        self.assertEqual([s["fig"] for s in lesson["scenes"]], [None, None, None])  # as=none 이라 그리기를 기다리지 않는다

    def test_review_issue_repairs_only_flagged_scene_and_rechecks(self):
        issue = {"kind": "missing", "n": 2, "what": "전압이 지워지는 근거가 빠짐", "fix": "두 전압의 합이 전원 전압임을 밝혀요"}
        repair = {"change": [
            {"n": 2, "title": "고친 둘째 장면", "recall": {"answer": "같은 전압을 약분해요."}, "body": ["직렬에서 두 전압의 합은 전원 전압이에요.", "처음 빠르기는 $V/L$, 마지막 높이는 $V/R$이라 $V$가 지워져요."],
             "reason": "두 전압의 합이 전원 전압이라 $V$가 지워져요."},
            {"n": 1, "title": "바뀌면 안 되는 첫 장면", "body": ["엉뚱한 수정"]},
        ]}
        t = Fake(review_raw={"issues": [issue]}, repair_raw=repair)
        text, guide, exp = build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review", "repair", "recheck"])
        self.assertEqual([p for _, p in t.calls], [True, True, False, False, False])
        repair_prompt = next(p for s, p in t.prompts if s == "repair")
        self.assertIn("전압이 지워지는 근거가 빠짐", repair_prompt)
        self.assertIn("둘째 장면: 높이와 빠르기", repair_prompt)
        self.assertNotIn("첫 장면: 답을 먼저 봐요", repair_prompt)
        self.assertEqual(guide["steps"][1]["answer"], "같은 전압을 약분해요.")
        self.assertEqual(text["scenes"][1]["title"], "고친 둘째 장면")
        self.assertEqual(text["scenes"][0]["title"], "첫 장면: 답을 먼저 봐요")
        self.assertIn("두 전압의 합", exp["steps"]["rate"]["reason"])
        self.assertEqual(exp["figures"]["rate"]["kind"], "lines")
        self.assertEqual(exp["issues"], [])

    def test_missing_scenes_and_new_gaps_reuse_plan_and_previous_fix(self):
        drafts = iter([{}, WRITE])
        gaps = {"issues": [{"kind": "missing", "n": 2, "what": "함수의 괄호 설명"},
                           {"kind": "missing", "n": 2, "what": "음수 설명"}]}
        fixes = iter([{"change": [{"n": 1, "body": ["처음 고친 설명"]}]},
                      {"change": [{"n": 2, "body": ["함수의 괄호는 입력, 음수는 0보다 작은 수예요."]}]}])
        reviews = iter([gaps, {"issues": []}])
        teacher = Fake(write_raw=lambda _: next(drafts),
                       review_raw={"issues": [{"kind": "missing", "n": 1, "what": "도입"}]},
                       repair_raw=lambda _: next(fixes), recheck_raw=lambda _: next(reviews))
        text, _, exp = build(teacher)
        self.assertEqual([s for s, _ in teacher.calls],
                         ["plan", "write", "write", "review", "repair", "recheck", "repair", "recheck"])
        self.assertEqual(text["scenes"][0]["body"], ["처음 고친 설명"])
        self.assertIn("음수", text["scenes"][1]["body"][0])
        self.assertEqual(exp["issues"], [])

    def test_unfixed_conflict_is_reported_after_no_progress(self):
        issues = {"issues": [{"kind": "conflict", "n": 3, "what": "결론이 계산과 충돌함", "fix": "계산을 고쳐요"}]}
        t = Fake(review_raw=issues, repair_raw={"change": [{"n": 2, "title": "몰래 고침", "body": ["x"]}]}, recheck_raw=issues)
        text, guide, exp = build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review", "repair", "recheck"])
        self.assertEqual(t.calls.count(("repair", False)), 1)
        self.assertEqual(text["scenes"][1]["title"], "둘째 장면: 높이와 빠르기")  # 짚지 않은 장면은 버림
        self.assertEqual(len(exp["issues"]), 1)
        self.assertIn("충돌", exp["issues"][0])
        self.assertIn("결론이 계산과 충돌함", exp["issues"][0])

    def test_code_check_triggers_one_repair_and_rechecks(self):
        bad = copy.deepcopy(WRITE)
        bad["scenes"][2]["body"] = ["$0.2 \\div 50 = 0.005$초예요."]
        fixed = {"change": [{"n": 3, "body": ["$0.2 \\div 50 = 0.004$초예요."]}]}
        t = Fake(write_raw=bad, repair_raw=fixed)
        text, guide, exp = build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review", "repair", "recheck"])
        self.assertIn("계산이 틀림", next(p for s, p in t.prompts if s == "repair"))
        self.assertEqual(exp["issues"], [])
        self.assertEqual(text["scenes"][2]["body"], ["$0.2 \\div 50 = 0.004$초예요."])

        t = Fake(write_raw=bad, repair_raw={"change": []})
        _, _, exp = build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review", "repair", "recheck"])
        self.assertTrue(any("계산이 틀림" in x for x in exp["issues"]))  # 재검증에서도 코드 검사

    def test_answer_must_be_independent_and_agree_with_book(self):
        missing = copy.deepcopy(PLAN)
        missing.pop("answer")
        t = Fake(plan_raw=missing)
        with self.assertRaisesRegex(ValueError, "independent answer"):
            build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan"])

        conflict = copy.deepcopy(PLAN)
        conflict["answer"] = {"no": 1, "text": "0.5초"}
        t = Fake(plan_raw=conflict)
        with self.assertRaisesRegex(ValueError, "answer conflict"):
            build(t)
        self.assertEqual([s for s, _ in t.calls], ["plan"])  # 답이 어긋나면 원고를 쓰지 않는다

        alone = copy.deepcopy(PROBLEM)
        alone["answer"] = {"from": ""}
        t = Fake()
        text, _, exp = build(t, problem=alone)
        self.assertEqual((text["mine"], exp["issues"]), ({"no": 2, "text": "0.004초"}, []))

        open_problem = {k: v for k, v in PROBLEM.items() if k != "choices"}
        open_problem["answer"] = {"no": 0, "text": "0.005초", "from": "book"}
        open_plan = copy.deepcopy(PLAN)
        open_plan["answer"] = {"no": 0, "text": "0.004초"}
        t = Fake(plan_raw=open_plan, write_raw={**copy.deepcopy(WRITE), "steps": WRITE["steps"]})
        with self.assertRaisesRegex(ValueError, "answer conflict"):
            build(t, problem=open_problem)

        # 단위와 낱말을 버리고 숫자만 같다고 보지 않는다
        unit_problem = {k: v for k, v in PROBLEM.items() if k != "choices"}
        unit_problem["answer"] = {"no": 0, "text": "5 mH", "from": "book"}
        unit_plan = copy.deepcopy(PLAN)
        unit_plan["answer"] = {"no": 0, "text": "5 H"}
        with self.assertRaisesRegex(ValueError, "answer conflict"):
            build(Fake(plan_raw=unit_plan), problem=unit_problem)
        self.assertTrue(narrative._text_same("5 mH", "5 mH"))
        self.assertFalse(narrative._text_same("5 mH", "5 H"))
        self.assertFalse(narrative._text_same("1 MΩ", "1 mΩ"))
        self.assertFalse(narrative._text_same("0.5", "5"))
        self.assertFalse(narrative._text_same("−0.5", "0.5"))
        self.assertTrue(narrative._text_same("1/2", "0.5"))

        # 보기 칸이 비어 있어도 번호를 밀지 않는다
        gap = copy.deepcopy(PROBLEM)
        gap["choices"] = ["", "0.004초"]
        t = Fake()
        text, guide, exp = build(t, problem=gap)
        self.assertEqual((text["mine"], exp["issues"]), ({"no": 2, "text": "0.004초"}, []))

        # 보기 번호와 본문이 서로 다른 답을 말하면 거절한다
        wrong_text = copy.deepcopy(PLAN)
        wrong_text["answer"] = {"no": 2, "text": "0.5초"}
        with self.assertRaisesRegex(ValueError, "conflicts with choice"):
            build(Fake(plan_raw=wrong_text))

    def test_plan_needs_cycle_and_missing_evidence_are_detected(self):
        cycle = copy.deepcopy(PLAN)
        cycle["steps"][0]["needs"] = ["calc"]
        cycle["steps"][2]["needs"] = ["open"]
        for raw, pattern in ((cycle, "cycle"),):
            t = Fake(plan_raw=raw)
            with self.assertRaisesRegex(ValueError, pattern):
                build(t)
            self.assertEqual([s for s, _ in t.calls], ["plan"])

        unknown = copy.deepcopy(PLAN)
        unknown["steps"][1]["needs"] = ["ghost"]
        with self.assertRaisesRegex(ValueError, "unknown step"):
            build(Fake(plan_raw=unknown))

        order = copy.deepcopy(PLAN)
        order["steps"][0]["needs"] = ["rate"]
        order["steps"][1]["needs"] = []
        with self.assertRaisesRegex(ValueError, "earlier step"):
            build(Fake(plan_raw=order))

        no_evidence = copy.deepcopy(PLAN)
        no_evidence["steps"][0]["evidence"] = []
        with self.assertRaisesRegex(ValueError, "evidence"):
            build(Fake(plan_raw=no_evidence))

        no_checks = copy.deepcopy(PLAN)
        no_checks["checks"] = []
        with self.assertRaisesRegex(ValueError, "check questions"):
            build(Fake(plan_raw=no_checks))

        no_wrong = copy.deepcopy(PLAN)
        no_wrong["wrong"] = []
        with self.assertRaisesRegex(ValueError, "wrong-answer"):
            build(Fake(plan_raw=no_wrong))

    def test_only_allowed_figures_are_kept(self):
        raw = copy.deepcopy(WRITE)
        raw["scenes"][0]["fig"] = {"kind": "svg", "svg": "<svg></svg>"}
        raw["scenes"][1]["fig"] = {"kind": "graph", "alt": "x", "x": {"max": 1}, "y": {"max": 1}, "items": []}
        t = Fake(write_raw=raw)
        _, guide, exp = build(t)
        self.assertEqual(set(exp["figures"]), {"rate", "calc"})
        self.assertEqual(exp["figures"]["rate"]["kind"], "graph")
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review"])  # 버린 그림은 고치기를 부르지 않는다
        self.assertEqual(exp["issues"], [])
        self.assertTrue(any("svg" in x for x in exp["warnings"]))

        flow_write = copy.deepcopy(WRITE)
        flow_write["scenes"][0]["fig"] = {"kind": "flow", "type": "workflow", "alt": "순서"}
        t = Fake(write_raw=flow_write)
        _, _, exp = build(t, flow=True)
        self.assertEqual(exp["figures"]["open"]["kind"], "archify")
        self.assertEqual(exp["warnings"], [])
        _, _, exp_off = build(Fake(write_raw=flow_write), flow=False)
        self.assertNotIn("open", exp_off["figures"])
        self.assertTrue(any("archify" in x for x in exp_off["warnings"]))
        self.assertEqual(exp_off["issues"], [])

    def test_resume_continues_from_saved_steps(self):
        data = {}
        t = Fake(review_raw=RuntimeError("stop"))
        with self.assertRaises(RuntimeError):
            build(t, work=Work(data))
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review"])
        self.assertEqual(set(data), {"plan", "write"})

        t = Fake()
        out = build(t, work=Work(data))
        self.assertEqual([s for s, _ in t.calls], ["review"])  # 계획·원고는 다시 묻지 않는다
        self.assertEqual(set(data), {"plan", "write", "review"})
        t = Fake()
        out2 = build(t, work=Work(data))
        self.assertEqual(t.calls, [])
        self.assertEqual(out, out2)

        data2 = {}
        issue = {"issues": [{"kind": "missing", "n": 2, "what": "근거 빠짐", "fix": "보충"}]}
        t = Fake(review_raw=issue, repair_raw=RuntimeError("stop again"))
        with self.assertRaises(RuntimeError):
            build(t, work=Work(data2))
        self.assertEqual([s for s, _ in t.calls], ["plan", "write", "review", "repair"])
        self.assertEqual(set(data2), {"plan", "write", "review"})
        t = Fake(repair_raw={"change": [{"n": 2, "body": ["보충한 근거예요."]}]})
        text, _, exp = build(t, work=Work(data2))
        self.assertEqual([s for s, _ in t.calls], ["repair", "recheck"])
        self.assertEqual(text["scenes"][1]["body"], ["보충한 근거예요."])
        self.assertEqual(exp["issues"], [])

    def test_malformed_or_ambiguous_outputs_raise_value_error(self):
        short = copy.deepcopy(WRITE)
        short["scenes"] = short["scenes"][:2]
        with self.assertRaisesRegex(ValueError, "scenes but plan has"):
            build(Fake(write_raw=short))

        no_fields = copy.deepcopy(WRITE)
        del no_fields["scenes"][1]["reason"]
        with self.assertRaisesRegex(ValueError, "explanation fields"):
            build(Fake(write_raw=no_fields))

        no_recall = copy.deepcopy(WRITE)
        no_recall["steps"][0]["ask"] = ""
        with self.assertRaisesRegex(ValueError, "ask and answer"):
            build(Fake(write_raw=no_recall))
        no_answer = copy.deepcopy(WRITE)
        no_answer["steps"][1]["answer"] = " "
        with self.assertRaisesRegex(ValueError, "ask and answer"):
            build(Fake(write_raw=no_answer))

        bad_review = {"issues": [{"kind": "fact", "n": 99, "what": "없는 장면"}]}
        with self.assertRaisesRegex(ValueError, "unknown scene"):
            build(Fake(review_raw=bad_review))

        with self.assertRaisesRegex(ValueError, "repair has no change list"):
            build(Fake(review_raw={"issues": [{"kind": "fact", "n": 1, "what": "틀림"}]}, repair_raw={}))

    def test_scene_fields_follow_plan_step_order(self):
        raw = copy.deepcopy(WRITE)
        for i, s in enumerate(raw["scenes"], 1):
            s["n"] = 10 - i  # 모델이 적은 n·id 는 믿지 않는다
            s["id"] = f"wrong{i}"
        t = Fake(write_raw=raw)
        text, guide, exp = build(t)
        self.assertEqual(guide["ids"], ["open", "rate", "calc"])
        self.assertEqual(list(exp["steps"]), ["open", "rate", "calc"])
        self.assertEqual(exp["steps"]["open"]["question"], PLAN["steps"][0]["question"])
        self.assertEqual(exp["steps"]["rate"]["question"], PLAN["steps"][1]["question"])
        self.assertEqual(exp["steps"]["calc"]["conclusion"], PLAN["steps"][2]["conclusion"])
        self.assertEqual([s["title"] for s in text["scenes"]], [s["title"] for s in WRITE["scenes"]])


if __name__ == "__main__":
    unittest.main()
