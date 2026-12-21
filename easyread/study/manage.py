"""해설 관리: 만든 해설의 목록·크기·저장 위치, 캐시 비우기, 해설 지우기. 담당: W4.

study_api 의 GET study/manage, POST study/purge·drop·reveal 이 여기를 부른다.
"""
from __future__ import annotations


def inventory(ws, jobs: list[dict]) -> dict:
    """해설 관리 화면의 자료. W4 가 채운다."""
    raise NotImplementedError


def purge(ws, what: str, problem: str = "", jobs: list[dict] = ()) -> dict:
    """캐시 비우기. what: work | orphans | history. jobs 는 이 논문의 작업 목록. W4 가 채운다."""
    raise NotImplementedError


def drop(app, ws, problems: list[str]) -> dict:
    """해설 지우기（문제는 남는다）. W4 가 채운다."""
    raise NotImplementedError


def reveal(ws) -> dict:
    """study 폴더를 파일 탐색기로 연다. W4 가 채운다."""
    raise NotImplementedError
