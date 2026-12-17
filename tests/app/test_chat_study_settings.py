import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.app import config
from easyread.chat import chat_models
from easyread.server import settings_api

EMPTY = {"model": "", "effort": ""}


class StudyOfTest(unittest.TestCase):
    def test_fills_roles_and_drops_bad_values(self):
        cfg = {"chat": {"study": {"scan": {"model": "gone", "effort": "x y"}, "extra": {}}}}
        self.assertEqual(chat_models.study_of(cfg), {"scan": EMPTY, "lesson": EMPTY})
        self.assertEqual(chat_models.study_of({}), {"scan": EMPTY, "lesson": EMPTY})
        cfg = {"chat": {"study": {"lesson": {"model": "sonnet", "effort": "high"}, "scan": "x"}}}
        self.assertEqual(chat_models.study_of(cfg), {"scan": EMPTY, "lesson": {"model": "sonnet", "effort": "high"}})

    def test_effort_is_checked_by_shape_only(self):
        for effort, want in (("persistent", "persistent"), ("a" * 20, "a" * 20), ("a" * 21, ""), ("x y", ""), (3, "")):
            got = chat_models.study_of({"chat": {"study": {"scan": {"effort": effort}}}})
            self.assertEqual(got["scan"]["effort"], want, effort)


class SaveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for p in (patch.object(config, "CONFIG_PATH", Path(tmp.name) / "config.json"),
                  patch.object(chat_models, "listing", lambda cfg: {"study": chat_models.study_of(cfg)})):
            p.start()
            self.addCleanup(p.stop)

    def test_post_without_study_keeps_saved_value(self):
        want = {"scan": {"model": "sonnet", "effort": "low"}, "lesson": EMPTY}
        self.assertEqual(settings_api.save_chat_models({"study": want})["study"], want)
        self.assertEqual(settings_api.save_chat_models({"default": "gpt"})["study"], want)
        self.assertEqual(config.load()["chat"]["study"], want)

    def test_ids_are_checked_against_the_list_in_the_same_request(self):
        body = {"models": [{"id": "mine", "engine": "claude", "model": "opus"}],
                "study": {"scan": {"model": "mine"}, "lesson": {"model": "sonnet", "effort": "max"}}}
        self.assertEqual(settings_api.save_chat_models(body)["study"],
                         {"scan": {"model": "mine", "effort": ""}, "lesson": {"model": "", "effort": "max"}})


if __name__ == "__main__":
    unittest.main()
