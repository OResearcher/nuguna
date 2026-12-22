"""채팅 한 번(turn)에 AI 가 고친 해설을 그 채팅 스트림으로 바로 알린다.

chat_handler 는 문제집 맥락이 있는 채팅마다 Turn 을 열고, 그 안에서 AI 가 쓰는 도구（board/session.py）가 새 판을 저장하면
{"study_edit": {problem, version, steps, show}} 한 줄을 보낸다. 채팅 스레드와 도구가 부르는 HTTP 스레드가 같은 스트림에 쓰므로 모든 쓰기는 send() 의 잠금을 지난다.
"""
from __future__ import annotations

import threading

from .board.agent import problem_picture
from .board.session import Session


class Turn:
    def __init__(self, app, ws, study: dict, by: dict, cancel):
        self._write, self._lock, self.edits = None, threading.Lock(), []
        view = {k: study[k] for k in ("step", "values", "picked", "quote") if study.get(k)}
        self.session = Session(app.board_room, ws, study["problem"], "chat", by, cancel, view=view, saved=self._saved, picture=problem_picture(ws, study["problem"]))
        self.id = self.session.id

    def __enter__(self):
        self.session.__enter__()
        return self

    def __exit__(self, *exc):
        self.session.__exit__(*exc)

    def attach(self, write) -> None:
        self._write = write

    def send(self, obj: dict, strict: bool = False) -> None:
        """스트림에 한 줄. 끊긴 연결은 삼키고, strict 면 채팅 스레드가 끊김을 알도록 다시 던진다."""
        with self._lock:
            if self._write is None:
                return
            try:
                self._write(obj)
            except OSError:
                if strict:
                    raise

    def _saved(self, board: dict, changed: list[str], show: str) -> None:
        self.edits.append({"problem": board["id"], "version": board["version"], "steps": changed, "show": show})
        self.send({"study_edit": self.edits[-1]})
