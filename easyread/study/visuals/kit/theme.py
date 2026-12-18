"""어두운 무대. 뜻 색 A·B·C·G 는 설명 글의 색（study-tokens.css 어두운 모드의 --st-*-line）과 같다:
글에서 주황이던 값은 영상에서도 주황이다."""
from __future__ import annotations

import sys

import manim

FONT = {"win32": "Malgun Gothic", "darwin": "Apple SD Gothic Neo"}.get(sys.platform, "Noto Sans CJK KR")

BG = "#0E1116"       # 무대
PANEL = "#1A1F28"    # 무대 위의 면
GRID = "#2C3440"     # 격자·보조선
INK = "#ECEFF4"      # 글자와 기본 선
MUTED = "#8A93A3"    # 덜 중요한 것
A = "#FF9A3D"        # 첫째 값
B = "#FF6F98"        # 둘째 값
C = "#3FC7AE"        # 셋째 값
G = "#5BA7FF"        # 구하는 것（goal）
GOLD = "#F5C451"     # 지금 볼 곳. 값의 색으로 쓰지 않는다
VIOLET = "#9B7BFF"   # 입체 면의 다른 끝

# 예전 장면 코드의 색 이름（흰 종이 시절）. 어두운 무대에서 읽히는 같은 계열로 잇는다
PAPER, NG_BLUE, NG_RED, NG_GREEN, NG_ORANGE, NG_PURPLE = BG, G, B, C, A, VIOLET

__all__ = ["FONT", "BG", "PANEL", "GRID", "INK", "MUTED", "A", "B", "C", "G", "GOLD", "VIOLET",
           "PAPER", "NG_BLUE", "NG_RED", "NG_GREEN", "NG_ORANGE", "NG_PURPLE"]


def apply() -> None:
    """manim 의 기본색을 무대에 맞춘다."""
    manim.config.background_color = BG
    for cls in (manim.VMobject, manim.Rectangle, manim.Square, manim.Dot):
        cls.set_default(color=INK)
    for cls in (manim.Text, manim.MarkupText):
        cls.set_default(color=INK, font=FONT)
