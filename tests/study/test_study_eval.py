"""실제 모델 평가 도구（scripts/study_eval.py）의 판정과 경계. 모델도 데스크톱도 부르지 않는다."""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import study_eval as run  # noqa: E402
import study_eval_cases as cases  # noqa: E402
import study_eval_report as report  # noqa: E402

from easyread.engines.engines import Cancelled, EngineError  # noqa: E402

ELECTRICAL = cases.BY_ID["electrical"]
GOOD = [{"ok": True}]


class CasesTest(unittest.TestCase):
    def test_seven_subjects_each_with_a_true_answer(self):
        self.assertEqual(len({c.subject for c in cases.CASES}), 7)
        for case in cases.CASES:
            with self.subTest(case.id):
                truth = case.expected({})
                nearest = min(range(len(case.choices)), key=lambda i: abs(float(case.choices[i]) - truth))
                self.assertEqual(nearest + 1, case.answer)
                self.assertTrue(report.close(float(case.choices[nearest]), truth))

    def test_every_replay_point_can_be_set_and_changes_the_number(self):
        for case in cases.CASES:
            self.assertEqual(bool(case.points), case.surface == "experiment")
            inputs = {x.id: x for x in case.inputs}
            for point in case.points:
                with self.subTest(case.id, point=point):
                    for key, value in point.items():
                        x = inputs[key]
                        steps = (value - x.low) / x.step
                        self.assertTrue(x.low <= value <= x.high and abs(steps - round(steps)) < 1e-9)
                    # A display that never updates must fail every point
                    self.assertFalse(report.close(case.expected({}), case.expected(point)))

    def test_the_request_gives_the_ids_but_no_expected_numbers(self):
        for case in cases.CASES:
            for x in case.inputs:
                self.assertIn(f'id="{x.id}"', case.request)
            for point in case.points:
                self.assertNotIn(f"{case.expected(point):.3f}", case.request)
        self.assertNotIn("workspace", cases.BY_ID["mathematics"].request)


class ReadoutTest(unittest.TestCase):
    def test_one_number_after_the_agreed_word(self):
        for text, value in (("관찰값: 2.302 A", 2.302), ("관찰값\n1,234.5 m", 1234.5), ("관찰값 = −0.5", -0.5),
                            ("관찰값: 1.2e-3", 0.0012), ("관찰값: 3\n다시 관찰값: 3.000", 3)):
            self.assertEqual(report.readout(text), value)

    def test_missing_or_conflicting_numbers_do_not_pass(self):
        for text in ("2.302 A", "관찰값: - A", "관찰값: 1 관찰값: 2"):
            self.assertFalse(report.compare(1, text)["ok"])

    def test_tolerance(self):
        self.assertTrue(report.compare(2.3021, "관찰값: 2.302")["ok"])
        self.assertTrue(report.compare(0, "관찰값: 0.000")["ok"])
        self.assertFalse(report.compare(2.3021, "관찰값: 2.35")["ok"])


class WorkTest(unittest.TestCase):
    def test_failures_repairs_and_self_checks(self):
        error = {"found": [{"kind": "error", "text": "x"}]}
        got = report.work([
            {"do": "help", "card": "lab"}, {"do": "calc", "n": 2},
            {"do": "workspace", "action": "preview", **error}, {"do": "workspace", "action": "write"},
            {"do": "workspace", "action": "preview"}, {"do": "workspace", "action": "preview", "n": 2},
            {"do": "workspace", "action": "publish"}, {"do": "edit", "found": [{"kind": "problem", "text": "y"}]},
            {"do": "look", "found": [{"kind": "crowded", "text": "z"}]}, {"do": "finish", "back": True}, {"do": "said", "say": "끝"}])
        self.assertEqual((got["failures"], got["repaired"], got["unrepaired"], got["sent_back"]), (2, 1, 1, 1))
        self.assertEqual(got["previews"], {"default": 1, "with_actions": 1, "failed": 1})
        self.assertEqual(got["self_check"], {"calculations": 1, "before_publish": True})
        self.assertEqual(got["cards"], ["lab"])

    def test_a_check_after_publishing_is_not_a_check_before_it(self):
        rows = [{"do": "workspace", "action": "publish"}, {"do": "calc"}]
        self.assertIs(report.work(rows)["self_check"]["before_publish"], False)
        self.assertIsNone(report.work(rows[1:])["self_check"]["before_publish"])


class JudgeTest(unittest.TestCase):
    def test_reasons(self):
        right = {"no": ELECTRICAL.answer}
        for answer, made, replays, reasons in (
                (right, 1, GOOD, []), ({"no": 1}, 1, GOOD, ["wrong_answer"]), (None, 1, GOOD, ["no_answer"]),
                (right, 0, [], ["no_experiment"]), (right, 1, [*GOOD, {"ok": False}], ["replay_mismatch"]), (right, 1, [], ["replay_mismatch"])):
            got = report.judge(ELECTRICAL, answer, made, replays)
            self.assertEqual((got["reasons"], got["status"]), (reasons, "failed" if reasons else "passed"))

    def test_an_extra_experiment_is_a_tool_choice_not_a_wrong_lesson(self):
        case = cases.BY_ID["mathematics"]
        got = report.judge(case, {"no": case.answer}, 1, [])
        self.assertEqual((got["status"], got["tool_choice"]["ok"]), ("passed", False))


class SummaryTest(unittest.TestCase):
    ROWS = [{"case": "electrical", "subject": "전기", "status": "passed", "usage": {"input": 5, "cached": 1, "output": 2}},
            {"case": "physics", "subject": "물리", "status": "timeout", "usage": None}]

    def test_unreported_usage_is_not_zero(self):
        self.assertIsNone(report.usage({"calls": 0, "input": 0, "cached": 0, "output": 0}))
        total = report.summary(self.ROWS, "model")
        self.assertEqual((total["usage_reported"], total["usage"]["input"], total["measured"]), (1, 5, 2))
        self.assertIsNone(report.summary(self.ROWS[1:], "model")["usage"])

    def test_account_limits_are_left_out(self):
        self.assertEqual(report.usage({"calls": 1, "input": 5, "cached": 1, "output": 2, "limits": {"x": 1}, "engine": "claude"}),
                         {"input": 5, "cached": 1, "output": 2})

    def test_the_stand_in_never_counts_as_a_model(self):
        total = report.summary(self.ROWS, "fixture")
        self.assertFalse(total["counts_as_model_result"])
        text = report.markdown({"source": "fixture", "summary": total, "results": self.ROWS, "requested_model": "", "models": []})
        self.assertIn("모델 성능이 아닙니다", text)
        self.assertIn("보고 없음", text)

    def test_exit_code(self):
        for status, code in (("passed", 0), ("failed", 1), ("timeout", 1), ("error", 2), ("not_run", 2)):
            self.assertEqual(report.exit_code(report.summary([{"status": status}], "model")), code)


class BoundsTest(unittest.TestCase):
    def test_streaming_result_reaps_the_cli_before_the_observer_is_discarded(self):
        from easyread.engines import engines

        raw = io.StringIO('{"type":"result"}\n')
        proc = mock.Mock(stdout=raw, stderr=io.StringIO(), poll=mock.Mock(return_value=None))
        with mock.patch.object(engines, "_popen", return_value=proc), mock.patch.object(run._case, "seen", {}, create=True):
            with run.real_model():
                cli = engines._popen(["claude", "--tools", "Read", "--allowedTools", "mcp__nuguna__workspace"], Path.cwd())
                self.assertEqual(next(iter(cli.stdout)), '{"type":"result"}\n')
            proc.kill.assert_called_once()
            proc.wait.assert_called_once_with(timeout=20)
            self.assertIs(proc.stdout, raw)
            self.assertTrue(raw.closed and proc.stderr.closed)

    def test_only_study_tools_and_no_user_settings(self):
        args = run.bounded(["claude", "-p", "--allowedTools", "Read,WebFetch,mcp__nuguna__edit", "--tools", "Read,WebFetch"])
        self.assertEqual(args[args.index("--tools") + 1], "")
        self.assertEqual(args[args.index("--allowedTools") + 1], "mcp__nuguna__edit")
        self.assertEqual(args[args.index("--setting-sources") + 1], "")
        self.assertIn("--restricted", args)

    def test_a_cli_that_cannot_limit_its_tools_is_refused(self):
        with self.assertRaises(run.Refused):
            run.bounded(["claude", "-p", "--allowedTools", "Read"])

    def test_environment_keeps_only_the_sign_in(self):
        env = {"ANTHROPIC_API_KEY": "k", "ANTHROPIC_BASE_URL": "u", "CLAUDECODE": "1", "CLAUDE_CODE_USE_BEDROCK": "1",
               "CLAUDE_CONFIG_DIR": "d", "PATH": "p"}
        run.clean_env(env)
        self.assertEqual(env, {"CLAUDE_CONFIG_DIR": "d", "PATH": "p"})

    def test_the_model_process_starts_in_another_folder_and_ends_with_its_children(self):
        parent = ("import subprocess, sys; print(sys.stdin.readline().strip(), flush=True); "
                  "subprocess.run([sys.executable, '-c', 'import time; print(1, flush=True); time.sleep(60)'])")
        with tempfile.TemporaryDirectory() as folder:
            proc = subprocess.Popen(run.owned([sys.executable, "-c", parent]), cwd=folder, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
            proc.stdin.write("prompt\n")
            proc.stdin.close()
            self.assertEqual([proc.stdout.readline().strip() for _ in range(2)], ["prompt", "1"])
            proc.kill()
            if os.name == "nt":
                self.assertEqual(proc.stdout.read(), "")  # Ends only when the grandchild has let go of the pipe
            proc.stdout.close()
            proc.wait(timeout=10)

    def observe(self, **init):
        event = {"type": "system", "subtype": "init", "model": "m", "apiKeySource": "none", "tools": ["mcp__nuguna__edit"], **init}
        seen, refuse, lines = {}, mock.Mock(), [json.dumps(event) + "\n", "not json\n"]
        self.assertEqual(list(run.Observed(iter(lines), seen, refuse)), lines)
        return seen, refuse.called

    def test_other_tools_or_a_charged_key_stop_the_model(self):
        seen, stopped = self.observe()
        self.assertEqual((seen["model"], seen["tools"], stopped), ("m", ["edit"], False))
        for more in ({"tools": ["mcp__nuguna__edit", "Bash"]}, {"apiKeySource": "ANTHROPIC_API_KEY"}):
            seen, stopped = self.observe(**more)
            self.assertTrue(stopped and seen["refused"])

    def test_nothing_runs_without_an_explicit_choice(self):
        for argv in ([], ["--real", "--fixture"], ["--real", "--timeout", "5"], ["--real", "--concurrency", "9"], ["--real", "--case", "x"]):
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                run.parse(argv)


class EndingTest(unittest.TestCase):
    """How a lesson that did not finish is reported."""

    def end(self, make, timeout=30, desktop=None, stop=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        args = SimpleNamespace(real=True, command="claude", model="sonnet", effort="", timeout=timeout)
        child = SimpleNamespace(poll=lambda: desktop)
        with mock.patch("easyread.study.board.agent.make", make), mock.patch.object(run, "say"):
            return run.run_case(None, None, child, ELECTRICAL, args, Path(tmp.name), stop or threading.Event())

    @staticmethod
    def quit(app, ws, pid, ecfg, by, cancel, *_, **__):
        run._case.seen["result"] = {"is_error": False}
        raise EngineError("stopped early")

    def test_the_time_limit(self):
        def slow(app, ws, pid, ecfg, by, cancel, *_, **__):
            self.assertTrue(cancel.wait(10))
            raise Cancelled()
        got = self.end(slow, timeout=0.05)
        self.assertEqual((got["status"], got["usage"]), ("timeout", None))

    def test_a_model_that_gives_up_failed_but_a_broken_cli_or_desktop_was_not_measured(self):
        self.assertEqual(self.end(self.quit)["status"], "failed")
        self.assertEqual(self.end(self.quit, desktop=1)["status"], "error")
        self.assertEqual(self.end(mock.Mock(side_effect=EngineError("not signed in")))["status"], "error")

    def test_a_stopped_run_starts_nothing_more(self):
        stop, make = threading.Event(), mock.Mock()
        stop.set()
        self.assertEqual(self.end(make, stop=stop)["status"], "not_run")
        make.assert_not_called()


if __name__ == "__main__":
    unittest.main()
