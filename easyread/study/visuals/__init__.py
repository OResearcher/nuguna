"""문제집 시각화 엔진: 설명 장면의 그림（fig）중 바깥 실행기로 만들어야 하는 종류를 한 곳에 모은다.

종류（kind）마다 모듈 하나가 Kind 를 add() 로 등록한다. 생성 프롬프트·검사·렌더·화면은 종류를 직접 알지 않고 여기만 부른다.
  manim   : AI 가 쓴 Manim 장면 코드 → 동영상（단계마다 section）. visuals/manim.py
  archify : AI 가 쓴 archify JSON-IR → 다이어그램 HTML（워크플로·시퀀스·트리·타임라인…）. visuals/archify.py

장면의 fig 모양（lesson.json / concept.json 에 저장）:
  {"kind": "manim",   "code": "<python>", "alt": "…", "render": Render?}
  {"kind": "archify", "type": "workflow|sequence|tree|timeline|lifecycle|dataflow|architecture|class|erd|waterfall",
                      "ir": {…archify candidate…}, "alt": "…", "render": Render?}
  Render = {"state": "queued|running|done|error", "key": <원본의 지문>, "file": "<media 파일 이름>",
            "sections": [{"name": "…", "file": "<media 파일 이름>", "dur": 초}]（manim 만）,
            "error": "…", "at": ISO 시각}
  key 는 원본（code 또는 type+ir）의 지문이다. 원본이 바뀌면 key 가 달라져 다시 만든다.
  media 파일은 files.media_dir(ws) 에 두고 GET /api/p/<id>/study/media/<이름> 으로 내보낸다.

설정（문서의 study state settings）: "visuals": {"manim": bool, "archify": bool}. 없으면 둘 다 True.
켜진 종류만 설명 생성 프롬프트에 guide() 가 들어간다. 꺼져도 이미 있는 그림은 그대로 보인다.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Callable

DEFAULTS = {"manim": True, "archify": True}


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
    # ctx = {"cancel": threading.Event, "fix": Callable[[str, str], str] | None（오류와 원본을 주면 AI 가 고친 원본）}
    render: Callable[..., dict]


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
    return {k: bool(v.get(k, d)) for k, d in DEFAULTS.items()}


def guide(state_settings: dict | None, lang: str) -> str:
    """켜진 종류의 안내를 이어 붙인다. 하나도 없으면 ""."""
    on = settings(state_settings)
    return "\n\n".join(k.guide(lang) for n, k in _items() if on.get(n))


def normalize(fig: dict) -> dict | None:
    k = get(str(fig.get("kind") or ""))
    return k.normalize(fig) if k else None


def fingerprint(*parts) -> str:
    raw = json.dumps(parts, ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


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


def _items():
    _load()
    return list(_KINDS.items())


_loaded = False


def _load() -> None:
    """종류 모듈은 처음 쓸 때 읽는다（무거운 실행기는 render 안에서만 불러온다）."""
    global _loaded
    if _loaded:
        return
    _loaded = True
    from . import archify, manim  # noqa: F401  등록만 한다
