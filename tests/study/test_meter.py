import json
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.engines.engines import Cancelled
from easyread.study import files, generate, visuals
from easyread.study.jobs import StudyJobs
from easyread.study.meter import StudyMeter, aggregate_folder, compare, save_job

REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "study_usage.py"


class FakeWS:
    def __init__(self, root):
        self.root = Path(root)
        self.id = "docmeter"

    def load(self, name):
        return {}


class FakeLib:
    def __init__(self, ws):
        self._ws = ws

    def ws(self, pid):
        return self._ws if pid == self._ws.id else None


class StudyMeterTest(unittest.TestCase):
    def test_cached_tokens_are_already_inside_input(self):
        meter = StudyMeter("claude")
        meter.attempt("write")
        meter.add(input=100, cached=40, output=20, cost_usd=0.01)
        meter.attempt("write")
        meter.add(input=50, cached=10, output=5)
        meter.attempt("facts")
        meter.add(input=30, cached=0, output=10)
        report = meter.report()
        usage = report["usage"]
        self.assertEqual((usage["attempts"], usage["reported"], usage["unreported"], usage["reports"]), (3, 3, 0, 3))
        # input은 캐시 적중분을 포함한다. 캐시를 더하거나 total에 또 넣지 않는다.
        self.assertEqual((usage["input"], usage["cached"], usage["uncached"], usage["output"], usage["total"]),
                         (180, 50, 130, 35, 215))
        self.assertEqual(usage["cost_usd"], 0.01)
        write = report["stages"]["write"]
        self.assertEqual((write["attempts"], write["input"], write["cached"], write["uncached"], write["output"], write["total"]),
                         (2, 150, 50, 100, 25, 175))
        self.assertEqual(report["stages"]["facts"]["uncached"], 30)
        self.assertIsNone(report["stages"]["facts"]["cost_usd"])
        snap = meter.snapshot()  # 기존 engines.usage.Meter 호환
        self.assertEqual((snap["input"], snap["cached"], snap["output"], snap["calls"], snap["cost_usd"]), (180, 50, 35, 3, 0.01))

    def test_unreported_is_not_actual_zero(self):
        mixed = StudyMeter("claude")
        mixed.attempt("write")
        mixed.attempt("write")  # 앞 시도는 보고 없이 닫힌다
        mixed.add(0, 0, 0)      # 실제 0 사용량 보고
        report = mixed.report()
        usage = report["usage"]
        self.assertEqual((usage["attempts"], usage["reported"], usage["unreported"]), (2, 1, 1))
        self.assertEqual((usage["input"], usage["cached"], usage["output"], usage["total"]), (0, 0, 0, 0))
        self.assertIsNone(usage["cost_usd"])
        self.assertEqual(report["stages"]["write"]["unreported"], 1)

        zero = StudyMeter("claude")
        zero.attempt("write")
        zero.add(input=0, cached=0, output=0)
        z = zero.report()["usage"]
        self.assertEqual((z["attempts"], z["reported"], z["unreported"], z["input"], z["total"]), (1, 1, 0, 0, 0))

        missing = StudyMeter("claude")
        missing.attempt("write")
        m = missing.report()
        self.assertEqual((m["usage"]["attempts"], m["usage"]["reported"], m["usage"]["unreported"]), (1, 0, 1))
        self.assertIsNone(m["usage"]["input"])
        self.assertIsNone(m["usage"]["total"])
        self.assertIsNone(m["stages"]["write"]["input"])

        empty = StudyMeter("claude").report()["usage"]
        self.assertEqual((empty["attempts"], empty["reported"], empty["unreported"]), (0, 0, 0))
        self.assertIsNone(empty["total"])

    def test_add_without_attempt_keeps_legacy_behavior(self):
        meter = StudyMeter("openai")
        meter.add(input=10, cached=2, output=3)
        report = meter.report()
        self.assertEqual(report["usage"]["attempts"], 1)
        self.assertEqual(report["usage"]["input"], 10)
        self.assertEqual(report["usage"]["total"], 13)
        self.assertEqual(report["stages"]["unattributed"]["attempts"], 1)

    def test_parallel_attempts_are_thread_local(self):
        meter = StudyMeter("claude")
        stages = ("draw", "facts", "write")
        barrier = threading.Barrier(120)
        errors = []

        def call(i):
            try:
                meter.attempt(stages[i % 3])
                barrier.wait(timeout=10)
                meter.add(input=i + 1, cached=i % 2, output=2)
            except Exception as exc:  # noqa: BLE001
                errors.append(exc)

        threads = [threading.Thread(target=call, args=(i,)) for i in range(120)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=15)
            self.assertFalse(t.is_alive())
        self.assertEqual(errors, [])
        report = meter.report()
        usage = report["usage"]
        self.assertEqual((usage["attempts"], usage["reported"], usage["unreported"], usage["reports"]), (120, 120, 0, 120))
        self.assertEqual((usage["input"], usage["cached"], usage["uncached"], usage["output"], usage["total"]),
                         (7260, 60, 7200, 240, 7500))
        self.assertEqual((report["stages"]["draw"]["attempts"], report["stages"]["draw"]["input"],
                          report["stages"]["draw"]["cached"], report["stages"]["draw"]["total"]), (40, 2380, 20, 2460))
        self.assertEqual((report["stages"]["facts"]["attempts"], report["stages"]["facts"]["input"],
                          report["stages"]["facts"]["cached"], report["stages"]["facts"]["total"]), (40, 2420, 20, 2500))
        self.assertEqual((report["stages"]["write"]["attempts"], report["stages"]["write"]["input"],
                          report["stages"]["write"]["cached"], report["stages"]["write"]["total"]), (40, 2460, 20, 2540))


class JobsMeterTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = FakeWS(tmp.name)
        self.jobs = StudyJobs(FakeLib(self.ws))

        def engine(role, model, effort):
            return {"engine": "claude", "claude": {}}, {"model": "Claude Test", "engine": "claude", "effort": effort}

        p = patch.object(self.jobs, "_engine", engine)
        p.start()
        self.addCleanup(p.stop)
        self.jobs.render_pending = lambda *a, **k: []
        p = patch("easyread.study.jobs.files.problem", return_value={"id": "p", "answer": {}, "choices": []})
        p.start()
        self.addCleanup(p.stop)

    def wait(self, job, timeout=15):
        end = time.time() + timeout
        while time.time() < end:
            row = next((j for j in self.jobs.list(self.ws.id) if j["id"] == job["id"]), None)
            if row and row["state"] in ("done", "error", "cancelled"):
                return row
            time.sleep(0.01)
        raise AssertionError(f"작업이 끝나지 않았다: {job}")

    def records(self):
        folder = self.ws.root / "study" / "work" / "usage"
        return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder.glob("*.json"))]

    def test_lesson_success_saves_usage_and_no_prompt_or_body(self):
        def fake(ws, pid, ecfg, by, cancel, meter=None, tell=None):
            meter.attempt("write")
            meter.add(input=100, cached=40, output=20, cost_usd=0.02)
            meter.attempt("draw")
            meter.add(input=50, cached=10, output=5)

        with patch.object(generate, "make_lesson", fake):
            (job,) = self.jobs.submit(self.ws, "lesson", ["p012-02"], effort="low")
            done = self.wait(job)
        self.assertEqual(done["state"], "done")
        folder = self.ws.root / "study" / "work" / "usage"
        files_here = list(folder.iterdir())
        self.assertEqual([p.suffix for p in files_here], [".json"])
        (rec,) = self.records()
        self.assertEqual((rec["schema"], rec["id"], rec["doc"], rec["kind"], rec["key"], rec["role"], rec["state"]),
                         (1, job["id"], self.ws.id, "lesson", "p012-02", "lesson", "done"))
        self.assertEqual((rec["model"], rec["engine"], rec["effort"]), ("Claude Test · low", "claude", "low"))
        self.assertTrue(rec["started"] and rec["done_at"])
        self.assertGreaterEqual(rec["elapsed_s"], 0)
        u = rec["usage"]
        self.assertEqual((u["attempts"], u["reported"], u["unreported"], u["reports"]), (2, 2, 0, 2))
        self.assertEqual((u["input"], u["cached"], u["uncached"], u["output"], u["total"], u["cost_usd"]),
                         (150, 50, 100, 25, 175, 0.02))
        self.assertEqual((rec["stages"]["write"]["total"], rec["stages"]["draw"]["total"]), (120, 55))
        raw = json.dumps(rec, ensure_ascii=False)
        for forbidden in ("prompt", "body", "error"):
            self.assertNotIn(f'"{forbidden}"', raw)

    def test_error_and_running_cancel_save_state_without_error_text(self):
        def boom(ws, pid, ecfg, by, cancel, meter=None, tell=None):
            meter.attempt("write")
            meter.add(input=20, cached=0, output=5)
            meter.attempt("draw")
            raise RuntimeError("SECRET_BODY_PROMPT_MUST_NOT_LEAK")

        with patch.object(generate, "make_lesson", boom):
            (job,) = self.jobs.submit(self.ws, "lesson", ["p012-02"])
            self.wait(job)
        rec = next(r for r in self.records() if r["id"] == job["id"])
        self.assertEqual(rec["state"], "error")
        self.assertEqual((rec["usage"]["attempts"], rec["usage"]["reported"], rec["usage"]["unreported"],
                          rec["usage"]["input"], rec["usage"]["total"]), (2, 1, 1, 20, 25))
        self.assertEqual(rec["stages"]["draw"]["unreported"], 1)
        self.assertIsNone(rec["stages"]["draw"]["input"])
        raw = json.dumps(rec, ensure_ascii=False)
        self.assertNotIn("SECRET_BODY_PROMPT_MUST_NOT_LEAK", raw)
        self.assertNotIn("error", rec)

        started = threading.Event()

        def slow(ws, pid, ecfg, by, cancel, meter=None, tell=None):
            meter.attempt("write")
            started.set()
            if cancel.wait(10):
                raise Cancelled()

        with patch.object(generate, "make_lesson", slow):
            (job2,) = self.jobs.submit(self.ws, "lesson", ["p012-03"])
            self.assertTrue(started.wait(5))
            self.jobs.cancel(self.ws.id, job2["id"])
            done2 = self.wait(job2)
        self.assertEqual(done2["state"], "cancelled")
        rec2 = next(r for r in self.records() if r["id"] == job2["id"])
        self.assertEqual(rec2["state"], "cancelled")
        self.assertEqual((rec2["usage"]["attempts"], rec2["usage"]["reported"], rec2["usage"]["unreported"],
                          rec2["usage"]["input"], rec2["usage"]["total"]), (1, 0, 1, None, None))

    def test_queued_cancel_is_saved_as_cancelled(self):
        gate, started, ran = threading.Event(), threading.Semaphore(0), []

        def hold(ws, pid, ecfg, by, cancel, meter=None, tell=None):
            ran.append(pid)
            started.release()
            gate.wait(10)

        with patch.object(generate, "make_lesson", hold):
            first, second = self.jobs.submit(self.ws, "lesson", ["k1", "k2"])
            self.assertTrue(started.acquire(timeout=5))
            self.assertTrue(started.acquire(timeout=5))
            (third,) = self.jobs.submit(self.ws, "lesson", ["k3"])
            self.assertEqual(third["state"], "queued")
            self.jobs.cancel(self.ws.id, third["id"])
            rec = next(r for r in self.records() if r["id"] == third["id"])
            self.assertEqual((rec["state"], rec["usage"]["attempts"], rec["usage"]["reported"],
                              rec["usage"]["unreported"], rec["usage"]["input"]), ("cancelled", 0, 0, 0, None))
            gate.set()
            self.wait(first)
            self.wait(second)
        self.assertNotIn("k3", ran)

    def test_look_passes_meter_and_saves(self):
        def fake(ws, pid, ecfg, cancel, meter=None, tell=None):
            meter.attempt("look")
            meter.add(input=40, cached=10, output=8)

        with patch.object(generate, "check_figures", fake):
            (job,) = self.jobs.submit(self.ws, "look", ["p012-02"])
            done = self.wait(job)
        self.assertEqual(done["state"], "done")
        rec = self.records()[0]
        self.assertEqual((rec["kind"], rec["state"], rec["stages"]["look"]["input"]), ("look", "done", 40))
        self.assertEqual((rec["usage"]["input"], rec["usage"]["cached"], rec["usage"]["uncached"],
                          rec["usage"]["output"], rec["usage"]["total"], rec["usage"]["cost_usd"]),
                         (40, 10, 30, 8, 48, None))

    def test_render_records_attempts_directly_and_passes_meter(self):
        prompts = []

        def fake_engine(ecfg, prompt, cwd, images, cancel, meter):
            prompts.append(prompt)
            if len(prompts) == 1:
                meter.add(input=70, cached=20, output=10, cost_usd=0.005)
            return "{}"

        def fake_run(ws, pid, sid, ctx):
            ctx["stage"]("plan")
            ctx["ask"]("SECRET_PROMPT_ONE", [])
            ctx["stage"]("write")
            ctx["ask"]("SECRET_PROMPT_TWO", [])

        with patch.object(visuals, "scene_ids", lambda ws, pid: ["s1"]), \
                patch.object(visuals, "kind_of", lambda ws, pid, sid: "archify"), \
                patch.object(visuals, "run", fake_run), \
                patch.object(generate, "film_context", lambda ws, pid, sid: {"known": [], "answer": ""}), \
                patch.object(generate, "about", lambda ws, pid, sid: "{}"), \
                patch.object(generate, "reply_lang", lambda ws: "한국어"), \
                patch("easyread.study.jobs.engines.run", fake_engine):
            (job,) = self.jobs.submit(self.ws, "render", ["p012-02/s1"])
            done = self.wait(job)
        self.assertEqual(done["state"], "done")
        self.assertEqual(prompts, ["SECRET_PROMPT_ONE", "SECRET_PROMPT_TWO"])
        rec = self.records()[0]
        self.assertEqual((rec["kind"], rec["key"], rec["state"]), ("render", "p012-02/s1", "done"))
        u = rec["usage"]
        self.assertEqual((u["attempts"], u["reported"], u["unreported"], u["reports"]), (2, 1, 1, 1))
        self.assertEqual((u["input"], u["cached"], u["uncached"], u["output"], u["total"], u["cost_usd"]),
                         (70, 20, 50, 10, 80, 0.005))
        self.assertEqual((rec["stages"]["plan"]["reported"], rec["stages"]["plan"]["total"]), (1, 80))
        self.assertEqual((rec["stages"]["write"]["unreported"], rec["stages"]["write"]["input"]), (1, None))
        raw = json.dumps(rec, ensure_ascii=False)
        self.assertNotIn("SECRET_PROMPT", raw)
        self.assertNotIn('"prompt"', raw)

    def test_more_than_100_parallel_jobs_write_unique_atomic_json(self):
        def fake(ws, pid, ecfg, by, cancel, meter=None, tell=None):
            idx = int(pid[1:])
            meter.attempt("write")
            meter.add(input=idx + 1, cached=idx % 2, output=2)

        submitted = []
        with patch.object(generate, "make_lesson", fake):
            for start in range(0, 120, 5):
                submitted += self.jobs.submit(self.ws, "lesson", [f"k{i}" for i in range(start, start + 5)])
            folder = self.ws.root / "study" / "work" / "usage"
            end = time.time() + 30
            while time.time() < end and len(list(folder.glob("*.json"))) < 120:
                time.sleep(0.02)
        paths = list(folder.glob("*.json"))
        self.assertEqual(len(paths), 120)
        self.assertEqual([p.name for p in folder.iterdir() if p.suffix != ".json"], [])
        records = [json.loads(p.read_text(encoding="utf-8")) for p in paths]
        self.assertEqual(len({r["id"] for r in records}), 120)
        self.assertEqual({r["key"] for r in records}, {f"k{i}" for i in range(120)})
        for rec in records:
            idx = int(rec["key"][1:])
            u = rec["usage"]
            self.assertEqual((rec["state"], u["attempts"], u["reported"], u["unreported"]), ("done", 1, 1, 0))
            self.assertEqual((u["input"], u["cached"], u["uncached"], u["output"], u["total"]),
                             (idx + 1, idx % 2, idx + 1 - idx % 2, 2, idx + 3))
        summary = aggregate_folder(self.ws.root)  # 문서 폴더의 study/work/usage 사용
        self.assertEqual(summary["jobs"], 120)
        t = summary["total"]
        self.assertEqual((t["attempts"], t["reported"], t["unreported"], t["input"], t["cached"],
                          t["uncached"], t["output"], t["total"]), (120, 120, 0, 7260, 60, 7200, 240, 7500))
        self.assertEqual(len(submitted), 120)


class UsageToolsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def save(self, folder, jid, kind, calls, *, model="Claude Test", unreported=0):
        root = self.tmp / folder
        root.mkdir(parents=True, exist_ok=True)
        ws = FakeWS(root)
        meter = StudyMeter("claude")
        for stage, inp, cached, out, cost in calls:
            meter.attempt(stage)
            meter.add(input=inp, cached=cached, output=out, cost_usd=cost)
        for _ in range(unreported):
            meter.attempt("ask")
        job = {"id": jid, "kind": kind, "key": jid, "role": kind, "model": model,
               "at": "2026-01-01T00:00:00+00:00", "started": "2026-01-01T00:00:00.100+00:00"}
        return save_job(ws, job, meter, "done", elapsed_s=1.25, by={"engine": "claude", "effort": "low"})

    def build_folders(self):
        self.save("old", "j1", "lesson", [("write", 100, 20, 40, 0.05)])
        self.save("old", "j2", "look", [("look", 50, 0, 10, None)])
        self.save("new", "j1", "lesson", [("write", 60, 30, 20, 0.02)])
        self.save("new", "j2", "look", [("look", 30, 10, 5, None)])
        # 기준과 같은 유형·모델이지만 미보고 시도 1건과 실제 0 보고 1건이 섞인 폴더
        self.save("partial", "j1", "lesson", [("write", 50, 0, 10, None)], unreported=1)
        self.save("partial", "j2", "look", [("look", 0, 0, 0, None)])
        self.save("other", "j1", "lesson", [("write", 10, 0, 5, None)], model="Other Model")
        self.save("other", "j2", "look", [("look", 10, 0, 5, None)], model="Other Model")

    def run_cli(self, *args):
        import os
        env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
        return subprocess.run([sys.executable, str(SCRIPT), *args], cwd=str(REPO), env=env, capture_output=True,
                              text=True, encoding="utf-8", timeout=30)

    def test_aggregate_and_compare_totals_and_unreported(self):
        self.build_folders()
        old = aggregate_folder(self.tmp / "old")
        new = aggregate_folder(self.tmp / "new")
        self.assertEqual((old["jobs"], old["total"]["input"], old["total"]["cached"], old["total"]["uncached"],
                          old["total"]["output"], old["total"]["total"], old["total"]["attempts"], old["total"]["cost_usd"]),
                         (2, 150, 20, 130, 50, 200, 2, 0.05))
        self.assertEqual((new["total"]["input"], new["total"]["cached"], new["total"]["uncached"],
                          new["total"]["output"], new["total"]["total"]), (90, 40, 50, 25, 115))
        self.assertEqual(set(old["by_kind"]), {"lesson", "look"})
        self.assertEqual(old["by_kind"]["lesson"]["total"], 140)
        self.assertEqual(old["by_kind"]["look"]["total"], 60)
        cmp = compare(old, new)
        self.assertTrue(cmp["comparable"])
        self.assertEqual(cmp["issues"], [])
        self.assertEqual(cmp["savings_pct"], 0.425)
        self.assertEqual((cmp["delta"]["total"], cmp["delta"]["input"], cmp["delta"]["output"]), (-85, -60, -25))

        partial = aggregate_folder(self.tmp / "partial")
        p = partial["total"]
        self.assertEqual((p["attempts"], p["reported"], p["unreported"], p["unreported_jobs"]), (3, 2, 1, 1))
        self.assertEqual((p["input"], p["output"], p["total"]), (50, 10, 60))
        self.assertEqual(partial["by_kind"]["look"]["input"], 0)
        self.assertEqual(partial["by_kind"]["look"]["unreported"], 0)
        pcmp = compare(old, partial)
        self.assertFalse(pcmp["comparable"])
        self.assertIsNone(pcmp["savings_pct"])
        self.assertIn("new_unreported", pcmp["issues"])
        self.assertEqual(pcmp["reported_savings_pct"], 0.7)

        other = aggregate_folder(self.tmp / "other")
        ocmp = compare(old, other)
        self.assertFalse(ocmp["comparable"])
        self.assertIsNone(ocmp["savings_pct"])
        self.assertIn("models_differ", ocmp["issues"])

    def test_cli_aggregates_one_or_two_folders_and_marks_unreported(self):
        self.build_folders()
        one = self.run_cli(str(self.tmp / "old"), "--json")
        self.assertEqual(one.returncode, 0, one.stderr)
        data = json.loads(one.stdout)
        self.assertEqual((data["jobs"], data["total"]["total"], data["total"]["unreported"]), (2, 200, 0))

        two = self.run_cli(str(self.tmp / "old"), str(self.tmp / "new"), "--json")
        self.assertEqual(two.returncode, 0, two.stderr)
        data = json.loads(two.stdout)
        self.assertEqual((data["compare"]["savings_pct"], data["compare"]["comparable"]), (0.425, True))
        self.assertEqual((data["old"]["total"]["total"], data["new"]["total"]["total"]), (200, 115))

        text = self.run_cli(str(self.tmp / "old"), str(self.tmp / "partial"))
        self.assertEqual(text.returncode, 0, text.stderr)
        self.assertIn("합산", text.stdout)
        self.assertIn("유형 lesson", text.stdout)
        self.assertIn("미보고", text.stdout)
        self.assertIn("비교 불가", text.stdout)
        self.assertIn("200 → 60", text.stdout)
        self.assertEqual(self.run_cli(str(self.tmp / "old"), str(self.tmp / "new"), str(self.tmp / "partial")).returncode, 2)


if __name__ == "__main__":
    unittest.main()
