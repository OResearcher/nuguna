"""이 PC 에서 도는 모델 서버 찾기: Ollama, LM Studio, llama.cpp, vLLM.

정해진 자리만 살펴본다. 다른 PC 를 뒤지지 않으며, 다른 주소는 사용자가 직접 추가한다.
8080 과 8000 은 다른 프로그램도 흔히 쓰므로 답의 모양까지 확인한다.
자리 목록은 lidge-jun/opencodex(MIT)의 공급자 표를 참고했다.
"""
from __future__ import annotations

import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor

SERVERS = {  # presets.py 의 id → 이름, 자리
    "ollama": ("Ollama", "http://127.0.0.1:11434"),
    "lmstudio": ("LM Studio", "http://127.0.0.1:1234"),
    "llamacpp": ("llama.cpp", "http://127.0.0.1:8080"),
    "vllm": ("vLLM", "http://127.0.0.1:8000"),
}
SHOW_LIMIT = 60  # 능력을 하나씩 물어보는 최대 모델 수


def _get(url: str, body: dict | None = None, timeout: float = 1.5):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    # 이 PC 안의 주소라 프록시를 거치지 않는다
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=timeout) as r:
        return json.loads(r.read())


def root(base_url: str) -> str:
    return (base_url or "").strip().rstrip("/").removesuffix("/v1").rstrip("/")


def _ollama(base: str) -> list[dict]:
    names = [m["name"] for m in _get(base + "/api/tags").get("models", []) if m.get("name")]

    def show(name: str) -> dict:
        try:
            info = _get(base + "/api/show", {"model": name}, 5)
        except (OSError, ValueError):
            return {"id": name}
        can = info.get("capabilities")
        if can is None:  # 옛 버전은 능력을 알려 주지 않는다
            return {"id": name}
        if "completion" not in can:
            return {}
        values = (info.get("thinking") or {}).get("values") or []
        levels = [v for v in values if isinstance(v, str)]
        size = next((v for k, v in (info.get("model_info") or {}).items() if k.endswith(".context_length")), 0)
        return {"id": name, "vision": "vision" in can, "tools": "tools" in can, "context": size,
                "levels": (["none"] if False in values else []) + levels}
    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(show, names[:SHOW_LIMIT]))
    return [r for r in rows if r] + [{"id": n} for n in names[SHOW_LIMIT:]]


def _lmstudio(base: str) -> list[dict]:
    rows = []
    for m in _get(base + "/api/v1/models")["models"]:
        if m.get("type") != "llm":
            continue
        can = m.get("capabilities") or {}
        allowed = (can.get("reasoning") or {}).get("allowed_options") or []
        rows.append({"id": m["key"], "name": m.get("display_name") or m["key"], "vision": bool(can.get("vision")),
                     "tools": bool(can.get("trained_for_tool_use")), "context": m.get("max_context_length") or 0,
                     "levels": ["none" if x == "off" else x for x in allowed if x != "on"]})
    return rows


def _llamacpp(base: str) -> list[dict]:
    props = _get(base + "/props")
    if "default_generation_settings" not in props:
        raise ValueError("not llama.cpp")
    size = (props["default_generation_settings"] or {}).get("n_ctx") or 0
    vision = bool((props.get("modalities") or {}).get("vision"))
    return [{"id": m["id"], "name": m["id"].replace("\\", "/").rsplit("/", 1)[-1], "vision": vision, "context": size}
            for m in _get(base + "/v1/models").get("data", [])]


def _vllm(base: str) -> list[dict]:
    rows = [m for m in _get(base + "/v1/models").get("data", []) if m.get("owned_by") == "vllm"]
    if not rows:
        raise ValueError("not vLLM")
    return [{"id": m["id"], "context": m.get("max_model_len") or 0} for m in rows]


_READ = {"ollama": _ollama, "lmstudio": _lmstudio, "llamacpp": _llamacpp, "vllm": _vllm}


def models(server: str, base_url: str = "") -> list[dict]:
    return _READ[server](root(base_url) or SERVERS[server][1])


def _alive(server: str) -> dict:
    name, base = SERVERS[server]
    try:
        rows = models(server)
        return {"id": server, "name": name, "running": True, "base_url": base + "/v1", "count": len(rows)}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {"id": server, "name": name, "running": False, "base_url": base + "/v1", "count": 0}


def scan() -> list[dict]:
    with ThreadPoolExecutor(len(SERVERS)) as pool:
        return list(pool.map(_alive, SERVERS))


def loaded_context(base_url: str, model: str) -> int:
    """Ollama 가 지금 이 모델을 몇 토큰 길이로 올려 두었나. 모르면 0. 짧으면 긴 글의 앞부분이 말없이 잘린다."""
    try:
        rows = _get(root(base_url) + "/api/ps").get("models", [])
    except (OSError, ValueError):
        return 0
    return next((int(m.get("context_length") or 0) for m in rows if m.get("name") == model or m.get("model") == model), 0)
