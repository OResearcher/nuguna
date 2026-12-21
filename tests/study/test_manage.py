"""해설 관리（study/manage.py）: 목록·크기, 캐시 비우기, 해설 지우기."""
import json
import tempfile
import unittest
from pathlib import Path

from easyread.library.store import Workspace
from easyread.study import edits, files, manage
from tests.study import sample

PID = "p012-01"


class App:
    def __init__(self, jobs=()):
        self.jobs = list(jobs)
        self.study = self

    def list(self, _id):
        return self.jobs


def job(kind, key, state="running"):
    return {"id": "j1", "kind": kind, "key": key, "state": state}


class ManageTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.root = files.folder(self.ws)
        # 해설이 이름을 대는 그림 하나, 아무도 안 쓰는 그림 하나, 작업 파일, 고친 기록
        self.used = files.media_dir(self.ws) / "used.svg"
        self.used.write_bytes(b"u" * 100)
        self.lost = files.media_dir(self.ws) / "lost.mp4"
        self.lost.write_bytes(b"l" * 300)
        files.update_lesson(self.ws, PID, lambda d: (d["scenes"][0].update(fig={"kind": "svg", "src": "used.svg"}), d)[1])
        (self.root / "work").mkdir(exist_ok=True)
        (self.root / "work" / "sheet.png").write_bytes(b"w" * 50)
        edits.apply(self.ws, PID, [{"op": "edit", "scene": "open", "title": "다시"}], None, source="turn:abc:b0")

    def row(self, inv=None):
        return next(r for r in (inv or manage.inventory(self.ws, []))["lessons"] if r["problem"] == PID)

    def test_inventory_sizes_and_orphans(self):
        inv = manage.inventory(self.ws, [])
        self.assertEqual(inv["folder"], str(self.root))
        self.assertEqual(inv["parts"]["media"], {"bytes": 400, "files": 2})
        self.assertEqual(inv["parts"]["work"], {"bytes": 50, "files": 1})
        self.assertEqual(inv["orphans"], {"bytes": 300, "files": 1})
        self.assertGreater(inv["parts"]["pages"]["bytes"], 0)
        self.assertGreaterEqual(inv["total"], sum(p["bytes"] for p in inv["parts"].values()))
        r = self.row(inv)
        self.assertEqual((r["page"], r["no"], r["busy"]), (12, "1", False))
        self.assertTrue(r["text"] and len(r["text"]) <= 80)
        self.assertGreaterEqual(r["bytes"], 100 + (self.root / "lessons" / f"{PID}.json").stat().st_size)
        self.assertEqual([e["source"] for e in r["edits"]], ["turn:abc:b0"])
        self.assertTrue(r["made"])

    def test_busy_flags(self):
        inv = manage.inventory(self.ws, [job("render", f"{PID}/open")])
        self.assertTrue(self.row(inv)["busy"] and inv["busy"])
        inv = manage.inventory(self.ws, [job("lesson", "p012-02", "done")])
        self.assertFalse(self.row(inv)["busy"] or inv["busy"])

    def test_lessons_sorted_by_page_then_number(self):
        for pid in ("p013-01", "p012-03"):
            (self.root / "lessons" / f"{pid}.json").write_text(json.dumps({"id": pid, "scenes": []}), encoding="utf-8")
        self.assertEqual([r["problem"] for r in manage.inventory(self.ws, [])["lessons"]], [PID, "p012-03", "p013-01"])

    def test_purge_work_only(self):
        r = manage.purge(self.ws, "work")
        self.assertEqual((r["freed"], r["files"]), (50, 1))
        self.assertEqual(manage.inventory(self.ws, [])["parts"]["work"]["files"], 0)
        self.assertTrue(self.used.exists() and self.lost.exists())

    def test_purge_orphans_keeps_used_media_and_pages(self):
        pages = sorted((self.root / "pages").glob("*.json"))
        r = manage.purge(self.ws, "orphans")
        self.assertEqual((r["freed"], r["files"]), (300, 1))
        self.assertTrue(self.used.exists() and not self.lost.exists())
        self.assertEqual(sorted((self.root / "pages").glob("*.json")), pages)

    def test_purge_history_one_and_all(self):
        other = self.root / "edits" / "p012-02"
        other.mkdir(parents=True)
        (other / "v1.json").write_text("{}", encoding="utf-8")
        manage.purge(self.ws, "history", PID)
        self.assertFalse((self.root / "edits" / PID).exists())
        self.assertTrue(other.exists())
        manage.purge(self.ws, "history")
        self.assertFalse(other.exists())
        self.assertEqual(manage.inventory(self.ws, [])["parts"]["edits"]["files"], 0)

    def test_purge_never_touches_state_or_pages(self):
        state = self.root / "state.json"
        before = state.read_bytes() if state.exists() else None
        for what in ("work", "orphans", "history"):
            manage.purge(self.ws, what)
        self.assertEqual(state.read_bytes() if state.exists() else None, before)
        self.assertTrue(list((self.root / "pages").glob("page-*.json")))

    def test_purge_orphans_refuses_while_rendering(self):
        with self.assertRaises(ValueError):
            manage.purge(self.ws, "orphans", jobs=[job("render", f"{PID}/open", "queued")])
        self.assertTrue(self.lost.exists())
        manage.purge(self.ws, "orphans", jobs=[job("lesson", "p012-02")])  # 해설 작업은 막지 않는다
        self.assertFalse(self.lost.exists())

    def test_purge_rejects_unknown_mode_and_escape(self):
        for bad in ("pages", "", "state"):
            with self.assertRaises(ValueError):
                manage.purge(self.ws, bad)
        for bad in ("../x", "p012-01/../..", "..", "p12-1"):
            with self.assertRaises(ValueError):
                manage.purge(self.ws, "history", bad)
        self.assertTrue((self.root / "pages").is_dir())

    def test_drop_removes_lesson_and_edits_keeps_problem(self):
        out = manage.drop(App(), self.ws, [PID])
        self.assertEqual(out["dropped"], [PID])
        self.assertFalse((self.root / "lessons" / f"{PID}.json").exists())
        self.assertFalse((self.root / "edits" / PID).exists())
        self.assertIsNotNone(files.problem(self.ws, PID))
        self.assertTrue(self.used.exists())  # 그림은 남고 청소가 치운다
        self.assertNotIn(PID, [r["problem"] for r in out["inventory"]["lessons"]])
        self.assertEqual(out["inventory"]["orphans"]["files"], 2)

    def test_drop_refuses_while_job_active_and_bad_pid(self):
        for j in (job("lesson", PID, "queued"), job("render", f"{PID}/open")):
            with self.assertRaises(ValueError):
                manage.drop(App([j]), self.ws, [PID])
        self.assertTrue((self.root / "lessons" / f"{PID}.json").exists())
        with self.assertRaises(ValueError):
            manage.drop(App(), self.ws, ["../x"])
        with self.assertRaises(ValueError):
            manage.drop(App(), self.ws, [PID, "p012-01/.."])
        self.assertTrue((self.root / "lessons" / f"{PID}.json").exists())  # 하나라도 틀리면 아무것도 지우지 않는다


if __name__ == "__main__":
    unittest.main()
