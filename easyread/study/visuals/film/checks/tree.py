"""상한, 순환, 끊긴 가지(film/tree.py 의 problems)."""
from __future__ import annotations

from ..tree import problems
from . import Subject, add


@add("tree", at="script")
def tree(s: Subject):
    return problems(s.script)
