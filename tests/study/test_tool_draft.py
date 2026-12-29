import json
import re
import threading
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from easyread.engines import engines
from easyread.server import study_api
from easyread.study import tool_draft

CASES = [{"input": {"r": 1}, "expected": 3.142}, {"input": {"r": 2}, "expected": 12.566}]
SCHEMA = {"kind": "object", "fields": [{"key": "r", "type": "number", "label": "반지름", "unit": "cm", "min": 0}]}
GOOD = {"name": "원의  넓이", "source": "import json\nprint(json.dumps(round(3.14159 * inputData['r'] ** 2, 3)))",
        "cases": CASES, "inputSchema": SCHEMA}
FIXED = "import json, math\nprint(json.dumps(round(math.pi * inputData['r'] ** 2, 3)))"
SECRET = "SECRET-9137"


def ask(**more):
    return {"request": "원의 넓이를 구하는 도구", "language": "python", "requestId": str(uuid.uuid4()), **more}


def repair(**more):
    return {"source": GOOD["source"], "cases": CASES, "failedCase": 2, "reason": "Mismatch at $: value mismatch (number)", **more}


class ToolDraftTest(unittest.TestCase):
    def setUp(self):
        self.drafts = tool_draft.Drafts(lambda: ({"engine": "claude"}, {"model": "Claude Sonnet"}))
        self.app = SimpleNamespace(study=SimpleNamespace(drafts=self.drafts))
        self.calls = []
        self.answers = [json.dumps(GOOD, ensure_ascii=False)]

        def run(cfg, prompt, cwd, images=None, cancel=None, meter=None):
            self.calls.append((prompt, Path(cwd)))
            self.assertEqual(list(Path(cwd).iterdir()), [])
            answer = self.answers.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer(cancel) if callable(answer) else answer
        engine = patch.object(tool_draft.engines, "run", run)
        engine.start()
        self.addCleanup(engine.stop)

    def post(self, body, action="tool-draft"):
        return study_api.library_post(self.app, [action], body)

    def refused(self, body) -> str:
        with self.assertRaises(ValueError) as got:
            self.post(body)
        self.assertEqual(self.drafts.running, {})
        self.assertNotIn(SECRET, str(got.exception))
        self.assertIsNone(got.exception.__cause__)
        return str(got.exception)

    def test_draft_is_plain_checked_text(self):
        got = self.post(ask())
        self.assertEqual(got, {**GOOD, "name": "원의 넓이", "language": "python", "model": "Claude Sonnet"})
        prompt, cwd = self.calls[0]
        self.assertIn("원의 넓이를 구하는 도구", prompt)
        self.assertIn("print(json.dumps(", prompt)
        self.assertFalse(cwd.exists())
        self.assertEqual(self.drafts.running, {})

    def test_a_tool_learns_how_to_draw_with_the_tags_the_page_accepts(self):
        self.answers = [json.dumps(GOOD), json.dumps({"source": FIXED})]
        self.post(ask())
        self.post(ask(repair=repair()))
        engine = (Path(__file__).parents[2] / "easyread/web/js/study/board-picture.js").read_text(encoding="utf-8")
        words = {name: re.findall(r'"(\w+)"', re.search(rf"const {name} = \[([^\]]+)\]", engine)[1]) for name in ("TAGS", "PARTS", "COLORS")}
        self.assertEqual(len(words["TAGS"]), 10)
        for prompt, _ in self.calls:
            self.assertIn('"picture": {"title": "...", "width": 600', prompt)
            rules = prompt[prompt.index('"picture"'):]
            for word in sum(words.values(), []):
                self.assertRegex(rules, rf"\b{word}\b")

    def test_javascript_asks_for_its_own_output(self):
        self.answers = ["Here it is:\n```json\n" + json.dumps({**GOOD, "source": "console.log(1)"}) + "\n```"]
        self.assertEqual(self.post(ask(language="javascript"))["language"], "javascript")
        self.assertIn("console.log(JSON.stringify(result))", self.calls[0][0])

    def test_repair_keeps_the_examples_and_sends_the_request_with_the_reason(self):
        self.answers = [json.dumps({"source": FIXED, "cases": [{"input": 1, "expected": 1}], "name": "X", "language": "python"})]
        got = self.post(ask(repair=repair()))
        self.assertEqual(got, {"language": "python", "source": FIXED, "cases": CASES, "model": "Claude Sonnet"})
        prompt = self.calls[0][0]
        self.assertIn("example 2", prompt)
        self.assertIn("value mismatch (number)", prompt)
        self.assertIn("원의 넓이를 구하는 도구", prompt)

    def test_repair_covers_a_program_that_stopped_with_an_error(self):
        self.answers = [json.dumps({"source": FIXED})]
        reason = "Program failed while checking an example"
        self.assertEqual(self.post(ask(repair=repair(failedCase=1, reason=reason)))["source"], FIXED)
        prompt = self.calls[0][0]
        self.assertIn(reason, prompt)
        self.assertIn("stopped with an error", prompt)

    def test_same_source_is_not_a_repair(self):
        self.answers = [json.dumps({"source": GOOD["source"]})] * 2
        self.refused(ask(repair=repair()))
        self.assertEqual(len(self.calls), 2)

    def test_bad_requests_never_reach_the_ai(self):
        bad = [ask(request=" "), ask(request=SECRET * 200), ask(request=None), ask(request="a\0b"), ask(request="\ud800"), ask(language="ruby"),
               ask(language=["python"]), ask(requestId="x"), ask(requestId=None), [], ask(request=" ", repair=repair()),
               ask(request=SECRET * 200, repair=repair()), ask(request=None, repair=repair()), ask(repair=[]), ask(repair={}),
               ask(repair=repair(source=" ")), ask(repair=repair(cases=[])), ask(repair=repair(cases=CASES * 3)),
               ask(repair=repair(failedCase=0)), ask(repair=repair(failedCase=3)), ask(repair=repair(failedCase=True)),
               ask(repair=repair(reason="")), ask(repair=repair(reason=SECRET * 50)), ask(repair=repair(extra=SECRET))]
        for body in bad:
            self.refused(body)
        self.assertEqual(self.calls, [])

    def test_unusable_answers_are_asked_once_more(self):
        self.answers = ["sorry", json.dumps(GOOD)]
        self.assertEqual(self.post(ask())["cases"], CASES)
        self.assertEqual(self.calls[0][0], self.calls[1][0])
        for change in ({"name": ""}, {"name": "가" * 81}, {"name": "a\u202eb"}, {"name": 3}, {"source": ""}, {"source": "x" * 20_001},
                       {"source": "a\0b"}, {"source": "\ud800"}, {"cases": []}, {"cases": CASES * 3}, {"cases": [{"input": 1}]},
                       {"cases": [{"input": 1, "expected": float("nan")}]}, {"language": "javascript"}):
            with self.subTest(change=str(change)[:40]):
                self.answers = [json.dumps({**GOOD, **change, "note": SECRET})] * 2
                self.refused(ask())
                self.assertEqual(self.answers, [])

    def test_an_unusable_form_is_left_out(self):
        for schema in (None, [], {}, {"kind": float("nan")}, {"kind": "\ud800"}, {"kind": "x" * 17_000}):
            self.answers = [json.dumps({**GOOD, "inputSchema": schema})]
            got = self.post(ask())
            self.assertNotIn("inputSchema", got)
            json.dumps(got, allow_nan=False, ensure_ascii=False).encode("utf-8")

    def test_engine_errors_do_not_repeat_what_was_sent(self):
        self.answers = [engines.EngineError(f"output is not JSON: {SECRET}")]
        with self.assertLogs(tool_draft.log, "WARNING") as logs:
            other = self.refused(ask(request=SECRET))
        self.assertNotIn(SECRET, "".join(logs.output))
        self.answers = [engines.EngineError(f"usage limit reached {SECRET}")]
        with self.assertLogs(tool_draft.log, "WARNING"):
            self.assertNotEqual(self.refused(ask()), other)
        self.assertEqual(len(self.calls), 2)

    def wait(self, started):
        def answer(cancel):
            started.set()
            if not cancel.wait(10):
                raise AssertionError("not cancelled")
            raise engines.Cancelled()
        return answer

    def test_cancel_stops_the_running_call_and_frees_its_place(self):
        starts = [threading.Event(), threading.Event()]
        self.answers = [self.wait(s) for s in starts]
        bodies, got = [ask(), ask()], {}
        threads = [threading.Thread(target=lambda b=b: got.__setitem__(b["requestId"], self.post(b))) for b in bodies]
        for thread, started in zip(threads, starts):
            thread.start()
            self.assertTrue(started.wait(5))
        with self.assertRaises(ValueError):  # 세 번째
            self.post(ask())
        with self.assertRaises(ValueError):  # 같은 번호
            self.post(bodies[0])
        self.assertEqual(self.post({"requestId": bodies[0]["requestId"].upper()}, "tool-draft-cancel"), {"cancelled": True})
        threads[0].join(5)
        self.assertEqual(got, {bodies[0]["requestId"]: {"cancelled": True}})
        self.answers = [json.dumps(GOOD)]
        self.assertIn("source", self.post(ask()))
        self.post({"requestId": bodies[1]["requestId"]}, "tool-draft-cancel")
        threads[1].join(5)
        self.assertEqual(self.drafts.running, {})

    def test_an_answer_that_arrives_after_cancel_is_dropped(self):
        body = ask()

        def answer(cancel):
            self.post({"requestId": body["requestId"]}, "tool-draft-cancel")
            return json.dumps(GOOD)
        self.answers = [answer]
        self.assertEqual(self.post(body), {"cancelled": True})

    def test_a_cancel_that_arrives_first_still_counts_once(self):
        body = ask()
        self.assertEqual(self.post({"requestId": body["requestId"]}, "tool-draft-cancel"), {"cancelled": False})
        self.assertEqual(self.post(body), {"cancelled": True})
        self.assertEqual(self.calls, [])
        self.assertIn("source", self.post(body))
        for odd in ({}, [], {"requestId": 3}):
            self.assertEqual(self.post(odd, "tool-draft-cancel"), {"cancelled": False})

    def test_time_limit_is_an_error_not_a_cancel(self):
        self.answers = [self.wait(threading.Event())]
        with patch.object(tool_draft, "LIMIT", .05):
            self.refused(ask())


if __name__ == "__main__":
    unittest.main()
