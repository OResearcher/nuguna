import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.engines.engines import Cancelled
from easyread.library.store import Workspace
from easyread.study import files, generate
from easyread.study.jobs import StudyJobs, pick
from tests.study import sample

MODEL = {"id": "sonnet", "engine": "claude", "model": "sonnet"}


class FakeLib:
    def __init__(self, ws):
        self._ws = ws

    def ws(self, pid):
        return self._ws if pid == self._ws.id else None


def wait_for(jobs, pid, job_id, states=("done", "error", "cancelled"), timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        job = next(j for j in jobs.list(pid) if j["id"] == job_id)
        if job["state"] in states:
            return job
        time.sleep(0.01)
    raise AssertionError(f"작업 {job_id}이 {states} 중 하나가 되지 않았다: {job}")


class PickTest(unittest.TestCase):
    CFG = {"chat": {"models": [{"id": "opus"}, {"id": "sonnet"}, {"id": "gpt"}], "default": "opus",
                    "study": {"scan": {"model": "gpt", "effort": "low"}, "lesson": {"model": "", "effort": "high"}}}}

    def test_table(self):
        self.assertEqual(pick(self.CFG, "scan", "sonnet", ""), ("sonnet", "", "doc"))
        self.assertEqual(pick(self.CFG, "scan", "sonnet", "max"), ("sonnet", "max", "doc"))
        self.assertEqual(pick(self.CFG, "scan"), ("gpt", "low", "settings"))
        self.assertEqual(pick(self.CFG, "scan", "", "max"), ("gpt", "max", "settings"))
        self.assertEqual(pick(self.CFG, "lesson"), ("opus", "high", "default"))

    def test_removed_settings_model_falls_back_to_default(self):
        cfg = {"chat": {**self.CFG["chat"], "models": [{"id": "opus"}]}}
        self.assertEqual(pick(cfg, "scan"), ("opus", "low", "default"))


class RenderModelTest(unittest.TestCase):
    """영상·그림 작업은 이 문서에서 설명용으로 고른 모델로 돈다（부르는 쪽이 모델을 말하지 않아도）."""
    def asked(self, settings, **given):
        with tempfile.TemporaryDirectory() as tmp:
            ws = Workspace(sample.make(Path(tmp)))
            jobs = StudyJobs(FakeLib(ws))
            cfg = {"chat": {"models": [{"id": "opus"}, {"id": "sonnet"}], "default": "opus"}}
            with patch("easyread.study.jobs.files.load_state", return_value={"settings": settings}), \
                    patch("easyread.study.jobs.config.load", return_value=cfg), \
                    patch("easyread.study.jobs.visuals.claim", return_value=["s1"]), \
                    patch.object(jobs, "submit", return_value=[]) as submit:
                jobs.render_pending(ws, sample.PID, **given)
            return submit.call_args.args[3:5]

    def test_uses_the_workbooks_lesson_model(self):
        self.assertEqual(self.asked({"lesson_model": "sonnet", "lesson_effort": "low"}), ("sonnet", "low"))
        self.assertEqual(self.asked({"model": "sonnet"}), ("sonnet", ""))
        self.assertEqual(self.asked({"lesson_model": "", "model": "sonnet"}), ("", ""))
        self.assertEqual(self.asked({"lesson_model": "gone", "lesson_effort": "low"}), ("", ""))
        self.assertEqual(self.asked({"lesson_model": "sonnet"}, model="opus", effort="max"), ("opus", "max"))


class JobsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.ws = Workspace(sample.make(Path(cls.tmp.name)))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setUp(self):
        self.jobs = StudyJobs(FakeLib(self.ws))
        for target, fake in (
                ("easyread.study.jobs.config.load", lambda: {}),
                ("easyread.study.jobs.chat_models.models", lambda cfg: [MODEL]),
                ("easyread.study.jobs.chat_models.find", lambda cfg, mid: MODEL),
                ("easyread.study.jobs.chat_models.engine_cfg", lambda cfg, mid: ({"engine": "claude", "claude": {"model": "sonnet"}}, MODEL)),
                ("easyread.study.jobs.chat_models.label", lambda m: "Claude Sonnet")):
            p = patch(target, fake)
            p.start()
            self.addCleanup(p.stop)

    def submit(self, kind="scan", keys=("12",), model="", effort=""):
        return self.jobs.submit(self.ws, kind, list(keys), model, effort)

    def test_success_runs_generate_with_by_and_label(self):
        calls = []
        with patch.object(generate, "scan_page", lambda ws, n, ecfg, by, cancel, meter=None: calls.append((n, ecfg["engine"], by, cancel))):
            (job,) = self.submit(keys=("12",), effort="low")
            self.assertEqual((job["kind"], job["key"], job["model"]), ("scan", "12", "Claude Sonnet · low"))
            done = wait_for(self.jobs, self.ws.id, job["id"])
        self.assertEqual(done["state"], "done")
        self.assertTrue(done["done_at"])
        n, engine, by, _ = calls[0]
        self.assertEqual((n, engine, by), (12, "claude", {"model": "Claude Sonnet", "engine": "claude", "effort": "low"}))

    def test_label_without_effort(self):
        with patch.object(generate, "scan_page", lambda *a, **k: None):
            (job,) = self.submit(model="sonnet")
            wait_for(self.jobs, self.ws.id, job["id"])
        self.assertEqual(job["model"], "Claude Sonnet")

    def test_role_and_settings_effort_are_recorded(self):
        cfg = {"chat": {"study": {"scan": {"model": "", "effort": "low"}, "lesson": {"model": "sonnet", "effort": "high"}}}}
        with patch("easyread.study.jobs.config.load", lambda: cfg), \
                patch.object(generate, "scan_page", lambda *a, **k: None), \
                patch.object(generate, "make_lesson", lambda *a, **k: None):
            (a,) = self.submit()
            (b,) = self.submit("lesson", ["p012-02"])
            wait_for(self.jobs, self.ws.id, a["id"])
            wait_for(self.jobs, self.ws.id, b["id"])
        self.assertEqual((a["role"], a["model"]), ("scan", "Claude Sonnet · low"))
        self.assertEqual((b["role"], b["model"]), ("lesson", "Claude Sonnet · high"))
        with self.assertRaises(ValueError):
            self.submit(model="nope")

    def test_card_effort_is_kept_and_unsupported_settings_effort_is_dropped(self):
        got = []
        cfg = {"chat": {"study": {"scan": {"model": "", "effort": "persistent"}}}}
        card = lambda c, mid: ({"engine": "claude", "claude": {"model": "sonnet", "reasoning_effort": "high"}}, MODEL)
        with patch("easyread.study.jobs.chat_models.engine_cfg", card), \
                patch.object(generate, "scan_page", lambda ws, n, ecfg, by, cancel, meter=None: got.append(ecfg["claude"]["reasoning_effort"])):
            (a,) = self.submit(keys=("1",))
            wait_for(self.jobs, self.ws.id, a["id"])
            with patch("easyread.study.jobs.config.load", lambda: cfg):
                (b,) = self.submit(keys=("2",))
                wait_for(self.jobs, self.ws.id, b["id"])
                with self.assertRaises(ValueError):
                    self.submit(keys=("3",), effort="persistent")
        self.assertEqual(got, ["high", "high"])
        self.assertEqual(b["model"], "Claude Sonnet")

    def test_lesson_dispatch(self):
        got = []
        with patch.object(generate, "make_lesson", lambda ws, pid, *a, **k: got.append(("lesson", pid))):
            (a,) = self.submit("lesson", ["p012-02"])
            wait_for(self.jobs, self.ws.id, a["id"])
        self.assertEqual(got, [("lesson", "p012-02")])

    def test_error_is_recorded(self):
        def boom(*a, **k):
            raise RuntimeError("터졌어요")
        with patch.object(generate, "scan_page", boom):
            (job,) = self.submit()
            done = wait_for(self.jobs, self.ws.id, job["id"])
        self.assertEqual((done["state"], done["error"]), ("error", "터졌어요"))

    def test_running_job_can_be_cancelled(self):
        started = threading.Event()

        def slow(ws, n, ecfg, by, cancel, meter=None):
            started.set()
            if cancel.wait(10):
                raise Cancelled()
        with patch.object(generate, "scan_page", slow):
            (job,) = self.submit()
            self.assertTrue(started.wait(5))
            self.assertTrue(self.jobs.busy())
            self.jobs.cancel(self.ws.id, job["id"])
            done = wait_for(self.jobs, self.ws.id, job["id"])
        self.assertEqual(done["state"], "cancelled")
        self.assertFalse(self.jobs.busy())

    def test_queued_job_is_cancelled_at_once_and_skipped(self):
        gate, started, ran = threading.Event(), threading.Semaphore(0), []

        def hold(ws, n, ecfg, by, cancel, meter=None):
            ran.append(n)
            started.release()
            gate.wait(10)
        with patch.object(generate, "scan_page", hold):
            self.submit(keys=("1", "2"))
            started.acquire(timeout=5)
            started.acquire(timeout=5)  # 스레드 2개가 모두 일하는 중
            (third,) = self.submit(keys=("3",))
            self.assertEqual(third["state"], "queued")
            rows = self.jobs.cancel(self.ws.id, third["id"])
            self.assertEqual(next(j for j in rows if j["id"] == third["id"])["state"], "cancelled")
            gate.set()
            time.sleep(0.3)
        self.assertNotIn(3, ran)
        self.assertEqual(next(j for j in self.jobs.list(self.ws.id) if j["id"] == third["id"])["state"], "cancelled")

    def test_same_kind_and_key_is_not_duplicated(self):
        gate = threading.Event()
        with patch.object(generate, "scan_page", lambda *a, **k: gate.wait(10)):
            (a,) = self.submit(keys=("12",))
            (b,) = self.submit(keys=("12",))
            self.assertEqual(a["id"], b["id"])
            self.assertEqual(len(self.jobs.list(self.ws.id)), 1)
            (c,) = self.submit(keys=("13",))
            self.assertNotEqual(a["id"], c["id"])
            gate.set()
            wait_for(self.jobs, self.ws.id, a["id"])
            wait_for(self.jobs, self.ws.id, c["id"])
            (d,) = self.submit(keys=("12",))  # 끝난 뒤에는 새 작업
            wait_for(self.jobs, self.ws.id, d["id"])
        self.assertNotEqual(a["id"], d["id"])

    def idle_jobs(self):
        """일꾼 없이 만든다. 큐에 쌓은 뒤 직접 꺼내거나 일꾼 하나를 띄운다(순서가 정해진다)."""
        with patch.object(StudyJobs, "_loop", lambda self, line=None: None):
            self.jobs = StudyJobs(FakeLib(self.ws))

    def test_queue_order_follows_priority_then_arrival(self):
        self.idle_jobs()
        self.jobs.submit(self.ws, "lesson", ["p012-02"], ahead=True)
        self.submit(keys=("12", "13"))
        self.submit(kind="lesson", keys=("p012-01",))
        got = [self.jobs.queue.get_nowait()[3] for _ in range(4)]
        self.assertEqual([(j["kind"], j["key"]) for j in got],
                         [("lesson", "p012-01"), ("scan", "12"), ("scan", "13"), ("lesson", "p012-02")])

    def test_ahead_lesson_is_raised_when_opened_and_runs_once(self):
        self.idle_jobs()
        ran = []
        (scan,) = self.submit(keys=("12",))
        (early,) = self.jobs.submit(self.ws, "lesson", ["p012-02"], ahead=True)
        (again,) = self.jobs.submit(self.ws, "lesson", ["p012-02"], ahead=True)
        self.assertEqual((again["id"], again["prio"], self.jobs.queue.qsize()), (early["id"], 3, 2))
        (opened,) = self.submit(kind="lesson", keys=("p012-02",))
        self.assertEqual((opened["id"], opened["prio"], self.jobs.queue.qsize()), (early["id"], 1, 3))
        with patch.object(generate, "scan_page", lambda *a, **k: ran.append("scan")), \
                patch.object(generate, "make_lesson", lambda *a, **k: ran.append("lesson")):
            threading.Thread(target=self.jobs._loop, daemon=True).start()
            wait_for(self.jobs, self.ws.id, scan["id"])
            end = time.time() + 5
            while self.jobs.queue.qsize() and time.time() < end:  # 남은 옛 항목까지 꺼낸다
                time.sleep(0.01)
            time.sleep(0.1)
        self.assertEqual(ran, ["lesson", "scan"])

    def test_invalid_input_raises_value_error(self):
        cases = [
            ("scan", ["12"], "nope", ""),
            ("scan", ["12"], "", "bogus"),
            ("scan", ["0"], "", ""),
            ("scan", ["14"], "", ""),
            ("scan", ["x"], "", ""),
            ("scan", ["1", "2", "3", "4", "5", "6"], "", ""),
            ("scan", [], "", ""),
            ("lesson", ["p012-99"], "", ""),
            ("lesson", ["../x"], "", ""),
            ("why", ["w1"], "", ""),
            ("other", ["1"], "", ""),
        ]
        for kind, keys, model, effort in cases:
            with self.assertRaises(ValueError, msg=str((kind, keys, model, effort))):
                self.submit(kind, keys, model, effort)
        self.assertEqual(self.jobs.list(self.ws.id), [])

    def test_keeps_only_30_recent(self):
        with patch.object(generate, "scan_page", lambda *a, **k: None):
            ids = []
            for _ in range(35):
                (job,) = self.submit(keys=("1",))
                wait_for(self.jobs, self.ws.id, job["id"])
                ids.append(job["id"])
        rows = self.jobs.list(self.ws.id)
        self.assertEqual(len(rows), 30)
        self.assertEqual([j["id"] for j in rows], ids[-30:])

    def test_started_is_stamped_when_a_worker_takes_it(self):
        gate, started = threading.Event(), threading.Event()

        def hold(*a, **k):
            started.set()
            gate.wait(10)
        with patch.object(generate, "scan_page", hold):
            (job,) = self.submit()
            self.assertEqual(job["started"], "")
            self.assertTrue(started.wait(5))
            running = next(j for j in self.jobs.list(self.ws.id) if j["id"] == job["id"])
            gate.set()
            done = wait_for(self.jobs, self.ws.id, job["id"])
        self.assertEqual(running["state"], "running")
        self.assertTrue(running["at"] <= running["started"] <= done["done_at"])
        self.assertEqual(done["started"], running["started"])

    def test_clear_drops_finished_jobs_and_keeps_live_ones(self):
        gate, started = threading.Event(), threading.Event()

        def scan(ws, n, *a, **k):
            if n == 3:
                raise RuntimeError("안 됨")
            if n == 4:
                started.set()
                gate.wait(10)
        with patch.object(generate, "scan_page", scan):
            a, b = self.submit(keys=("1", "3"))
            wait_for(self.jobs, self.ws.id, a["id"])
            wait_for(self.jobs, self.ws.id, b["id"])
            (live,) = self.submit(keys=("4",))
            self.assertTrue(started.wait(5))
            self.assertEqual([j["id"] for j in self.jobs.clear(self.ws.id)], [b["id"], live["id"]])  # 완료만 빠지고 오류는 남는다
            self.assertEqual([j["id"] for j in self.jobs.clear(self.ws.id, live["id"])], [b["id"], live["id"]])  # 하는 중이면 그대로
            self.assertEqual([j["id"] for j in self.jobs.clear(self.ws.id, b["id"])], [live["id"]])  # 오류는 하나씩
            gate.set()
            wait_for(self.jobs, self.ws.id, live["id"])
        self.assertEqual(self.jobs.clear("nope"), [])

    def test_unknown_job_cancel_is_harmless(self):
        self.assertEqual(self.jobs.cancel(self.ws.id, "j999"), [])
        self.assertEqual(self.jobs.cancel("nope", "j1"), [])


if __name__ == "__main__":
    unittest.main()
