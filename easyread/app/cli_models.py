"""Claude Code / Codex CLI 能选哪些模型，给设置页的下拉框用。

- Codex：设置页查询当前 CLI 的模型目录，旧 CLI 读取 ~/.codex/models_cache.json；按 CLI 的顺序列出可见项；
  默认模型是 ~/.codex/config.toml 里的 model。
- Claude：opus / sonnet / haiku 是 Claude Code 的别名，会用它支持的最新版；
  实际是哪个版本记在 .models-seen.json（见 chat_models.remember）：每次回答时记一次；
  另外 probe_claude() 在服务启动时把还没记过的别名查一遍（Claude Code 升级后重查），名单里一开始就有版本号。
  不指定模型时 Claude Code 用哪个（“跟随默认”）：~/.claude/settings.json 里写了 model 就是它，没写就看探测时记下的 _default。
"""
from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from pathlib import Path

from ..chat import chat_models
from . import codex_catalog
from ..engines import engines
from .i18n import tr
from .log import log
from ..engines.presets import PRESETS

_probing = threading.Lock()
CLAUDE_ALIASES = [("opus", "Opus", "最强"), ("sonnet", "Sonnet", "快、省"), ("haiku", "Haiku", "最快最省")]  # i18n-ok 显示时用 _alias_desc()


def _alias_desc(alias: str) -> str:
    return {"opus": tr("最强"), "sonnet": tr("快、省"), "haiku": tr("最快最省")}.get(alias, "")


def codex(options=None, fresh=False) -> dict:
    """{"default": slug, "models": [{"id", "name", "desc"}]}；Codex 没装或没登录过就是空名单。"""
    out: list[dict] = []
    try:
        home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
        ms = [m for m in codex_catalog.models(home, options, fresh)
              if isinstance(m, dict) and m.get("visibility") == "list" and m.get("slug")]
        ms.sort(key=lambda m: m.get("priority", 99))
        out = [{"id": m["slug"], "name": m.get("display_name") or m["slug"], "desc": m.get("description") or "",
                "reasoning_levels": [r["effort"] for r in m.get("supported_reasoning_levels", []) if isinstance(r, dict) and r.get("effort")],
                "default_reasoning": m.get("default_reasoning_level") or ""} for m in ms]
    except (OSError, ValueError, AttributeError):
        pass
    default = chat_models.codex_default_model()
    if default and not any(m["id"] == default for m in out):
        out.insert(0, {"id": default, "name": default, "desc": "", "reasoning_levels": [], "default_reasoning": ""})
    return {"default": default, "models": out,
            "configured_reasoning": chat_models.codex_config_value("model_reasoning_effort"),
            "configured_tier": chat_models.codex_config_value("service_tier")}


def claude_default() -> str:
    """Claude Code 不指定模型时用的那个，显示名（Claude Opus 5.5）；不知道就空。"""
    try:
        model = json.loads((Path.home() / ".claude" / "settings.json").read_text(encoding="utf-8")).get("model") or ""
    except (OSError, ValueError, AttributeError):
        model = ""
    actual = (chat_models.actual_of(model) or model) if model else chat_models.actual_of("_default")
    if actual in ("opus", "sonnet", "haiku", "fable"):  # 别名还没查到对应版本
        return "Claude " + actual.capitalize()
    return chat_models.pretty(actual) if actual else ""


_CLAUDE_ID = re.compile(r"claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2})(?!\d))?")


def _claude_settings() -> dict:
    try:
        found = json.loads((Path.home() / ".claude" / "settings.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return found if isinstance(found, dict) else {}


def claude_effort(model: str = "") -> str:
    """不传 --effort 时 Claude Code 实际用的思考强度；认不出是哪个模型就空。
    顺序照官方文档（code.claude.com/docs/en/model-config 的 Adjust effort level）：环境变量 → 给这个模型存的档位（modelSettings）
    → 通用的 effortLevel（写在用户设置里时，Opus / Sonnet / Haiku 5.5、Fable 5.2 起的模型不看它） → 模型自己的默认。"""
    forced = os.environ.get("CLAUDE_CODE_EFFORT_LEVEL")
    if forced:
        return forced
    settings = _claude_settings()
    model = model or str(settings.get("model") or "") or "_default"
    m = _CLAUDE_ID.match(chat_models.actual_of(model) or model)
    if not m:
        return ""
    family, version = m.group(1), (int(m.group(2)), int(m.group(3) or 0))
    per_model = settings.get("modelSettings")
    for key, row in per_model.items() if isinstance(per_model, dict) else ():
        k = _CLAUDE_ID.match(str(key))
        if k and k.group(0) == m.group(0) and isinstance(row, dict) and row.get("effortLevel"):
            return str(row["effortLevel"])
    recent = version >= ((5, 2) if family == "fable" else (5, 5))
    if settings.get("effortLevel") and not recent:
        return str(settings["effortLevel"])
    return "medium" if recent else "xhigh" if (family, version) == ("opus", (4, 7)) else "high"


def effort_of(engine: str, model: str = "") -> str:
    """不指定思考强度时这个模型实际用的档位，不知道就空。界面（reader/chat-effort.js）和题库的制作记录都用它。"""
    if engine == "claude":
        return claude_effort(model)
    if engine == "codex":
        listing = codex()
        hit = next((m for m in listing["models"] if m["id"] == (model or listing["default"])), {})
        return listing["configured_reasoning"] or hit.get("default_reasoning") or ""
    return ""


def claude() -> dict:
    """{"default": "Claude Opus 5.5", "models": [{"id": "opus", "name": "Opus", "desc": "最强", "actual": "Claude Opus 5.5"}]}"""
    return {"default_reasoning": claude_effort(), "default": claude_default(), "models": [{"id": a, "name": n, "desc": _alias_desc(a), "default_reasoning": claude_effort(a), "actual": chat_models.pretty(chat_models.actual_of(a)) if chat_models.actual_of(a) else ""}
                       for a, n, _ in CLAUDE_ALIASES]}


def probe_claude(c: dict, version: str) -> None:
    """让 Claude Code 报一下 opus / sonnet / haiku 现在各指向哪个版本。
    它启动时第一行（init 事件）就带着实际模型名，这时还没发请求；读到就结束进程，不花 token。"""
    exe = engines.claude_path(c)
    if not exe or (chat_models.actual_of("_claude_version") == version
                   and all(chat_models.actual_of(a) for a in [x for x, _, _ in CLAUDE_ALIASES] + ["_default"])):
        return
    if not _probing.acquire(blocking=False):  # 上一轮还没查完
        return
    try:
        _probe(exe, version)
    finally:
        _probing.release()


def _probe(exe: str, version: str) -> None:
    for alias in [a for a, _, _ in CLAUDE_ALIASES] + ["_default"]:  # _default：不带 --model，看它默认用哪个
        proc = engines._popen([exe, "-p", *([] if alias == "_default" else ["--model", alias]), "--output-format", "stream-json", "--verbose",
                               "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence"],
                              Path(tempfile.gettempdir()))
        try:
            proc.stdin.write(".")
            proc.stdin.close()
            for _, line in zip(range(20), proc.stdout):
                try:
                    ev = json.loads(line)
                except ValueError:
                    continue
                if ev.get("type") == "system" and ev.get("subtype") == "init":
                    chat_models.remember(alias, ev.get("model", ""))
                    break
        except Exception:  # noqa: BLE001 —— 查不到就等第一次回答时再记
            log.info("查 Claude 别名 %s 失败", alias, exc_info=True)
        finally:
            proc.kill()
    chat_models.remember("_claude_version", version)


def listing(codex_options=None, fresh=False) -> dict:
    catalog = {"claude": claude(), "codex": codex(codex_options, fresh)}
    for engine in (*engines.acp.ENGINES, *engines.agent_cli.ENGINES):
        last = chat_models.actual_of("last-default:" + engine)
        if last:
            catalog[engine] = {"last_used": last}
    return catalog


def default_model(engine: str) -> str:
    if engine == "claude":
        return claude_default()
    if engine == "codex":
        catalog = codex()
        return next((m["name"] for m in catalog["models"] if m["id"] == catalog["default"]), catalog["default"])
    if engine in engines.acp.ENGINES:  # 名单里写着它默认用哪个；还没读过名单就不知道
        from ..engines import catalog as lists
        return lists.default_name(engine)
    return ""


def engine_label(cfg: dict) -> str:
    """文献库右上角的引擎标签：“Claude Code · Claude Opus 5.5”“DeepSeek · deepseek-v4-flash”。"""
    e = cfg.get("engine")
    if e == "openai":
        preset = next((p["name"] for p in PRESETS if p["id"] == cfg["openai"].get("preset")), "API")
        return f"{preset.split('（')[0]} · {cfg['openai'].get('model') or tr('未填模型')}"  # i18n-ok （ 是拆预设名
    name = engines.engine_name(e)
    if e in engines.CLI_ENGINES and not cfg[e].get("model"):
        return name + " · " + (default_model(e) or tr("跟随 CLI 默认（型号未确认）"))
    if e == "claude":  # 带上实际用的模型：Claude Code · Claude Opus 5.5
        m = cfg["claude"].get("model") or ""
        actual = chat_models.actual_of(m) if m else ""
        model = chat_models.pretty(actual) if actual else ("Claude " + m.capitalize() if m in ("opus", "sonnet", "haiku") else m) if m else claude_default()
    elif e == "codex":
        model = chat_models.label({"engine": "codex", "model": cfg["codex"].get("model") or ""})
    elif e in engines.CLI_ENGINES:
        model = cfg[e].get("model") or ""
    else:
        model = ""
    return f"{name} · {model}" if model and model != "GPT" else name
