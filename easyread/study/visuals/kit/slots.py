"""화면의 자리. 한 자리에는 하나만 있고, 새것이 들어오면 앞의 것이 나간다. Film·Film3D 가 이어받는다(stage.py).

    self.play(self.put("law", eq))                    # 자리 가운데에 놓고, 크면 줄여서 나타낸다
    self.play(self.put("law", eq2))                   # 앞의 것은 같은 움직임에서 사라진다(식끼리는 Morph)
    self.play(self.put("left", dot, GrowFromCenter))  # 나타나는 방식을 바꾼다
    self.play(self.put("note", None))                 # 자리를 비운다
"""
from __future__ import annotations

import manim

from .formula import Formula, Morph

# (x0, y0, x1, y1). stage 는 left 와 right 를 합친 자리이고, 나머지는 서로 겹치지 않는다
SLOTS = {
    "law": (-6.7, 2.7, 6.7, 3.7),
    "left": (-6.7, -2.7, -0.1, 2.5),
    "right": (0.1, -2.7, 6.7, 2.5),
    "stage": (-6.7, -2.7, 6.7, 2.5),
    "note": (-6.7, -3.6, 6.7, -2.9),
}


def _overlap(a, b) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


class Slots:
    def setup(self):
        super().setup()
        self._rects = dict(SLOTS)
        self._held: dict[str, manim.Mobject] = {}

    def slot(self, name: str, rect) -> None:
        """자리를 더하거나 바꾼다."""
        self._rects[name] = tuple(rect)

    def put(self, name: str, mob, how=None) -> manim.Animation:
        """self.play 에 넣을 움직임. mob 이 None 이면 자리를 비운다."""
        rect = self._rects[name]
        keep = mob is not None and any(m is mob for m in self._held.values())
        shown = self.get_mobject_family_members()
        gone = []
        for other, held in list(self._held.items()):
            if held is mob or other == name or _overlap(rect, self._rects[other]):
                del self._held[other]
                if held is not mob and held in shown:  # 장면이 이미 치운 것은 다시 꺼내지 않는다
                    gone.append(held)
        anims = []
        if mob is not None:
            x0, y0, x1, y1 = rect
            fit = min(1, (x1 - x0) / (mob.width or 1e-6), (y1 - y0) / (mob.height or 1e-6))
            center = [(x0 + x1) / 2, (y0 + y1) / 2, 0]
            self._held[name] = mob
            if keep and mob in shown:  # 이미 있는 것은 옮기기만 한다
                anims.append(mob.animate.scale(fit).move_to(center))
            else:
                mob.scale(fit).move_to(center)
                old = next((m for m in gone if isinstance(m, Formula)), None)
                if how is None and old is not None and isinstance(mob, Formula):
                    gone.remove(old)
                    anims.append(Morph(old, mob))
                else:
                    anims.append((how or manim.FadeIn)(mob))
        anims = [manim.FadeOut(m) for m in gone] + anims
        if not anims:
            return manim.Wait(1 / manim.config.frame_rate)
        return anims[0] if len(anims) == 1 else manim.AnimationGroup(*anims)
