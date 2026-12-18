"""길이가 값인 막대: 더하고 빼는 것을 눈에 보이게. 담당: W2."""
from __future__ import annotations

import manim
import numpy as np

from .theme import BG, INK, MUTED

__all__ = ["Tape"]


class Tape(manim.VGroup):
    """Tape([(20, A, "L1"), (20, B, "L2")], unit=0.1, at=왼쪽 끝 점). .parts[i] = VGroup(막대, 이름표)."""

    def __init__(self, items, unit: float = 0.1, at=manim.ORIGIN, height: float = 0.7, **kw):
        super().__init__(**kw)
        self.unit, self.bar_height = unit, height
        self.values = [float(v) for v, _, _ in items]
        self.parts: list[manim.VGroup] = []
        for _, color, label in items:
            bar = manim.Rectangle(width=1, height=height)
            bar.set_fill(color, opacity=0.9).set_stroke(BG, width=3)
            text = manim.Text(str(label), font_size=30, color=BG) if label else manim.VGroup()
            part = manim.VGroup(bar, text)
            part.text_color = color
            self.parts.append(part)
        self.add(*self.parts)
        self._lay(0, np.array(at, dtype=float))

    def _lay(self, start: int, left) -> None:
        """start 조각부터 left 에서 이어 놓는다. 앞 조각（떼어 옮긴 것 포함）은 건드리지 않는다."""
        for part, value in zip(self.parts[start:], self.values[start:]):
            bar, text = part[0], part[1]
            width = max(value * self.unit, 0.001)
            empty = width < 0.02
            bar.stretch_to_fit_width(width).move_to(left + manim.RIGHT * width / 2)
            bar.set_fill(opacity=0 if empty else 0.9).set_stroke(opacity=0 if empty else 1)
            if text.family_members_with_points():
                # 좁으면 막대 아래에 조각 색으로, 비었으면 숨긴다
                fits = text.width + 0.12 <= width
                text.move_to(bar.get_center() if fits else bar.get_bottom() + manim.DOWN * 0.25)
                text.set_fill(BG if fits else part.text_color, opacity=0 if empty else 1)
            left = left + manim.RIGHT * value * self.unit

    def _left(self, i: int):
        return self.parts[i][0].get_left()

    def end(self):
        """마지막 조각의 오른쪽 끝 점."""
        return self._left(-1) + manim.RIGHT * self.values[-1] * self.unit

    def grow(self, i: int, value: float, **kw) -> manim.Animation:
        """i 번째 조각의 값을 value 로. 뒤 조각이 따라 움직인다."""
        i = range(len(self.parts))[i]
        first, goal = None, float(value)

        def step(mob, alpha):
            nonlocal first
            if first is None:
                first = (mob.values[i], mob._left(i).copy())
            mob.values[i] = first[0] + (goal - first[0]) * alpha
            mob._lay(i, first[1])

        kw.setdefault("run_time", 1.2)
        return manim.UpdateFromAlphaFunc(self, step, **kw)

    def brace(self, text: str, side=manim.UP, color=INK) -> manim.VGroup:
        """지금 전체 길이를 묶는 괄호와 이름표（막대가 바뀌면 새로 만든다）."""
        bars = manim.VGroup(*[p[0] for p, v in zip(self.parts, self.values) if v * self.unit >= 0.02])
        brace = manim.Brace(bars, direction=side, buff=0.1, color=MUTED)
        label = manim.Text(str(text), font_size=34, color=color).next_to(brace, side, buff=0.12)
        return manim.VGroup(brace, label)

    def ghost(self, value: float, color=MUTED) -> manim.VMobject:
        """같은 왼쪽 끝에서 value 만큼의 점선 자리（비교용）."""
        width = max(value * self.unit, 0.02)
        box = manim.Rectangle(width=width, height=self.bar_height, color=color, stroke_width=3)
        box.move_to(self._left(0) + manim.RIGHT * width / 2)
        return manim.DashedVMobject(box, num_dashes=max(12, int(width * 8)))
