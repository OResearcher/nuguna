"""문제 하나의 해설을 AI 에게 처음부터 만들게 한다. AI 는 nuguna 도구（session.py）로 원고를 쓰고 그려진 모습을 보며 고친다."""
from __future__ import annotations

import threading
import time

from ...app.i18n import tr
from ...app.log import log
from ...engines import catalog, engines
from .. import files, mcp_server, pictures
from . import prompt, store
from .room import RoomError
from .session import Session
from .trace import Trace

LIMIT = 50 * 60  # 해설 하나에 쓸 수 있는 가장 긴 시간（초）
NUDGES = 4       # 다 만들지 않고 멈춘 AI 를 이어 시키는 횟수


def problem_picture(ws, pid: str):
    """문제 그림을 한 번만 잘라 둔다. 책을 못 열면 None（글로만 한다）."""
    kept: list = []

    def picture():
        if not kept:
            try:
                kept.append(pictures.problem_image(ws, files.problem(ws, pid))[0])
            except Exception:  # noqa: BLE001
                log.exception("문제 그림을 자르지 못했다 %s", pid)
                kept.append(None)
        return kept[0]
    return picture


class _Stop(threading.Event):
    """취소 단추와 시간 제한을 하나로. 엔진은 이것만 본다."""

    def __init__(self, cancel, limit: float):
        super().__init__()
        self.cancel, self.end = cancel, time.monotonic() + limit

    def is_set(self) -> bool:
        return super().is_set() or self.cancel.is_set() or time.monotonic() > self.end


def ready(room, ecfg: dict) -> None:
    """지금 만들 수 있나. 못 하면 까닭을 담아 ValueError."""
    why = catalog.no_lesson({**(ecfg.get(ecfg["engine"]) or {}), "engine": ecfg["engine"]}, ecfg)
    if why:
        raise ValueError(tr("{why}。请在“讲解用的 AI”里换一个模型", why=why))
    if not room.open():
        raise ValueError(tr("讲解要在桌面应用里制作：没有找到用来预览的窗口"))


def make(app, ws, pid: str, ecfg: dict, by: dict, cancel, meter=None, tell=None, request: str = "", trace=None) -> dict:
    from ...chat import chat
    ready(app.board_room, ecfg)
    started, stop, trace = time.monotonic(), _Stop(cancel, LIMIT), trace or Trace()
    with Session(app.board_room, ws, pid, "make", by, stop, tell=tell, picture=problem_picture(ws, pid), trace=trace) as s:
        text = prompt.make(files.target(ws), request, again=bool(s.old))
        nudges = iter(range(NUDGES))
        kit = mcp_server.kit(app.base, app.token, ws.id, s, lambda: "" if s.finished or next(nudges, None) is None else prompt.go_on(s))
        said: list[str] = []
        try:
            for piece in chat.agent(ecfg, text, ws.root, stop, meter, kit, LIMIT):  # finish 뒤의 맺음말도 끝까지 읽어야 사용량을 안다
                said.append(piece)
                trace.said(piece)
        except engines.Cancelled:
            if cancel.is_set() or not s.finished:
                store.drop_draft(ws, pid)
                if cancel.is_set():
                    raise
                raise engines.EngineError(tr("制作时间太长，已停止")) from None
        except (engines.EngineError, RoomError):
            if not s.finished:
                store.drop_draft(ws, pid)
                raise
        if not s.finished:
            # 맺지 않고 끝냈다: 오류가 없고 모두 본 원고면 그대로 받는다
            if not s.source or s.problems or s._unseen():
                store.drop_draft(ws, pid)
                raise engines.EngineError(tr("AI 没有把讲解做完：{detail}", detail=" ".join("".join(said).split())[-300:]))
        seconds = round(time.monotonic() - started)
        board = store.save(ws, pid, s.source, s.title, s.steps, by, "make", seconds=seconds, log=trace.rows(),
                           **s.results.attached(s.steps), **({"request": request} if request else {}),
                           **({"usage": meter.snapshot()} if meter is not None and meter.data["calls"] else {}))
        store.drop_draft(ws, pid)
    has = (files.problem(ws, pid) or {}).get("answer") or {}
    if s.answer and not has.get("from"):  # 책에 답이 없던 문제
        files.set_ai_answer(ws, pid, {**s.answer, "box": None, "from": "ai"})
    return board
