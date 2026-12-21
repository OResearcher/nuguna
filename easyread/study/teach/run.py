"""해설 만들기의 차례. 글 → 검사와 길잡이 → 저장（글을 먼저 보여 준다）→ 무대 → 장면 그림 → 그려진 그림 보기.

단계의 결과는 study/work/lesson-<문제>/<단계>.json 에 남긴다. 같은 문제·모델·규칙이면 다시 부르지 않으므로,
취소하거나 앱이 꺼져도 멈춘 곳부터 이어 한다. 다 끝나면 지운다.
"""
from __future__ import annotations

import shutil
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable

from ...app.log import log
from ...engines import engines
from ...library import store
from .. import files, visuals
from . import check, draw, look, parts, rules, write

DRAWERS = 4  # 나란히 그리는 장면 수
_drawing = threading.BoundedSemaphore(DRAWERS)  # 해설 두 개를 함께 만들어도 모델을 이만큼만 나란히 부른다
OLD_KEEP = 3  # 문제마다 남기는 이전 해설 수


class Work:
    """단계 결과를 남기는 곳. key 가 다르면（문제·모델·규칙이 바뀜）없는 것으로 본다."""

    def __init__(self, ws, pid: str, key: str):
        self.dir, self.key = files.folder(ws) / "work" / f"lesson-{pid}", key

    def load(self, name: str):
        saved = store.read_json(self.dir / f"{name}.json")
        return saved["out"] if isinstance(saved, dict) and saved.get("key") == self.key and "out" in saved else None

    def save(self, name: str, out) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        store.write_json_atomic(self.dir / f"{name}.json", {"key": self.key, "out": out})

    def step(self, name: str, make: Callable):
        got = self.load(name)
        if got is None:
            got = make()
            self.save(name, got)
        return got

    def clear(self) -> None:
        shutil.rmtree(self.dir, ignore_errors=True)


def _parallel(jobs: list[Callable], size: int = DRAWERS) -> list:
    """나란히 부르고 차례대로 돌려준다. 하나가 실패하면 나머지를 기다린 뒤 그 오류를 올린다."""
    if not jobs:
        return []
    with ThreadPoolExecutor(min(size, len(jobs))) as pool:
        futures = [pool.submit(j) for j in jobs]
    return [f.result() for f in futures]


def key_of(problem: dict, by: dict, lang: str) -> str:
    return store.text_hash(visuals.fingerprint({k: problem.get(k) for k in ("text", "choices", "answer", "boxes")}, by, lang, rules.VERSION))


def _keep_old(ws, pid: str) -> None:
    """지금 해설을 study/old/<문제>/ 에 옮겨 적는다（새 해설로 덮기 바로 전에）."""
    now = files.load_lesson(ws, pid)
    if not now:
        return
    folder = files.folder(ws) / "old" / pid
    folder.mkdir(parents=True, exist_ok=True)
    name = "".join(c for c in str(now.get("at") or store.now_iso()) if c.isdigit())[:17] or "0"
    store.write_json_atomic(folder / f"{name}.json", now)
    for path in sorted(folder.glob("*.json"))[:-OLD_KEEP]:
        path.unlink(missing_ok=True)


# ---------- 글 ----------

def text_of(problem: dict, ask: Callable, see: str, lang: str, flow: bool, work: Work) -> tuple[dict, dict]:
    """(검사까지 끝난 글, 길잡이). ask(프롬프트, 그림을 붙이나) → 읽은 JSON. see 는 책의 그림을 보는 법."""
    text = work.step("write", lambda: write.scenes(ask(write.scenes_prompt(problem, see, lang, flow), True), flow))
    items = text["scenes"]
    wrong, guide = _parallel([
        lambda: work.step("facts", lambda: check.facts(ask(check.facts_prompt(problem, write.numbered(items)), False), items)),
        lambda: work.step("outline", lambda: write.outline(ask(write.outline_prompt(problem, text, see, lang), True), len(items)))])
    found = wrong + check.by_code(items, guide["terms"])
    if found:
        text = work.step("repair", lambda: {**text, "scenes": check.repaired(items, ask(check.repair_prompt(items, found, lang), False), found)})
    return text, guide


# ---------- 그림 ----------

def _put(ws, pid: str, sid: str, fig: dict | None, was: Callable[[dict | None], bool]) -> bool:
    """그 장면의 그림을 바꾼다. 그사이 사람이나 채팅이 고쳤으면（was 가 거짓）그대로 둔다."""
    done = False

    def apply(lesson: dict):
        nonlocal done
        for s in lesson.get("scenes") or []:
            if s.get("id") == sid and was(s.get("fig")):
                s["fig"], done = fig, True
        return lesson if done else None
    files.update_lesson(ws, pid, apply)
    return done


def _waiting(fig) -> bool:
    return isinstance(fig, dict) and fig.get("kind") == "wait"


def _draw_one(n: int, text: dict, stage: dict, kit: dict, ask: Callable, lang: str) -> dict:
    """장면 하나 → {"fig": 저장할 그림 또는 None, "src": 부품 표시가 그대로인 답}. 코드가 문제를 찾으면 한 번만 고친다."""
    placed = stage["scenes"].get(str(n), {})
    with _drawing:
        raw = ask(draw.scene_prompt(text, n, placed, kit, lang), False)
    fig, bad = draw.figure(raw, placed, kit)
    if bad:
        with _drawing:
            again = ask(draw.fix_prompt(text, n, placed, kit, lang, draw._json(raw), bad), False)
        fig2, bad2 = draw.figure(again, placed, kit)
        if fig2 and (not fig or len(bad2) < len(bad)):
            raw, fig = again, fig2
    return {"fig": fig, "src": raw if fig else None}


def figures(ws, pid: str, text: dict, ids: list[str], ask: Callable, lang: str, by: dict, work: Work, tell: Callable, cancel) -> None:
    """기다리는 장면마다 그림을 그려 하나씩 저장한다."""
    todo = [n for n, s in enumerate(text["scenes"], 1) if draw.drawable(s)]
    tell("draw", 0, len(todo))  # 글은 이미 저장돼 있다. 화면은 이 말을 듣고 글을 불러온다
    kit = parts.load(ws)
    if any(text["scenes"][n - 1]["as"] == "picture" for n in todo):
        stage = work.step("stage", lambda: draw.stage(ask(draw.stage_prompt(text, kit), False), kit, len(text["scenes"])))
    else:
        stage = {"parts": [], "scenes": {}}
    parts.save(ws, stage["parts"], by)
    kit = {**kit, **{p["id"]: p for p in stage["parts"]}}
    used = {o["part"] for here in stage["scenes"].values() for o in here.values()} | {p["id"] for p in stage["parts"]}
    kit = {k: p for k, p in kit.items() if k in used}  # 이 해설과 상관없는 부품까지 보여 주지 않는다
    work.save("kit", kit)
    done, lock = 0, threading.Lock()

    def one(n: int) -> None:
        nonlocal done
        try:
            got = work.step(f"fig-{n:02d}", lambda: _draw_one(n, text, stage, kit, ask, lang))
        except engines.Cancelled:
            raise
        except Exception:  # noqa: BLE001  그림 하나가 안 되어도 해설은 볼 수 있다
            if cancel is not None and cancel.is_set():
                raise engines.Cancelled() from None
            log.exception("장면 그림 실패 %s [%d]", pid, n)
            got = {"fig": None}
        _put(ws, pid, ids[n - 1], got["fig"], _waiting)
        with lock:
            done += 1
            tell("draw", done, len(todo))
    _parallel([lambda n=n: one(n) for n in todo])


def seen_kinds(lesson: dict) -> list[str]:
    """그림 판（svg·graph）이 있는 장면 id. 표·계산은 글이라 찍어 볼 것이 없다."""
    return [s["id"] for s in lesson.get("scenes") or [] if isinstance(s.get("fig"), dict) and s["fig"].get("kind") in ("svg", "graph")]


# ---------- 전체 ----------

def make(ws, pid: str, problem: dict, ask: Callable, see: str, crop: list[float], lang: str, by: dict, cancel, tell: Callable | None = None, at: str = "",
         sketch: Callable | None = None) -> dict:
    """해설 하나를 만들어 저장한다. ask(프롬프트, 책 그림을 붙이나) → 읽은 JSON. sketch 는 그림에 쓰는 ask（없으면 ask）. tell(단계, 끝난 수, 전체 수)."""
    tell = tell or (lambda *a: None)
    flow = visuals.settings((files.load_state(ws) or {}).get("settings")).get("archify", False)
    work = Work(ws, pid, key_of(problem, by, lang))
    if work.load("done"):  # 끝까지 만든 것의 자취면 처음부터 새로 만든다
        work.clear()
    tell("write", 0, 0)
    text, guide = text_of(problem, ask, see, lang, flow, work)
    lesson = {"schema": 2, "id": pid, "at": at or store.now_iso(), "by": by, **write.lesson(problem, text, guide, crop)}
    begun = files.load_lesson(ws, pid)
    if not (begun and begun.get("at") == work.load("saved")):  # 그림을 그리다 멈췄던 해설이면 그린 것을 살려 이어 한다
        _keep_old(ws, pid)
        files.save_lesson(ws, lesson, None)
        work.save("saved", lesson["at"])
        begun = lesson
    figures(ws, pid, text, guide["ids"], sketch or ask, lang, by, work, tell, cancel)

    def finish(d: dict):
        for s in d.get("scenes") or []:
            if _waiting(s.get("fig")):
                s["fig"] = None
        if ids := seen_kinds(d):
            d["look"] = {"state": "wait", "round": 0, "scenes": ids}
        return d
    out = files.update_lesson(ws, pid, finish) or begun
    if out.get("look"):
        work.save("done", True)  # 그려진 그림을 다 볼 때까지 단계 파일을 둔다
    else:
        work.clear()
    return out


# ---------- 그려진 그림 보기 ----------

def _shots_path(ws, pid: str) -> Path:
    return files.folder(ws) / "work" / f"lesson-{pid}" / "shots.json"


def receive(ws, pid: str, raw, at: str) -> bool:
    """화면이 찍어 보낸 그림을 받아 둔다. 기다리던 해설이 아니면（다시 만들었거나 이미 봤으면）False."""
    lesson = files.load_lesson(ws, pid) or {}
    state = lesson.get("look") or {}
    if not state or lesson.get("at") != at:  # "busy" 인 채 앱이 꺼졌던 것도 다시 받는다（보는 중인지는 부르는 쪽이 안다）
        return False
    items = look.shots(raw, state.get("scenes") or [])
    path = _shots_path(ws, pid)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(look.pack(items), encoding="utf-8")
    return True


def _state(ws, pid: str, value: dict | None) -> None:
    def apply(d: dict):
        d.pop("look", None)
        if value:
            d["look"] = value
        return d
    files.update_lesson(ws, pid, apply)


def _saved_text(ws, pid: str) -> tuple[dict | None, dict, dict]:
    """(글, 무대, 부품). 만들 때의 단계 파일이 있으면 그것, 비워졌으면 저장된 해설의 글로 대신한다."""
    folder = files.folder(ws) / "work" / f"lesson-{pid}"

    def out(name):
        return (store.read_json(folder / f"{name}.json") or {}).get("out")
    return out("repair") or out("write"), out("stage") or {"parts": [], "scenes": {}}, out("kit") or {}


def _as_text(lesson: dict) -> dict:
    ways = {"svg": "picture", "graph": "graph", "table": "table", "lines": "lines"}
    rows = [{"title": s.get("title", ""), "body": s.get("body") or [], "eq": s.get("eq", ""), "as": ways.get((s.get("fig") or {}).get("kind"), "none"),
             "picture": str((s.get("fig") or {}).get("alt") or s.get("title") or "")} for s in lesson.get("scenes") or []]
    return {"world": "", "colors": lesson.get("colors") or {}, "scenes": rows}


def check_figures(ws, pid: str, ask_pictures: Callable | None, ask: Callable, lang: str, tell: Callable | None = None) -> None:
    """찍어 온 그림을 보고 다른 곳을 고친다. ask_pictures([(번호, png)], 프롬프트 만드는 함수) → 읽은 JSON. 그림을 못 보는 모델이면 None."""
    tell = tell or (lambda *a: None)
    lesson = files.load_lesson(ws, pid) or {}
    state, folder = lesson.get("look") or {}, _shots_path(ws, pid).parent
    if not state:
        return
    shots = store.read_json(_shots_path(ws, pid)) or []
    scenes = lesson.get("scenes") or []
    number = {s["id"]: n for n, s in enumerate(scenes, 1)}
    figs = {s["id"]: s.get("fig") for s in scenes}
    before = store.read_json(folder / "before.json") or {}
    rounds = int(state.get("round") or 0)
    _state(ws, pid, {**state, "state": "busy"})
    try:
        kept = []
        for s in shots:
            old = before.get(s["scene"])
            if old and len(s["bad"]) > len(old["bad"]):  # 고친 것이 더 나쁘다: 먼저 그림으로
                _put(ws, pid, s["scene"], old["fig"], lambda f, now=figs[s["scene"]]: f == now)
            elif s["scene"] in number:
                kept.append(s)
        if rounds >= look.ROUNDS or not kept:
            _state(ws, pid, None)
            shutil.rmtree(folder, ignore_errors=True)
            return
        text, stage, kit = _saved_text(ws, pid)
        whole = _as_text(lesson)
        issues = {number[s["scene"]]: list(s["bad"]) for s in kept if s["bad"]}
        pictures = [(number[s["scene"]], s["png"]) for s in kept if s["png"]]
        if ask_pictures and pictures:
            for n, bad in look.found(ask_pictures(pictures, lambda rows, see: look.prompt(rows, write.numbered(whole["scenes"]), see)), {n for n, _ in pictures}).items():
                issues.setdefault(n, []).extend(bad)
        same = text if text and len(text["scenes"]) == len(scenes) else whole  # 그사이 장면이 더해졌으면 저장된 글을 쓴다
        fixed, done, lock = [], 0, threading.Lock()
        tell("fix", 0, len(issues))

        def one(n: int, bad: list[str]) -> None:
            nonlocal done
            sid, placed = scenes[n - 1]["id"], stage["scenes"].get(str(n), {}) if same is text else {}
            made = (store.read_json(folder / f"fig-{n:02d}.json") or {}).get("out") if same is text else None
            now = made["src"] if made and made.get("fig") == figs[sid] and made.get("src") else figs[sid]
            with _drawing:
                raw = ask(draw.fix_prompt(same, n, placed, kit, lang, draw._json(now), bad), False)
            fig, wrong = draw.figure(raw, placed, kit)
            if fig and not wrong and fig != figs[sid] and _put(ws, pid, sid, fig, lambda f: f == figs[sid]):
                fixed.append(sid)
                if made:
                    store.write_json_atomic(folder / f"fig-{n:02d}.json", {"key": "", "out": {"fig": fig, "src": raw}})
            with lock:
                done += 1
                tell("fix", done, len(issues))
        _parallel([lambda n=n, b=b: one(n, b) for n, b in issues.items()])
        if not fixed:
            _state(ws, pid, None)
            shutil.rmtree(folder, ignore_errors=True)
            return
        bad_of = {s["scene"]: s["bad"] for s in kept}
        store.write_json_atomic(folder / "before.json", {sid: {"fig": figs[sid], "bad": bad_of.get(sid, [])} for sid in fixed})
        _state(ws, pid, {"state": "wait", "round": rounds + 1, "scenes": [s["id"] for s in scenes if s["id"] in fixed]})
    except BaseException:
        _state(ws, pid, None)  # 그림은 이미 있다. 보기가 실패했다고 되풀이하지 않는다
        raise
