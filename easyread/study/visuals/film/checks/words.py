"""어려운 낱말을 풀어 주기 전에 쓰지 않나."""
from __future__ import annotations

from . import Subject, add


@add("words", at="script")
def words(s: Subject):
    return ()
