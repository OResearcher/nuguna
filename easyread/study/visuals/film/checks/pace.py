"""한 장에 변화를 몰아넣지 않았나. 자막 하나가 오래 머물면 그사이 바뀌는 것을 아무도 말해 주지 않는다."""
from __future__ import annotations

from ..model import Issue
from . import Subject, add

LONG = 15  # 장 하나, 자막 하나가 머물러도 되는 초


@add("pace", at="script")
def pace(s: Subject):
    for i, c in enumerate(s.script.chapters() if s.script else ()):
        if c.sec > LONG:
            yield Issue("pace", f"{i + 1}장이 {c.sec:.0f}초입니다. 그림의 변화가 둘 이상이니 변화 하나, 자막 한 문장씩 장을 나누세요({LONG}초 이하)",
                        node=c.node, beat=i + 1, dur=c.sec - LONG)


@add("pace_seen", at="seen")
def pace_seen(s: Subject):
    end = max((x.at + x.dur for x in s.seen.snaps), default=0.0)
    for cue, until in zip(s.cues, [c["at"] for c in s.cues[1:]] + [end]):
        stay = until - cue["at"]
        if stay > LONG:
            yield Issue("pace", f"자막 ‘{cue['text'][:30]}’ 하나가 {stay:.0f}초 머뭅니다. 그사이 그림이 바뀌는 자리마다 self.say 로 지금 보이는 것을 말하세요",
                        at=round(cue["at"], 1), dur=round(stay - LONG, 1))
