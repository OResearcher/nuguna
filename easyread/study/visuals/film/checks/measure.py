"""그림에서 잰 값이 대본의 facts 와 같나."""
from __future__ import annotations

from . import Subject, add


@add("measure", at="seen")
def measure(s: Subject):
    return ()
