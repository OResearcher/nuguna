"""대본을 쓰는 AI 에게 가는 글과 답 읽기. ctx 는 film/__init__.py."""
from __future__ import annotations

from .model import Issue, Script


def write(fig: dict, ctx: dict) -> Script:
    """brief 와 설명의 글로 대본을 쓴다. 쓸 수 없는 답이 두 번이면 RuntimeError."""
    raise NotImplementedError


def mend(script: Script, issues: list[Issue], ctx: dict) -> Script:
    """검사에 걸린 것만 고친 대본. 쓸 수 없는 답이면 받은 대본 그대로."""
    return script
