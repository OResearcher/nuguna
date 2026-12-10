"""界面偏好（字号、版心、主题、快捷键……）存在数据目录的 prefs.json。

以前放在浏览器 localStorage 里，换个浏览器或清一下缓存就没了；现在以这份文件为准，浏览器里只留一份缓存。
"""
from __future__ import annotations

from . import config
from ..library.store import read_json, write_json_atomic

ALLOWED = {"reader", "keys", "ui", "library", "import"}  # ui：功能开关 features、快捷键总开关 keys_on


def path():
    # 测试用的临时文献库各自带一份，不碰真实偏好。位置直接取环境变量，不读配置：
    # 读配置时要知道界面语言（译文语言跟着它），界面语言又存在这份偏好里
    lib = config.temp_library_dir()
    return config.library_dir({"library_dir": lib}) / ".prefs.json" if lib else config.HOME / "prefs.json"


def load() -> dict:
    return read_json(path(), {}) or {}


# “恢复所有设置”清掉的偏好：排版、主题、阅读工具、快捷键和导入选项；
# 侧栏只清显示方式（隐藏、置顶、展开），自建分类留着；界面语言留着
RESET_SECTIONS = ("reader", "keys", "import")
RESET_KEYS = {"ui": ("features", "keys_on"), "library": ("hidden", "pinned", "collapsed", "expanded")}


def reset() -> dict:
    data = load()
    for section in RESET_SECTIONS:
        data.pop(section, None)
    for section, keys in RESET_KEYS.items():
        kept = {k: v for k, v in (data.get(section) or {}).items() if k not in keys}
        if kept:
            data[section] = kept
        else:
            data.pop(section, None)
    write_json_atomic(path(), data)
    return data


def save(patch: dict) -> dict:
    data = load()
    for k, v in (patch or {}).items():
        if k in ALLOWED and isinstance(v, dict):
            data[k] = {**(data.get(k) or {}), **v}
    write_json_atomic(path(), data)
    return data
