"""문제집 모드에서 모델을 부르는 곳: 쪽에서 문제 찾기, 문제별 설명. 채팅에 붙이는 문제 맥락도 여기서 만든다.
계약서 5절. 끝나면 files로 저장까지 한다."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path

from ..app.i18n import tr
from ..engines import engines
from ..translate import langs
from . import files, normalize, pictures, prompts, visuals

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
    lang = _lang(ws)
    guide = visuals.guide((files.load_state(ws) or {}).get("settings"), lang, want=True)
    raw = _ask(ws, ecfg, prompts.lesson(problem, brief, look, lang, guide), images, cancel, meter)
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


def _scene(ws, problem_id: str, scene_id: str) -> tuple[dict, dict]:
    """(보던 장면, 공통 개념). 장면 id가 concept/<id>면 개념의 장면, 아니면 문제별 설명의 장면."""
    lesson = files.load_lesson(ws, problem_id) or {}
    concept = files.concepts(ws).get(lesson.get("concept") or "") or {}
    if scene_id.startswith("concept/"):
        scenes = [*concept.get("scenes", []), concept.get("short") or {}]
        want = scene_id.split("/", 1)[1]
    else:
        scenes, want = lesson.get("scenes", []), scene_id
    return next((s for s in scenes if s.get("id") == want), {}), concept


def chat_context(ws, study) -> tuple[dict | None, str]:
    """채팅 요청의 study={problem, scene} → (저장할 study, 프롬프트에 붙일 글). 틀리거나 없는 문제면 (None, "")."""
    if not isinstance(study, dict):
        return None, ""
    pid, scene_id = study.get("problem"), study.get("scene") or ""
    if not all(isinstance(v, str) and len(v) <= 80 for v in (pid, scene_id)):
        return None, ""
    problem = files.problem(ws, pid)
    if not problem:
        return None, ""
    scene, concept = _scene(ws, pid, scene_id)
    lang = _lang(ws)
    text = prompts.chat_context(problem, scene, concept, lang)
    lesson = files.load_lesson(ws, pid)
    if lesson:  # 설명이 있어야 고칠 수 있다. 그림 안내는 설정이 꺼져 있어도 넣는다（꺼짐은 자동 생성만 막는다）
        scenes = [(s["id"], s.get("title", "")) for s in lesson.get("scenes", []) if s.get("use") != "concept"]
        scenes += [("concept/" + s["id"], s.get("title", "")) for s in concept.get("scenes", [])]
        text += prompts.chat_edits(pid, scene_id, scenes, visuals.guide(None, lang))
    return {"problem": pid, "scene": scene_id}, text
