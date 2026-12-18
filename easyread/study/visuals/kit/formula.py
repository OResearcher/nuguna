"""글자와 수식. LaTeX 설치 없이 ziamath 가 그린다. 담당: W1."""
from __future__ import annotations

from itertools import count
from pathlib import Path

import manim
import ziamath

from .theme import INK

__all__ = ["Formula", "T"]

ziamath.config.svg2 = False  # <symbol>/<use> 없이 path 로（manim 의 SVG 읽기가 그대로 받는다）
_ids = count(1)


def Formula(latex: str, **kw):
    path = Path.cwd() / f"formula-{next(_ids)}.svg"
    path.write_text(ziamath.Latex(latex, size=48).svg(), encoding="utf-8")
    color, scale = kw.pop("color", INK), kw.pop("scale", 1)
    sized = "height" in kw or "width" in kw
    mob = manim.SVGMobject(str(path), **{"height": None, **kw})
    if not sized:  # 글자 크기가 식마다 같게: SVG 48px 글자 ≈ 화면 0.6 단위
        mob.scale(0.0125)
    mob.set_fill(color, opacity=1).set_stroke(width=0)
    return mob.scale(scale)


def T(text: str, **kw):
    kw.setdefault("font_size", 32)
    return manim.Text(str(text), **kw)
