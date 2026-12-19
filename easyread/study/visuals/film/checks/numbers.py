"""facts 와 same 의 계산, 자막 숫자의 출처, 문제의 정답."""
from __future__ import annotations

from . import Subject, add


@add("numbers", at="script")
def numbers(s: Subject):
    return ()
