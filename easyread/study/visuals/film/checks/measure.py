"""그림에서 잰 값이 대본의 facts 와 같나."""
from __future__ import annotations

from ..model import Issue
from . import Subject, add


def _digits(v: float) -> int:
    """적힌 자릿수. JSON 이 0.60 의 끝 0 을 버리므로 둘째 자리는 늘 본다."""
    return max(2, len(f"{v:.10f}".rstrip("0").split(".")[1]))


@add("measure", at="seen")
def measure(s: Subject):
    for fact in s.script.facts if s.script else ():
        got = [m for m in s.measures if m["id"] == fact.id]
        d = _digits(fact.value)
        allow = max(0.5 * 10 ** -d, 0.02 * abs(fact.value)) + 1e-9
        if got and not any(abs(m["value"] - fact.value) <= allow for m in got):
            m = got[-1]
            yield Issue("measure", f"{fact.say or fact.id}: 그림의 값은 {m['value']:.{d}f} 인데 대본은 {fact.value:.{d}f} 입니다",
                        node=fact.node, beat=m["beat"], at=round(m["at"], 1))
