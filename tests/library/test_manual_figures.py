import shutil
import unittest

from easyread.library.paperdata import merge_blocks
from tests.translate.test_translate import make_ws


def figure(bid, page=1, num=None, **extra):
    block = {"id": bid, "type": "figure", "page": page, "src": f"figures/{bid}.png"}
    if num:
        block.update(num=num, caption_en=f"Figure {num}: Caption")
    return {**block, **extra}


def uploaded(name):
    return {"src": f"figures/translated-{name}.webp", "manual": True}


class ManualFiguresTest(unittest.TestCase):
    """Re-translating a page replaces its blocks; figures the reader uploaded must survive."""

    def setUp(self):
        self.ws = make_ws(3)
        self.addCleanup(shutil.rmtree, self.ws.root)

    def images(self, before, after, pages=(1,), **options):
        self.ws.update("paper", lambda p: p.update(blocks=before))
        merge_blocks(self.ws, {"blocks": after}, done=list(pages), replace_pages=list(pages), **options)
        return {b["id"]: (b.get("translated_image") or {}).get("src") for b in self.ws.load("paper")["blocks"]}

    def test_upload_survives_and_the_new_block_keeps_its_own_content(self):
        got = self.images([figure("f1", num="1", translated_image=uploaded("a"))],
                          [figure("f1", num="1", caption_zh="새 설명", src="figures/new.png")])
        self.assertEqual(got, {"f1": "figures/translated-a.webp"})
        block = self.ws.load("paper")["blocks"][0]
        self.assertEqual((block["caption_zh"], block["src"]), ("새 설명", "figures/new.png"))
        self.assertIs(block["translated_image"]["manual"], True)

    def test_figure_number_wins_over_a_reused_id(self):
        got = self.images([figure("f1", num="1", translated_image=uploaded("one")),
                           figure("f2", num="2", translated_image=uploaded("two"))],
                          [figure("f1", num="2"), figure("f2", num="1")])
        self.assertEqual(got, {"f1": "figures/translated-two.webp", "f2": "figures/translated-one.webp"})

    def test_number_is_followed_when_the_figure_moves_within_the_batch(self):
        got = self.images([figure("f3", page=1, num="3", translated_image=uploaded("c"))],
                          [figure("x", page=2, num="3")], pages=(1, 2))
        self.assertEqual(got, {"x": "figures/translated-c.webp"})

    def test_single_unnumbered_figure_on_the_page_is_matched(self):
        got = self.images([figure("old", translated_image=uploaded("a"))], [figure("new")])
        self.assertEqual(got, {"new": "figures/translated-a.webp"})

    def test_uncertain_or_different_figures_never_receive_the_image(self):
        before = [figure("old", translated_image=uploaded("a"))]
        self.assertEqual(self.images(before, [figure("x"), figure("y")]), {"x": None, "y": None})
        before = [figure("f1", num="1", translated_image=uploaded("a"))]
        self.assertEqual(self.images(before, [figure("f1", num="2")]), {"f1": None})

    def test_generated_images_are_still_dropped(self):
        generated = {"src": "figures/translated-g.webp", "source": "figures/f1.png"}
        self.assertEqual(self.images([figure("f1", num="1", translated_image=generated)],
                                     [figure("f1", num="1")]), {"f1": None})

    def test_other_pages_and_same_id_updates_keep_their_upload(self):
        self.ws.update("paper", lambda p: p.update(blocks=[
            figure("f1", num="1", translated_image=uploaded("a")),
            figure("f2", page=2, num="2", translated_image=uploaded("b"))]))
        merge_blocks(self.ws, {"blocks": [figure("f1", num="1", caption_zh="수정")]})
        blocks = {b["id"]: b for b in self.ws.load("paper")["blocks"]}
        self.assertEqual(blocks["f1"]["translated_image"]["src"], "figures/translated-a.webp")
        self.assertEqual(blocks["f1"]["caption_zh"], "수정")
        self.assertEqual(blocks["f2"]["translated_image"]["src"], "figures/translated-b.webp")

    def test_upload_survives_reading_the_page_in_english_only(self):
        got = self.images([figure("f1", num="1", translated_image=uploaded("a"))],
                          [figure("f1", num="1")], en_only=True)
        self.assertEqual(got, {"f1": "figures/translated-a.webp"})


if __name__ == "__main__":
    unittest.main()
