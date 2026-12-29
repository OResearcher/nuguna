"""Calculation data retains its identity across draft, revision and undo."""
import json
import tempfile
import unittest
from pathlib import Path

from easyread.library.store import Workspace
from easyread.study.board import results, store
from tests.study import sample


DATA = {"title": "Distance", "columns": ["s", "m"], "rows": [[0, 0], [1, 3]]}
PICTURE = {"title": "Loop", "width": 300, "height": 200,
           "svg": '<resistor x1="20" y1="40" x2="90" y2="40"/>\n<text x="20" y="80">R1 2 kΩ</text>\n<text x="20" y="110">2 mA</text>'}


class ResultsTest(unittest.TestCase):
    def test_the_reader_learns_that_a_requested_tool_gave_nothing(self):
        tool = "ab" * 32
        ran = {"do": "program", "action": "run", "toolId": tool, "at": 1, "took": 0.2}
        failed = {**ran, "found": [{"kind": "error", "text": "Python was not found"}]}
        for log, unused in (([failed], True), ([], True), ([{**ran, "action": "list"}], True),
                            ([failed, ran], False), ([{**ran, "action": "verify"}], False)):
            view = results.playback({"request": f"Use the tool (ID {tool}).", "log": log})
            self.assertEqual(view.get("toolUnused", False), unused, log)
            self.assertNotIn("log", view)
        for board in ({"request": "Draw it bigger", "log": []}, {"request": f"ID {tool}"}, {"log": []}):
            self.assertNotIn("toolUnused", results.playback(board))

    def test_structure_and_bounds(self):
        pool = results.Results({})
        for kind, patch in [
            ("html", {}), ("series", {"rows": [[1, 2]]}), ("series", {"rows": [[0, 2], [0, 3]]}),
            ("series", {"rows": [[1, 0], [2, "3"]]}), ("table", {"rows": [[1, 2]] * 501}),
            ("table", {"rows": [[1]]}), ("table", {"columns": ["x"] * 9}),
            ("table", {"rows": [[True, 1]]}), ("table", {"rows": [[None, 1]]}),
            ("table", {"rows": [[2**53, 1]]}), ("table", {"rows": [[float("inf"), 1]]}),
            ("table", {"rows": [[float("nan"), 1]]}), ("table", {"source": "ignored"}),
            ("table", {"title": "a\nb"}), ("table", {"rows": [[1, "x" * 257]]}),
        ]:
            with self.subTest(kind=kind, keys=list(patch)), self.assertRaises(ValueError):
                pool.add(kind, json.dumps({**DATA, **patch}))
        for text in ("[]", "bad", json.dumps(DATA) + " " * results.MAX_STDOUT):
            with self.assertRaises(ValueError):
                pool.add("table", text)
        self.assertFalse(pool.items)

    def test_reference_only_storage_and_undo(self):
        with tempfile.TemporaryDirectory() as folder:
            ws, pid = Workspace(sample.make(Path(folder))), "p012-02"
            pool = results.Results({})
            summary = json.loads(pool.add("series", json.dumps(DATA)))
            self.assertEqual(json.loads(pool.add("series", json.dumps(DATA, indent=2))), summary)
            pool.add("table", json.dumps(DATA))
            self.assertEqual(len(pool.items), 2)
            key = summary["cell"].split()[1]
            steps = [{"id": "a", "title": "A", "resultIds": [key, key]}]
            source = "title Data\n=== a A\n" + summary["cell"]
            picked = pool.attached(steps)
            self.assertEqual(list(picked["results"]), [key])
            self.assertEqual(pool.attached([]), {})
            with self.assertRaises(ValueError):
                pool.attached([{"resultIds": ["missing"]}])
            store.save(ws, pid, source, "Data", steps, {}, "make", log=[{}], **picked)
            store.save(ws, pid, "title New\n=== a A\ntext OK", "New", steps, {}, "chat")
            self.assertNotIn("results", store.load(ws, pid))
            restored = results.playback(store.back(ws, pid))
            self.assertNotIn("log", restored)
            self.assertEqual(restored["results"], picked["results"])
            self.assertEqual(results.step_data(restored, restored["steps"][0])[0]["rows"], DATA["rows"])
            self.assertEqual(results.step_data(restored, {"id": "other"}), [])
            restored["results"][key]["rows"][0][1] = 9
            self.assertEqual(results.playback(restored)["results"], {})

    def test_chat_only_includes_a_summary_of_large_tables(self):
        pool = results.Results({})
        data = {**DATA, "rows": [[i, "x" * 80] for i in range(400)]}
        pool.add("table", json.dumps(data))
        summary, = results.step_data({"results": pool.items}, {"resultIds": list(pool.items)})
        self.assertEqual(summary["rowCount"], 400)
        self.assertNotIn("rows", summary)

    def test_a_tool_picture_is_kept_and_the_ai_gets_its_cell_and_values(self):
        with tempfile.TemporaryDirectory() as folder:
            ws, pid = Workspace(sample.make(Path(folder))), "p012-02"
            pool = results.Results({})
            answer = json.loads(pool.drawn(json.dumps({"I": 0.002, "picture": PICTURE})))
            key = answer["cell"].split()[1]
            self.assertEqual(answer["value"], {"I": 0.002})
            self.assertEqual(answer["labels"], ["R1 2 kΩ", "2 mA"])
            self.assertNotIn("svg", answer)
            self.assertEqual(pool.items[key], {"id": key, "kind": "picture", **PICTURE})
            steps = [{"id": "a", "title": "A", "resultIds": [key]}]
            store.save(ws, pid, "title Data\n=== a A\n" + answer["cell"], "Data", steps, {}, "make", **pool.attached(steps))
            board = store.load(ws, pid)
            shown = results.playback(board)
            self.assertEqual(shown["results"][key]["svg"], PICTURE["svg"])
            told, = results.step_data(board, steps[0])
            self.assertEqual((told["labels"], "svg" in told), (["R1 2 kΩ", "2 mA"], False))
            again = results.Results(board["results"])
            self.assertEqual(json.loads(again.drawn(json.dumps({"picture": PICTURE})))["cell"], answer["cell"])
            shown["results"][key]["svg"] += " "
            self.assertEqual(results.playback(shown)["results"], {})

    def test_only_a_usable_picture_is_stored(self):
        pool = results.Results({})
        for text in ("42", "[1]", "not json", '{"picture": null}', '{"picture": {"problem": "line 2"}}', json.dumps({"a": "picture"})):
            self.assertIsNone(pool.drawn(text), text)
        for patch in ({"width": 99}, {"width": 300.5}, {"width": True}, {"height": 1401}, {"svg": " "}, {"svg": 3}, {"title": ""},
                      {"svg": "<text>{{a}}</text>"}, {"svg": "x" * (results.MAX_SVG + 1)}, {"extra": 1}):
            with self.subTest(patch=str(patch)[:40]), self.assertRaises(ValueError):
                pool.drawn(json.dumps({"picture": {**PICTURE, **patch}}))
        self.assertFalse(pool.items)
        with self.assertRaises(ValueError):
            pool.add("picture", json.dumps(PICTURE))

    def test_full_session_still_allows_reuse(self):
        pool = results.Results({})
        for i in range(results.MAX_ITEMS):
            pool.add("series", json.dumps({**DATA, "title": str(i)}))
        size = pool.size
        pool.add("series", json.dumps({**DATA, "title": "0"}))
        self.assertEqual(size, pool.size)
        with self.assertRaises(ValueError):
            pool.add("series", json.dumps(DATA))
