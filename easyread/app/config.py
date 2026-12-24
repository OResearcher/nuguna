"""配置和数据位置。

从源码目录运行时，数据就放在源码目录（library/、config.json）；pip 安装后放在 ~/Nuguna。
环境变量 EASYREAD_HOME 改数据目录，EASYREAD_LIBRARY 临时指定文献库（测试、多库）。
"""
from __future__ import annotations

import copy
import os
from threading import RLock
from pathlib import Path

from ..chat.chat_models import DEFAULT_CHAT
from ..engines.presets import PRESET_GROUPS, PRESETS  # noqa: F401
from ..library.store import read_json, write_json_atomic

PACKAGE = Path(__file__).resolve().parent.parent
WEB = PACKAGE / "web"
_SOURCE = PACKAGE.parent
HOME = Path(os.environ.get("EASYREAD_HOME") or (_SOURCE if (_SOURCE / "pyproject.toml").exists() else Path.home() / "Nuguna"))
PROJECT = HOME  # 旧名，cli 里还在用
CONFIG_PATH = HOME / "config.json"
LOG_PATH = HOME / "easyread.log"
SERVER_INFO = HOME / ".server.json"

DEFAULTS = {
    "library_dir": str(HOME / "library"),
    "port": 8765,
    "engine": "claude",          # 本机工具见 engines.CLI_ENGINES | openai（用 Key 调用的接口）| none
    "auto_translate": True,      # 导入后自动开始翻译
    "target": os.environ.get("EASYREAD_TARGET") or "auto",  # 译文语言，见 langs.py；auto 跟着界面语言。环境变量只改默认值，设置里选的仍然优先
    "translation_instructions": "",
    "translation_prompt": None,
    "translate_figure_text": True,
    "figure_images": {"enabled": False, "provider": "codex", "base_url": "", "api_key": "", "model": "", "timeout": 600},
    "check_updates": True,       # 打开文献库时问 GitHub 有没有新版本（一天一次），见 updates.py
    "batch_pages": 2,            # 每次交给模型的页数
    "paper_concurrency": 1,      # 默认逐篇处理；手动设1-4，重启生效，会与每篇的分段并发相乘
    "page_cap": 60,              # 全文超过多少页先确认；0 表示不限
    "concurrency": 0,            # 同时译几段（分段并行，见 segments.py）；0 是自动，每段约 2 批、最多 4 段；手动最多 8 段
    "concurrency_v": 2,          # 1.3.1 起 concurrency 的意思变了，旧配置的 1 当成自动，见 load
    "claude": {"command": "claude", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    "codex": {"command": "codex", "model": "", "reasoning_effort": "", "service_tier": "", "extra_args": [], "timeout": 1200},
    "codebuddy": {"command": "codebuddy", "model": "", "extra_args": [], "timeout": 1200},
    "zcode": {"command": "zcode", "model": "", "extra_args": [], "timeout": 1200},
    "qoder": {"command": "", "model": "", "extra_args": [], "timeout": 1200},
    # 用 ACP 连接的三个（见 acp.py）和另外两个本机 CLI（见 agent_cli.py）；command 空着按默认名找，model 空着用工具自己的默认
    "opencode": {"command": "", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    "grok": {"command": "", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    "agy": {"command": "", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    "dsh": {"command": "", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    "cursor": {"command": "", "model": "", "reasoning_effort": "", "extra_args": [], "timeout": 1200},
    # api：chat | responses | anthropic | google | azure，见 openai_api.py 和 wires.py。connection：自己添加的连接的编号
    "openai": {"preset": "", "connection": "", "base_url": "", "api": "chat", "api_key": "", "model": "", "vision": False, "timeout": 600},
    # 阅读页右侧“问 AI”的模型名单和默认模型，见 chat_models.py
    "chat": copy.deepcopy(DEFAULT_CHAT),
    "answer_prompts": {"templates": [], "defaults": {}},
}

def _merge(base: dict, over: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        out[k] = _merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def is_first_run() -> bool:
    return not CONFIG_PATH.exists()


def _saved() -> dict:
    raw = read_json(CONFIG_PATH, {}) or {}
    if raw.get("concurrency_v") != 2 and raw.get("concurrency") == 1:
        # 以前默认 1，而且切到本机 CLI 时设置页会强制改回 1，旧配置里的 1 多半不是自己选的：当成自动。
        # 存过一次之后带上 concurrency_v，再选 1 就是真的要一段一段译
        raw["concurrency"] = 0
    elif raw.get("concurrency_v") != 2 and isinstance(raw.get("concurrency"), int) and raw["concurrency"] > 4:
        raw["concurrency"] = 4  # 以前的 6 是“同时 6 批”，现在是“同时 6 段”：升级时不替老用户开到 4 段以上
    raw["concurrency_v"] = 2
    if raw.get("target_v") != 2 and raw.get("target") == "zh":
        # 以前默认中文，存别的设置时也会把这个默认值写进来，分不出是不是自己选的：当成跟着界面语言（中文界面照样译成中文）。
        # 存过一次之后带上 target_v，再选中文就是真的要中文
        raw["target"] = "auto"
    raw["target_v"] = 2
    return raw


def load() -> dict:
    cfg = _merge(DEFAULTS, _saved())
    lib = temp_library_dir()
    if lib:  # 测试或多库时临时指定文献库
        cfg["library_dir"] = lib
    _resolve_target(cfg)
    return cfg


def _resolve_target(cfg: dict) -> None:
    """target 给翻译和页面用，总是具体语言；target_choice 是设置里选的那项，可能是 auto（跟着界面语言）。"""
    from ..translate import langs  # 用到时再导入：langs 也会回头读配置
    from . import i18n
    choice = langs.choice(cfg.get("target"))
    cfg["target_choice"] = choice
    cfg["target"] = langs.of_ui(i18n.lang()) if choice == langs.AUTO else choice


def temp_library_dir() -> str:
    return os.environ.get("EASYREAD_LIBRARY") or os.environ.get("COREAD_LIBRARY") or ""


def temp_library() -> bool:
    return bool(temp_library_dir())


write_lock = RLock()


def save(patch: dict) -> dict:
    with write_lock:
        cfg = _merge(_merge(DEFAULTS, _saved()), patch)
        write_json_atomic(CONFIG_PATH, cfg)
        return load()


# 设置页“恢复默认”还原的项。模型、API Key、文献库位置和界面语言不在里面：
# 还原了要重新填 Key，换回默认文献库会像论文丢了。译文语言还原成跟着界面语言
RESET_TRANSLATION = ("batch_pages", "concurrency", "paper_concurrency", "page_cap", "translate_figure_text",
                     "translation_instructions", "translation_prompt")
RESET_ALL = RESET_TRANSLATION + ("auto_translate", "check_updates", "target")


def reset(keys) -> dict:
    """把这些项从 config.json 里拿掉，读的时候就用 DEFAULTS。"""
    with write_lock:
        raw = _saved()
        for key in keys:
            raw.pop(key, None)
        if "translate_figure_text" in keys and isinstance(raw.get("figure_images"), dict):
            # “图中文字的输出形式”由这两项一起决定；译图的接口地址、模型和 Key 留着
            raw["figure_images"]["enabled"] = DEFAULTS["figure_images"]["enabled"]
        write_json_atomic(CONFIG_PATH, raw)
        return load()


def with_key(o: dict, section: str = "openai") -> dict:
    """页面提交的 API 设置 → 要存的样子。按配置区和服务地址分别保存 Key，换来换去不用重填；
    页面发回来的打码 Key 或空 Key 表示不改。"""
    cur = load()[section]
    o = dict(o)
    key = o.pop("api_key", None)
    preset = o.get("preset", cur.get("preset")) or ""
    from .api_keys import key_id, saved_keys
    keys = saved_keys(cur)
    slot = key_id(preset, o.get("base_url", cur.get("base_url", "")), o.get("connection", cur.get("connection", "")))
    if key and not key.startswith("••••"):
        keys[slot] = key.strip()
    o["keys"] = keys
    o["api_key"] = keys.get(slot, "")
    return o


def forget_connection(connection: str) -> dict:
    """删掉自己添加的一个连接，连同它的 Key。保存配置时是合并，删不掉东西，所以单独做。"""
    from .api_keys import key_id
    with write_lock:
        raw = _saved()
        o = raw.get("openai") or {}
        o["custom_apis"] = [c for c in o.get("custom_apis") or [] if c.get("id") != connection]
        (o.get("keys") or {}).pop(key_id("", "", connection), None)
        write_json_atomic(CONFIG_PATH, raw)
        return load()


def public(cfg: dict) -> dict:
    """给页面看的配置：密钥只露后四位；写成 $环境变量 的只是个名字，照原样给。"""
    from .api_keys import is_env, saved_keys
    from ..translate import prompt_style
    out = copy.deepcopy(cfg)
    out["translation_prompt_default"] = prompt_style.default(cfg.get("target"))
    out["translation_prompt_effective"] = prompt_style.effective(cfg)
    for section in ("openai", "figure_images"):
        if section not in out:
            continue
        out[section]["keys"] = saved_keys(cfg[section])
        key = out[section].get("api_key") or ""
        out[section]["api_key"] = key if is_env(key) else ("••••" + key[-4:]) if key else ""
        out[section]["env_keys"] = {k: v for k, v in out[section]["keys"].items() if is_env(v)}
        out[section]["has_key"] = bool(key)
        out[section]["saved_keys"] = [k for k, v in (out[section].pop("keys", None) or {}).items() if v]
    return out


def library_dir(cfg: dict | None = None) -> Path:
    p = Path((cfg or load())["library_dir"])
    p.mkdir(parents=True, exist_ok=True)
    return p
