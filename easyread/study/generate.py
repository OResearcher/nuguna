"""문제집 모드에서 모델을 한 번 불러 하는 일: 쪽에서 문제 찾기. 채팅에 붙이는 문제 맥락도 여기서 만든다. 해설 만들기는 board/agent.py."""
from __future__ import annotations

from ..engines import engines
from ..app.i18n import tr
from . import files, normalize, pictures, prompts, reread


def vision(ecfg: dict) -> dict:
    """그림을 붙이는 호출에서만 openai의 vision을 켠다(chat.py와 같은 이유). 부른 쪽의 ecfg는 건드리지 않는다."""
    if ecfg.get("engine") == "openai":
        return {**ecfg, "openai": {**ecfg["openai"], "vision": True}}
    return ecfg


def _ask(ws, ecfg: dict, path, text, write, cancel, meter):
    """그림 하나를 보이고 JSON 을 받는다. text: 그림을 못 보는 모델에게 줄 글자를 만드는 함수. write: 그림을 보는 법 → 프롬프트."""
    ecfg = vision(ecfg)
    mode = engines.image_mode(ecfg)
    prompt = write(prompts.look(mode, path.relative_to(ws.root).as_posix(), text() if mode == "text" else ""))
    for attempt in (1, 2):  # JSON이 깨졌으면 같은 프롬프트로 한 번만 다시 부른다
        out = engines.run(ecfg, prompt, ws.root, [path] if mode == "attached" else [], cancel, meter)
        try:
            return engines.parse_json(out)
        except engines.EngineError:
            if attempt == 2 or (cancel is not None and cancel.is_set()):
                raise


def scan_page(ws, n: int, ecfg: dict, by: dict, cancel, meter=None) -> None:
    """쪽 하나에서 문제를 찾는다. 이미 찾은 쪽이면 결과는 확인을 기다린다（reread.py）."""
    raw = _ask(ws, ecfg, pictures.page_image(ws, n), lambda: pictures.page_text(ws, n),
               lambda see: prompts.scan(n, see, files.topics(ws), files.target(ws)), cancel, meter)
    reread.found(ws, n, normalize.scan(raw, n, pictures.page_chars(ws, n)), by)


def read_problem(ws, key: str, ask: dict, ecfg: dict, by: dict, cancel, meter=None) -> None:
    """잡아 준 자리만 크게 잘라 다시 읽는다. ask: reread.asks 의 값. 결과는 확인을 기다린다."""
    places = pictures.spots(ask)
    path = ws.root / "study" / "work" / f"read-{key}.jpg"
    layout = pictures.cut(ws, places, path, 4.0, .004)  # 옆 문제의 글이 딸려 들어가지 않게 바짝 자른다
    one = ask["kind"] == "problem" or bool(ask["more"])
    raw = _ask(ws, ecfg, path, lambda: pictures.text_in(ws, places),
               lambda see: prompts.read(see, files.topics(ws), files.target(ws), one, ask["hint"]), cancel, meter)
    got = normalize.read(raw, ask, one, lambda box: pictures.back(layout, box))
    if not got:
        raise ValueError(tr("这个范围里没有读到题目"))
    reread.hold(ws, key, ask["kind"], got, by, ask["hint"])


