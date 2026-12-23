"""SymPy 로 계산을 확인한다. 끝나지 않는 계산이 앱을 붙들지 않게 다른 프로세스에서 풀고, 시간이 지나면 그 프로세스를 끝낸다."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

LIMIT = 40  # 초. 처음 한 번은 SymPy 를 읽느라 몇 초 걸린다
MAX_LINES = 24


def _command() -> tuple[list[str], dict]:
    if getattr(sys, "frozen", False):  # 얼린 앱에는 python 이 없다: 이 실행 파일을 다시 띄운다（scripts/backend_entry.py）
        return [sys.executable, "--study-calc"], dict(os.environ)
    return [sys.executable, "-m", "easyread.study.board.calc_run"], {**os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[3])}


def run(lines: list[str], limit: float = LIMIT) -> list[dict]:
    """한 줄에 계산 하나. 앞 줄에서 붙인 이름을 뒷줄이 쓴다. 돌려주는 줄: {line, value, tex?, number?} 또는 {line, error}."""
    lines = [str(x)[:2000] for x in lines][:MAX_LINES]
    command, env = _command()
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env, **flags)
    late = False
    try:
        out, _ = proc.communicate(json.dumps({"lines": lines}).encode("utf-8"), timeout=limit)
    except subprocess.TimeoutExpired:
        proc.kill()
        out, _ = proc.communicate()
        late = True
    rows = []
    for raw in out.decode("utf-8", "replace").splitlines():
        try:
            rows.append(json.loads(raw))
        except ValueError:
            pass
    for text in lines[len(rows):]:
        rows.append({"line": text, "error": "this took too long; split it into simpler lines" if late else "the calculator stopped"})
        late = False
    return rows
