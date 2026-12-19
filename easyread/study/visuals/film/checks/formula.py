"""식이 식으로 나오나: 깨진 LaTeX, 모르는 명령, 풀려 나온 명령 글자."""
from __future__ import annotations

from . import Subject, add


@add("formula", at="script")
def formula(s: Subject):
    return ()
