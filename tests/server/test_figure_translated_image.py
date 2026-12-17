import base64
import io
import shutil
import threading
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from PIL import Image

from easyread.pdf import manual_figure_image
from easyread.server import paper_api
from easyread.translate import figure_images
from tests.engines.test_image_edit import png
from tests.translate.test_translate import make_ws


def data_url(raw=None, kind="png"):
    return f"data:image/{kind};base64," + base64.b64encode(raw or png()).decode()


class FigureTranslatedImageTest(unittest.TestCase):
    def setUp(self):
        self.ws = make_ws(1)
        self.addCleanup(shutil.rmtree, self.ws.root)
        (self.ws.root / "figures").mkdir()
        (self.ws.root / "figures/original.png").write_bytes(png())
        self.blocks = [
            {"id": "p1", "page": 1, "type": "para", "zh": "본문"},
            {"id": "f1", "page": 1, "type": "figure", "src": "figures/original.png", "image_en": "Input", "image_zh": "입력"}]
        self.ws.update("paper", lambda p: (p["meta"].update(target="ko"), p.update(blocks=self.blocks)))

    def post(self, **body):
        return paper_api.post(SimpleNamespace(), self.ws, ["", "api", "p", self.ws.id, "figure-translated-image"], body)

    def image(self):
        return self.ws.load("paper")["blocks"][1].get("translated_image")

    def files(self):
        return sorted(p.name for p in (self.ws.root / "figures").iterdir())

    def test_upload_is_stored_as_webp_without_touching_the_original(self):
        result = self.post(id="f1", data=data_url())
        saved = self.image()
        self.assertEqual(result["block"]["translated_image"], saved)
        self.assertIs(saved["manual"], True)
        self.assertEqual((saved["source"], saved["target"], saved["image_zh"]), ("figures/original.png", "ko", "입력"))
        with Image.open(self.ws.root / saved["src"]) as image:
            self.assertEqual((image.format, image.size), ("WEBP", (80, 40)))
        block = self.ws.load("paper")["blocks"][1]
        self.assertEqual({k: block[k] for k in self.blocks[1]}, self.blocks[1])

    def test_replacing_and_removing_clean_up_the_previous_file(self):
        self.post(id="f1", data=data_url())
        first = self.image()["src"]
        self.post(id="f1", data=data_url())
        self.assertNotEqual(self.image()["src"], first)
        self.assertEqual(len(self.files()), 2)
        self.assertTrue(self.post(id="f1", remove=True)["removed"])
        self.assertIsNone(self.image())
        self.assertEqual(self.files(), ["original.png"])
        self.assertFalse(self.post(id="f1", remove=True)["removed"])

    def test_invalid_uploads_leave_no_trace(self):
        oversized = io.BytesIO()
        Image.new("1", (manual_figure_image.MAX_DIMENSION + 1, 1)).save(oversized, "PNG")
        for body in ({"id": "f1"}, {"id": "f1", "data": "figures/original.png"},
                     {"id": "f1", "data": data_url(b"<svg/>", "svg+xml")}, {"id": "f1", "data": data_url(b"not an image")},
                     {"id": "f1", "data": data_url(oversized.getvalue())},
                     {"id": "p1", "data": data_url()}, {"id": "gone", "data": data_url()}, {"data": data_url()}):
            with self.subTest(body=str(body)[:60]), self.assertRaises(ValueError):
                self.post(**body)
        self.assertIsNone(self.image())
        self.assertEqual(self.files(), ["original.png"])

    def test_running_job_blocks_changes(self):
        for state in ("queued", "running"):
            self.ws.update("job", lambda job: job.update(state=state))
            with self.subTest(state=state), self.assertRaises(ValueError):
                self.post(id="f1", data=data_url())
        self.assertIsNone(self.image())

    def test_bulk_generation_keeps_the_upload_unless_forced(self):
        self.post(id="f1", data=data_url())
        mine = self.image()["src"]
        self.ws.update("paper", lambda p: p["blocks"][1].update(image_zh="바뀐 글자", src="figures/recropped.png"))
        (self.ws.root / "figures/recropped.png").write_bytes(png())
        cfg = {"engine": "openai", "openai": {"vision": False}, "target": "ko", "figure_images": {
            "enabled": True, "provider": "api", "base_url": "https://images.example/v1", "model": "editor"}}
        with patch.object(figure_images.image_edit, "edit", return_value=png()) as edit:
            figure_images.generate(self.ws, cfg, {1}, threading.Event(), lambda msg: None)
            edit.assert_not_called()
            self.assertEqual(self.image()["src"], mine)
            figure_images.generate(self.ws, cfg, {1}, threading.Event(), lambda msg: None, force=True)
            edit.assert_called_once()
        self.assertNotIn("manual", self.image())


if __name__ == "__main__":
    unittest.main()
