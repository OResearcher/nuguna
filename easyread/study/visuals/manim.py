"""Manim 종류: AI 가 쓴 장면 코드 → 단계별 동영상. 담당: W1. 계약은 visuals/__init__.py.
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
from ...engines import engines
from . import Kind, add, fingerprint

MAX_CODE = 20_000  # 바이트
TIMEOUT = 300  # 초
_TAIL = 1500
_HAS_LESSON = re.compile(r"^class\s+Lesson\b", re.M)

EXAMPLE = """from manim import *
from nuguna_manim import *

class Lesson(Scene):
    def construct(self):
        self.next_section("switch on")
        axes = Axes(x_range=[0, 5], y_range=[0, 1.2], x_length=9, y_length=4, color=INK)
        self.play(Create(axes))
        self.next_section("rises")
        curve = axes.plot(lambda t: 1 - np.exp(-t), color=NG_BLUE)
        self.play(Create(curve), run_time=3)
        self.next_section("formula")
        eq = Formula(r"i(t)=I(1-e^{-t/\\tau})").to_edge(UP)
        self.play(FadeIn(eq))
        self.wait(1)"""


def _rules() -> str:
    return """- 코드는 `class Lesson(Scene):` 하나에 construct 를 씁니다. 이름은 꼭 Lesson 입니다.
- 단계마다 그 앞에 self.next_section("짧은 이름")을 부릅니다. 단계 수는 장면 글에서 말하는 걸음과 맞춥니다. 각 단계에는 self.play 나 self.wait 가 있어야 합니다.
- 전체 길이는 40초 이하입니다.
- Tex, MathTex, DecimalNumber, Integer, 축의 include_numbers 처럼 LaTeX 가 필요한 것은 쓰지 않습니다. 수식은 Formula(r"...") 로, 글자는 T("...", font_size=32) 로 씁니다.
- 바탕은 흰색, 기본 글자와 선은 짙은 색입니다. 색은 INK MUTED NG_BLUE NG_RED NG_GREEN NG_ORANGE NG_PURPLE 를 씁니다（WHITE, YELLOW 는 안 보입니다）.
- 화면은 16:9（가로 14.2, 세로 8 단위）입니다. 글자와 도형이 밖으로 나가거나 겹치지 않게 놓습니다.
- 그림·소리 같은 바깥 파일, 네트워크, os·subprocess 는 쓰지 않습니다."""


def guide(lang: str) -> str:
    return f"""# 동영상 그림 (fig kind "manim")
값이 자라고 줄어듦, 전류·물이 흐름, 도형이 바뀜, 식이 한 걸음씩 바뀜처럼 움직임으로 보면 쉬워지는 것을 보여 줄 때 씁니다. 문제 하나에 많아야 2 장면.
모양: {{"kind":"manim","alt":"동영상이 보여 주는 것을 한두 문장으로","code":"<Python 코드 문자열>"}}
code 는 Manim Community 장면입니다. 화면에 나오는 글자는 모두 {lang}로 씁니다.
{_rules()}
예（code 의 내용. JSON 에서는 줄바꿈과 \\ 를 이스케이프합니다）
{EXAMPLE}"""


def fix_prompt(error: str, source: str) -> str:
    return f"""아래 Manim 장면 코드가 렌더에서 실패했습니다. 같은 내용을 보여 주도록 고친 코드 전체만 답합니다. 설명은 쓰지 않습니다.
{_rules()}

# 오류
{error}

# 코드
{source}"""


def _unfence(text: str) -> str:
    """AI 답에서 코드만."""
    m = re.search(r"```[\w-]*[ \t]*\r?\n(.*?)\r?\n```", text, re.S)
    return (m.group(1) if m else text).strip()


def normalize(fig: dict) -> dict | None:
    code = fig.get("code")
    if not isinstance(code, str) or len(code.encode("utf-8", "replace")) > MAX_CODE or not _HAS_LESSON.search(code):
        return None
    alt = fig.get("alt")
    return {"kind": "manim", "alt": alt.strip()[:500] if isinstance(alt, str) else "", "code": code}


def key(fig: dict) -> str:
    return fingerprint("manim", fig.get("code") or "")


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
    """code 를 별도 프로세스에서 렌더해 {"file", "sections"}. 코드 탓의 실패는 RuntimeError（메시지 = 출력 꼬리）."""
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


def render(ws, fig: dict, out_dir: Path, ctx: dict) -> dict:
    """실패하면 ctx["fix"] 로 한 번만 고쳐 다시. 고쳐서 성공하면 "code"도 돌려준다."""
    if not available():
        raise RuntimeError(tr("这台电脑没有安装视频工具 Manim。请安装：pip install \".[video]\""))
    cancel, fix = ctx.get("cancel"), ctx.get("fix")
    try:
        return run_scene(fig["code"], out_dir, key(fig), cancel)
    except RuntimeError as e:
        if not fix:
            raise
        fixed = normalize({**fig, "code": _unfence(fix(str(e), fig["code"]))})
        if not fixed:
            raise
    return {**run_scene(fixed["code"], out_dir, key(fixed), cancel), "code": fixed["code"]}


add(Kind(name="manim", guide=guide, normalize=normalize, key=key, render=render, fix_prompt=fix_prompt, available=available))
