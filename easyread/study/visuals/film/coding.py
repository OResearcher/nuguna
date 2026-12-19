"""장면 코드를 쓰는 AI 에게 가는 글과 답 읽기. ctx 는 film/__init__.py."""
from __future__ import annotations

from pathlib import Path

from .model import Issue, Script


def write(script: Script, ctx: dict) -> str:
    """대본대로 쓴 장면 코드. 쓸 수 없는 답이 두 번이면 RuntimeError."""
    raise NotImplementedError


def mend(code: str, error: str, ctx: dict) -> str | None:
    """실행 오류를 보고 고친 코드. 못 쓰는 답이면 None."""
    return None


def review(code: str, script: Script, issues: list[Issue], sheet: Path | None, ctx: dict) -> str | None:
    """장의 경계 화면(sheet)과 찾은 문제를 보고 고친 코드. 고칠 것이 없으면 None."""
    return None
