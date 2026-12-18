"""회로 부품과 전류: 두 점을 주면 그려진다. 담당: W2."""
from __future__ import annotations

import manim
import numpy as np

from .theme import A, INK

__all__ = ["Wire", "Resistor", "Coil", "Capacitor", "Source", "Load", "Switch", "Current", "Swing"]

STROKE = 5


def _line(*points, color=INK, width=STROKE) -> manim.VMobject:
    return manim.VMobject(color=color, stroke_width=width).set_points_as_corners([np.array(p, float) for p in points])


class Wire(manim.VGroup):
    """Wire(점, 점, …): 꺾인 전선."""

    def __init__(self, *points, color=INK, **kw):
        super().__init__(**kw)
        self.points_list = [np.array(p, float) for p in points]
        self.add(_line(*self.points_list, color=color))


class _Part(manim.VGroup):
    """두 점 사이의 부품: 양 끝 전선 + 가운데 몸체 + 이름표（.body, .label）."""

    size = 1.2

    def __init__(self, p, q, label: str = "", color=INK, side=None, **kw):
        super().__init__(**kw)
        p, q = np.array(p, float), np.array(q, float)
        length = float(np.linalg.norm(q - p)) or 1.0
        u = (q - p) / length
        n = np.array([-u[1], u[0], 0.0])
        size = min(self.size, length * 0.8)
        a, b = p + u * (length - size) / 2, q - u * (length - size) / 2
        self.start, self.stop = p, q
        self.leads = manim.VGroup(_line(p, a), _line(b, q))
        self.body = self.draw(a, b, u, n, size, color)
        self.add(self.leads, self.body)
        self.label = None
        if label:
            if side is None:  # 가로 부품은 위, 세로 부품은 왼쪽
                side = n if (n[1] > 1e-6 or (abs(n[1]) <= 1e-6 and n[0] < 0)) else -n
            side = np.array(side, float) / np.linalg.norm(side)
            self.label = manim.Text(str(label), font_size=32, color=color)
            reach = abs(side[0]) * self.label.width / 2 + abs(side[1]) * self.label.height / 2
            middle = (p + q) / 2
            bulge = max((float(np.dot(point - middle, side)) for point in self.body.get_all_points()), default=0)
            self.label.move_to(middle + side * (max(bulge, 0.2) + 0.2 + reach))
            self.add(self.label)

    def draw(self, a, b, u, n, size, color) -> manim.VGroup:
        raise NotImplementedError


class Resistor(_Part):
    size = 1.4

    def draw(self, a, b, u, n, size, color):
        zig = [a + u * size * (i + 0.5) / 6 + n * (0.24 if i % 2 == 0 else -0.24) for i in range(6)]
        return manim.VGroup(_line(a, *zig, b, color=color))


class Coil(_Part):
    size = 1.6

    def draw(self, a, b, u, n, size, color):
        r = size / 8
        points = []
        for k in range(4):
            mid = a + u * r * (2 * k + 1)
            points += [mid - u * r * np.cos(t) + n * r * 1.4 * np.sin(t) for t in np.linspace(0, np.pi, 16)]
        return manim.VGroup(_line(*points, color=color))


class Capacitor(_Part):
    size = 0.3

    def draw(self, a, b, u, n, size, color):
        return manim.VGroup(_line(a + n * 0.42, a - n * 0.42, color=color, width=7),
                            _line(b + n * 0.42, b - n * 0.42, color=color, width=7))


class Source(_Part):
    """전원. p 쪽이 −, q 쪽이 ＋."""

    size = 1.0

    def draw(self, a, b, u, n, size, color):
        mid, r = (a + b) / 2, size / 2
        circle = manim.Circle(radius=r, color=color, stroke_width=STROKE).move_to(mid)
        plus, minus = mid + u * r * 0.45, mid - u * r * 0.45
        d = r * 0.24
        marks = [_line(plus - manim.RIGHT * d, plus + manim.RIGHT * d, color=color, width=4),
                 _line(plus - manim.UP * d, plus + manim.UP * d, color=color, width=4),
                 _line(minus - manim.RIGHT * d, minus + manim.RIGHT * d, color=color, width=4)]
        return manim.VGroup(circle, *marks)


class Load(_Part):
    size = 1.3

    def draw(self, a, b, u, n, size, color):
        h = n * 0.34
        return manim.VGroup(_line(a + h, b + h, b - h, a - h, a + h, color=color))


class Switch(_Part):
    """열린 채로 그려진다. self.play(sw.close_it()) 로 닫는다."""

    size = 0.9
    ANGLE = 35 * manim.DEGREES

    def draw(self, a, b, u, n, size, color):
        # 팔은 이름표 반대쪽이 아닌 n 쪽으로 열린다
        arm = _line(a, a + (u * np.cos(self.ANGLE) + n * np.sin(self.ANGLE)) * size, color=color)
        self.arm = arm
        return manim.VGroup(manim.Dot(a, radius=0.09, color=color), manim.Dot(b, radius=0.09, color=color), arm)

    def close_it(self, **kw) -> manim.Animation:
        kw.setdefault("run_time", 0.6)
        return manim.Rotate(self.arm, angle=-self.ANGLE, about_point=self.body[0].get_center().copy(), **kw)


class _Dots(manim.VGroup):
    """길（점 목록이나 선 물체）을 따라 놓인 점들."""

    def __init__(self, path, color, count, radius, **kw):
        super().__init__(**kw)
        if isinstance(path, Wire):
            points = path.points_list
        elif isinstance(path, manim.Mobject):
            line = path.family_members_with_points()[0]
            points = [line.point_from_proportion(i / 200) for i in range(201)]
        else:
            points = path
        self.route = np.array([np.array(p, float) for p in points])
        steps = np.linalg.norm(np.diff(self.route, axis=0), axis=1)
        self.marks = np.concatenate([[0.0], np.cumsum(steps)])
        self.length = float(self.marks[-1]) or 1.0
        self.closed = bool(np.linalg.norm(self.route[0] - self.route[-1]) < 1e-3)
        self.add(*[manim.Dot(radius=radius, color=color) for _ in range(count)])

    def at(self, s: float):
        s = s % self.length if self.closed else min(max(s, 0.0), self.length)
        return np.array([np.interp(s, self.marks, self.route[:, k]) for k in range(3)])


class Current(_Dots):
    """흐르는 전류. speed 는 초당 거리: 수, ValueTracker, 함수. 빠를수록 밝다（full 에서 가장 밝다）."""

    def __init__(self, path, color=A, count: int = 14, speed=1.0, full: float = 1.5, radius: float = 0.08, **kw):
        super().__init__(path, color, count, radius, **kw)
        self.speed, self.full, self.phase = speed, full, 0.0
        self._move(0)
        self.add_updater(lambda m, dt: m._move(dt))

    def now(self) -> float:
        v = self.speed
        if hasattr(v, "get_value"):
            return float(v.get_value())
        return float(v() if callable(v) else v)

    def _move(self, dt: float) -> None:
        v = self.now()
        self.phase += v * dt
        light = 0.25 + 0.75 * min(1.0, abs(v) / self.full)
        for i, dot in enumerate(self.submobjects):
            dot.move_to(self.at(self.phase + self.length * i / len(self.submobjects)))
            dot.set_opacity(light)


class Swing(_Dots):
    """교류: 점들이 제자리에서 amp 만큼 왔다 갔다 한다."""

    def __init__(self, path, color=A, count: int = 14, amp: float = 0.3, period: float = 1.6,
                 radius: float = 0.08, **kw):
        super().__init__(path, color, count, radius, **kw)
        self.amp, self.period, self.time = amp, period, 0.0
        self._move(0)
        self.add_updater(lambda m, dt: m._move(dt))

    def _move(self, dt: float) -> None:
        self.time += dt
        shift = self.amp * np.sin(2 * np.pi * self.time / self.period)
        for i, dot in enumerate(self.submobjects):
            dot.move_to(self.at(self.length * (i + 0.5) / len(self.submobjects) + shift))
