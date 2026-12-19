"""돌리기 전에 글로 볼 수 있는 코드의 문제."""
from __future__ import annotations

from . import Subject, add


@add("code", at="code")
def code(s: Subject):
    return ()
