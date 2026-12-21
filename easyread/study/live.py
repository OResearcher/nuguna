"""채팅 한 번(turn)에 AI 가 고친 해설을 그 채팅 스트림으로 바로 알린다.

- chat_handler 는 문제집 맥락이 있는 채팅마다 start() 로 Turn 을 만들고 attach() 로 NDJSON 쓰기 함수를 건넨다. Turn.id 는 MCP 서버에도 넘긴다.
- 고치기의 source 는 "turn:<turn id>:<k>" 다. k 는 그 turn 안의 차례로, 답 글의 블록은 b0, b1…, MCP 도구는 m0, m1… 이다.
- 채팅 스레드와 MCP 가 부르는 HTTP 스레드가 같은 스트림에 쓰므로, 모든 쓰기는 Turn.send() 의 잠금을 지난다.
- 도구가 없는 엔진은 답 글의 ```nuguna-edit 블록이 닫히는 순간 Turn.feed() 가 채팅 스레드에서 바로 적용한다.
- MCP 서버가 POST study/edit 로 고치면 study_api 가 publish() 를 부르고, 열린 Turn 의 스트림에 study_edit 가 바로 간다.
"""
from __future__ import annotations

import re
import secrets
import threading

from ..app.i18n import tr
from ..app.log import log
from . import edits

_OPEN = re.compile(r"^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)")  # js/reader/chat-blocks.js 의 OPEN
_LANG = "nuguna-edit"
_turns: dict[str, "Turn"] = {}
_lock = threading.Lock()


def edit_blocks(content: str) -> list[tuple[str, bool]]:
    """답 글 속 nuguna-edit 블록 [(글, 닫혔나)]. chat-blocks.js 의 split() 과 같게 펜스를 읽는다（다른 코드 블록 안의 펜스는 글자）."""
    out: list[tuple[list[str], list[bool]]] = []
    fence, block = "", None
    for line in str(content or "").split("\n"):
        close = line.strip() if fence else ""
        closes = bool(close) and close[0] == fence[0] and len(close) >= len(fence) and close == close[0] * len(close)
        if block is not None:
            if closes:
                block[1][0] = True
                block, fence = None, ""
            else:
                block[0].append(line)
            continue
        if fence:
            if closes:
                fence = ""
            continue
        m = _OPEN.match(line)
        if m and m.group(2) == _LANG:
            fence, block = m.group(1), ([], [False])
            out.append(block)
        elif m:
            fence = m.group(1)
    return [("\n".join(lines), done[0]) for lines, done in out]


class Turn:
    """문제집 채팅 한 번. 채팅 스레드가 feed/send 를, MCP 쪽 스레드가 publish 를 통해 send 를 부른다."""

    def __init__(self, app, ws, thread: str, study: dict):
        self.id = secrets.token_hex(5)
        self.app, self.ws, self.thread = app, ws, thread
        self.problem = str((study or {}).get("problem") or "")
        self._write = None
        self._lock = threading.Lock()
        self._handled = 0  # 이미 처리한 nuguna-edit 블록 수

    def attach(self, send) -> None:
        self._write = send

    def send(self, obj: dict, strict: bool = False) -> None:
        """스트림에 한 줄. 두 스레드의 줄이 섞이지 않게 잠그고, 끊긴 연결은 삼킨다. strict 면 채팅 스레드가 끊김을 알도록 다시 던진다."""
        with self._lock:
            if self._write is None:
                return
            try:
                self._write(obj)
            except OSError:
                if strict:
                    raise

    def feed(self, text: str) -> None:
        """지금까지의 답 전체. 새로 닫힌 nuguna-edit 블록을 한 번씩 적용하고 결과를 알린다."""
        closed = [b for b, done in edit_blocks(text) if done]
        while self._handled < len(closed):
            n = self._handled
            self._handled += 1  # 틀려도 한 번만 다룬다
            self._apply(closed[n], f"turn:{self.id}:b{n}")

    def _apply(self, block: str, source: str) -> None:
        d = edits.parse_block(block)
        if not d:
            return self._error(source, tr("这条建议读不出来，请再问一次"))
        pid = d["problem"] or self.problem
        try:
            result = edits.apply(self.ws, pid, d["ops"], self.app.study, source=source)
        except ValueError as e:
            return self._error(source, str(e))
        except Exception as e:  # noqa: BLE001  채팅 답은 끊지 않는다
            log.exception("해설 고치기 실패 %s", source)
            return self._error(source, str(e)[:200] or tr("这条建议读不出来，请再问一次"))
        self.send({"study_edit": _payload(pid, source, result)})

    def _error(self, source: str, message: str) -> None:
        self.send({"study_edit_error": {"source": source, "message": message}})

    def close(self) -> None:
        with _lock:
            _turns.pop(self.id, None)


def _payload(problem: str, source: str, result: dict, undo: bool = False) -> dict:
    out = {"problem": problem, "version": result.get("version", ""), "source": source}
    if undo:
        return {**out, "undone": True}
    return {**out, "scenes": result.get("scenes") or [], "removed": result.get("removed") or [], "show": result.get("show") or ""}


def start(app, ws, thread: str, study: dict) -> Turn:
    """문제집 채팅 한 번의 Turn 을 만들어 등록한다. 끝나면 close() 로 뺀다."""
    turn = Turn(app, ws, thread, study)
    with _lock:
        _turns[turn.id] = turn
    return turn


def publish(ws_id: str, source: str, problem: str, result: dict, undo: bool = False) -> None:
    """study_api 가 고치기·되돌리기 뒤에 부른다. source 가 열린 Turn 의 것이면 그 Turn 의 스트림에 알린다. 아니면 아무것도 안 한다（쪽 자신의 되돌리기 등）."""
    parts = str(source or "").split(":")
    if len(parts) != 3 or parts[0] != "turn":
        return
    with _lock:
        turn = _turns.get(parts[1])
    if turn and turn.ws.id == ws_id:
        turn.send({"study_edit": _payload(problem, source, result, undo)})
