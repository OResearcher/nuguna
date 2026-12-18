"""입체（Film3D 에서만）: 격자 바닥, 높이로 세운 면, 극좌표 원판, 바닥까지 내린 선. 바닥은 z=0."""
from __future__ import annotations

import manim
import numpy as np

from .formula import T
from .theme import B, G, GRID, INK, MUTED

__all__ = ["Floor", "Skin", "Disc", "drop"]


class Floor(manim.VGroup):
    """옅은 격자 바닥. size = 한 변의 길이（또는 (가로, 세로)）."""

    def __init__(self, size=8, step: float = 1):
        super().__init__()
        w, h = (size, size) if np.isscalar(size) else size
        self.half = w / 2, h / 2
        for half, other, turn in ((w / 2, h / 2, False), (h / 2, w / 2, True)):
            for v in np.arange(-np.floor(half / step) * step, half + 1e-6, step):
                ends = ([v, -other, 0], [v, other, 0]) if not turn else ([-other, v, 0], [other, v, 0])
                mid = abs(v) < 1e-6
                self.add(manim.Line(*ends, color=MUTED if mid else GRID, stroke_width=3 if mid else 1.5))
        # 입체 카메라는 가까운 것을 나중에 그린다. 바닥은 늘 가장 먼 것으로 쳐서 면 위로 비치지 않게
        far = manim.Point([0, 0, -100])
        for line in self.submobjects:
            line.shade_in_3d, line.z_index_group = True, far
            line.insert_n_curves(3)  # 점이 둘뿐인 선은 빛 계산이 옆을 보는 면으로 여겨 반쪽이 어두워진다

    def names(self, scene, x_name: str, y_name: str):
        """두 축 이름. 카메라가 돌아도 글자는 똑바로 서서 축 끝을 따라간다."""
        out = manim.VGroup()
        for text, end in ((x_name, [self.half[0], 0, 0]), (y_name, [0, self.half[1], 0])):
            tag = T(text, font_size=28, color=INK)

            def follow(m, end=np.array(end, dtype=float)):
                at, mid = scene.camera.project_points(np.array([end, end * 0.9]))
                way = manim.normalize((at - mid) * [1, 1, 0])
                m.move_to([*(at + way * (0.2 + abs(way[0]) * m.width / 2 + abs(way[1]) * m.height / 2))[:2], 0])

            out.add(tag.add_updater(follow))
        scene.add_fixed_in_frame_mobjects(out)
        return out


def _paint(surface, low, high, top: float) -> None:
    for face in surface.submobjects:
        z = face.get_center()[2]
        face.set_fill(manim.interpolate_color(manim.ManimColor(low), manim.ManimColor(high), float(np.clip(z / top, 0, 1))),
                      opacity=0.88)
        face.set_stroke(manim.WHITE, width=0.7, opacity=0.45)


class Skin(manim.Surface):
    """높이 fn(x, y) 로 세운 면. 높이에 따라 low → high 로 색이 변하고, top 위는 잘라 내 뚫린 채로 둔다."""

    def __init__(self, fn, x=(-3, 3), y=(-3, 3), top: float = 3, low=G, high=B, n=20):
        super().__init__(lambda u, v: np.array([u, v, min(float(fn(u, v)), top)]), u_range=list(x), v_range=list(y),
                         resolution=n, checkerboard_colors=False)
        self.remove(*[f for f in self.submobjects if f.get_nadir()[2] > top - 1e-6])
        _paint(self, low, high, top)


class Disc(manim.Surface):
    """극좌표 격자가 비치는 얇은 원판. 가운데에서 가장자리로 low → high."""

    def __init__(self, radius: float = 1, at=manim.ORIGIN, low=B, high=G):
        super().__init__(lambda u, v: np.array([u * np.cos(v), u * np.sin(v), 0]), u_range=[0.02, radius],
                         v_range=[0, manim.TAU], resolution=(3, 16), checkerboard_colors=False)
        for face in self.submobjects:
            far = float(np.linalg.norm(face.get_center())) / radius
            face.set_fill(manim.interpolate_color(manim.ManimColor(low), manim.ManimColor(high), far), opacity=0.8)
            face.set_stroke(manim.WHITE, width=0.8, opacity=0.5)
        self.shift(at)


def drop(point, color=INK):
    """공중의 점에서 바닥까지 내린 점선과 두 점."""
    top = np.array(point, dtype=float)
    foot = top * [1, 1, 0]
    return manim.VGroup(manim.DashedLine(top, foot, color=color, stroke_width=4),
                        manim.Dot3D(top, radius=0.07, color=color, resolution=(4, 6)), manim.Dot3D(foot, radius=0.09, color=color, resolution=(4, 6)))
