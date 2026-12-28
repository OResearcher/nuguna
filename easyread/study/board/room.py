"""그려 보는 방: 데스크톱 앱이 숨은 창 하나（electron/board-room.cjs）에서 보드를 실제로 그리고 사진을 찍어 준다.

앱이 GET /api/board-room/next 로 일을 가져가고 POST /api/board-room/done 으로 결과를 돌려준다. 방은 하나라 일은 차례로 한다.
브라우저로만 열었으면 가져갈 앱이 없다: open() 이 False 고, 그때는 해설을 만들 수 없다.
"""
from __future__ import annotations

import secrets
import threading
import time
from collections import deque

from ...app.i18n import tr

QUIET = 45  # 이만큼 아무도 일을 가지러 오지 않으면 방이 없는 것으로 본다（초）
LIMIT = 90  # 일 하나를 기다리는 시간（초）


class RoomError(Exception):
    """그려 볼 수 없었다. 글은 AI 가 읽는다."""


class Room:
    def __init__(self):
        self._lock = threading.Condition()
        self._line: deque[dict] = deque()
        self._waiting: dict[str, dict] = {}  # 일 id → {"result"} 가 담길 칸
        self._seen = -1e9
        self._asking = 0

    def open(self) -> bool:
        with self._lock:
            return self._asking > 0 or time.monotonic() - self._seen < QUIET

    def next(self, wait: float = 25) -> dict | None:
        """앱이 부른다: 할 일이 생길 때까지 wait 초 기다린다."""
        end = time.monotonic() + max(0.0, min(float(wait), 50.0))
        with self._lock:
            self._asking += 1
            try:
                while not self._line:
                    left = end - time.monotonic()
                    if left <= 0:
                        return None
                    self._lock.wait(left)
                return self._line.popleft()
            finally:
                self._asking -= 1
                self._seen = time.monotonic()

    def pending(self, work_id: str, wait: float = 0) -> bool:
        """Long poll for cancellation without holding up the preview queue."""
        with self._lock:
            def ended():
                slot = self._waiting.get(work_id)
                return slot is None or "result" in slot
            return not self._lock.wait_for(ended, timeout=wait)

    def done(self, work_id: str, result: dict | None, error: str = "") -> bool:
        with self._lock:
            slot = self._waiting.get(str(work_id))
            if slot is None or "result" in slot:
                return False
            slot["result"], slot["error"] = result, error
            self._seen = time.monotonic()
            self._lock.notify_all()
            return True

    def run(self, work: dict, cancel: threading.Event | None = None, limit: float = LIMIT) -> dict:
        """일을 맡기고 결과를 기다린다."""
        if not self.open():
            raise RoomError(tr("讲解要在桌面应用里制作：没有找到用来预览的窗口"))
        work = {**work, "id": secrets.token_hex(6)}
        slot: dict = {}
        end = time.monotonic() + limit
        with self._lock:
            self._waiting[work["id"]] = slot
            self._line.append(work)
            self._lock.notify_all()
            try:
                while "result" not in slot:
                    left = end - time.monotonic()
                    if left <= 0 or (cancel is not None and cancel.is_set()):
                        raise RoomError("the preview did not answer in time; try once more")
                    self._lock.wait(min(left, 0.5))
            finally:
                self._waiting.pop(work["id"], None)
                self._lock.notify_all()
                if work in self._line:
                    self._line.remove(work)
        if slot["error"] or not isinstance(slot["result"], dict):
            raise RoomError(slot["error"] or "the preview failed")
        return slot["result"]
