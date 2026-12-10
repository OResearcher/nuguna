"""默认译文语言跟着界面语言：设置里存 auto，读配置时换成界面语言；自己选过的语言照旧。"""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.app import config, i18n
from easyread.server import settings_api
from easyread.translate import langs


class TargetFollowsInterfaceTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = self.home = Path(temp.name)
        for p in (patch.object(config, "HOME", home), patch.object(config, "CONFIG_PATH", home / "config.json")):
            p.start()
            self.addCleanup(p.stop)

    def write(self, raw):
        config.CONFIG_PATH.write_text(json.dumps(raw), encoding="utf-8")

    def stored(self):
        return json.loads(config.CONFIG_PATH.read_text(encoding="utf-8"))

    def test_default_follows_the_interface_language(self):
        for ui, expected in (("ko", "ko"), ("zh", "zh"), ("zh-Hant", "zh-Hant"), ("en", "en")):
            with patch("easyread.app.i18n.lang", return_value=ui):
                cfg = config.load()
                self.assertEqual((cfg["target_choice"], cfg["target"]), ("auto", expected), ui)
                self.assertEqual(langs.of_paper({}, cfg), expected)  # 没译过的论文用它

    def test_a_chosen_language_stays(self):
        self.write({"target": "ja", "target_v": 2})
        with patch("easyread.app.i18n.lang", return_value="ko"):
            cfg = config.load()
        self.assertEqual((cfg["target_choice"], cfg["target"]), ("ja", "ja"))

    def test_old_default_chinese_becomes_auto_once(self):
        self.write({"target": "zh"})  # 以前存别的设置时顺手写进来的默认值
        with patch("easyread.app.i18n.lang", return_value="ko"):
            self.assertEqual(config.load()["target"], "ko")
            config.save({"batch_pages": 3})
            self.assertEqual(self.stored()["target"], "auto")
            settings_api.save_config({"target": "zh"})  # 存过之后再选中文就是真的要中文
            self.assertEqual(config.load()["target"], "zh")
            self.assertEqual(self.stored()["target"], "zh")

    def test_settings_save_keeps_auto_and_never_stores_the_resolved_value(self):
        with patch("easyread.app.i18n.lang", return_value="ko"):
            out = settings_api.save_config({"target": "auto", "target_choice": "fr"})["config"]
        self.assertEqual((out["target_choice"], out["target"]), ("auto", "ko"))
        self.assertEqual(self.stored()["target"], "auto")
        self.assertNotIn("target_choice", self.stored())

    def test_temp_library_reads_its_own_interface_language_without_looping(self):
        # 临时文献库的偏好放在库里；以前找这份偏好要先读配置，读配置又要界面语言，会无限递归
        lib = self.home / "lib"
        lib.mkdir()
        (lib / ".prefs.json").write_text(json.dumps({"ui": {"lang": "zh-Hant"}}), encoding="utf-8")
        with patch.dict(os.environ, {"EASYREAD_LIBRARY": str(lib)}):
            os.environ.pop("EASYREAD_LANG", None)
            cfg = config.load()
        self.assertEqual((cfg["library_dir"], cfg["target"]), (str(lib), "zh-Hant"))

    def test_page_carries_both_the_choice_and_the_language(self):
        with patch("easyread.app.i18n.lang", return_value="ko"), patch("easyread.app.i18n.choice", return_value="auto"):
            page = i18n.inject('<html lang="zh-CN"><title>x</title>', "ko")
        self.assertIn('data-target="ko" data-target-choice="auto"', page)


if __name__ == "__main__":
    unittest.main()
