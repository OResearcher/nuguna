"""Manim 종류: brief → 대본 → 코드 → 동영상. 엔진의 계약은 film/__init__.py, 종류의 계약은 visuals/__init__.py.
코드는 확인 없이 실행하되 별도 프로세스(manim_run)에서, 임시 폴더와 제한 시간 안에서 돈다."""
from __future__ import annotations

import importlib.util
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from ...app.i18n import tr
from ...app.log import log
from ...engines import engines
from . import RENDER, Kind, add, fingerprint, manim_run
from .film import checks, coding, pipeline, scripting
from .film.model import Issue, Script, weight

MAX_CODE = 60_000  # 바이트
TIMEOUT = 600  # 초
DRY_TIMEOUT = 120
FIXES = 2  # 실행이 실패했을 때 고쳐 달라고 하는 횟수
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
    if fig.get("rise"):
        if fig["rise"].get("kind") == "trace":
            from . import trace_movie
            return fingerprint("trace", trace_movie.SCENE, fig["rise"])
        from .rl_movie import SCENE
        return fingerprint("rl", SCENE, fig["rise"])
    if fig.get("code"):  # 예전 저장본의 key 가 그대로여야 한다
        return fingerprint("manim", fig["code"])
    return fingerprint("manim", "brief", fig.get("brief") or {})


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


def run_scene(code: str, out_dir: Path, name: str, cancel=None, timeout: float = TIMEOUT, mode: tuple = (), files: dict | None = None) -> dict:
    """code 를 별도 프로세스에서 렌더(mode 가 ("--dry",) 면 시운전)해 실행기의 결과. files 는 작업 폴더에 넣어 줄 JSON {이름: 값}.
    코드 탓의 실패는 RuntimeError(메시지 = 출력 꼬리)."""
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    if not getattr(sys, "frozen", False):
        root = str(Path(__file__).resolve().parents[3])
        env["PYTHONPATH"] = os.pathsep.join(p for p in (root, env.get("PYTHONPATH")) if p)
    # 물체의 셈은 작은 행렬이라 수학 라이브러리가 스레드를 여럿 띄우면 오히려 느리다
    env.update({n: "1" for n in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS")})
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}
    with tempfile.TemporaryDirectory(prefix="nuguna-manim-", ignore_cleanup_errors=True) as tmp:
        work = Path(tmp)
        (work / "lesson.py").write_text(code, encoding="utf-8")
        for file, value in (files or {}).items():
            (work / file).write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
        with open(work / "out.log", "wb") as out, open(work / "err.log", "wb") as err:
            proc = subprocess.Popen([*manim_run._command(), *mode, str(work / "lesson.py"), str(Path(out_dir).resolve()), name],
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


class Film:
    """영상 한 편을 만드는 동안의 상태. 단계(plan → write → render)는 pipeline 이 차례로 부른다."""

    def __init__(self, ws, fig: dict, out_dir: Path, ctx: dict):
        self.ws, self.fig, self.out_dir, self.ctx = ws, fig, Path(out_dir), ctx
        self.code: str | None = fig.get("code")
        self.script = Script.from_json(fig.get("plan"))
        self.seen: dict = {}             # 시운전이 본 것
        self.left: list[Issue] = []      # 고치지 못하고 남은 대본의 문제
        self.result: dict = {}

    # ---------- 단계 ----------

    def plan(self) -> None:
        """대본. 기계 검증에 걸린 것이 있으면 그것만 한 번 고친다."""
        script = scripting.write(self.fig, self.ctx)
        issues = self._check(script)
        if issues:
            better = scripting.mend(script, issues, self.ctx)
            left = self._check(better)
            if weight(left) < weight(issues):
                script, issues = better, left
        self.script, self.left = script, issues

    def write(self) -> None:
        """끝까지 도는 코드. 새로 쓴 코드는 장의 경계 화면을 보고 한 번 고친다."""
        fresh = not self.code
        code, seen, issues = self._trial(self.code or coding.write(self.script, self.ctx))
        if fresh:
            try:
                code, seen, issues = self._review(code, seen, issues)
            except engines.Cancelled:
                raise
            except Exception:  # noqa: BLE001  살펴보기가 실패하면 끝까지 돈 코드를 쓴다
                log.exception("동영상 살펴보기 실패")
        self._drop(seen)
        self.code, self.seen = code, seen

    def render(self) -> None:
        """장마다 함께 그린다. 영상의 좌표로 다시 본 문제가 result["issues"] 다."""
        self.result = run_scene(self.code, self.out_dir, key({"code": self.code}), self.ctx.get("cancel"), files=self._files(dry=self.seen))

    # ---------- 속 ----------

    def _check(self, script: Script) -> list[Issue]:
        return checks.run("script", checks.Subject(script=script, answer=self.ctx.get("answer") or ""))

    def _files(self, **more) -> dict:
        """실행기에게 줄 것: script.json, dry.json"""
        return {f"{k}.json": v for k, v in {"script": self.script and self.script.to_json(), **more}.items() if v}

    def _trial(self, code: str) -> tuple[str, dict, list[Issue]]:
        """끝까지 도는 코드가 될 때까지 고친다 → (코드, 시운전이 본 것, 문제)."""
        for attempt in range(FIXES + 1):
            flaws = checks.run("code", checks.Subject(script=self.script, code=code))
            try:
                seen = run_scene(code, self.out_dir, key({"code": code}), self.ctx.get("cancel"), DRY_TIMEOUT, ("--dry",), self._files())
                return code, seen, flaws + [Issue.from_json(i) for i in seen.get("issues") or []]
            except RuntimeError as e:
                error = "\n".join([str(e), *(f"- {i.what}" for i in flaws)])
                fixed = coding.mend(code, error, self.ctx) if attempt < FIXES and self.ctx.get("ask") else None
                if not fixed:
                    raise
                code = fixed
        raise AssertionError

    def _review(self, code: str, seen: dict, issues: list[Issue]) -> tuple[str, dict, list[Issue]]:
        """경계 화면을 AI 가 한 번 본다. 고친 것이 돌지 않거나 나빠지면 앞의 것을 쓴다."""
        sheet = self._sheet(seen)
        try:
            fixed = coding.review(code, self.script, issues, sheet, self.ctx)
        finally:
            if sheet:
                sheet.unlink(missing_ok=True)
        if not fixed:
            return code, seen, issues
        try:
            better = self._trial(fixed)
        except RuntimeError as e:
            log.warning("고친 동영상이 돌지 않아 앞의 것을 씁니다: %s", str(e)[-300:])
            return code, seen, issues
        if weight(better[2]) <= weight(issues):
            return better
        self._drop(better[1])
        return code, seen, issues

    def _sheet(self, seen: dict) -> Path | None:
        """경계 화면을 AI 가 읽을 수 있는 study/work 로 옮긴다."""
        made = self.out_dir / seen["sheet"] if seen.get("sheet") else None
        if not made or not made.is_file():
            return None
        work = self.out_dir.parent / "work"
        work.mkdir(parents=True, exist_ok=True)
        return Path(shutil.move(str(made), work / made.name))

    def _drop(self, seen: dict) -> None:
        if seen.get("sheet"):
            (self.out_dir / seen["sheet"]).unlink(missing_ok=True)


def render(ws, fig: dict, out_dir: Path, ctx: dict) -> dict:
    """code 가 없으면 brief 로 만든다. 돌려주는 값은 Render 칸과 원본(plan, code)."""
    if not available():
        raise RuntimeError(tr("这台电脑没有安装视频工具 Manim。请安装：pip install \".[video]\""))
    if fig.get("rise"):
        if fig["rise"].get("kind") == "trace":
            from . import trace_movie
            return trace_movie.render(fig["rise"], out_dir, key(fig), ctx.get("cancel"))
        from . import rl_movie
        return rl_movie.render(fig["rise"], out_dir, key(fig), ctx.get("cancel"))
    if not fig.get("code") and not ctx.get("ask"):
        raise RuntimeError(tr("画图的内容不对，没法用"))
    film, t0 = Film(ws, fig, out_dir, ctx), time.monotonic()
    stages = [pipeline.Stage("plan", film.plan)] if not fig.get("code") else []
    took = pipeline.run([*stages, pipeline.Stage("code", film.write), pipeline.Stage("render", film.render)], ctx.get("stage"), ctx.get("cancel"))
    issues = [*film.left, *(Issue.from_json(i) for i in film.result.get("issues") or [])]
    log.info("동영상 %s %.0f초: %s, 영상 %.0f초, 남은 문제 %d", ctx.get("scene") or "", time.monotonic() - t0,
             " ".join(f"{k} {v:.0f}" for k, v in took.items()), film.result.get("dur") or 0, len(issues))
    out = {k: film.result[k] for k in RENDER if k in film.result}
    out |= {"issues": [i.to_json() for i in issues], "code": film.code}
    if film.script:
        out["plan"] = film.script.to_json()
    return out


add(Kind(name="manim", guide=guide, normalize=normalize, key=key, render=render, available=available))
