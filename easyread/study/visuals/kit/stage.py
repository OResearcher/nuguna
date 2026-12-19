"""무대: 장（beat）과 자막（say）의 시각을 기록한다. 화면（study/fig-video.js）이 그 시각으로 장을 나누고 자막을 보인다.

    class Lesson(Film):                       # 입체가 필요하면 Film3D
        def construct(self):
            self.beat("이상한 점", "3.33 A 두 갈래가 만났는데 6.67 A 가 아니에요.")
            self.play(...)
            self.say("박자가 다르기 때문이에요.")   # 같은 장 안에서 자막만 바꾼다
            self.measure("decay", curve.at(1))     # 그림에서 잰 값. 대본의 facts 와 견준다
"""
from __future__ import annotations

import manim

from . import trail
from .slots import Slots

__all__ = ["Film", "Film3D"]


class _Stage:
    def setup(self):
        super().setup()
        self.beats: list[dict] = []   # {"name", "at"}
        self.cues: list[dict] = []    # {"at", "text"}
        self.measures: list[dict] = []  # {"id", "value", "beat", "at"}

    def _now(self) -> float:
        return round(float(self.renderer.time or 0), 2)

    def beat(self, name: str, say: str = "") -> None:
        """새 장을 연다."""
        self.on_beat()
        self.beats.append({"name": str(name).strip()[:40], "at": self._now()})
        if say:
            self.say(say)

    def on_beat(self) -> None:
        """장이 바뀌기 직전. 실행기（manim_run）가 끼어드는 자리."""

    def say(self, text: str) -> None:
        """지금부터 보일 자막. ""는 자막을 지운다."""
        cue = {"at": self._now(), "text": str(text).strip()[:160]}
        if self.cues and self.cues[-1]["at"] == cue["at"]:
            self.cues.pop()
        self.cues.append(cue)

    def measure(self, id: str, value) -> None:
        """지금 그림에서 잰 값."""
        self.measures.append({"id": str(id), "value": float(value), "beat": max(len(self.beats), 1), "at": self._now()})

    def play_internal(self, skip_rendering: bool = False) -> None:
        """건너뛰는 play 는 끝 상태로 간다. 자취만은 그 사이를 밟아 남긴다."""
        if not self.renderer.skip_animations:
            return super().play_internal(skip_rendering)
        with trail.kept(self):
            super().play_internal(skip_rendering)

    def next_section(self, name: str = "", *_, **__) -> None:
        self.beat("" if name in ("autocreated", "unnamed") else name)


class Film(_Stage, Slots, manim.MovingCameraScene):
    def zoom(self, at=None, width: float = 6, run_time: float = 1.5) -> None:
        """카메라가 at（물체나 점）으로 다가가 가로 width 만큼만 보인다. 인수 없이 부르면 처음 화면으로."""
        frame = self.camera.frame
        goal = frame.animate.set(width=manim.config.frame_width if at is None else width)
        self.play(goal.move_to(manim.ORIGIN if at is None else at), run_time=run_time)


class Film3D(_Stage, Slots, manim.ThreeDScene):
    pass
