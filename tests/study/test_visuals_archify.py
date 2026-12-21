import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from easyread.study import visuals
from easyread.study.visuals import archify, mathtext

TREE = {"meta": {"title": "T"}, "nodes": [{"id": "r", "label": "R"}, {"id": "c", "label": "C", "parent": "r"}]}
FIG = {"kind": "archify", "type": "tree", "alt": "a", "ir": TREE}


class NormalizeTest(unittest.TestCase):
    def test_keeps_only_contract_fields(self):
        self.assertEqual(visuals.normalize({**FIG, "render": {"state": "done"}, "x": 1}), FIG)

    def test_rejects_bad_input(self):
        big = {"meta": {"title": "x" * archify.MAX_IR}}
        for bad in ({"type": "pie", "ir": TREE}, {"type": "tree", "ir": "{}"}, {"type": "tree", "ir": big}):
            self.assertIsNone(visuals.normalize({"kind": "archify", **bad}))

    def test_key_follows_source(self):
        self.assertEqual(archify.key(FIG), archify.key({**FIG, "alt": "b"}))
        self.assertNotEqual(archify.key(FIG), archify.key({**FIG, "type": "workflow"}))

    def test_guide_is_short(self):
        for lang in ("ko", "en", "zh", "zh-Hant"):
            self.assertLessEqual(len(archify.guide(lang).encode("utf-8")), 2600, lang)


class CommandTest(unittest.TestCase):
    def test_electron_runs_as_node(self):
        with mock.patch.dict(os.environ, {"NUGUNA_NODE": "C:/app/Nuguna.exe"}):
            node, env = archify.node_command()
        self.assertEqual((node, env["ELECTRON_RUN_AS_NODE"]), ("C:/app/Nuguna.exe", "1"))

    def test_path_node_or_error(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with mock.patch("shutil.which", return_value="/usr/bin/node"):
                node, env = archify.node_command()
            self.assertEqual(node, "/usr/bin/node")
            self.assertNotIn("ELECTRON_RUN_AS_NODE", env)
            with mock.patch("shutil.which", return_value=None), self.assertRaises(RuntimeError):
                archify.node_command()

    def test_command_uses_bundled_renderer(self):
        args = archify.command("node", "tree", Path("in.json"), Path("out.html"))
        self.assertTrue(Path(args[1]).is_file())

    def test_candidate_fills_header_and_drops_brand(self):
        ir = archify.candidate({"type": "workflow", "alt": "a", "ir": {"nodes": [{"id": "n", "brand": "x.com"}]}})
        self.assertEqual((ir["schema_version"], ir["diagram_type"], ir["meta"]["title"]), (2, "workflow", "a"))
        self.assertNotIn("brand", ir["nodes"][0])


class CompactTest(unittest.TestCase):
    def ir(self, *cells, **extra):
        return {"diagram_type": "workflow", "nodes": [{"id": str(i), "lane": lane, "col": col}
                                                      for i, (lane, col) in enumerate(cells)], **extra}

    def test_drops_gaps_and_shares_columns_across_lanes(self):
        out = archify.compact_columns(self.ir(("a", 0), ("a", 2), ("b", 3), ("b", 5)))
        self.assertEqual([n["col"] for n in out["nodes"]], [0, 1, 1, 2])

    def test_leaves_compact_or_column_bound_layouts(self):
        self.assertIsNone(archify.compact_columns(self.ir(("a", 0), ("a", 1))))
        self.assertIsNone(archify.compact_columns(self.ir(("a", 0), ("a", 3), phases=[{}])))


class ProblemsTest(unittest.TestCase):
    """화면에서 잘릴 흐름도는 만들기 전에 AI 에게 돌려보낸다."""

    @staticmethod
    def _flow(*labels, lane=lambda i: "a"):
        return {"kind": "archify", "type": "workflow", "ir": {"lanes": [{"id": "a", "label": "풀이"}, {"id": "b", "label": "값"}],
                "nodes": [{"id": f"n{i}", "lane": lane(i), "col": i * 2, "label": t} for i, t in enumerate(labels)]}}

    def test_short_labels_pass(self):
        self.assertEqual(archify.problems(self._flow("전선 전류 구하기", r"$\ca{I} \div \sqrt{3}$", "전압 구하기")), [])

    def test_long_label_and_wide_row_are_reported(self):
        long = "세 가닥의 손실을 모두 합쳐서 전선 전류 구하기"
        self.assertEqual(len(archify.problems(self._flow(long))), 1)
        self.assertIn(long, archify.problems(self._flow(long))[0])
        self.assertEqual(len(archify.problems(self._flow(*["열두 글자쯤 되는 말임"] * 4))), 1)
        self.assertEqual(archify.problems(self._flow(*["열두 글자쯤 되는 말임"] * 4, lane=lambda i: "ab"[i // 2])), [])

    def test_odd_input_is_left_to_the_renderer(self):
        self.assertEqual(archify.problems({"kind": "archify", "type": "tree", "ir": {"nodes": [1, {"id": "a", "label": 3}], "meta": {}}}), [])

    def test_drawing_step_gets_them(self):
        from easyread.study.teach import draw
        raw = self._flow("세 가닥의 손실을 모두 합쳐서 전선 전류 구하기")
        fig, bad = draw.figure({**raw, "alt": "흐름"}, {}, {})
        self.assertTrue(fig and len(bad) == 1)


class FormulaTest(unittest.TestCase):
    def test_readable_text(self):
        for tex, text in ((r"$\cb{M} = k\sqrt{\ca{L_1}\,\ca{L_2}}$", "M = k√(L₁ L₂)"), (r"$0.9 \times 20 = 18\,\text{mH}$", "0.9 × 20 = 18 mH"),
                          (r"$\tau = \frac{L}{R}$", "τ = L/R"), (r"$e^{-t/\tau}$", "e^(-t/τ)"), (r"$10^{-3}$", "10⁻³"), (r"\frac{1}{2}", "1/2"),
                          ("[[a|제 몫]] **10줄**", "제 몫 10줄"), ("그냥 글 L_1", "그냥 글 L_1"), (r"$\left( x \right$", "( x")):
            self.assertEqual(mathtext.plain(tex), text)

    def test_labels_are_sized_by_readable_text_and_keep_the_source(self):
        math = {}
        ir = archify.spell({"nodes": [{"id": "n", "width": 246, "label": r"$\ca{L_1}$"}, {"id": "m", "width": 90, "label": "코일"}], "lanes": [{"label": r"\tau"}]}, math)
        self.assertEqual(ir["nodes"], [{"id": "n", "label": "L₁"}, {"id": "m", "width": 90, "label": "코일"}])
        self.assertEqual(math, {"L₁": r"$\ca{L_1}$", "τ": r"$\tau$"})

    def test_bridge_carries_the_source(self):
        html = archify.add_bridge("<html a><body></body></html>", {}, {"L₁": "$</script>$"})
        self.assertIn('math={"L₁": "$\\u003c/script>$"}', html)


class BridgeTest(unittest.TestCase):
    def test_inserted_before_last_body_with_views(self):
        ir = {"meta": {"views": [{"id": "s", "label": "</script>", "focus": ["r"]}]}}
        html = archify.add_bridge('<html lang="en"><body>"</body>"</body></html>', ir)
        self.assertIn('<html data-embed="true" lang="en">', html)
        self.assertIn('var views=[["r"]]', html)
        self.assertLess(html.index('"</body>"'), html.index("nuguna-diagram"))
        self.assertTrue(html.endswith("</body></html>"))


def fake_build(bad_runs):
    """처음 bad_runs 번은 검증 실패하는 _run 대역."""
    calls = []

    def run(args, env, cwd, cancel):
        calls.append(args)
        if len(calls) <= bad_runs:
            raise ValueError("diag")
        Path(args[-1]).write_text("<html a><body></body></html>", encoding="utf-8")
    return run


@mock.patch.object(archify, "node_command", return_value=("node", {}))
class RenderTest(unittest.TestCase):
    def render(self, bad_runs, fix):
        with tempfile.TemporaryDirectory() as out, mock.patch.object(archify, "_run", fake_build(bad_runs)):
            done = archify.render(None, FIG, out, {"cancel": threading.Event(), "fix": fix})
            self.assertIn("nuguna-diagram", (Path(out) / done["file"]).read_text(encoding="utf-8"))
            return done

    def test_done(self, _):
        self.assertEqual(self.render(0, None), {"file": archify.key(FIG) + ".html"})

    def test_fix_once_returns_new_source(self, _):
        new = {**TREE, "meta": {"title": "U"}}
        done = self.render(1, lambda error, source: "```json\n" + json.dumps({"ir": new}) + "\n```")
        self.assertEqual(done, {"file": archify.key({**FIG, "ir": new}) + ".html", "ir": new})

    def test_failure_carries_diagnostics(self, _):
        for bad_runs, fix in ((1, None), (2, lambda e, s: json.dumps(TREE)), (1, lambda e, s: "no")):
            with self.assertRaisesRegex(RuntimeError, "diag"):
                self.render(bad_runs, fix)


if __name__ == "__main__":
    unittest.main()
