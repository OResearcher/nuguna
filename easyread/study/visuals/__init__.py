"""문제집 시각화 엔진: 설명 장면의 그림（fig）중 바깥 실행기로 만들어야 하는 종류를 한 곳에 모은다.

종류（kind）마다 모듈 하나가 Kind 를 add() 로 등록한다. 생성 프롬프트·검사·렌더·화면은 종류를 직접 알지 않고 여기만 부른다.
  manim   : AI 가 쓴 Manim 장면 코드 → 동영상（단계마다 section）. visuals/manim.py
  archify : AI 가 쓴 archify JSON-IR → 다이어그램 HTML（워크플로·시퀀스·트리·타임라인…）. visuals/archify.py

장면의 fig 모양（lesson.json / concept.json 에 저장）:
  {"kind": "manim",   "alt": "…", "brief": Brief?, "plan": {…대본}?, "code": "<python>"?, "render": Render?}
  {"kind": "archify", "type": "workflow|sequence|tree|timeline|lifecycle|dataflow|architecture|class|erd|waterfall",
                      "ir": {…archify candidate…}, "alt": "…", "render": Render?}
  Brief  = {"question": "왜 …인가", "show": "화면에서 무엇이 무엇으로 변하나", "goal": "보고 나면 알게 되는 것"}
           설명을 만드는 AI 는 brief 만 쓴다. 대본（plan）과 code 는 render 작업이 만든다（film/）. code 만 있는 예전 그림도 된다.
  Render = {"state": "queued|running|done|error", "key": <원본의 지문>, "file": "<media 파일 이름>", "error": "…", "at": ISO 시각,
            （manim）"poster": "<media 파일 이름>", "dur": 초, "sections": [{"name": "장 이름", "at": 초, "dur": 초}],
                     "cues": [{"at": 초, "text": "자막"}],
                     "issues": [{"check": 검사 이름, "what": "…", "beat": 장 번호, "at": 초}] 고치지 못하고 남은 문제(없으면 빈 목록)}
           예전 동영상의 sections 는 {"name", "file", "dur"} 이고 at·cues·poster 가 없다（at 은 dur 를 더해 구한다）.
  key 는 원본（code, 없으면 brief. archify 는 type+ir）의 지문이다. 원본이 바뀌면 key 가 달라져 다시 만든다.
  media 파일은 files.media_dir(ws) 에 두고 GET /api/p/<id>/study/media/<이름> 으로 내보낸다.

개념 영상: 공통 개념의 scenes 맨 앞에 id "film" 장면으로 둔다（장면 id "concept/film"）. 개념을 쓰는 모든 문제가 같이 본다.
영상 만들기(manim.render): 대본(plan) → 코드(code) → 렌더(render). 엔진과 검사는 film/__init__.py, 실행기는 manim_run.py 의 글을 본다.
AI 는 manual/(Manim 공식 설명서에서 뽑은 것)을 보고 코드를 쓴다.

설정（문서의 study state settings）: "visuals": {"manim": bool, "archify": bool}. 없으면 다이어그램만 True（영상은 해설마다 하나라 오래 걸려 직접 켤 때만）.
켜진 종류만 설명 생성 프롬프트에 guide() 가 들어간다. 꺼져도 이미 있는 그림은 그대로 보인다.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Callable

from ...app.i18n import tr
from ...engines import engines
from ...library.store import now_iso
from .. import files

DEFAULTS = {"manim": False, "archify": True}
RENDER = ("file", "poster", "dur", "sections", "cues", "issues")  # 실행기 결과 중 Render 에 남는 칸
SOURCE = ("plan", "code", "ir")  # 만들면서 고친 원본


@dataclass
class Kind:
    name: str
    # 설명 생성 프롬프트에 넣을 안내（언제 쓰고, fig 를 어떤 모양으로 쓰는지）. lang 은 설명의 언어
    guide: Callable[[str], str]
    # AI 가 쓴 fig 를 검사해 저장할 모양으로（render 는 버린다）. 못 쓰면 None
    normalize: Callable[[dict], dict | None]
    # 원본의 지문
    key: Callable[[dict], str]
    # 만든다: (ws, fig, out_dir, ctx) → Render 의 나머지 칸 {"file", "sections"?}. 실패는 예외（메시지가 error 가 된다）.
    # ctx = {"cancel": threading.Event, "fix": Callable[[str, str], str] | None（오류와 원본을 주면 AI 가 고친 원본）, …film/__init__.py 의 칸}
    render: Callable[..., dict]
    # (오류, 원본) → AI 에게 고쳐 달라고 할 프롬프트. 없으면 일반 문구
    fix_prompt: Callable[[str, str], str] | None = None
    # 이 컴퓨터에서 만들 수 있나（실행기가 깔려 있나）. 못 만드는 종류는 켜져 있어도 꺼진 것으로 본다
    available: Callable[[], bool] = lambda: True
    # 만들어 보지 않아도 아는 문제들（AI 에게 한 번 고치게 할 말）. 화면이 찍어 보는 검사는 iframe 안을 못 본다
    problems: Callable[[dict], list[str]] = lambda fig: []


_KINDS: dict[str, Kind] = {}


def add(kind: Kind) -> Kind:
    _KINDS[kind.name] = kind
    return kind


def get(name: str) -> Kind | None:
    _load()
    return _KINDS.get(name)


def names() -> list[str]:
    _load()
    return list(_KINDS)


def settings(state_settings: dict | None) -> dict:
    v = (state_settings or {}).get("visuals")
    v = v if isinstance(v, dict) else {}
    return {k: bool(v.get(k, d)) and _usable(k) for k, d in DEFAULTS.items()}


def _usable(name: str) -> bool:
    k = get(name)
    return bool(k and k.available())


def guide(state_settings: dict | None, lang: str) -> str:
    """켜진 종류의 안내를 이어 붙인다. 하나도 없으면 "". 설정이 없으면（채팅의 고치기）만들 수 있는 종류를 모두."""
    on = settings(state_settings) if state_settings is not None else {n: _usable(n) for n in DEFAULTS}
    kinds = [(n, k) for n, k in _items() if on.get(n)]
    if not kinds:
        return ""
    return "\n\n".join(k.guide(lang) for _, k in kinds)


def normalize(fig: dict) -> dict | None:
    k = get(str(fig.get("kind") or ""))
    return k.normalize(fig) if k else None


def fingerprint(*parts) -> str:
    raw = json.dumps(parts, ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def kind_of(ws, pid: str, scene_id: str) -> str:
    """그 장면 그림의 종류. 없으면 ""."""
    return next((_visual(s)["kind"] for sid, s in _scenes(ws, pid) if sid == scene_id and _visual(s)), "")


# ---------- 개념 영상 ----------

def film_scene(title: str, body: list, alt: str, brief: dict) -> dict:
    return {"id": "film", "title": title, "body": body, "eq": "", "fig": {"kind": "manim", "alt": alt, "brief": brief}, "spots": []}


def has_film(concept: dict) -> bool:
    return any(s.get("id") == "film" for s in concept.get("scenes") or [])


def ensure_film(ws, cid: str, force: bool = False) -> bool:
    """개념에 영상 장면이 없으면 맨 앞에 넣는다. 넣었으면 True. "film": false 인 개념은 force 일 때만."""
    def put(concept):
        if has_film(concept) or (concept.get("film") is False and not force):
            return None
        concept.pop("film", None)
        name, one = str(concept.get("name") or ""), str(concept.get("one") or "")
        # 물음은 대본 단계가 개념의 글을 보고 고른다
        scene = film_scene(name, [one] if one else [], one, {"question": (one or name)[:200], "show": "", "goal": ""})
        concept["scenes"] = [scene, *(concept.get("scenes") or [])]
        return concept

    added = False

    def apply(concept):
        nonlocal added
        out = put(concept)
        added = out is not None
        return out

    files.update_concept(ws, cid, apply)
    return added


def can_film(lesson: dict | None, concept: dict | None) -> bool:
    """영상 만들기 단추를 낼 수 있나. 옛 해설은 공통 개념에 하나, 새 해설（schema 2）은 해설에 하나."""
    if concept:
        return not has_film(concept)
    details = (lesson or {}).get("explanation")
    if details and (details.get("experiment") or {}).get("kind") not in ("rl", "trace"):
        return False
    return bool(lesson and lesson.get("schema") == 2 and (lesson.get("why") or {}).get("q") and not has_film(lesson))


def lesson_film(ws, pid: str) -> bool:
    """새 해설에 영상 장면을 넣는다: 가장 이해하기 어려운 까닭（why）을 보여 주는 장면 바로 뒤. 넣었으면 True."""
    added = False

    def put(lesson: dict):
        nonlocal added
        why, scenes = lesson.get("why") or {}, lesson.get("scenes") or []
        if not can_film(lesson, None) or not scenes:
            return None
        experiment = (lesson.get("explanation") or {}).get("experiment") or {}
        if experiment.get("kind") == "trace":
            sid = experiment["scene"]
            why = {"scene": sid, "q": lesson["explanation"]["steps"][sid]["question"]}
        i = next((k for k, s in enumerate(scenes) if s.get("id") == why.get("scene")), 0)
        near = scenes[i]
        scene = film_scene(near.get("title") or why["q"], list(near.get("body") or [])[:1], why["q"], {"question": why["q"], "show": "", "goal": near.get("title") or ""})
        if lesson.get("explanation"):
            scene["fig"]["rise"] = lesson["explanation"]["experiment"]
        scenes.insert(i + 1, {"id": "film", "at": near.get("at", "intro"), **{k: v for k, v in scene.items() if k != "id"}})
        added = True
        return lesson
    files.update_lesson(ws, pid, put)
    return added


def needs_render(fig: dict | None) -> bool:
    """만들어야 하나: 이 엔진의 종류이고, 아직 만든 적이 없거나 원본이 바뀌었고, 지금 만드는 중이 아니면."""
    if not isinstance(fig, dict):
        return False
    k = get(str(fig.get("kind") or ""))
    if not k:
        return False
    r = fig.get("render") or {}
    if r.get("key") != k.key(fig):
        return True
    return r.get("state") not in ("done", "queued", "running", "error")


# ---------- 장면의 그림 찾기·고쳐 쓰기 ----------
# scene_id 는 설명의 장면 id, 공통 개념 장면은 "concept/<개념 장면 id>"（short 도 여기 든다）.

def _concept_scenes(concept: dict) -> list:
    return [*(concept.get("scenes") or []), concept.get("short") or {}]


def _scenes(ws, pid: str) -> list[tuple[str, dict]]:
    lesson = files.load_lesson(ws, pid) or {}
    concept = files.concepts(ws).get(lesson.get("concept") or "") or {}
    return ([(str(s.get("id")), s) for s in lesson.get("scenes") or []]
            + [(f"concept/{s.get('id')}", s) for s in _concept_scenes(concept) if s])


def _visual(scene: dict) -> dict | None:
    fig = scene.get("fig")
    return fig if isinstance(fig, dict) and get(str(fig.get("kind") or "")) else None


def scene_ids(ws, pid: str) -> list[str]:
    """이 엔진의 그림이 있는 장면 id（겹치지 않게）."""
    return list(dict.fromkeys(sid for sid, s in _scenes(ws, pid) if _visual(s)))


def update(ws, pid: str, scene_id: str, fn: Callable[[dict], bool]) -> bool:
    """그 장면의 그림들을 잠금 안에서 fn(fig) 로 고친다. fn 은 고쳤으면 True. 하나라도 고쳤으면 True."""
    changed = False
    want = scene_id.removeprefix("concept/")

    def apply(owner: dict, scenes: list):
        nonlocal changed
        hits = [fn(f) for s in scenes if s.get("id") == want and (f := _visual(s))]
        changed = any(hits)
        return owner if changed else None

    if scene_id.startswith("concept/"):
        cid = (files.load_lesson(ws, pid) or {}).get("concept") or ""
        files.update_concept(ws, cid, lambda c: apply(c, _concept_scenes(c)))
    else:
        files.update_lesson(ws, pid, lambda d: apply(d, d.get("scenes") or []))
    return changed


def claim(ws, pid: str, busy: set[str] = frozenset()) -> list[str]:
    """만들어야 하는 그림의 render 를 queued 로 적고 그 장면 id 를 돌려준다.
    busy 는 실제로 대기·진행 중인 장면 id. 거기 없는데 queued·running 이면 앱이 꺼졌던 것이라 다시 맡는다."""
    out = []
    for sid in scene_ids(ws, pid):
        def mark(fig):
            state = (fig.get("render") or {}).get("state")
            if not (needs_render(fig) or (state in ("queued", "running") and sid not in busy)):
                return False
            fig["render"] = {"state": "queued", "key": get(fig["kind"]).key(fig), "at": now_iso()}
            return True
        if update(ws, pid, sid, mark):
            out.append(sid)
    return out


def reset(ws, pid: str, scene_id: str = "") -> None:
    """render 를 지운다（"다시 만들기"）. scene_id 가 없으면 문제의 모든 그림."""
    for sid in [scene_id] if scene_id else scene_ids(ws, pid):
        update(ws, pid, sid, lambda fig: fig.pop("render", None) is not None)


def fresh(ws, pid: str, scene_id: str = "") -> None:
    """처음부터 다시: 만든 대본·코드까지 지운다. brief 가 없던 예전 동영상은 alt（없으면 장면 제목）로 brief 를 만든다."""
    titles = {sid: str(s.get("title") or "") for sid, s in _scenes(ws, pid)}
    for sid in [scene_id] if scene_id else scene_ids(ws, pid):
        def clear(fig):
            changed = fig.pop("render", None) is not None
            question = str(fig.get("alt") or titles.get(sid) or "").strip()[:200]
            if fig["kind"] == "manim" and (fig.get("brief") or question):
                fig.setdefault("brief", {"question": question, "show": "", "goal": ""})
                changed = any([fig.pop(n, None) is not None for n in ("code", "plan")]) or changed
            return changed
        update(ws, pid, sid, clear)


def fail(ws, pid: str, scene_id: str, error: str) -> None:
    """대기·진행 중이던 render 를 error 로（취소, 접수 실패）."""
    def mark(fig):
        r = fig.get("render") or {}
        if r.get("state") not in ("queued", "running"):
            return False
        fig["render"] = {"state": "error", "key": r.get("key"), "error": error, "at": now_iso()}
        return True
    update(ws, pid, scene_id, mark)


# ---------- 렌더 ----------

def _ctx(kind: Kind, ctx: dict) -> dict:
    """ctx["ask"](프롬프트)->답 이 있으면 ctx["fix"](오류, 원본)->AI 의 답 글 그대로（파싱은 Kind 가）."""
    ask = ctx.get("ask")
    if ctx.get("fix") or not ask:
        return ctx
    prompt = kind.fix_prompt or (lambda error, source: (
        f"이 {kind.name} 원본이 렌더에서 이 오류로 실패했습니다. 고친 원본 전체만 답합니다. 설명은 쓰지 않습니다.\n\n"
        f"# 오류\n{error}\n\n# 원본\n{source}"))
    return {**ctx, "fix": lambda error, source: ask(prompt(error, source))}


def run(ws, pid: str, scene_id: str, ctx: dict) -> None:
    """장면의 그림을 만든다: running → done/error. 그사이 원본이 바뀌었으면 결과를 버린다. 실패는 저장하고 다시 올린다."""
    todo: dict[tuple[str, str], dict] = {}

    def start(fig):
        k = get(fig["kind"]).key(fig)
        r = fig.get("render") or {}
        if r.get("key") == k and r.get("state") == "done":
            return False
        fig["render"] = {"state": "running", "key": k, "at": now_iso()}
        todo.setdefault((fig["kind"], k), {n: v for n, v in fig.items() if n != "render"})
        return True

    def settle(name: str, old: str, render: dict, source: dict | None = None):
        def write(fig):
            kind = get(name)
            if fig["kind"] != name or kind.key(fig) != old:
                return False
            fig.update(source or {})
            fig["render"] = {**render, "key": kind.key(fig), "at": now_iso()}
            return True
        update(ws, pid, scene_id, write)

    update(ws, pid, scene_id, start)
    ctx = {**ctx, "scene": scene_id}
    failed = ""
    for (name, old), fig in todo.items():
        kind = get(name)
        try:
            result = dict(kind.render(ws, fig, files.media_dir(ws), _ctx(kind, ctx)))
        except engines.Cancelled:
            fail(ws, pid, scene_id, tr("已取消"))
            raise
        except Exception as e:  # noqa: BLE001
            failed = str(e)[-1500:] or type(e).__name__
            settle(name, old, {"state": "error", "error": failed})
            continue
        source = {n: result[n] for n in SOURCE if n in result}
        settle(name, old, {**{n: result[n] for n in RENDER if n in result}, "state": "done"}, source)
    if failed:
        raise RuntimeError(failed[-500:])


def _items():
    _load()
    return list(_KINDS.items())


def _load() -> None:
    """종류 모듈은 처음 쓸 때 읽는다(무거운 실행기는 render 안에서만 불러온다). 이미 읽었으면 import 가 바로 돌아오고,
    다른 요청이 읽는 중이면 import 가 다 읽을 때까지 기다린다. "읽었다"는 표시를 따로 두면 그사이의 요청이 빈 목록을 본다."""
    from . import archify, manim  # noqa: F401  등록만 한다
