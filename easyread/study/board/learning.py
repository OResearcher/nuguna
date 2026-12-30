"""스스로 배우기(`program` 의 `learn`): 도구에 붙는 활용법의 한도와, 배워도 되는 코드인지 가리는 규칙.

직접 저장(`save`)과는 다른 길이다. 켜고 끄는 것은 사용자 설정이고 Electron 이 매번 다시 막는다.
여기서는 활용법 글의 모양과, 이 작업에서 서로 다른 입력으로 검증한 코드인지만 본다.
"""
from __future__ import annotations

import json
import re
import unicodedata

SKILL_FIELDS = ("purpose", "method", "caution")
MAX_SKILL = 160   # 칸마다 자바스크립트가 세는 길이(UTF-16)
MIN_INPUTS = 2    # 검증에 있어야 하는 서로 다른 입력 수

# String.prototype.trim 이 지우는 글자. 파이썬의 strip 은 제어 문자까지 지우고 U+FEFF 는 남긴다.
_JS_SPACE = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_NOT_PLAIN = {"Cc", "Cs", "Zl", "Zp"}  # 제어 문자, 짝 없는 서로게이트, 줄·문단 나눔


def skill(value) -> dict:
    """모델이 적은 활용법 → 저장할 세 칸. 틀리면 ValueError."""
    if not isinstance(value, dict) or set(value) != set(SKILL_FIELDS):
        raise ValueError("skill must be an object with exactly " + ", ".join(SKILL_FIELDS))
    return {field: _line(value[field], f"skill.{field}") for field in SKILL_FIELDS}


def _line(value, where: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{where} must be text")
    text = value.strip(_JS_SPACE)
    if not text:
        raise ValueError(f"{where} is empty")
    if any(unicodedata.category(c) in _NOT_PLAIN or "\u202a" <= c <= "\u202e" or "\u2066" <= c <= "\u2069" for c in value):
        raise ValueError(f"{where} must be one line of plain text")
    if not any(c.isalnum() for c in text):
        raise ValueError(f"{where} needs a letter or number")
    if len(text.encode("utf-16-le")) // 2 > MAX_SKILL:
        raise ValueError(f"{where} is too long; at most {MAX_SKILL} characters")
    return text


def general(source: str, cases: list) -> bool:
    """입력을 읽는 코드이고, 통과한 검증에 서로 다른 입력이 넉넉했나."""
    return re.search(r"\binputData\b", source, re.ASCII) is not None and len({_key(case["input"]) for case in cases}) >= MIN_INPUTS


def _key(value) -> str:
    return json.dumps(_js(value), ensure_ascii=False, sort_keys=True)


def _js(value):
    """자바스크립트에는 1 과 1.0 이 같은 수다."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, list):
        return [_js(child) for child in value]
    if isinstance(value, dict):
        return {key: _js(child) for key, child in value.items()}
    return value
