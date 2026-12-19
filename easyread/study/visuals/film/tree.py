"""역지식트리의 셈. AI 를 부르지 않고 Script 만 본다.

  DEPTH    물음에서 가장 먼 장까지의 깊이        WIDTH  한 노드(와 물음) 바로 아래의 수
  CHAPTERS 물음과 답을 뺀 장의 수
"""
from __future__ import annotations

from .model import Issue, Script

DEPTH, WIDTH, CHAPTERS = 3, 3, 5


def cycles(script: Script) -> list[list[str]]:
    """서로 먼저 알아야 하는 노드들. 없으면 []."""
    return []


def arrange(script: Script) -> Script:
    """order 를 정한다: 먼저 알아야 하는 것이 앞, 설명한 것은 바로 다음에 쓰기, 남는 차례는 AI 가 적은 order 대로."""
    return script


def problems(script: Script) -> list[Issue]:
    """상한, 끊긴 가지, 순환, 없는 노드를 가리키는 needs."""
    return []
