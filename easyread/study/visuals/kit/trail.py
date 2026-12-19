"""지나간 자취. manim 의 TracedPath 를 같은 이름으로 다시 낸다.

건너뛰는 play(시운전, 남의 장)는 끝 상태로 바로 가므로 자취에 점이 하나만 남는다. kept() 안에서는 움직임을 초당 30번
밟되 자취가 따라가는 물체와 그 updater 만 갱신한다. 그려 가며 만든 것과 같은 점이 쌓인다."""
from __future__ import annotations

from contextlib import contextmanager
from functools import partial
from types import BuiltinFunctionType, CodeType, FunctionType, MethodType, ModuleType

import manim
import numpy as np

__all__ = ["TracedPath"]

TracedPath = manim.TracedPath
STEP = 1 / 30
_PLAIN = (int, float, complex, str, bytes, type, type(None), np.ndarray, np.generic, np.ufunc, ModuleType, BuiltinFunctionType, manim.ManimColor)


def _names(code: CodeType):
    yield from code.co_names
    for c in code.co_consts:
        if isinstance(c, CodeType):
            yield from _names(c)


def _reach(func) -> set | None:
    """func 와 그것이 닿는 updater 들이 보는 물체들. 알 수 없으면 None."""
    from .watch import LESSON

    found, seen, lost = set(), set(), []

    def walk(x):
        if id(x) in seen:
            return
        seen.add(id(x))
        if isinstance(x, manim.Mobject):
            for m in x.get_family():
                found.add(m)
                for f in m.updaters:
                    walk(f)
                for v in vars(m).values():  # m.target 처럼 속성으로 붙잡은 것
                    if isinstance(v, (manim.Mobject, FunctionType, MethodType)):
                        walk(v)
        elif isinstance(x, FunctionType):
            for cell in x.__closure__ or ():
                walk(cell.cell_contents)
            for v in x.__defaults__ or ():
                walk(v)
            if x.__code__.co_filename == LESSON:
                for name in _names(x.__code__):
                    if name in x.__globals__:
                        walk(x.__globals__[name])
        elif isinstance(x, MethodType):
            walk(x.__self__)
            walk(x.__func__)
        elif isinstance(x, partial):
            for v in (x.func, *x.args, *x.keywords.values()):
                walk(v)
        elif isinstance(x, (list, tuple, set)):
            for v in x:
                walk(v)
        elif isinstance(x, dict):
            for v in x.values():
                walk(v)
        elif not isinstance(x, _PLAIN):
            lost.append(x)

    walk(func)
    return None if lost or not found else found


@contextmanager
def kept(scene):
    """건너뛰는 play 하나를 감싼다(Scene.play_internal). 자취가 없으면 아무것도 안 한다."""
    family = scene.get_mobject_family_members()
    traces = [m for m in family if isinstance(m, manim.TracedPath)]
    if not traces:
        yield
        return
    reached = [_reach(t.traced_point_func) for t in traces]
    everything = scene.updaters or any(r is None for r in reached)
    moving = set(family) if everything else set().union(*reached, traces)
    order = [m for m in family if m in moving]  # 장면의 차례대로: 그려 갈 때와 같다
    # 따라가는 것을 건드리는 움직임만 보간한다(화면의 다른 것을 다 보간하면 몇 배 느리다)
    moves = [a for a in scene.animations
             if everything or isinstance(a, manim.UpdateFromFunc) or not moving.isdisjoint(a.mobject.get_family())]
    last = 0.0
    for t in np.arange(0, scene.duration, STEP):
        dt, last = t - last, t
        for animation in moves:
            animation.update_mobjects(dt)
            animation.interpolate(t / animation.run_time)
        for m in order:
            m.update(dt, recursive=False)
        if scene.stop_condition is not None and scene.stop_condition():
            break
    mine = [m for m in order if not m.updating_suspended]  # 이어지는 끝 상태 갱신에서 두 번 밟지 않게
    for m in mine:
        m.updating_suspended = True
    try:
        yield
    finally:
        for m in mine:
            m.updating_suspended = False
    for m in order:
        m.update(0, recursive=False)
