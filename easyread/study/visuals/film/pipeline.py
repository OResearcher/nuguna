"""단계를 차례로 돌린다. 단계마다 화면에 알리고 걸린 시간을 잰다. 취소되면 단계 사이에서 멈춘다."""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Callable

from ....engines import engines


@dataclass(frozen=True)
class Stage:
    name: str                          # 화면(figures.js 의 stages)이 아는 이름
    run: Callable[[], None]


def run(stages: list[Stage], tell: Callable[[str], None] | None = None, cancel=None) -> dict[str, float]:
    """→ {단계 이름: 걸린 초}"""
    took: dict[str, float] = {}
    for stage in stages:
        if cancel is not None and cancel.is_set():
            raise engines.Cancelled()
        if tell:
            tell(stage.name)
        start = time.monotonic()
        stage.run()
        took[stage.name] = round(time.monotonic() - start, 1)
    return took
