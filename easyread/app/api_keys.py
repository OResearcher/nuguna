"""Resolve API credentials without sharing custom-endpoint secrets across hosts."""
import os
import re

_ENV = re.compile(r"\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?")


def is_env(value: str) -> bool:
    """`$DEEPSEEK_API_KEY` 처럼 적으면 키가 아니라 환경 변수 이름이다."""
    return bool(_ENV.fullmatch((value or "").strip()))


def expand(value: str) -> str:
    """보내기 바로 전에 환경 변수를 읽는다. 저장되는 것은 이름뿐이다."""
    found = _ENV.fullmatch((value or "").strip())
    return os.environ.get(found[1], "") if found else value


def key_id(preset: str = "", base_url: str = "", connection: str = "") -> str:
    """connection：직접 추가한 연결의 번호. 같은 주소에 키가 여럿일 수 있다. 번호가 없는 옛 연결은 주소로 찾는다."""
    if connection and not preset:
        return "conn:" + connection
    return preset or "url:" + (base_url or "").strip().rstrip("/")


def saved_keys(openai: dict) -> dict:
    keys = dict(openai.get("keys") or {})
    current = key_id(openai.get("preset") or "", openai.get("base_url") or "", openai.get("connection") or "")
    # The old unnamed key belongs only to the currently configured custom URL.
    legacy = keys.pop("", "")
    if not openai.get("preset") and legacy:
        keys.setdefault(current, legacy)
    if openai.get("api_key"):
        keys.setdefault(current, openai["api_key"])
    return keys


def resolve(openai: dict, preset: str = "", base_url: str = "", connection: str = "") -> str:
    return saved_keys(openai).get(key_id(preset, base_url, connection), "")
