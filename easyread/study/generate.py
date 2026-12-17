"""문제집 모드에서 모델을 부르는 곳: 쪽에서 문제 찾기, 문제별 설명, "왜?" 답하기.
계약서 5절. 지금은 이름만 있는 껍데기이고 W2가 채운다. 끝나면 files로 저장까지 한다."""
from __future__ import annotations


def scan_page(ws, n: int, ecfg: dict, by: dict, cancel, meter=None) -> None:
    raise NotImplementedError


def make_lesson(ws, pid: str, ecfg: dict, by: dict, cancel, meter=None) -> None:
    raise NotImplementedError


def answer_why(ws, why_id: str, ecfg: dict, by: dict, cancel, meter=None) -> None:
    raise NotImplementedError
