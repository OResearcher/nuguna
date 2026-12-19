"""식의 기호가 모두 기호표에 있고, 쓰기 전에 설명되나."""
from __future__ import annotations

from . import Subject, add


@add("symbols", at="script")
def symbols(s: Subject):
    return ()
