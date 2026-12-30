"""해설 하나를 만드는 동안 AI 가 한 일의 기록. 도구를 부를 때마다 한 줄이고, 끝나면 그 판과 함께 저장된다.

줄: {"do": 도구 이름, "at": 시작한 때（초）, "took": 걸린 시간（초）, …}. 하는 중인 줄에는 took 이 없다. 더 붙는 것:
    say     그 앞에 AI 가 한 말           steps   만지거나 본 단계의 번호
    found   앱이 짚은 것 [{"kind", "text"}]   kind: problem（고쳐야 함） crowded（글자가 겹침） doubt（다시 생각） unseen（안 봄） error（도구 오류）
    back    맺으려다 돌려보내짐           n       계산한 줄 수나 찍은 장 수（workspace: 쓴 파일 수나 조작 수）
    action  program, workspace 가 한 일. 실험의 소스·사진·콘솔 글과 검색어는 적지 않는다
    ref     workspace 의 fork 가 베껴 온 것（template:…, saved:…, shared:…）
글로 풀어 쓰는 일은 화면（web/js/study/record.js）이 한다.
"""
from __future__ import annotations

import copy
import threading
import time

ROWS = 300  # 이보다 길면 더 적지 않는다（도구를 끝없이 부르는 AI）
FOUND, TEXT, SAY = 6, 220, 600


def _short(text: str, n: int) -> str:
    text = " ".join(str(text or "").split())
    return text if len(text) <= n else text[: n - 1] + "…"


class Trace:
    def __init__(self):
        self._start, self._lock = time.monotonic(), threading.Lock()
        self._rows: list[dict] = []
        self._words: list[str] = []

    def seconds(self) -> float:
        return round(time.monotonic() - self._start, 1)

    def said(self, piece: str) -> None:
        """AI 가 도구를 부르는 사이에 쓴 글. 다음 줄에 붙는다."""
        with self._lock:
            self._words.append(str(piece or ""))

    def open(self, do: str) -> dict:
        """새 줄을 시작한다. 돌려준 줄에 note() 로 덧붙이고 close() 로 맺는다."""
        with self._lock:
            row = {"do": do, "at": self.seconds()}
            say, self._words = _short("".join(self._words), SAY), []
            if say:
                row["say"] = say
            if len(self._rows) < ROWS:
                self._rows.append(row)
            return row

    def note(self, row: dict, **facts) -> None:
        with self._lock:
            row.update({k: v for k, v in facts.items() if v not in (None, "", [], 0, False)})

    def found(self, row: dict, kind: str, rows: list) -> None:
        """앱이 AI 에게 짚어 준 것. rows 는 글이나 {"line", "message"}."""
        texts = [_short(f"{r['line']}: {r['message']}" if isinstance(r, dict) else r, TEXT) for r in rows or []]
        if texts:
            with self._lock:
                row["found"] = (row.get("found") or []) + [{"kind": kind, "text": t} for t in texts[:FOUND]]
                row["count"] = row.get("count", 0) + len(texts)  # 다 적지 않아도 몇 곳이었는지는 남긴다

    def close(self, row: dict) -> None:
        with self._lock:
            row["took"] = round(self.seconds() - row["at"], 1)

    def rows(self) -> list[dict]:
        with self._lock:
            out = copy.deepcopy(self._rows)
            last = _short("".join(self._words), SAY)
        return out + [{"do": "said", "at": self.seconds(), "say": last}] if last else out
