"""Manim 종류: brief → 대본·코드（director.py） → 장별 동영상. 계약은 visuals/__init__.py.
코드는 확인 없이 실행하되 별도 프로세스（manim_run）에서, 임시 폴더와 제한 시간 안에서 돈다."""
from __future__ import annotations

import importlib.util
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from ...app.i18n import tr
from ...app.log import log
from ...engines import engines
from . import RENDER, Kind, add, director, fingerprint

MAX_CODE = 20_000  # 바이트
TIMEOUT = 600  # 초
FIXES = 2  # 렌더가 실패했을 때 고쳐 달라고 하는 횟수
BRIEF = {"question": 200, "show": 400, "goal": 200}  # brief 의 칸과 길이
_TAIL = 1500
_HAS_LESSON = re.compile(r"^class\s+Lesson\b", re.M)


def guide(lang: str) -> str:
    return f"""# 동영상 그림 (fig kind "manim")
값이 자라고 줄어듦, 전류·물이 흐름, 도형이 바뀜처럼 움직여야 "왜"가 보이는 것을 영상으로 만듭니다. 코드는 쓰지 않습니다. 무엇을 만들지(brief)만 적으면 대본과 코드는 앱이 만듭니다.
문제의 장면에는 이 문제에만 있는 어려운 걸음이고 개념 영상이 답하지 못할 때만, 많아야 하나 둡니다. memory 문제에는 넣지 않습니다.
모양: {{"kind":"manim","alt":"동영상이 보여 주는 것을 한두 문장으로","brief":{{"question":"왜 …인가","show":"화면에서 무엇이 무엇으로 변하나","goal":"보고 나면 알게 되는 것"}}}}
question 은 "왜 …인가" 꼴의 구체적인 물음입니다. 글은 모두 {lang}로 씁니다."""


def usable(code) -> bool:
    return isinstance(code, str) and len(code.encode("utf-8", "replace")) <= MAX_CODE and bool(_HAS_LESSON.search(code))


def brief_of(raw) -> dict | None:
    """쓸 수 있는 brief（question 이 있어야 한다） 아니면 None."""
    if not isinstance(raw, dict):
        return None
    out = {k: v.strip()[:n] if isinstance(v := raw.get(k), str) else "" for k, n in BRIEF.items()}
    return out if out["question"] else None


def normalize(fig: dict) -> dict | None:
    code, brief = fig.get("code"), brief_of(fig.get("brief"))
    if not usable(code) and not brief:
        return None
    alt = fig.get("alt")
    out = {"kind": "manim", "alt": alt.strip()[:500] if isinstance(alt, str) else ""}
    if brief:
        out["brief"] = brief
    if usable(code):
        out["code"] = code
    return out


def key(fig: dict) -> str:
    if fig.get("code"):  # 예전 저장본의 key 가 그대로여야 한다
        return fingerprint("manim", fig["code"])
    return fingerprint("manim", "brief", fig.get("brief") or {})


def _command() -> list[str]:
    if getattr(sys, "frozen", False):
        return [sys.executable, "--manim-render"]
    return [sys.executable, "-m", "easyread.study.visuals.manim_run"]


def _kill(proc: subprocess.Popen) -> None:
    """프로세스 트리째 끝낸다."""
    if os.name == "nt":
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True,
                       creationflags=subprocess.CREATE_NO_WINDOW)
    else:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    if proc.poll() is None:
        proc.kill()
    proc.wait()


def run_scene(code: str, out_dir: Path, name: str, cancel=None, timeout: float = TIMEOUT) -> dict:
    """code 를 별도 프로세스에서 렌더해 실행기의 결과. 코드 탓의 실패는 RuntimeError（메시지 = 출력 꼬리）."""
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    if not getattr(sys, "frozen", False):
        root = str(Path(__file__).resolve().parents[3])
        env["PYTHONPATH"] = os.pathsep.join(p for p in (root, env.get("PYTHONPATH")) if p)
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}
    with tempfile.TemporaryDirectory(prefix="nuguna-manim-", ignore_cleanup_errors=True) as tmp:
        work = Path(tmp)
        (work / "lesson.py").write_text(code, encoding="utf-8")
        with open(work / "out.log", "wb") as out, open(work / "err.log", "wb") as err:
            proc = subprocess.Popen(_command() + [str(work / "lesson.py"), str(Path(out_dir).resolve()), name],
                                    cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=out, stderr=err, **flags)
            end = time.monotonic() + timeout
            try:
                while proc.poll() is None:
                    if cancel is not None and cancel.is_set():
                        raise engines.Cancelled()
                    if time.monotonic() > end:
                        raise RuntimeError(tr("视频制作超时（{n} 秒）", n=int(timeout)))
                    time.sleep(0.2)
            finally:
                if proc.poll() is None:
                    _kill(proc)
        stdout = (work / "out.log").read_text(encoding="utf-8", errors="replace").strip()
        if proc.returncode == 0 and stdout:
            try:
                return json.loads(stdout.splitlines()[-1])
            except ValueError:
                pass
        tail = (work / "err.log").read_text(encoding="utf-8", errors="replace").strip() or stdout
        raise RuntimeError(tail[-_TAIL:] or f"exit {proc.returncode}")


def available() -> bool:
    """Windows 설치 파일에는 들어 있다. 소스로 실행하는 다른 OS 는 pip install ".[video]" 를 해야 있다."""
    return importlib.util.find_spec("manim") is not None


def _drop_sheet(result: dict, out_dir: Path) -> None:
    if result.get("sheet"):
        (Path(out_dir) / result["sheet"]).unlink(missing_ok=True)


def render(ws, fig: dict, out_dir: Path, ctx: dict) -> dict:
    """code 가 없으면 brief 로 만든다（director.py）. 실패하면 고쳐 다시, brief 로 만든 것은 화면을 한 번 살핀다.
    돌려주는 값은 Render 칸과 원본（plan, code）."""
    if not available():
        raise RuntimeError(tr("这台电脑没有安装视频工具 Manim。请安装：pip install \".[video]\""))
    cancel = ctx.get("cancel")
    code, plan, made = fig.get("code"), fig.get("plan"), False
    if not code:
        if not ctx.get("ask"):
            raise RuntimeError(tr("画图的内容不对，没法用"))
        source = director.make(fig, ctx)
        code, plan, made = source["code"], source["plan"], True
    stage = ctx.get("stage") or (lambda name: None)
    stage("render")
    for attempt in range(FIXES + 1):
        try:
            result = run_scene(code, out_dir, key({"code": code}), cancel)
            break
        except RuntimeError as e:
            fixed = director.fix(code, str(e), ctx) if attempt < FIXES and ctx.get("ask") else None
            if not fixed:
                raise
            code = fixed
    if made:
        stage("check")
        try:
            fixed = director.review(code, plan, result, out_dir, ctx)
            if fixed:
                better = run_scene(fixed, out_dir, key({"code": fixed}), cancel)
                _drop_sheet(better, out_dir)
                result, code = better, fixed
        except engines.Cancelled:
            raise
        except Exception:  # noqa: BLE001  살펴보기가 실패하면 처음 성공한 영상을 쓴다
            log.exception("동영상 살펴보기 실패")
    _drop_sheet(result, out_dir)
    out = {k: result[k] for k in RENDER if k in result}
    out["code"] = code
    if plan:
        out["plan"] = plan
    return out


add(Kind(name="manim", guide=guide, normalize=normalize, key=key, render=render, available=available))
