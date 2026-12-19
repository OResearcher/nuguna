"""AI 코드가 보는 모듈 nuguna_manim: 아래 파일들의 __all__ 을 한데 모은다. 파일이 아직 없으면 건너뛴다."""
from __future__ import annotations

import importlib
import importlib.util

MODULES = ("theme", "stage", "formula", "rotor", "plot", "space", "circuit", "tape", "field", "trail")

__all__: list[str] = []
for _name in MODULES:
    if importlib.util.find_spec(f"{__package__}.{_name}") is None:
        continue
    _mod = importlib.import_module(f"{__package__}.{_name}")
    for _key in _mod.__all__:
        globals()[_key] = getattr(_mod, _key)
        __all__.append(_key)

# 예전 장면 코드（class Lesson(Scene), self.next_section）도 같은 무대에서 돈다
Scene, ThreeDScene = globals()["Film"], globals()["Film3D"]
__all__ += ["Scene", "ThreeDScene"]
