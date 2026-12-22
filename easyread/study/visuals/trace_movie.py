"""계산된 곡선의 같은 시점들을 한 줄씩 비교하는 고정 Manim 장면."""
from __future__ import annotations

SCENE = '''from manim import *
from nuguna_manim import *
import json
from pathlib import Path


class Lesson(Film):
    def construct(self):
        data = json.loads(Path(__file__).with_name("trace.json").read_text(encoding="utf-8"))
        rows = data["frames"]
        low, high = min(0, min(min(row[1:]) for row in rows)), max(0, max(max(row[1:]) for row in rows))
        def point(x, y):
            return np.array([-5.5 + 11*(x-rows[0][0])/(rows[-1][0]-rows[0][0]),
                             -1.95 + 3.9*(y-low)/(high-low or 1), 0])
        def label(s, x, y, width=4):
            text = T(str(s), font_size=30)
            if text.width > width:
                text.scale_to_fit_width(width)
            return text.move_to([x, y, 0])
        self.add(Line(point(rows[0][0],0), point(rows[-1][0],0)),
                 Line(point(rows[0][0],low), point(rows[0][0],high if high > low else 1)),
                 label(data["x"],4.8,-2.45), label(data["y"],-5.1,2.45))
        palette = dict(a="#ffb066", b="#ff93b5", c="#6fd6c3", t="#8ac0ff")
        colors = [palette.get(role, WHITE) for role in data["roles"]]
        for i, name in enumerate(data["labels"]):
            self.beat(name, name+"의 처음 값은 "+format(rows[0][i+1],".4g")+"입니다.")
            curve = VMobject(color=colors[i], stroke_width=6)
            curve.set_points_as_corners([point(row[0],row[i+1]) for row in rows])
            legend = label(name, (i-(len(data["labels"])-1)/2)*3.1, 3, 2.8).set_color(colors[i])
            self.play(FadeIn(legend), Create(curve), run_time=1.8)
            self.say(format(rows[-1][0],".5g")+"에서 "+name+"의 값은 "+format(rows[-1][i+1],".5g")+"입니다.")
            self.wait(1.8)
'''


def render(data, directory, key, cancel):
    """수식과 원문은 실행 코드와 분리한다."""
    from .manim import run_scene
    return run_scene(SCENE, directory, key, cancel, files={"trace.json": data})
