import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.engines.engines import Cancelled
from easyread.library.store import Workspace
from easyread.study import files, generate
from easyread.study.jobs import StudyJobs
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

    def test_lesson_and_why_dispatch(self):
        got = []
        with patch.object(generate, "make_lesson", lambda ws, pid, *a, **k: got.append(("lesson", pid))), \
                patch.object(generate, "answer_why", lambda ws, wid, *a, **k: got.append(("why", wid))):
            (a,) = self.submit("lesson", ["p012-02"])
            (b,) = self.submit("why", ["w1"])
            wait_for(self.jobs, self.ws.id, a["id"])
            wait_for(self.jobs, self.ws.id, b["id"])
        self.assertCountEqual(got, [("lesson", "p012-02"), ("why", "w1")])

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
            ("why", ["nope"], "", ""),
            ("why", ["w1", "w2"], "", ""),
            ("other", ["1"], "", ""),
        ]
        for kind, keys, model, effort in cases:
            with self.assertRaises(ValueError, msg=str((kind, keys, model, effort))):
                self.submit(kind, keys, model, effort)
        self.assertEqual(self.jobs.list(self.ws.id), [])

    def test_deleted_why_is_rejected(self):
        files.post_state(self.ws, [{"op": "why_del", "id": "w1", "at": "2026-12-30T00:00:00.000+09:00"}], "")
        try:
            with self.assertRaises(ValueError):
                self.submit("why", ["w1"])
        finally:
            files.post_state(self.ws, [{"op": "why", "id": "w1", "problem": "p012-01", "scene": "concept/make", "title": "t", "text": "왜 E가 지워져도 되나요?",
                                        "at": "2026-12-31T00:00:00.000+09:00"}], "")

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

    def test_unknown_job_cancel_is_harmless(self):
        self.assertEqual(self.jobs.cancel(self.ws.id, "j999"), [])
        self.assertEqual(self.jobs.cancel("nope", "j1"), [])


if __name__ == "__main__":
    unittest.main()
