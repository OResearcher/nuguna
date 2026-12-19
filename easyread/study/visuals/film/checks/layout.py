"""글자의 겹침, 화면 밖, 가려짐, 빈 화면."""
from __future__ import annotations

from . import Subject, add


@add("layout", at="seen")
def layout(s: Subject):
    return ()
