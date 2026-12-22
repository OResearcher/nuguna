"""문제집 모드에서 모델을 한 번 불러 하는 일: 쪽에서 문제 찾기. 채팅에 붙이는 문제 맥락도 여기서 만든다. 해설 만들기는 board/agent.py."""
from __future__ import annotations

from ..engines import engines
from . import files, normalize, pictures, prompts
from .board import store as boards


def vision(ecfg: dict) -> dict:
    """그림을 붙이는 호출에서만 openai의 vision을 켠다(chat.py와 같은 이유). 부른 쪽의 ecfg는 건드리지 않는다."""
    if ecfg.get("engine") == "openai":
        return {**ecfg, "openai": {**ecfg["openai"], "vision": True}}
    return ecfg


def scan_page(ws, n: int, ecfg: dict, by: dict, cancel, meter=None) -> None:
    ecfg, path = vision(ecfg), pictures.page_image(ws, n)
    mode = engines.image_mode(ecfg)
    look = prompts.look(mode, path.relative_to(ws.root).as_posix(), pictures.page_text(ws, n) if mode == "text" else "")
    prompt = prompts.scan(n, look, files.topics(ws), files.target(ws))
    for attempt in (1, 2):  # JSON이 깨졌으면 같은 프롬프트로 한 번만 다시 부른다
        out = engines.run(ecfg, prompt, ws.root, [path] if mode == "attached" else [], cancel, meter)
        try:
            raw = engines.parse_json(out)
            break
        except engines.EngineError:
            if attempt == 2 or (cancel is not None and cancel.is_set()):
                raise
    files.save_page(ws, n, normalize.scan(raw, n, pictures.page_chars(ws, n)), by)


def _plain(v, limit: int = 120) -> str:
    """채팅 요청에서 온 짧은 글. 글이 아니면 비우고, 줄바꿈은 공백으로."""
    return " ".join(v.split())[:limit] if isinstance(v, str) else ""


def chat_study(ws, study) -> dict | None:
    """채팅 요청의 study={problem, step, values, picked} 를 다듬는다. 틀리거나 없는 문제면 None."""
    if not isinstance(study, dict) or not files.is_pid(study.get("problem")) or not files.problem(ws, study["problem"]):
        return None
    out = {"problem": study["problem"], "step": _plain(study.get("step"), 40), "picked": _plain(study.get("picked"))}
    values = study.get("values")
    if isinstance(values, dict):
        out["values"] = {str(k)[:40]: round(float(v), 6) for k, v in list(values.items())[:20] if isinstance(v, (int, float)) and not isinstance(v, bool)}
    return {k: v for k, v in out.items() if v}


def chat_context(ws, study: dict, tools: bool = False) -> str:
    """다듬은 study → 프롬프트에 붙일 글. tools 면 nuguna 도구로 고치라고 안내한다."""
    pid = study["problem"]
    return prompts.chat_context(files.problem(ws, pid), boards.load(ws, pid), study, files.target(ws), tools)
