"""옆에서 본 코일과 자속 고리. 담당: W2."""
from __future__ import annotations

import manim
import numpy as np

from .theme import A

__all__ = ["CoilPic", "Flux"]

GAP = 0.3  # 감은 것 사이


class CoilPic(manim.VGroup):
    """CoilPic(at, turns=6, color=A): 축이 가로인 코일. flip=True 면 감는 방향이 반대로 보인다."""

    def __init__(self, at=manim.ORIGIN, turns: int = 6, color=A, height: float = 1.6, flip: bool = False, **kw):
        super().__init__(**kw)
        self.coil_color = color
        lean = -0.14 if flip else 0.14
        for i in range(turns):
            x = (i - (turns - 1) / 2) * GAP

            def half(t0, t1, x=x):
                return [np.array([x + 0.17 * np.sin(t) + lean * np.cos(t), height / 2 * np.cos(t), 0])
                        for t in np.linspace(t0, t1, 24)]

            back = manim.VMobject(color=color, stroke_width=4, stroke_opacity=0.35).set_points_as_corners(
                half(np.pi, 2 * np.pi))
            front = manim.VMobject(color=color, stroke_width=7).set_points_as_corners(half(0, np.pi))
            self.add(manim.VGroup(back, front))
        self.shift(np.array(at, float))


def _ring(left, right, y_in, y_out, color, opacity, direction) -> manim.VGroup:
    """안쪽 변은 y_in（코일 속）, 바깥 변은 y_out. 안쪽 변의 화살촉이 자속의 방향."""
    height = abs(y_out - y_in)
    ring = manim.RoundedRectangle(width=right - left, height=height, corner_radius=min(height / 2, 0.5),
                                  color=color, stroke_width=3.5, stroke_opacity=opacity)
    ring.move_to([(left + right) / 2, (y_in + y_out) / 2, 0])
    tip = manim.Triangle(color=color).set_fill(color, opacity=opacity).set_stroke(width=0).scale(0.11)
    tip.rotate(-direction * np.pi / 2).move_to([(left + right) / 2, y_in, 0])
    return manim.VGroup(ring, tip)


class Flux(manim.VGroup):
    """Flux(코일, strength 0~1, color): 코일 속을 지나 위아래로 도는 고리. direction=-1 이면 거꾸로."""

    def __init__(self, coil: CoilPic, strength: float = 1.0, color=None, direction: int = 1, **kw):
        super().__init__(**kw)
        self.coil, self.strength, self.direction = coil, max(0.0, float(strength)), 1 if direction >= 0 else -1
        self.flux_color = color or coil.coil_color
        x, y, _ = coil.get_center()
        half = coil.width / 2
        for k in range(min(3, int(round(3 * self.strength)))):
            for s in (1, -1):
                self.add(_ring(x - half - 0.3 - 0.28 * k, x + half + 0.3 + 0.28 * k,
                               y + s * (0.12 + 0.17 * k), y + s * (coil.height / 2 + 0.25 + 0.36 * k),
                               self.flux_color, min(1.0, 0.35 + 0.6 * self.strength), self.direction))

    def through(self, other: CoilPic, share: float = 0.9) -> manim.VGroup:
        """이 코일의 자속 중 옆 코일까지 지나는 고리들（share 0~1 만큼 많고 밝다）."""
        group = manim.VGroup()
        share = max(0.0, min(1.0, float(share)))
        if share <= 0:
            return group
        x1, y, _ = self.coil.get_center()
        x2 = other.get_center()[0]
        left = min(x1 - self.coil.width / 2, x2 - other.width / 2) - 0.45
        right = max(x1 + self.coil.width / 2, x2 + other.width / 2) + 0.45
        top = max(self.coil.height, other.height) / 2
        for k in range(max(1, int(round(3 * share)))):
            for s in (1, -1):
                group.add(_ring(left - 0.22 * k, right + 0.22 * k, y + s * (0.2 + 0.17 * k),
                                y + s * (top + 0.45 + 0.34 * k), self.flux_color, 0.35 + 0.6 * share,
                                self.direction))
        return group
