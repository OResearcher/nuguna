"""도는 화살표: 교류 한 줄은 도는 화살표 하나이고, 화살표 끝의 높이가 그 순간의 값이다."""
from __future__ import annotations

import manim
import numpy as np

from .formula import Tag
from .theme import GRID, MUTED

__all__ = ["Rotor", "Vec"]


def Vec(start, end, color, width: float = 9):
    """굵기와 촉이 보기 좋은 화살표."""
    return manim.Arrow(start, end, buff=0, color=color, stroke_width=width, max_stroke_width_to_length_ratio=8,
                       max_tip_length_to_length_ratio=0.2, tip_length=0.3)


class Rotor(manim.VGroup):
    """Rotor(중심, 반지름, arms=[(0, A, "가"), (-120 * DEGREES, B, "나")]). rotor.turn 하나로 모두 같이 돈다."""

    def __init__(self, center=manim.ORIGIN, radius: float = 1.9, arms=()):
        super().__init__()
        self.turn = manim.ValueTracker(0)
        self.arms = list(arms)
        self.ring = manim.Circle(radius=radius, color=MUTED, stroke_width=2.5).move_to(center)
        cross = manim.VGroup(*[manim.Line(self.ring.get_center() - d * radius, self.ring.get_center() + d * radius,
                                          color=GRID, stroke_width=2) for d in (manim.RIGHT, manim.UP)])
        self.hands = manim.VGroup(*[manim.always_redraw(lambda i=i: self.arm(i)) for i in range(len(self.arms))])
        self.names = manim.VGroup(*[self._name(i) for i, a in enumerate(self.arms) if a[2]])
        self.add(cross, self.ring, self.hands, self.names)

    def _angle(self, i: int) -> float:
        return self.turn.get_value() + self.arms[i][0]

    def _out(self, i: int):
        return np.array([np.cos(self._angle(i)), np.sin(self._angle(i)), 0])

    def tip(self, i: int):
        return self.ring.get_center() + self._out(i) * self.ring.width / 2

    def arm(self, i: int):
        """지금 각도의 보통 화살표. 떼어서 옮기거나 이을 때."""
        return Vec(self.ring.get_center(), self.tip(i), self.arms[i][1])

    def _name(self, i: int):
        tag = Tag(self.ring, self.arms[i][2], color=self.arms[i][1]).clear_updaters()
        return tag.add_updater(lambda m: m.move_to(self.tip(i) + self._out(i) * (0.16 + m.width / 2)), call_updater=True)

    def wave(self, i: int, start: float, width: float):
        """화살표 끝의 높이를 x=start 부터 오른쪽에 그린다. 한 바퀴가 width. turn 이 0 → 2π 로 가는 동안 자란다."""
        color = self.arms[i][1]

        def at(turn):
            y = self.ring.width / 2 * np.sin(turn + self.arms[i][0])
            return np.array([start + width * turn / manim.TAU, self.ring.get_center()[1] + y, 0])

        def draw():
            now = float(np.clip(self.turn.get_value(), 0, manim.TAU))
            line = manim.VMobject(color=color, stroke_width=6)
            line.set_points_as_corners([at(u) for u in np.linspace(0, max(now, 1e-3), 2 + int(now * 24))])
            group = manim.VGroup(line)
            if now < manim.TAU - 1e-3:  # 다 그리면 잇는 점선은 사라진다
                group.add(manim.DashedLine(self.tip(i), at(now), color=color, stroke_width=2.5, stroke_opacity=0.7),
                          manim.Dot(at(now), radius=0.09, color=color))
            return group

        return manim.always_redraw(draw)
