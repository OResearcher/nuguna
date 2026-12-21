"""설명 고치기 엔진（study/edits.py）."""
import json
import tempfile
import unittest
from pathlib import Path

from easyread.library.store import Workspace
from easyread.study import edits, files, svg_clean
from tests.study import sample

PID = "p012-01"
CID = "c-6f2d8a1e"


class Jobs:
    def __init__(self):
        self.calls = []

    def render_pending(self, ws, pid):
        self.calls.append(pid)
        return [{"id": "j1", "kind": "render"}]


class EditsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.jobs = Jobs()

    def lesson(self):
        return files.load_lesson(self.ws, PID)

    def scene(self, sid):
        return next(s for s in self.lesson()["scenes"] if s["id"] == sid)

    def concept(self):
        return files.concepts(self.ws)[CID]

    def apply(self, *ops, **kw):
        return edits.apply(self.ws, PID, list(ops), self.jobs, **kw)

    def ids(self):
        return [s["id"] for s in self.lesson()["scenes"]]

    def test_edit_keeps_place_and_untouched_figure(self):
        files.update_lesson(self.ws, PID, lambda d: (d["scenes"][2].update(fig={"kind": "road", "render": {"state": "done"}}), d)[1])
        before = self.scene("read")
        out = self.apply({"op": "edit", "scene": "read", "title": "더 쉽게", "body": ["한 문단"]}, source="m1:0")
        after = self.scene("read")
        self.assertEqual((after["title"], after["body"], after["at"], after["eq"]), ("더 쉽게", ["한 문단"], before["at"], before["eq"]))
        self.assertEqual(after["fig"], before["fig"])
        self.assertEqual(self.jobs.calls, [PID])
        self.assertEqual((out["jobs"][0]["kind"], out["lesson"]["id"], out["concept"]["id"]), ("render", PID, CID))
        self.assertEqual([(h["version"], h["source"]) for h in edits.history(self.ws, PID)], [(out["version"], "m1:0")])

    def test_add_after_and_at_end(self):
        self.apply({"op": "add", "after": "read", "scene": {"id": "read", "title": "새 장면", "body": "글"}})
        self.assertEqual(self.ids()[2:4], ["read", "read2"])
        self.assertEqual(self.scene("read2")["at"], 1)
        self.apply({"op": "add", "scene": {"title": "끝 앞", "body": ["글"]}})
        ids = self.ids()
        self.assertEqual(ids[ids.index("picks") - 1], "more")
        self.assertEqual(self.scene("more")["at"], 3)

    def test_remove_clears_references(self):
        self.apply({"op": "remove", "scene": "read"})
        d = self.lesson()
        self.assertNotIn("read", self.ids())
        self.assertNotIn("read", [s["scene"] for s in d["steps"]])
        self.assertNotIn("read", [s["scene"] for s in d["spots"]])

    def test_concept_scenes(self):
        self.apply({"op": "edit", "scene": "concept/end", "title": "끝"},
                   {"op": "add", "after": "concept/end", "scene": {"title": "덧", "body": ["글"]}},
                   {"op": "remove", "scene": "concept/wheel"})
        ids = [s["id"] for s in self.concept()["scenes"]]
        self.assertEqual(ids, ["start", "end", "more", "between", "make"])
        self.assertEqual(self.concept()["scenes"][1]["title"], "끝")
        self.assertEqual(self.lesson()["concept"], CID)

    def test_history_keeps_text_before_the_change(self):
        old = self.scene("read")["title"]
        self.apply({"op": "edit", "scene": "read", "title": "새"}, {"op": "remove", "scene": "concept/wheel"})
        before = edits.history(self.ws, PID)[0]["before"]
        self.assertEqual((sorted(before), before["read"]["title"]), (["concept/wheel", "read"], old))

    def test_bad_ops_write_nothing(self):
        before = json.dumps([self.lesson(), self.concept()])
        good = {"op": "edit", "scene": "concept/end", "title": "x"}
        for ops in (None, [], [good] * 9, [{"op": "move", "scene": "read"}], [good, {"op": "edit", "scene": "none"}],
                    [good, {"op": "edit", "scene": "concept"}], [{"op": "add", "after": "none", "scene": {"title": "a"}}],
                    [{"op": "edit", "scene": "read", "fig": {"kind": "nope"}}], [{"op": "add", "scene": {}}]):
            with self.assertRaises(ValueError, msg=ops):
                edits.apply(self.ws, PID, ops, self.jobs)
        with self.assertRaises(ValueError):
            edits.apply(self.ws, "p012-02", [good])
        self.assertEqual(json.dumps([self.lesson(), self.concept()]), before)
        self.assertEqual((edits.history(self.ws, PID), self.jobs.calls), ([], []))

    def test_undo_restores_and_drops_later_versions(self):
        start = (self.lesson(), self.concept())
        one = self.apply({"op": "edit", "scene": "read", "title": "1"})["version"]
        two = self.apply({"op": "edit", "scene": "concept/end", "title": "2"})["version"]
        self.assertLess(one, two)
        out = edits.undo(self.ws, PID, one, self.jobs)
        self.assertEqual((self.lesson(), self.concept()), start)
        self.assertEqual((out["version"], edits.history(self.ws, PID)), ("", []))
        with self.assertRaises(ValueError):
            edits.undo(self.ws, PID, one)

    def test_undo_refused_after_regeneration(self):
        v = self.apply({"op": "edit", "scene": "read", "title": "1"})["version"]
        files.update_lesson(self.ws, PID, lambda d: {**d, "at": "2030-01-01T00:00:00"})
        with self.assertRaises(ValueError):
            edits.undo(self.ws, PID, v)

    def test_keeps_only_recent_versions(self):
        made = [self.apply({"op": "edit", "scene": "read", "title": str(n)})["version"] for n in range(edits.KEEP + 3)]
        self.assertEqual([h["version"] for h in edits.history(self.ws, PID)], made[-edits.KEEP:])

    def test_result_and_history_list_changed_added_removed(self):
        out = self.apply({"op": "edit", "scene": "read", "title": "새"}, {"op": "add", "after": "read", "scene": {"title": "덧", "body": ["글"]}},
                         {"op": "remove", "scene": "put"}, {"op": "edit", "scene": "concept/end", "title": "끝"})
        added = [i for i in self.ids() if i not in ("open", "road", "read", "put", "picks", "whole", "concept")]
        self.assertEqual(len(added), 1)
        self.assertEqual(out["scenes"], ["read", "concept/end", added[0]])
        self.assertEqual(out["removed"], ["put"])
        self.assertEqual(out["show"], added[0])
        last = edits.history(self.ws, PID)[-1]
        self.assertEqual((last["scenes"], last["removed"]), (out["scenes"], ["put"]))

    def test_show_is_first_changed_without_additions(self):
        out = self.apply({"op": "edit", "scene": "read", "title": "새"})
        self.assertEqual((out["scenes"], out["removed"], out["show"]), (["read"], [], "read"))

    def test_concept_scene_removed_carries_prefix(self):
        out = self.apply({"op": "remove", "scene": "concept/wheel"})
        self.assertEqual((out["scenes"], out["removed"], out["show"]), ([], ["concept/wheel"], ""))

    def test_old_snapshot_without_fields_gives_empty_lists(self):
        out = self.apply({"op": "edit", "scene": "read", "title": "새"})
        path = edits._dir(self.ws, PID) / f"{out['version']}.json"
        snap = json.loads(path.read_text(encoding="utf-8"))
        del snap["scenes"], snap["removed"]
        path.write_text(json.dumps(snap), encoding="utf-8")
        last = edits.history(self.ws, PID)[-1]
        self.assertEqual((last["scenes"], last["removed"]), ([], []))


class InvisibleFigureTest(EditsTest):
    """class 가 없는 도형은 그림 판에서 투명하게 그려진다（fill:none, stroke:none）. 저장하지 않고 고칠 길을 알려 준다."""
    BARE = '<svg viewBox="0 0 100 50"><rect x="5" y="5" width="40" height="30"/><path d="M10 8v20"/><text x="50" y="20">L</text></svg>'
    PAINTED = ('<svg viewBox="0 0 100 50"><rect class="ln" x="5" y="5" width="40" height="30"/>'
               '<g class="ln sa"><path d="M10 8v20"/></g><text x="50" y="20">L</text></svg>')

    def test_counts_only_unpainted_shapes(self):
        self.assertEqual(svg_clean.hidden(svg_clean.clean(self.BARE)), 2)
        self.assertEqual(svg_clean.hidden(svg_clean.clean(self.PAINTED)), 0)

    def test_edit_with_unclassed_shapes_is_refused_and_writes_nothing(self):
        before = self.scene("read")
        with self.assertRaises(ValueError) as e:
            self.apply({"op": "edit", "scene": "read", "fig": {"kind": "svg", "alt": "코일", "svg": self.BARE}})
        self.assertIn("2", str(e.exception))
        self.assertIn("ln", str(e.exception))
        self.assertEqual(self.scene("read"), before)
        self.assertEqual(edits.history(self.ws, PID), [])

    def test_painted_svg_is_kept(self):
        self.apply({"op": "edit", "scene": "read", "fig": {"kind": "svg", "alt": "코일", "svg": self.PAINTED}})
        self.assertIn('class="ln"', self.scene("read")["fig"]["svg"])


class ParseBlockTest(unittest.TestCase):
    """js/study/edits.js 의 texSafe·parse 와 같은 결과."""

    def title(self, raw):
        return edits.parse_block('{"problem":"p","ops":[{"op":"edit","scene":"a","title":"%s"}]}' % raw)["ops"][0]["title"]

    def test_repairs_single_backslash_tex(self):
        self.assertEqual(self.title(r"\frac{1}{2} \tau"), "\\frac{1}{2} \\tau")

    def test_json_escapes_stay_escapes(self):
        self.assertEqual(self.title(r"x\ny \n"), "x\ny \n")
        self.assertEqual(self.title(r"a\tb"), "a\\tb")  # \t 다음에 글자가 오면 TeX（\tau 같은 것）로 본다
        self.assertEqual(self.title(r"a\t "), "a\t ")

    def test_already_doubled_is_kept(self):
        d = edits.parse_block(r'{"problem":"p","ops":[{"op":"edit","scene":"a","title":"\\frac"}]}')
        self.assertEqual(d["ops"][0]["title"], "\\frac")

    def test_nu_neq_nabla_not_are_fixed_when_a_letter_follows(self):
        self.assertEqual(self.title(r"\nuk \neqx \nablax \notx"), "\\nuk \\neqx \\nablax \\notx")
        self.assertEqual(self.title(r"\new"), "\new")

    def test_invalid_is_none(self):
        for bad in ("", "not json", "[]", '{"problem":1,"ops":[{"op":"edit"}]}', '{"problem":"p","ops":[]}',
                    '{"problem":"p","ops":[{"op":"zap"}]}', '{"problem":"p","ops":[{"op":"add"}]}', '{"problem":"p","ops":["x"]}'):
            self.assertIsNone(edits.parse_block(bad), bad)


if __name__ == "__main__":
    unittest.main()
