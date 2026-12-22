"""풀이를 먼저 검증하고 한 번에 공개하는 해설 경로."""
from __future__ import annotations

import hashlib

from ...app.i18n import tr
from ...engines import engines
from ...library import store
from .. import files, normalize, visuals
from . import experiments, laplace, narrative, rl, run, write


class LessonError(ValueError):
    """진단 내용은 로그에, 사용자가 할 수 있는 일은 작업 목록에 남긴다."""

    def __init__(self, detail, message):
        super().__init__(detail)
        self.user_message = message


class _Work(run.Work):
    """실제 실행 중인 단계 이름만 모델 계측에 넘긴다."""

    stage = "plan"

    def step(self, name, make):
        self.stage = name
        return super().step(name, make)


def _normalize_figure(fig, flow):
    if not isinstance(fig, dict) or fig.get("kind") not in narrative._allowed_kinds(flow):
        return None
    try:
        return normalize.figure(fig)
    except (ValueError, TypeError, KeyError, OverflowError):
        return None


def _check_current(ws, pid, original, problem):
    if files.load_lesson(ws, pid) != original or files.problem(ws, pid) != problem:
        raise ValueError("Problem or lesson changed during generation. Please try again.")


def make(ws, pid, problem, ask, see, crop, lang, by, cancel, tell, at, image):
    """완성된 읽기용 본문과 근거를 같은 판본에 고정한다."""
    original = files.load_lesson(ws, pid)
    flow = visuals.settings(files.load_state(ws).get("settings")).get("archify", False)
    key = visuals.fingerprint("explanation-3", run.key_of(problem, by, lang), problem, flow, crop,
                              hashlib.sha256(image.read_bytes()).hexdigest() if image else "")
    work = _Work(ws, pid, key)
    tell = tell or (lambda *args: None)
    tell("write", 0, 0)
    local = (laplace.build(problem) or rl.build(problem, "한국어")) if "한국어" in lang else None

    def request(prompt, with_page):
        if cancel is not None and cancel.is_set():
            raise engines.Cancelled()
        return ask(prompt, with_page, work.stage)

    try:
        result = local or narrative.build(problem, request, see, lang, flow, work)
    except ValueError as exc:
        if work.stage == "plan":
            work.clear()
        else:
            raise LessonError(str(exc), tr("讲解格式不完整。请重试，已完成的步骤会保留。")) from exc
        raise
    text, guide, details = result
    if cancel is not None and cancel.is_set():
        raise engines.Cancelled()
    lesson = {"schema": 2, "id": pid, "at": at, "by": by,
              **write.lesson(problem, text, guide, crop)}
    details = dict(details, fingerprint=key)
    figures = details.pop("figures", {})
    for scene in lesson["scenes"]:
        fig = figures.get(scene["id"])
        scene["fig"] = _normalize_figure(fig, flow)
        if fig and not scene["fig"]:
            details.setdefault("warnings", []).append(f"Invalid figure: {scene['id']}")
    experiments.attach(problem, details, lang, lesson["scenes"])
    lesson["explanation"] = details
    if not lesson["check"]["same"]:
        work.clear()
        raise ValueError(lesson["check"]["note"] or "Answer mismatch")
    if details.get("issues"):
        # 다음 요청은 검증된 계획부터 새 원고를 쓴다. 실패한 수정 결과는 다시 재생하지 않는다.
        plan = work.load("plan")
        work.clear()
        if plan:
            work.save("plan", plan)
            work.save("feedback", details["issues"])
        raise LessonError("; ".join(details["issues"]), tr("讲解还有没讲清的地方，未保存。请重试，会根据检查结果重新撰写。"))
    # 잠금 안에서 직전 판본과 문제를 다시 확인한다. 저장이 끝나기 전에는 옛 해설을 계속 읽을 수 있다.
    with store.dir_lock(files.folder(ws)):
        _check_current(ws, pid, original, problem)
        if cancel is not None and cancel.is_set():
            raise engines.Cancelled()
        run._keep_old(ws, pid)
        path = files._lesson_path(ws, pid)
        path.parent.mkdir(exist_ok=True)
        store.write_json_atomic(path, lesson)
    work.clear()
    tell("draw", 0, 0)
    return lesson
