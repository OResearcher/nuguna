"""문제집 모드의 저장소: 논문 폴더 안 study/ 의 파일 읽기·쓰기와 화면 기록(ops) 합치기.
계약서 1·3·5절. 지금은 이름만 있는 껍데기이고 W1이 채운다."""
from __future__ import annotations


def load_page(ws, n: int) -> dict | None:
    raise NotImplementedError


def save_page(ws, n: int, problems: list[dict], by: dict) -> dict:
    raise NotImplementedError


def problem(ws, pid: str) -> dict | None:
    """fixes가 적용된 문제 하나."""
    raise NotImplementedError


def topics(ws) -> list[str]:
    raise NotImplementedError


def load_lesson(ws, pid: str) -> dict | None:
    raise NotImplementedError


def save_lesson(ws, lesson: dict, concept: dict | None) -> None:
    """concept은 새로 만든 것만. 한 잠금 안에서 둘 다 쓴다."""
    raise NotImplementedError


def concepts(ws) -> dict[str, dict]:
    raise NotImplementedError


def load_state(ws) -> dict:
    raise NotImplementedError


def save_answer(ws, why_id: str, text: str, by: dict) -> None:
    raise NotImplementedError


def set_ai_answer(ws, pid: str, answer: dict) -> None:
    """책에 답이 없던 문제: pages 파일의 answer를 from: "ai"로 바꾼다."""
    raise NotImplementedError
