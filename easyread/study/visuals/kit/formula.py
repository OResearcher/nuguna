"""글자와 수식. LaTeX 설치 없이 ziamath 가 그린다.

Formula 는 조각마다 따로 그려 기준선에 맞춰 놓는다: 조각을 꺼내 색을 주고, 이름표를 날려 보내고, 다음 식으로 옮긴다.
"""
from __future__ import annotations

from itertools import count
from pathlib import Path

import manim
import numpy as np
import ziamath

from .theme import BG, INK

__all__ = ["Formula", "Morph", "T", "Tag"]

ziamath.config.svg2 = False  # <symbol>/<use> 없이 path 로（manim 의 SVG 읽기가 그대로 받는다）
_ids = count(1)
_UNIT = 0.0125  # SVG 48px 글자 ≈ 화면 0.6 단위
_WIDE = {"=", "+", "-", r"\times", r"\div", r"\approx", r"\neq", r"\to", "<", ">", r"\le", r"\ge", r"\cdot"}


def _glyphs(latex: str) -> tuple[manim.VGroup, float]:
    """글자 모양들과 기준선의 높이. 기준선 위에 작은 네모를 같이 그려 자리를 읽고 버린다."""
    svg = ziamath.Latex(latex, size=48).svg()
    path = Path.cwd() / f"formula-{next(_ids)}.svg"
    path.write_text(svg.replace("</svg>", '<path d="M 0 0 L 1 0 L 1 -1 L 0 -1 Z"/></svg>'), encoding="utf-8")
    mob = manim.SVGMobject(str(path), height=None, width=None).scale(_UNIT, about_point=manim.ORIGIN)
    *glyphs, mark = mob.submobjects
    return manim.VGroup(*glyphs), mark.get_bottom()[1]


class Formula(manim.VGroup):
    """Formula(r"I_L", "=", r"\\sqrt{3}", r"\\times", "I_P", colors={"I_L": G}). f["I_L"]·f[0] 으로 조각을 꺼낸다."""

    def __init__(self, *parts: str, color=INK, colors: dict | None = None, scale: float = 1, height=None, width=None):
        super().__init__()
        self.parts = [str(p) for p in parts]
        x = 0.0
        for i, part in enumerate(self.parts):
            mob, base = _glyphs(part)
            wide = part in _WIDE and i > 0
            if i:
                x += 0.17 if wide or self.parts[i - 1] in _WIDE and i > 1 else 0.06
            mob.shift([x - mob.get_left()[0], -base, 0])
            mob.set_fill((colors or {}).get(part, color), opacity=1).set_stroke(width=0)
            x += mob.width
            self.add(mob)
        self.center()
        if height:
            self.scale_to_fit_height(height)
        elif width:
            self.scale_to_fit_width(width)
        self.scale(scale)

    def __getitem__(self, key):
        return self.submobjects[self.parts.index(key) if isinstance(key, str) else key]


class Morph(manim.AnimationGroup):
    """Morph(a, b): 같은 조각은 새 자리로 옮겨 가고, 나머지는 사라지고 나타난다.
    Morph({조각: 물체, …}, b) 나 Morph(a, b, fly={조각: 물체}): 그림의 이름표가 날아가서 식의 조각이 된다
    （이름표는 남는다. 같은 조각이 둘이면 번호로）."""

    def __init__(self, a, b: Formula, fly: dict | None = None, run_time: float = 1.2, **kw):
        if isinstance(a, dict):
            a, fly = None, a
        self.old, self.new = a, b
        anims, taken = [], set()
        for key, mob in (fly or {}).items():
            taken.add(id(b[key]))
            anims.append(manim.ReplacementTransform(mob.copy().clear_updaters(), b[key]))
        if a is not None:
            left = list(zip(a.parts, a.submobjects))
            for part, piece in zip(b.parts, b.submobjects):
                hit = None if id(piece) in taken else next((i for i, (p, _) in enumerate(left) if p == part), None)
                if hit is not None:
                    taken.add(id(piece))
                    anims.append(manim.ReplacementTransform(left.pop(hit)[1], piece))
            anims += [manim.FadeOut(m, rate_func=manim.rush_from) for _, m in left]
        anims += [manim.FadeIn(m, rate_func=manim.rush_into) for m in b.submobjects if id(m) not in taken]
        super().__init__(*anims, run_time=run_time, **kw)

    def clean_up_from_scene(self, scene) -> None:
        super().clean_up_from_scene(scene)
        # 조각으로 흩어진 것을 식 하나로 되돌린다. 다음에 FadeOut(b) 한 번으로 사라지게
        if self.old is not None:
            scene.remove(self.old, *self.old.submobjects)
        scene.remove(*self.new.submobjects)
        scene.add(self.new)


def T(text: str, **kw):
    kw.setdefault("font_size", 32)
    return manim.Text(str(text), **kw)


class Tag(manim.VGroup):
    """대상을 따라다니는 이름표（12자 이하）. 선·화살표에는 가운데 옆에 붙는다. 글 자리에 함수를 주면 값이 바뀐다."""

    def __init__(self, target, text, side=manim.UP, color=None, font_size: int = 32, buff: float = 0.18):
        super().__init__()
        self.target, self.side, self.buff = target, np.array(side, dtype=float), buff
        self._text = text if callable(text) else None
        self._style = {"font_size": font_size, "color": color or target.get_color()}
        self._shown = None
        self._write(text() if self._text else text)
        self.add_updater(lambda m: m._follow())
        self._follow()

    def _write(self, text: str) -> None:
        if text != self._shown:
            self._shown = text
            # 글자 둘레의 무대색 테두리: 선 위를 지나도 읽힌다
            new = T(text, **self._style).set_stroke(BG, width=6, background=True)
            if self.submobjects:  # 갈아 끼우면 재생 중인 장면에 옛 글자가 남는다. 같은 물체의 모양만 바꾼다
                self.submobjects[0].become(new)
            else:
                self.add(new)

    def _follow(self) -> None:
        if self._text:
            self._write(self._text())
        t = self.target
        if not isinstance(t, manim.Line):
            self.next_to(t, self.side, buff=self.buff)
            return
        start, end = t.get_start(), t.get_end()
        along = manim.normalize(end - start)
        out = np.array([-along[1], along[0], 0])
        lean = float(np.dot(out, self.side))
        if abs(lean) < 0.3:  # 선과 같은 쪽을 가리키면 그 끝에
            at, out = (end if np.dot(along, self.side) > 0 else start), manim.normalize(self.side)
        else:
            at, out = (start + end) / 2, out * np.sign(lean)
        reach = abs(out[0]) * self.width / 2 + abs(out[1]) * self.height / 2
        self.move_to(at + out * (self.buff + reach))
