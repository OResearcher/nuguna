"""무대: 장（beat）과 자막（say）의 시각을 기록한다. 화면（study/fig-video.js）이 그 시각으로 장을 나누고 자막을 보인다.

    class Lesson(Film):                       # 입체가 필요하면 Film3D
        def construct(self):
            self.beat("이상한 점", "3.33 A 두 갈래가 만났는데 6.67 A 가 아니에요.")
            self.play(...)
            self.say("박자가 다르기 때문이에요.")   # 같은 장 안에서 자막만 바꾼다
"""
from __future__ import annotations

import manim

from . import lint

__all__ = ["Film", "Film3D"]


class _Stage:
    def setup(self):
        super().setup()
        self.beats: list[dict] = []   # {"name", "at"}
        self.cues: list[dict] = []    # {"at", "text"}
        self.warns: list[dict] = []   # {"beat", "what"}（lint.py）

    def _now(self) -> float:
        return round(float(self.renderer.time or 0), 2)

    def beat(self, name: str, say: str = "") -> None:
        """새 장을 연다."""
        self._close()
        self.beats.append({"name": str(name).strip()[:40], "at": self._now()})
        if say:
            self.say(say)

    def say(self, text: str) -> None:
        """지금부터 보일 자막. ""는 자막을 지운다."""
        cue = {"at": self._now(), "text": str(text).strip()[:160]}
        if self.cues and self.cues[-1]["at"] == cue["at"]:
            self.cues.pop()
        self.cues.append(cue)

    def next_section(self, name: str = "", *_, **__) -> None:
        self.beat("" if name in ("autocreated", "unnamed") else name)

    def tear_down(self):
        self._close()
        super().tear_down()

    def _close(self) -> None:
        """장이 끝난 화면을 살핀다."""
        if self.beats:
            n = len(self.beats)
            self.warns += [{"beat": n, "what": w} for w in lint.look(self)]


class Film(_Stage, manim.Scene):
    pass


class Film3D(_Stage, manim.ThreeDScene):
    pass
