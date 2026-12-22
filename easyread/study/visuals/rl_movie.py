"""직렬 RL 시연을 고정된 Manim 장면으로 만든다. 입력은 웹과 공유하는 관찰값뿐이다."""
from __future__ import annotations

import json

# 작업 디렉터리의 파이썬 코드는 아래 상수만 사용한다. 숫자와 라벨은 별도 JSON 파일이다.
SCENE = '''from manim import *
from nuguna_manim import *
import json
from pathlib import Path


class Lesson(Film):
    def construct(self):
        data = json.loads(Path(__file__).with_name("rise.json").read_text(encoding="utf-8"))
        def point(x, y):
            return np.array([-5.7 + 11.4*x, -2.15 + 4.3*y, 0])
        axes = VGroup(Line(point(0,0), point(1,0)), Line(point(0,0), point(0,1.04)))
        times = T("ms", font_size=24).move_to(point(1,-.09))
        current = T("mA", font_size=24).next_to(point(0,1), LEFT, buff=.14)
        previous = VGroup()
        for i, f in enumerate(data["frames"]):
            self.beat(["처음 빠르기", "전압 두 배", "저항 두 배"][i], [
                "처음 빠르기를 점선으로 늘려 끝 높이에 닿는 시간을 재요.",
                "전압을 두 배로 올려도 높이와 빠르기가 함께 두 배가 돼요.",
                "처음 회로에서 저항만 두 배로 바꾸면 끝 높이가 절반이 돼요."
            ][i])
            if i:
                self.play(FadeOut(previous), run_time=.4)
            else:
                self.add(axes, times, current)
            x, y = f["x"], f["y"]
            label = T(str(f["volts"])+" V    "+f["ohms"]+" Ω    τ = "+f["time"]+" ms", font_size=36).move_to([0,3,0])
            curve = VMobject(color=BLUE, stroke_width=6)
            curve.set_points_as_corners([point(*p) for p in f["curve"]])
            guide = VGroup(DashedLine(point(0,y),point(1,y)),DashedLine(point(x,0),point(x,y)),
                           DashedLine(point(0,0),point(x,y),color=GOLD),
                           Dot(point(x,f["at"]),color=BLUE), Dot(point(x,y),color=GOLD))
            self.play(FadeIn(label), Create(curve), run_time=1.6)
            self.play(FadeIn(guide), run_time=.7)
            self.say("이때 실제 전류는 "+f["actual"]+" mA, 끝값의 약 63%예요.")
            self.wait(2.4)
            previous = VGroup(label,curve,guide)
'''


def render(data, directory, key, cancel):
    """기존의 격리 실행기·취소·시간 제한·포스터 생성을 그대로 사용한다."""
    from .manim import run_scene
    json.dumps(data, allow_nan=False)
    return run_scene(SCENE, directory, key, cancel, files={"rise.json": data})
