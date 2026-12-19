"""역지식트리의 셈."""
import unittest

from easyread.study.visuals.film import checks, tree
from easyread.study.visuals.film.model import Fact, Node, Script


def node(id, how="explain", needs=(), **kw):
    kw = {"say": "s", "change": "c", "swap": "w" if how == "swap" else "", **kw}
    if how in ("floor", "film"):
        kw["change"] = ""
    return Node(id, id, how, list(needs), **kw)


def script(needs, *nodes, **kw):
    return Script("왜", needs=list(needs), nodes=list(nodes), **kw)


def whats(s):
    return " / ".join(i.what for i in tree.problems(s))


class TreeTest(unittest.TestCase):
    def test_arrange_puts_prerequisites_first(self):
        s = script(["b", "a"], node("a", needs=["a1"]), node("a1", "swap"), node("b", needs=["b1", "f"]), node("b1", "swap"), node("f", "floor"))
        self.assertEqual(tree.arrange(s).order, ["b1", "b", "a1", "a"])  # needs 차례, floor 는 장이 아니다
        s.order = ["a", "b"]  # AI 가 적은 차례가 먼저, 그래도 먼저 알아야 하는 것이 앞
        self.assertEqual(tree.arrange(s).order, ["a1", "a", "b1", "b"])

    def test_arrange_survives_cycles_and_orphans(self):
        s = script(["a"], node("lost", "swap"), node("a", needs=["b"]), node("b", needs=["a"]))
        self.assertEqual(tree.arrange(s).order, ["b", "a", "lost"])

    def test_clean_tree_has_no_problems(self):
        s = script(["a"], node("a", needs=["f", "v"]), node("f", "floor"), node("v", "film"))
        self.assertEqual(tree.problems(s), [])
        self.assertEqual([i for i in checks.run("script", checks.Subject(script=s)) if i.check == "tree"], [])

    def test_problems_found(self):
        s = script(["a", "gone"], node("a", needs=["leaf"]), node("leaf", say=""), node("x", "swap", ["a"], swap=""), node("lost", "floor"))
        found = whats(s)
        for part in ("‘gone’", "‘leaf’ 은(는) explain 인데", "say 나 change", "needs 를 비우", "swap 글이", "‘lost’ 은(는) 물음에서 닿지"):
            self.assertIn(part, found)

    def test_limits(self):
        deep = script(["a"], node("a", needs=["b"]), node("b", needs=["c"]), node("c", needs=["d"]), node("d", "swap"))
        self.assertIn("3단계를 넘", whats(deep))
        wide = whats(script(list("abcdef"), *(node(i, "swap") for i in "abcdef")))
        self.assertIn("3개를 넘", wide)
        self.assertIn("5개를 넘", wide)

    def test_merge_cycles(self):
        s = script(["b"], node("a", needs=["b", "f"]), node("b", needs=["a", "g"]), node("f", "floor"), node("g", "floor"),
                   facts=[Fact("n", "", "1", 1, "b")])
        self.assertEqual(tree.cycles(s), [["a", "b"]])
        self.assertIn("서로를 먼저", whats(s))
        m = tree.merge_cycles(s)
        self.assertEqual(([n.id for n in m.nodes], m.node("a").needs), (["a", "f", "g"], ["f", "g"]))
        self.assertEqual((m.needs, m.facts[0].node, tree.cycles(m)), (["a"], "a", []))
        self.assertEqual(len(s.nodes), 4)  # 받은 것은 그대로


if __name__ == "__main__":
    unittest.main()
