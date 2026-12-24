"""고를 수 있는 모델 목록 한곳: 이름, 사진을 보는지, 도구를 쓰는지, 추론 레벨.

어디서 온 모델이든 같은 모양으로 낸다. 화면은 이것만 보고 그린다.
능력은 서비스가 준 목록 → 앱에 든 자료(model_data.json) → 모름(None) 순서로 알아낸다. 같은 모델을 두고 자료가 서로 다르면
짐작하지 않고 모름으로 둔다(lidge-jun/opencodex 의 방식). 모르는 것은 check() 가 작은 사진을 보내 확인한다.
"""
from __future__ import annotations

import hashlib
import json
import random
import re
import tempfile
import threading
import time
from functools import lru_cache
from pathlib import Path

from ..app.i18n import tr
from ..app.log import log
from . import acp, agent_cli, local_llm, openai_api, wires
from .presets import PRESETS

FRESH = 24 * 3600
_FILE_LOCK = threading.RLock()
_BUSY: set[str] = set()
_NOT_CHAT = re.compile(r"embed|rerank|whisper|(^|[-/_])(tts|asr|ocr|image|dall-e|sora|veo|imagen|moderation|realtime|transcribe|speech|audio)([-/_.:]|$)", re.I)
# presets.py 의 id → model_data.json 의 이름
_DATA = {"zhipu": "zhipuai", "dashscope": "alibaba-cn", "moonshot": "moonshotai-cn", "siliconflow": "siliconflow-cn", "gemini": "google"}
_LEVELS = ("none", "off", "minimal", "low", "medium", "high", "xhigh", "max", "ultra")


# ---------- 앱에 든 자료 ----------
@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads((Path(__file__).parent / "model_data.json").read_text(encoding="utf-8"))


def _bare(model: str) -> str:
    """`deepseek/DeepSeek-V4.1-Flash:free` → `deepseek-v4-1-flash`"""
    name = model.strip().rsplit("/", 1)[-1].lower()
    return re.sub(r"[:@].*$|\[[^\]]*\]$", "", name).replace(".", "-")


@lru_cache(maxsize=1)
def _by_name() -> dict:
    data, found = _data(), {}
    for vendor in data["_about"]["vendors"]:
        for model, row in data[vendor].items():
            found.setdefault(_bare(model), []).append(row)
    return found


def known(provider: str, model: str) -> dict:
    """{vision, tools, levels, context}. 모르는 항목은 빠진다."""
    row = _data().get(_DATA.get(provider, provider), {}).get(model)
    if row:
        out = {"name": row["name"], "vision": bool(row.get("vision")), "tools": bool(row.get("tools")), "levels": row.get("levels") or [],
               "context": row.get("context") or 0}
        if provider == "deepseek" and row.get("toggle"):
            out["levels"] = ["none", *out["levels"]]
        return out
    rows, out = _by_name().get(_bare(model), []), {}
    for key, of in (("vision", lambda r: bool(r.get("vision"))), ("tools", lambda r: bool(r.get("tools"))), ("context", lambda r: r.get("context") or 0)):
        values = {of(r) for r in rows}
        if len(values) == 1:
            out[key] = values.pop()
    return out  # 추론 레벨은 파는 곳마다 달라서 짐작하지 않는다


# ---------- 서비스가 준 목록 읽기 ----------
def _listed(m: dict) -> dict:
    """목록 한 줄에 적힌 능력. 서비스마다 적는 자리가 다르다."""
    out: dict = {}
    can = m.get("capabilities") if isinstance(m.get("capabilities"), dict) else {}
    inputs = (m.get("modalities") or {}).get("input") if isinstance(m.get("modalities"), dict) else None
    inputs = inputs or (m.get("architecture") or {}).get("input_modalities")
    if isinstance(inputs, list):                                   # OpenCode, OpenRouter
        out["vision"] = any(str(x).startswith("image") for x in inputs)  # image 또는 image/png
    elif isinstance(can.get("image_input"), dict):                 # Anthropic
        out["vision"] = bool(can["image_input"].get("supported"))
    if isinstance(can.get("tools"), dict) and "supported" in can["tools"]:
        out["tools"] = bool(can["tools"]["supported"])
    elif isinstance(m.get("supported_parameters"), list):
        out["tools"] = "tools" in m["supported_parameters"]
    effort = (can.get("reasoning") or {}).get("effort") if isinstance(can.get("reasoning"), dict) else None
    if effort is None:
        effort = (m.get("reasoning") or {}).get("supported_efforts") if isinstance(m.get("reasoning"), dict) else None
    if effort is None and isinstance(can.get("effort"), dict):
        effort = [k for k, v in can["effort"].items() if isinstance(v, dict) and v.get("supported")]
    if isinstance(effort, dict):
        effort = effort.get("supported") or effort.get("values") or []
    if isinstance(effort, list):
        out["levels"] = sorted({str(x) for x in effort if x in _LEVELS}, key=_LEVELS.index)
    size = m.get("context_length") or m.get("context_window") or m.get("inputTokenLimit") or m.get("max_input_tokens")
    if not isinstance(size, int):
        size = (m.get("limit") or {}).get("context") if isinstance(m.get("limit"), dict) else None
    if isinstance(size, int):
        out["context"] = size
    name = m.get("display_name") or m.get("displayName") or m.get("name")
    if isinstance(name, str) and not name.startswith("models/"):
        out["name"] = name
    return out


def _talks(m: dict) -> bool:
    if m.get("type") not in (None, "chat", "llm", "model", "language"):
        return False
    methods = m.get("supportedGenerationMethods")
    if isinstance(methods, list):
        return "generateContent" in methods
    outputs = (m.get("architecture") or {}).get("output_modalities")
    if isinstance(outputs, list) and "text" not in outputs:
        return False
    return not _NOT_CHAT.search(m["id"])


_OPENCODE_WIRES = (("chat-completions", "chat"), ("responses", "responses"), ("messages", "anthropic"), ("generate-content", "google"))


def _route(m: dict) -> dict | None:
    """OpenCode 는 모델마다 말하는 형식과 주소가 다르다. 앱이 아는 형식이 없으면 None."""
    offers = m.get("api")
    if not isinstance(offers, dict):
        return {}
    order = sorted(_OPENCODE_WIRES, key=lambda w: w[0] != m.get("recommended_api"))
    for name, kind in order:
        if (offers.get(name) or {}).get("base_url"):
            return {"api": kind, "base_url": offers[name]["base_url"]}
    return None


def _api(o: dict) -> dict:
    preset = o.get("preset") or ""
    p = next((x for x in PRESETS if x["id"] == preset), None)
    if preset in local_llm.SERVERS:
        rows = [{"tags": [], **m} for m in local_llm.models(preset, o.get("base_url") or "")]
    else:
        rows = []
        listing = {**o, "base_url": (p or {}).get("list_url") or o.get("base_url")}
        for m in openai_api.rows(listing):
            route = _route(m)
            if route is None or not _talks(m):
                continue
            said, know = _listed(m), known(preset, m["id"])
            if preset == "opencode-go" and "name" not in said:
                said["name"] = m["id"]
            rows.append({"id": m["id"], **know, **said, **route})
    tips = {m["id"]: m for m in (p or {}).get("models") or []}
    for r in rows:
        tip = tips.get(r["id"])
        if tip:
            r.update(name=tip["name"], tag=tip["tag"])
            r.setdefault("vision", tip["vision"] or None)
        r["group"] = r["id"].split("/", 1)[0] if "/" in r["id"] and not preset.startswith("opencode") else ""
    order = list(tips)
    rows.sort(key=lambda r: (order.index(r["id"]) if r["id"] in tips else len(order), r["group"].lower(), (r.get("name") or r["id"]).lower()))
    default = (p or {}).get("model") or ""
    return {"models": rows, "default": default if any(r["id"] == default for r in rows) else ""}


def _agent(engine: str, c: dict) -> dict:
    out = acp.catalog(engine, c)
    for r in out["models"]:
        group, _, name = r["name"].partition(" / ")
        if name and not r["group"]:
            r.update(group=group, name=name)
        try:
            pair = json.loads(r["id"])
        except ValueError:
            pair = r["id"].split("/", 1)
        provider, model = (pair[0], pair[-1]) if isinstance(pair, list) and len(pair) > 1 else ("", r["id"])
        r.update({k: v for k, v in known(provider.split("-official")[0], model).items() if k in ("vision", "tools", "context")})
    return out


def _builtin(engine: str) -> dict:
    from ..app import cli_models
    if engine == "claude":
        rows = cli_models.claude()["models"]
        return {"models": [{"id": m["id"], "name": m["name"], "tag": m.get("desc", ""), "group": "", "vision": True, "tools": True,
                            "levels": [] if m["id"] == "haiku" else ["low", "medium", "high", "xhigh", "max"]} for m in rows], "default": ""}
    if engine == "codex":
        return {"models": [{"id": m["id"], "name": m["name"], "group": m["id"].rsplit("/", 1)[0] if "/" in m["id"] else "", "vision": True, "tools": True,
                            "levels": m.get("reasoning_levels") or []} for m in cli_models.codex()["models"]], "default": ""}
    # 목록을 주지 않는 도구: 모델 이름을 직접 적는다
    return {"models": [], "default": "", "manual": True, "levels": agent_cli.SPECS.get(engine, {}).get("efforts") or []}


# ---------- 저장해 두고 바로 보여 주기 ----------
def _path() -> Path:
    from ..app.config import HOME
    return HOME / "model-lists.json"


def _stored() -> dict:
    from ..library.store import read_json
    got = read_json(_path(), {})
    return got if isinstance(got, dict) else {}


def _store(key: str, value: dict) -> None:
    from ..library.store import write_json_atomic
    with _FILE_LOCK:
        write_json_atomic(_path(), {**_stored(), key: value})


def _key(source: dict) -> str:
    if source.get("engine") != "openai":
        return source.get("engine") or ""
    where = "|".join((source.get("preset") or "", source.get("connection") or "", source.get("api") or "", (source.get("base_url") or "").rstrip("/")))
    return "api:" + (source.get("preset") or "") + ":" + hashlib.sha1(where.encode()).hexdigest()[:12]


def _load(source: dict, cfg: dict) -> dict:
    return _api(source) if source.get("engine") == "openai" else _agent(source["engine"], cfg.get(source["engine"]) or {})


def _refresh(source: dict, cfg: dict) -> dict:
    from .engines import EngineError
    key = _key(source)
    try:
        got = _load(source, cfg)
        had = {m["id"] for m in (_stored().get(key) or {}).get("models", [])}
        if source.get("engine") in acp.ENGINES and had - {m["id"] for m in got["models"]}:  # 드물게 덜 준다. 정말 빠졌는지 한 번 더 본다
            again = _load(source, cfg)
            got = max(got, again, key=lambda x: len(x["models"]))
        got = {**got, "at": time.time()}
        if not got["models"]:
            raise EngineError(tr("接口没有返回可用的模型，请手动填写。"))
        _store(key, got)
        return got
    except Exception as e:  # noqa: BLE001  못 불러오면 지난 목록을 그대로 두고 까닭을 알린다
        if not isinstance(e, EngineError):
            log.warning("모델 목록을 못 불러옴: %s", key, exc_info=True)
        old = _stored().get(key) or {"models": [], "default": ""}
        return {**old, "error": str(e) if isinstance(e, EngineError) else tr("没能读取模型列表：{err}", err=e)}


def _background(source: dict, cfg: dict) -> None:
    key = _key(source)
    with _FILE_LOCK:
        if key in _BUSY:
            return
        _BUSY.add(key)

    def go():
        try:
            _refresh(source, cfg)
        finally:
            _BUSY.discard(key)
    threading.Thread(target=go, daemon=True).start()


def listing(source: dict, cfg: dict, fresh: bool = False) -> dict:
    """source：{"engine": "opencode"} 또는 {"engine": "openai", preset, base_url, api, api_key, connection}."""
    engine = source.get("engine")
    if engine != "openai" and engine not in acp.ENGINES:
        return _seen(source, _builtin(engine))
    old = _stored().get(_key(source))
    if fresh or not old:
        return _seen(source, _refresh(source, cfg))
    ensure(source, cfg)
    return _seen(source, old)


def source_of(card: dict) -> dict:
    """모델 카드 → 목록의 출처. OpenCode 처럼 모델마다 주소가 다른 서비스도 목록은 하나다."""
    if card.get("engine") != "openai":
        return {"engine": card.get("engine")}
    p = next((x for x in PRESETS if x["id"] == card.get("preset")), None)
    own = p and not p.get("list_url")
    return {"engine": "openai", "preset": card.get("preset") or "", "connection": card.get("connection") or "",
            "base_url": (p["base_url"] if p and not own else card.get("base_url") or (p or {}).get("base_url") or ""),
            "api": (p.get("api") or "chat") if p and not own else card.get("api") or (p or {}).get("api") or "chat"}


def ensure(source: dict, cfg: dict) -> None:
    """한 번도 불러온 적이 없거나 오래됐으면 뒤에서 불러온다."""
    old = _stored().get(_key(source))
    if not old or time.time() - old.get("at", 0) > FRESH:
        _background(source, cfg)


def _seen(source: dict, got: dict) -> dict:
    """확인해 본 결과가 있으면 그것이 우선이다."""
    seen = _stored().get("seen") or {}
    where = _key(source)
    rows = [{**m, "vision": seen.get(f"{where}|{m['id']}", m.get("vision"))} for m in got["models"]]
    return {**got, "models": rows}


def default_name(engine: str) -> str:
    """에이전트가 모델을 고르지 않았을 때 쓰는 모델 이름. 네트워크를 쓰지 않는다."""
    got = _stored().get(_key({"engine": engine})) or {}
    return next((m.get("name") or m["id"] for m in got.get("models", []) if m["id"] == got.get("default")), "")


def find(source: dict, model: str) -> dict:
    """저장된 목록에서만 찾는다. 네트워크를 쓰지 않는다."""
    engine = source.get("engine")
    got = _stored().get(_key(source)) if engine == "openai" or engine in acp.ENGINES else _builtin(engine)
    if not model and got and engine in acp.ENGINES:  # 비워 두면 에이전트가 정한 기본 모델이다
        model = got.get("default") or ""
    row = next((m for m in _seen(source, got)["models"] if m["id"] == model), None) if got else None
    if row is None and engine == "openai":
        row = {"id": model, **known(source.get("preset") or "", model)}
        row["vision"] = (_stored().get("seen") or {}).get(f"{_key(source)}|{model}", row.get("vision"))
    return row or {}


def context(cfg: dict) -> int:
    """지금 고른 모델이 한 번에 읽을 수 있는 길이（token）. 모르면 0."""
    engine = cfg.get("engine")
    card = {**(cfg.get(engine) or {}), "engine": engine}
    return int(find(source_of(card), card.get("model") or "").get("context") or 0)


def no_lesson(card: dict, cfg: dict | None = None) -> str:
    """이 모델로 해설을 만들거나 고칠 수 없는 까닭. 할 수 있으면 "". 엔진 이름이 아니라 도구와 사진 능력으로 정한다.
    에이전트의 목록을 아직 못 읽었으면: cfg 를 주면 지금 읽어서 정하고（만들기 바로 전）, 안 주면 막지 않는다（화면）."""
    engine = card.get("engine")
    if engine in ("claude", "codex"):
        return ""
    if engine != "openai" and engine not in acp.ENGINES:
        return tr("这个工具还不能用来做讲解")
    source = source_of(card)
    if engine != "openai" and not _stored().get(_key(source)):
        if cfg is None:
            return ""
        listing(source, cfg)
    row = find(source, card.get("model") or "")
    if row.get("tools") is False:
        return tr("这个模型不会使用工具，做不了讲解")
    if row.get("vision") is False:  # 그린 모습을 눈으로 보며 고치는 일이라 사진을 못 보면 할 수 없다
        return tr("这个模型看不了图片，做不了讲解")
    if row.get("vision") is None:
        return tr("还不知道这个模型能不能看图片。在设置的模型卡片里点“确认能用”就能知道")
    return ""


# ---------- 연결 확인 ----------
def check(cfg: dict, source: dict, model: str) -> dict:
    """짧은 질문 하나를 실제로 보낸다. 숫자가 적힌 작은 사진을 같이 보내서 사진을 보는지도 안다."""
    from . import engines
    from PIL import Image, ImageDraw, ImageFont
    digits = "".join(random.choices("2345679", k=4))
    asked = find(source, model).get("vision") is not False
    engine = cfg["engine"]
    began = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="nuguna-check-", ignore_cleanup_errors=True) as tmp:
        image = Path(tmp) / "number.png"
        canvas = Image.new("RGB", (260, 110), "white")
        ImageDraw.Draw(canvas).text((40, 20), digits, fill="black", font=ImageFont.load_default(64))
        canvas.save(image)
        prompt = "A number is written in the attached image. Reply with that number only. If you cannot see an image, reply NONE."
        if engines.image_mode({**cfg, "openai": {**cfg.get("openai", {}), "vision": True}}) == "claude":
            prompt += "\n" + str(image)
        if engine == "openai":
            cfg["openai"].update(vision=asked, timeout=60)
        else:
            cfg[engine]["timeout"] = 120
        try:
            try:
                answer = engines.run(cfg, prompt if asked else "Reply with OK only.", Path(tmp), [image] if asked else [])
            except engines.EngineError as e:
                if engine != "openai" or not asked or not re.search(r"image|vision|multimodal|content", str(e), re.I):
                    raise
                cfg["openai"]["vision"] = False  # 사진 때문에 거절당했을 수 있다. 글만 다시 보낸다
                answer = engines.run(cfg, "Reply with OK only.", Path(tmp), [])
        except engines.EngineError as e:
            return {"ok": False, "message": str(e)}
    sees = asked and digits in re.sub(r"\D", "", answer)
    if asked:
        with _FILE_LOCK:
            _store("seen", {**(_stored().get("seen") or {}), f"{_key(source)}|{model}": sees})
    out = {"ok": True, "vision": sees, "seconds": round(time.monotonic() - began, 1), "answer": answer.strip()[:80]}
    if source.get("preset") == "ollama":
        size = local_llm.loaded_context(source.get("base_url") or "", model)
        if 0 < size < 16000:
            out["warning"] = tr("这个模型现在一次只能读约 {n} 个 token，长论文会被截断。请在 Ollama 设置里调大 Context length。", n=size)
    return out
