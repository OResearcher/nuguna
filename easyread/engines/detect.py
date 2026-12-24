"""看看这台机器上有哪些现成能用的 AI：Claude Code、Codex、OpenCode 这些已登录的工具，和 Ollama 这类本机模型。给设置页和首次引导用。"""
from __future__ import annotations

import threading
import time

from . import engines, local_llm

_cache: dict = {}
_lock = threading.Lock()

_INSTALL_GUIDES = {
    "qoder": "https://docs.qoder.cn/cli/installation",
    "opencode": "https://opencode.ai/docs/",
    "dsh": "https://github.com/deepseek-ai/deepseek-harness",
    "zcode": "https://github.com/zai-org/ZCode/tree/main/apps/zcode-cli/docs/usage",
    "grok": "https://x.ai/cli",
    "agy": "https://antigravity.google/docs/cli",
    "cursor": "https://cursor.com/docs/cli/installation",
    "codebuddy": "https://www.codebuddy.cn/docs/cli/headless",
    "claude": "https://code.claude.com/docs/en/setup",
    "codex": "https://developers.openai.com/codex/cli/",
}


def cli_sources(found: dict) -> list[dict]:
    return [{"id": name, "name": engines.engine_name(name), "installed": bool(found.get(name, {}).get("found")),
             "install_url": _INSTALL_GUIDES.get(name, "")} for name in engines.CLI_ENGINES]


def local_servers(found: dict) -> list[dict]:
    """设置页的“本机模型”：没在运行的也列出来，附安装说明。"""
    from .presets import PRESETS
    guides = {p["id"]: p["key_url"] for p in PRESETS}
    return [{**row, "install_url": guides.get(row["id"], "")} for row in found.get("local", [])]


def detect(cfg: dict, fresh: bool = False) -> dict:
    """查一次要 1–2 秒（要跑 claude --version）。有缓存就直接给，过期了在后台刷新，页面不用等。"""
    with _lock:
        cached = _cache.get("data")
        if cached and not fresh:
            if time.time() - _cache["at"] > 300 and not _cache.get("busy"):
                _cache["busy"] = True
                threading.Thread(target=_refresh, args=(cfg,), daemon=True).start()
            return cached
    return _refresh(cfg)


def warm(cfg: dict) -> None:
    """服务启动时先在后台查一遍，第一次打开设置就不用等。"""
    threading.Thread(target=_refresh, args=(cfg,), daemon=True).start()


def _refresh(cfg: dict) -> dict:
    out: dict = {}

    def cli(name):
        exe = engines.cli_path(name, cfg[name])
        out[name] = {"found": bool(exe), "version": engines._version(exe) if exe else ""}

    threads = [threading.Thread(target=cli, args=(e,)) for e in engines.CLI_ENGINES]
    threads.append(threading.Thread(target=lambda: out.__setitem__("local", local_llm.scan())))
    for t in threads:
        t.start()
    for t in threads:
        t.join(40)
    with _lock:
        _cache.update(at=time.time(), data=out, busy=False)
    if out.get("claude", {}).get("found"):
        from ..app.cli_models import probe_claude
        threading.Thread(target=probe_claude, args=(cfg["claude"], out["claude"]["version"]), daemon=True).start()
    return out


def metered(cfg: dict) -> bool:
    """쓴 만큼 요금이 나오는 연결인가. 구독으로 쓰는 CLI 와 이 PC 의 모델은 아니다."""
    o = cfg.get("openai") or {}
    return cfg.get("engine") == "openai" and needs_key({"preset": o.get("preset"), "base_url": o.get("base_url", "")})


def needs_key(o: dict) -> bool:
    from .presets import PRESETS
    p = next((x for x in PRESETS if x["id"] == o.get("preset")), None)
    if p:
        return p["key"]
    return not _private(o.get("base_url") or "")


def _private(base_url: str) -> bool:
    """本机或局域网里的地址：多半是自己开的服务，不要求 Key。"""
    import ipaddress
    from urllib.parse import urlsplit
    host = urlsplit(base_url).hostname or ""
    try:
        return ipaddress.ip_address(host).is_private
    except ValueError:
        return host == "localhost" or host.endswith((".local", ".lan", ".home", ".internal"))


def ready(cfg: dict, found: dict) -> bool:
    """当前选的引擎看起来能用吗（首次引导据此提示）。"""
    e = cfg.get("engine")
    if e in engines.CLI_ENGINES:
        return bool(found.get(e, {}).get("found"))
    if e == "openai":
        from ..app.api_keys import expand
        o = cfg["openai"]
        return bool(o.get("base_url") and o.get("model") and (expand(o.get("api_key") or "") or not needs_key(o)))
    return True
