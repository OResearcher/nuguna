"""그래프: 축·곡선·넓이·따라가는 점·쌓기. 그래프를 옮기거나 줄여도 p() 로 잡은 것은 따라온다（always_redraw 안에서）."""
from __future__ import annotations

import manim
import numpy as np

from .formula import T
from .theme import INK, MUTED

__all__ = ["Plot"]


class Plot(manim.VGroup):
    def __init__(self, x=(0, 6, 1), y=(0, 2, 1), width: float = 11, height: float = 4.6, at=manim.ORIGIN,
                 x_name: str = "", y_name: str = "", x_marks: dict | None = None, y_marks: dict | None = None):
        super().__init__()
        self.x, self.y = x, y
        self.axes = manim.Axes(x_range=list(x), y_range=list(y), x_length=width, y_length=height, tips=False,
                               axis_config={"color": MUTED, "stroke_width": 3, "tick_size": 0.06, "include_numbers": False})
        self.texts = manim.VGroup()
        self.add(self.axes, self.texts)
        self._marks(self._numbers(x) if x_marks is None else x_marks, lambda v: (v, 0), manim.DOWN)
        self._marks({v: s for v, s in self._numbers(y).items() if v} if y_marks is None else y_marks,
                    lambda v: (0, v), manim.LEFT)
        if x_name:
            self._text(x_name, (x[1], y[0]), manim.DOWN, 0.2 if x_marks == {} or y[0] < 0 else 0.6, end=True)
        if y_name:
            self._text(y_name, (x[0], y[1]), manim.UP, 0.15)
        self.move_to(at)

    @staticmethod
    def _numbers(r) -> dict:
        return {float(v): f"{v:g}" for v in np.arange(r[0], r[1] + 1e-6, r[2]).round(6)}

    def _marks(self, marks: dict, where, side) -> None:
        for v, s in marks.items():
            self._text(s, where(v), side, 0.18)

    def _text(self, text: str, at, side, buff: float, end: bool = False) -> None:
        mob = T(text, font_size=28, color=MUTED)
        mob.spot = at, side, buff, end
        self.texts.add(mob)
        self._place(mob)

    def _place(self, mob) -> None:
        (x, y), side, buff, end = mob.spot
        mob.next_to(self.p(x, y), side, buff=buff)
        if end:  # 축 이름은 축의 오른쪽 끝에 맞춘다
            mob.align_to(self.axes, manim.RIGHT)

    def resize(self, k: float, origin):
        """그래프를 k 배로 줄여 (0, 0) 을 origin 으로 옮기는 Animation. 글자 크기는 그대로 둔다."""
        zero = self.p(0, 0)
        self.generate_target().scale(k, about_point=zero).shift(np.array(origin) - zero)
        for mob in self.target.texts:
            self.target._place(mob.scale(1 / k))
        return manim.MoveToTarget(self)

    def into(self, other: "Plot"):
        """이 축이 other 축으로 바뀌는 Animation. 선은 변형하고 글자는 바꿔 끼운다（글자끼리 변형하면 뭉개진다）."""
        return manim.AnimationGroup(manim.ReplacementTransform(self.axes, other.axes),
                                    manim.FadeOut(self.texts, run_time=0.5), manim.FadeIn(other.texts))

    def p(self, x: float, y: float):
        """그래프의 값 → 화면의 점."""
        return self.axes.c2p(x, y)

    def curve(self, fn, color=INK, a: float | None = None, b: float | None = None, width: float = 6):
        """곡선. 위아래 끝을 벗어난 곳은 그리지 않는다."""
        xs = np.linspace(self.x[0] if a is None else a, self.x[1] if b is None else b, 320)
        with np.errstate(all="ignore"):
            ys = np.array([fn(v) for v in xs], dtype=float)
        ok = np.isfinite(ys) & (ys >= self.y[0] - 1e-6) & (ys <= self.y[1] + 1e-6)
        line = manim.VMobject(color=color, stroke_width=width, joint_type=manim.LineJointType.ROUND)
        pen = False
        for v, h, good in zip(xs, ys, ok):
            if good and pen:
                line.add_line_to(self.p(v, h))
            elif good:
                line.start_new_path(self.p(v, h))
            pen = bool(good)
        return line

    def area(self, fn, a: float, b: float, color=INK, opacity: float = 0.4):
        """a~b 에서 곡선과 가로축 사이."""
        xs = np.linspace(a, max(b, a + 1e-4), 80)
        top = [self.p(v, float(np.clip(fn(v), self.y[0], self.y[1]))) for v in xs]
        return manim.Polygon(self.p(xs[0], 0), *top, self.p(xs[-1], 0), color=color, stroke_width=0, fill_opacity=opacity)

    def dot(self, tracker, fn, color=INK):
        """곡선 위를 따라가는 점과 두 축까지의 점선."""
        def draw():
            v = tracker.get_value()
            at = self.p(v, fn(v))
            return manim.VGroup(*[manim.DashedLine(at, q, color=color, stroke_width=2.5, stroke_opacity=0.7)
                                  for q in (self.p(v, 0), self.p(0, fn(v))) if np.linalg.norm(at - q) > 0.05],
                                manim.Dot(at, radius=0.11, color=color))
        return manim.always_redraw(draw)

    def stack(self, x: float, items, width: float = 16):
        """한 시각 x 의 값들 [(값, 색), …] 을 위아래로 이어 쌓는다. 꼭대기가 합이다."""
        bars, base = manim.VGroup(), 0.0
        for value, color in items:
            bars.add(manim.Line(self.p(x, base), self.p(x, base + value), color=color, stroke_width=width))
            base += value
        return bars
