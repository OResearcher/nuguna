"""문제집 모드에서 모델을 부르는 곳: 쪽에서 문제 찾기, 문제별 설명, "왜?" 답하기.
계약서 5절. 끝나면 files로 저장까지 한다."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path

from ..app.i18n import tr
from ..engines import engines
from ..translate import langs
from . import files, normalize, pictures, prompts

WHY_LIMIT = 4000
WHY_HISTORY = 6  # 이어서 물을 때 함께 넘기는 앞선 질문·답 수


def _now() -> str:
    return datetime.now().astimezone().isoformat(timespec="milliseconds")


def _lang(ws) -> str:
    return langs.reply_lang((ws.load("paper") or {}).get("meta"))


def _vision(ecfg: dict) -> dict:
    """그림을 붙이는 호출에서만 openai의 vision을 켠다(chat.py와 같은 이유). 부른 쪽의 ecfg는 건드리지 않는다."""
    if ecfg.get("engine") == "openai":
        return {**ecfg, "openai": {**ecfg["openai"], "vision": True}}
    return ecfg


def _look(ws, ecfg: dict, path: Path, page: int) -> tuple[str, list[Path]]:
    """(프롬프트에 넣을 '그림 보는 법', 붙일 그림 목록)"""
    mode = engines.image_mode(ecfg)
    rel = path.relative_to(ws.root).as_posix()
    look = prompts.look(mode, rel, pictures.page_text(ws, page) if mode == "text" else "")
    return look, [path] if mode == "attached" else []


def _ask(ws, ecfg: dict, prompt: str, images: list[Path], cancel, meter):
    """모델을 부르고 JSON으로 읽는다. JSON이 깨졌으면 같은 프롬프트로 한 번만 다시 부르고, 또 깨지면 그 오류를 올린다."""
    for attempt in (1, 2):
        out = engines.run(ecfg, prompt, ws.root, images, cancel, meter)
        try:
            return engines.parse_json(out)
        except engines.EngineError:
            if attempt == 2 or (cancel is not None and cancel.is_set()):
                raise


def scan_page(ws, n: int, ecfg: dict, by: dict, cancel, meter=None) -> None:
    ecfg = _vision(ecfg)
    look, images = _look(ws, ecfg, pictures.page_image(ws, n), n)
    prompt = prompts.scan(n, look, files.topics(ws), _lang(ws))
    raw = _ask(ws, ecfg, prompt, images, cancel, meter)
    files.save_page(ws, n, normalize.scan(raw, n, pictures.page_chars(ws, n)), by)


def make_lesson(ws, pid: str, ecfg: dict, by: dict, cancel, meter=None) -> None:
    problem = files.problem(ws, pid)
    if not problem:
        raise ValueError(f"no such problem: {pid}")
    ecfg = _vision(ecfg)
    path, crop = pictures.problem_image(ws, problem)
    look, images = _look(ws, ecfg, path, problem["page"])
    known = files.concepts(ws)
    brief = [{"id": c["id"], "name": c.get("name", ""), "one": c.get("one", ""), "terms": c.get("terms", [])} for c in known.values()]
    raw = _ask(ws, ecfg, prompts.lesson(problem, brief, look, _lang(ws)), images, cancel, meter)
    body, new = normalize.lesson(raw, problem, crop, known)
    at = _now()
    lesson = {"schema": 1, "id": pid, "at": at, "by": by, **body}
    concept = None
    if new:
        concept = {"id": new["id"], "name": new["name"], "one": new["one"], "at": at, "by": by, **{k: v for k, v in new.items() if k not in ("id", "name", "one")}}
    goal = body["goal"]
    if (problem.get("answer") or {}).get("from", "") == "" and (goal["no"] or goal["text"]):
        choices = problem.get("choices") or []
        text = choices[goal["no"] - 1] if 0 < goal["no"] <= len(choices) else goal["text"]
        files.set_ai_answer(ws, pid, {"no": goal["no"], "text": text, "box": None, "from": "ai"})
    files.save_lesson(ws, lesson, concept)


def _why_scene(ws, problem_id: str, scene_id: str) -> dict:
    """"왜?"를 물은 장면. concept/<id>면 공통 개념의 장면, 아니면 문제별 설명의 장면."""
    lesson = files.load_lesson(ws, problem_id) or {}
    if scene_id.startswith("concept/"):
        concept = files.concepts(ws).get(lesson.get("concept") or "") or {}
        scenes = [*concept.get("scenes", []), concept.get("short") or {}]
        want = scene_id.split("/", 1)[1]
    else:
        scenes, want = lesson.get("scenes", []), scene_id
    return next((s for s in scenes if s.get("id") == want), {})


def _history(ws, state: dict, why_id: str, why: dict) -> list[dict]:
    """같은 문제의 앞선 질문·답(지운 것, 답 없는 것 빼고) 최근 WHY_HISTORY개, 오래된 것부터."""
    answers = files.answers(ws)
    at = why.get("at") or ""
    rows = [(w.get("at") or "", i, w) for i, w in (state.get("whys") or {}).items()
            if i != why_id and not w.get("deleted") and w.get("problem") == why.get("problem")
            and (w.get("at") or "") < at and (answers.get(i) or {}).get("text")]
    return [{"q": w.get("text") or "", "a": answers[i]["text"], "scene": (w.get("title") or "") if w.get("scene") else ""}
            for _, i, w in sorted(rows, key=lambda r: r[:2])[-WHY_HISTORY:]]


def answer_why(ws, why_id: str, ecfg: dict, by: dict, cancel, meter=None) -> None:
    state = files.load_state(ws)
    why = (state.get("whys") or {}).get(why_id)
    if not why or why.get("deleted"):
        raise ValueError(f"no such why: {why_id}")
    problem = files.problem(ws, why.get("problem") or "") or {}
    scene = _why_scene(ws, why.get("problem") or "", str(why.get("scene") or ""))
    title = (why.get("title") or "") if why.get("scene") else ""
    prompt = prompts.why(problem, scene, title, why.get("text") or "", _lang(ws), _history(ws, state, why_id, why))
    text = engines.run(ecfg, prompt, ws.root, [], cancel, meter).strip()[:WHY_LIMIT].strip()
    if not text:
        raise engines.EngineError(tr("模型没有给出回答"))
    files.save_answer(ws, why_id, text, by)
