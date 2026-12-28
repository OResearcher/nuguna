"""데스크톱 앱이 실행하는 문제집 코드 도구(`program`)의 요청 모양과 한도.

파이썬은 코드를 직접 실행하지 않는다. 여기서는 요청만 검사해
`room.run` 으로 넘길 일(`kind: "program"`)을 만들고, Electron 이 돌려준
`{ok: bool, text: str}` 를 모델이 읽을 글인지 확인한다. 실행 권한과 정책은
매 호출마다 Electron 쪽에서 다시 막는다.
"""
from __future__ import annotations

import json
import os

from .results import KINDS

ENV = "NUGUNA_STUDY_PROGRAMS"
LIMIT = 70  # room.run 이 데스크톱 앱의 답을 기다리는 시간(초)

ACTIONS = ("list", "run", "save")
LANGUAGES = ("python", "javascript")

MAX_SOURCE = 20_000       # 글자 수
MAX_NAME = 80             # 저장할 도구 이름
MAX_TOOL_ID = 80          # 저장된 도구 id
MAX_INPUT = 32_000        # inputData 로 넘길 JSON 의 UTF-8 바이트
MAX_OUTPUT = 20_000       # 모델에게 돌려줄 글자 수
MAX_QUERY = 80            # 목록 검색어
MAX_LIMIT = 25            # 목록 한 쪽 최대 개수
DEFAULT_LIMIT = 20        # 목록 기본 쪽 크기

_ALLOWED = {
    "list": {"action", "query", "offset", "limit"},
    "run": {"action", "language", "source", "toolId", "input", "output"},
    "save": {"action", "language", "source", "name"},
}


class Error(ValueError):
    """모델이 읽고 고칠 수 있는 요청 오류."""


def enabled(env: dict | None = None) -> bool:
    """환경 변수가 정확히 "1" 일 때만 코드 도구를 연다."""
    if isinstance(env, dict) and ENV in env:
        return env.get(ENV) == "1"
    return os.environ.get(ENV) == "1"


def _language(value) -> str:
    if not isinstance(value, str) or value not in LANGUAGES:
        raise Error("language must be \"python\" or \"javascript\"")
    return value


def _source(value) -> str:
    if not isinstance(value, str):
        raise Error("source must be text")
    if not value.strip():
        raise Error("source is empty")
    if len(value) > MAX_SOURCE:
        raise Error(f"source is too long; at most {MAX_SOURCE} characters")
    return value


def _name(value) -> str:
    if not isinstance(value, str):
        raise Error("name must be text")
    name = value.strip()
    if not name:
        raise Error("name is empty")
    if len(name) > MAX_NAME:
        raise Error(f"name is too long; at most {MAX_NAME} characters")
    if any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise Error("name must be one line of plain text")
    return name


def _tool_id(value) -> str:
    if not isinstance(value, str):
        raise Error("toolId must be text")
    tool_id = value.strip()
    if not tool_id:
        raise Error("toolId is empty")
    if len(tool_id) > MAX_TOOL_ID:
        raise Error(f"toolId is too long; at most {MAX_TOOL_ID} characters")
    if any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in tool_id):
        raise Error("toolId must not contain spaces or control characters")
    return tool_id


def _query(value) -> str:
    if not isinstance(value, str):
        raise Error("query must be text")
    query = value.strip()
    if len(query) > MAX_QUERY:
        raise Error(f"query is too long; at most {MAX_QUERY} characters")
    return query


def _offset(value) -> int:
    if type(value) is not int or not 0 <= value <= 2**53 - 1:
        raise Error("offset must be an integer of at least 0 within the safe range")
    return value


def _limit(value) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_LIMIT:
        raise Error(f"limit must be an integer from 1 to {MAX_LIMIT}")
    return value


def _input(value):
    try:
        raw = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        if len(raw.encode("utf-8")) > MAX_INPUT:
            raise Error(f"input is too long; at most {MAX_INPUT} bytes of JSON")
        return json.loads(raw)
    except Error:
        raise
    except (TypeError, ValueError, OverflowError, UnicodeError) as e:
        raise Error(f"input must be JSON data: {e}") from None


def work(args: dict, paper: str, session: str) -> dict:
    """도구 인자 → Electron 이 실행할 일. 해당하지 않는 칸은 넣지 않는다."""
    if not isinstance(args, dict):
        raise Error("arguments must be a JSON object")
    action = args.get("action")
    if not isinstance(action, str) or action not in ACTIONS:
        raise Error("action must be \"list\", \"run\", or \"save\"")
    extra = sorted(set(args) - _ALLOWED[action])
    if extra:
        raise Error(f"unexpected field for {action}: {', '.join(extra)}")
    out = {"kind": "program", "paper": str(paper), "session": str(session), "action": action}
    if action == "list":
        if "query" in args:
            out["query"] = _query(args["query"])
        if "offset" in args:
            out["offset"] = _offset(args["offset"])
        if "limit" in args:
            out["limit"] = _limit(args["limit"])
        return out
    if action == "run":
        if "output" in args:
            if args["output"] not in KINDS:
                raise Error("output must be table or series")
            out["output"] = args["output"]
        has_source, has_tool = args.get("source") is not None, args.get("toolId") is not None
        if has_source and has_tool:
            raise Error("run takes either source and language, or toolId; not both")
        if not has_source and not has_tool:
            raise Error("run needs source and language, or toolId")
        if has_tool:
            if args.get("language") is not None or args.get("source") is not None:
                raise Error("run with toolId cannot also give language or source")
            out["toolId"] = _tool_id(args.get("toolId"))
        else:
            out["language"] = _language(args.get("language"))
            out["source"] = _source(args.get("source"))
        if "input" in args and args["input"] is not None:
            out["input"] = _input(args["input"])
        return out
    return {**out, "language": _language(args.get("language")), "source": _source(args.get("source")), "name": _name(args.get("name"))}


def result(res, *, structured=False) -> str:
    """Electron 의 답 → 모델에게 줄 글. 실패는 오류로 올린다."""
    if not isinstance(res, dict) or not isinstance(res.get("ok"), bool) or not isinstance(res.get("text"), str):
        raise Error("the preview returned a bad program result")
    text = res["text"]
    # Structured stdout goes directly to the bounded decoder, never into model context.
    if (not structured or not res["ok"]) and len(text) > MAX_OUTPUT:
        text = text[:MAX_OUTPUT] + "\n… (output shortened)"
    if not res["ok"]:
        raise Error(text.strip() or "the program failed")
    return text
