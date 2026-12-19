"""검사 등록부. 검사 하나 = 이 폴더의 파일 하나. 새 파일은 아래 _load 에 이름을 적는다(설치 파일이 빠뜨리지 않게 그냥 import 로 쓴다).

    from . import Subject, add
    from ..model import Issue

    @add("numbers", at="script")
    def numbers(s: Subject):
        yield Issue("numbers", "‘exp(-1)’ 은 0.37 인데 0.73 으로 적혀 있습니다", node="decay")

at 은 언제 보나:
  script  대본을 쓴 다음(코드를 쓰기 전).                     s.script
  code    코드를 쓴 다음(돌리기 전).                         s.script(없을 수 있다), s.code
  seen    시운전이나 렌더가 끝난 다음, 실행기 프로세스 안에서.  s.script(없을 수 있다), s.seen, s.measures, s.cues

검사는 AI 를 부르지 않고 몇 초 안에 끝난다. 무거운 것(manim, kit)은 함수 안에서 불러온다: 앱 프로세스도 이 등록부를 읽는다.
검사가 깨져도 영상은 만든다(기록만 남긴다).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Iterable

from .....app.log import log
from ..model import Issue, Script


@dataclass
class Subject:
    script: Script | None = None
    code: str = ""
    seen: Any = None                   # kit/watch.py 의 Watch(본 것)
    measures: list[dict] = field(default_factory=list)  # 장면이 잰 값 {"id", "value", "beat", "at"}
    cues: list[dict] = field(default_factory=list)      # 자막 {"at", "text"}
    answer: str = ""                   # 문제의 정답 글


@dataclass(frozen=True)
class Check:
    name: str
    at: str
    run: Callable[[Subject], Iterable[Issue]]


_CHECKS: dict[str, Check] = {}


def add(name: str, at: str):
    def register(fn):
        _CHECKS[name] = Check(name, at, fn)
        return fn
    return register


def _load() -> None:
    from . import code, formula, layout, measure, numbers, pace, symbols, tree, words  # noqa: F401  등록만 한다


def run(at: str, subject: Subject) -> list[Issue]:
    _load()
    found: list[Issue] = []
    for check in [c for c in _CHECKS.values() if c.at == at]:
        try:
            found += check.run(subject)
        except Exception:  # noqa: BLE001
            log.exception("영상 검사 %s 가 깨졌습니다", check.name)
    return found
