"""문제집 모드에서 모델을 부르는 곳: 쪽에서 문제 찾기, 문제별 설명. 채팅에 붙이는 문제 맥락도 여기서 만든다.
계약서 5절. 끝나면 files로 저장까지 한다."""
from __future__ import annotations

import base64
import json
from datetime import datetime
from pathlib import Path

from ..chat import chat_options
from ..engines import engines
from ..translate import langs
from . import files, normalize, pictures, prompts, visuals
from .teach import run

def _now() -> str:
    return datetime.now().astimezone().isoformat(timespec="milliseconds")


def _lang(ws) -> str:
    return langs.reply_lang((ws.load("paper") or {}).get("meta"))


DRAW_EFFORT = "medium"  # 추론 레벨을 고르지 않았을 때 그림과 영상에 쓸 단계. 더 높이면 몇 배 오래 걸리고 그림은 비슷하다


def drawing(ecfg: dict) -> dict:
    """추론 레벨을 고르지 않았으면 DRAW_EFFORT 로. 고른 레벨은 그대로 두고, 그 단계를 안 받는 엔진은 기본값으로 둔다."""
    name = ecfg.get("engine")
    if not isinstance(ecfg.get(name), dict) or ecfg[name].get("reasoning_effort"):
        return ecfg
    out = {**ecfg, name: dict(ecfg[name])}
    try:
        chat_options.apply(out, {"reasoning_effort": DRAW_EFFORT})
    except ValueError:
        return ecfg
    return out


def vision(ecfg: dict) -> dict:
    """그림을 붙이는 호출에서만 openai의 vision을 켠다(chat.py와 같은 이유). 부른 쪽의 ecfg는 건드리지 않는다."""
    if ecfg.get("engine") == "openai":
        return {**ecfg, "openai": {**ecfg["openai"], "vision": True}}
    return ecfg


def reply_lang(ws) -> str:
    return _lang(ws)


def see(ws, ecfg: dict, path: Path) -> tuple[str, list[Path]] | None:
    """만든 그림（ws 안）을 보는 법과 붙일 그림들. 그림을 못 보는 모델이면 None."""
    mode = engines.image_mode(vision(ecfg))
    if mode == "text":
        return None
    return prompts.look(mode, path.relative_to(ws.root).as_posix()), [path] if mode == "attached" else []


def about(ws, pid: str, scene_id: str) -> str:
    """영상의 대본을 쓰는 AI 에게 줄 장면·개념·문제의 글（4000자 이하）."""
    scene, concept = _scene(ws, pid, scene_id)
    out = {"장면": {k: scene.get(k) for k in ("title", "body", "eq")}}
    if concept:
        out["개념"] = {"name": concept.get("name"), "one": concept.get("one"), "terms": concept.get("terms"),
                     "scenes": [{k: s.get(k) for k in ("title", "body", "eq")} for s in concept.get("scenes") or [] if s.get("id") != "film"]}
    lesson = files.load_lesson(ws, pid) or {}
    if lesson.get("schema") == 2:
        out["해설"] = [{k: s.get(k) for k in ("title", "body")} for s in lesson.get("scenes") or [] if s.get("id") != "film"]
    if not scene_id.startswith("concept/"):
        problem = files.problem(ws, pid) or {}
        out = {"문제": {k: problem.get(k) for k in ("text", "choices", "answer")}, **out}  # 잘려도 문제는 남게
    return json.dumps(out, ensure_ascii=False)[:4000]


def film_context(ws, pid: str, scene_id: str) -> dict:
    """영상의 대본이 더 알아야 하는 것: 이미 영상이 있는 다른 개념(known)과 문제의 정답 글(answer. 개념 영상이면 "")."""
    mine = (files.load_lesson(ws, pid) or {}).get("concept") or ""
    known = [{k: c.get(k) or "" for k in ("id", "name", "one")} for cid, c in files.concepts(ws).items() if cid != mine and visuals.has_film(c)]
    if scene_id.startswith("concept/"):
        return {"known": known, "answer": ""}
    problem = files.problem(ws, pid) or {}
    answer, choices = problem.get("answer") or {}, problem.get("choices") or []
    no = answer.get("no") or 0
    return {"known": known, "answer": str(answer.get("text") or (choices[no - 1] if 0 < no <= len(choices) else ""))}


def _look(ws, ecfg: dict, path: Path, page: int) -> tuple[str, list[Path]]:
    """(프롬프트에 넣을 '그림 보는 법', 붙일 그림 목록)"""
    mode = engines.image_mode(ecfg)
    rel = path.relative_to(ws.root).as_posix()
    look = prompts.look(mode, rel, pictures.page_text(ws, page) if mode == "text" else "")
    return look, [path] if mode == "attached" else []


def _ask(ws, ecfg: dict, prompt: str, images: list[Path], cancel, meter, stage="model"):
    """모델을 부르고 JSON으로 읽는다. JSON이 깨졌으면 같은 프롬프트로 한 번만 다시 부르고, 또 깨지면 그 오류를 올린다."""
    for attempt in (1, 2):
        if hasattr(meter, "attempt"):
            meter.attempt(stage)
        out = engines.run(ecfg, prompt, ws.root, images, cancel, meter)
        try:
            return engines.parse_json(out)
        except engines.EngineError:
            if attempt == 2 or (cancel is not None and cancel.is_set()):
                raise


def scan_page(ws, n: int, ecfg: dict, by: dict, cancel, meter=None) -> None:
    ecfg = vision(ecfg)
    look, images = _look(ws, ecfg, pictures.page_image(ws, n), n)
    prompt = prompts.scan(n, look, files.topics(ws), _lang(ws))
    raw = _ask(ws, ecfg, prompt, images, cancel, meter)
    files.save_page(ws, n, normalize.scan(raw, n, pictures.page_chars(ws, n)), by)


def _asker(ws, ecfg: dict, images: list[Path], cancel, meter):
    """teach 엔진에 넘기는 부르기: (프롬프트, 책의 문제 그림을 붙이나) → 읽은 JSON."""
    return lambda prompt, with_page, stage="model": _ask(ws, ecfg, prompt, images if with_page else [], cancel, meter, stage)


def _structured(ws) -> bool:
    return files.load_state(ws).get("settings", {}).get("structured", True)


def make_lesson(ws, pid: str, ecfg: dict, by: dict, cancel, meter=None, tell=None) -> None:
    """문제 하나의 해설. 기본은 검증된 원고와 그림을 함께 저장하고 설정에 따라 기존 생성기를 쓴다."""
    problem = files.problem(ws, pid)
    if not problem:
        raise ValueError(f"no such problem: {pid}")
    ecfg = vision(ecfg)
    path, crop = pictures.problem_image(ws, problem)
    look, images = _look(ws, ecfg, path, problem["page"])
    args = (ws, pid, problem, _asker(ws, ecfg, images, cancel, meter), look, crop, _lang(ws), by, cancel, tell)
    if _structured(ws):
        from .teach import lesson as structured
        lesson = structured.make(*args, at=_now(), image=path)
    else:
        lesson = run.make(*args, at=_now(), sketch=_asker(ws, drawing(ecfg), [], cancel, meter))
    goal = lesson["goal"]
    if (problem.get("answer") or {}).get("from", "") == "" and (goal["no"] or goal["text"]):
        files.set_ai_answer(ws, pid, {"no": goal["no"], "text": goal["text"], "box": None, "from": "ai"})
    if visuals.settings((files.load_state(ws) or {}).get("settings"))["manim"]:  # 설정에서 영상을 켰을 때만
        visuals.lesson_film(ws, pid)


def check_figures(ws, pid: str, ecfg: dict, cancel, meter=None, tell=None) -> None:
    """화면이 찍어 보낸 그림을 글과 함께 보고 다른 곳을 고친다. 그림을 못 보는 모델이면 화면이 잰 것（겹침·잘림）만 고친다."""
    ecfg = drawing(vision(ecfg))
    mode, folder = engines.image_mode(ecfg), files.folder(ws) / "work" / f"lesson-{pid}"

    def ask_pictures(pictures: list[tuple[int, str]], prompt):
        paths = []
        for n, png in pictures:
            path = folder / f"see-{n:02d}.png"
            path.write_bytes(base64.b64decode(png))
            paths.append((n, path))
        if mode == "claude":
            rows, see = [(n, f"`{p.relative_to(ws.root).as_posix()}`") for n, p in paths], "먼저 파일 읽기 도구로 현재 폴더의 아래 그림을 모두 보세요. 다른 파일은 읽지 않습니다. [번호]가 장면 번호입니다."
        else:
            rows, see = [(n, f"첨부한 {k}번째 그림") for k, (n, _) in enumerate(paths, 1)], "첨부한 그림을 모두 보세요. [번호]가 장면 번호입니다."
        return _ask(ws, ecfg, prompt(rows, see), [p for _, p in paths] if mode == "attached" else [], cancel, meter, "look")

    run.check_figures(ws, pid, None if mode == "text" else ask_pictures, _asker(ws, ecfg, [], cancel, meter), _lang(ws), tell)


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


def _plain(v) -> str:
    """채팅 요청에서 온 짧은 글. 글이 아니면 비우고, 줄바꿈은 공백으로, 120자까지."""
    return " ".join(v.split())[:120] if isinstance(v, str) else ""


def chat_context(ws, study, tools: bool = False, shot: str = "") -> tuple[dict | None, str]:
    """채팅 요청의 study={problem, scene, at, step} → (저장할 study, 프롬프트에 붙일 글). tools 면 nuguna 도구로 고치라고 안내한다. 틀리거나 없는 문제면 (None, "")."""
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
    where = {k: _plain(study.get(k)) for k in ("at", "step")}  # 몇 번째 장면·어느 단계인지
    text = prompts.chat_context(problem, scene, concept, lang, **where, shot=shot)  # shot: 그림 사진을 보는 길（prompts.chat_context）
    lesson = files.load_lesson(ws, pid)
    if lesson:  # 설명이 있어야 고칠 수 있다. 그림 안내는 설정이 꺼져 있어도 넣는다（꺼짐은 자동 생성만 막는다）
        scenes = [(s["id"], s.get("title", "")) for s in lesson.get("scenes", []) if s.get("use") != "concept"]
        scenes += [("concept/" + s["id"], s.get("title", "")) for s in concept.get("scenes", [])]
        details = lesson.get("explanation")
        if details:
            step = details.get("steps", {}).get(scene_id)
            if step:
                text += "\n이 단계의 근거: " + json.dumps(step, ensure_ascii=False)
        text += prompts.chat_edits(pid, scene_id, scenes, "" if details else visuals.guide(None, lang),
                                   tools, lesson.get("colors"), compact=bool(details))
    return {"problem": pid, "scene": scene_id, **{k: v for k, v in where.items() if v}}, text
