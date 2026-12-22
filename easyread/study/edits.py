"""설명 고치기 엔진: 채팅의 ```nuguna-edit 제안을 검사하고, 저장 모양으로 적용하고, 되돌린다. 담당: W4.

장면 id 가 "concept/<sid>" 면 그 문제의 공통 개념의 장면, 아니면 문제별 설명의 장면이다.
장면 검사는 normalize 것을 그대로 쓰므로 저장 모양은 AI 가 처음 만든 설명과 같다.
고치기 전 상태는 edits/<pid>/<version>.json 에 남긴다（문제마다 최근 KEEP 개）.
"""
from __future__ import annotations

import copy
import json
import re
from datetime import datetime

from ..app.i18n import tr
from ..library import store
from . import files, normalize, svg_clean

MAX_OPS = 8
KEEP = 20
OPS = ("edit", "add", "remove")
_CONCEPT = "concept/"
_VERSION = re.compile(r"[0-9-]+")


# ---------- 제안 블록 읽기（js/study/edits.js 의 texSafe·parse 와 같다） ----------

_TEX = re.compile(r"(?<!\\)((?:\\\\)*)\\(?=(?:[a-mo-tv-zA-Z]|n(?:u|eq|abla|ot))[a-zA-Z])")


def _tex_safe(text: str) -> str:
    """JSON 문자열 안의 TeX 는 \\\\ 여야 한다. 모델이 한 번만 적은 것（\\frac, \\tau …）은 두 번으로."""
    return _TEX.sub(lambda m: m.group(1) + "\\\\", text)


def parse_block(text: str) -> dict | None:
    """nuguna-edit 블록의 글 → {problem, ops}. 읽을 수 없거나 모양이 틀리면 None."""
    try:
        d = json.loads(_tex_safe(text))
    except ValueError:
        return None
    ok = isinstance(d, dict) and isinstance(d.get("problem"), str) and isinstance(d.get("ops"), list) and d["ops"] and all(
        isinstance(o, dict) and o.get("op") in OPS and (o["op"] != "add" or o.get("scene")) for o in d["ops"])
    return d if ok else None


# ---------- 검사와 적용（파일을 만지지 않는다） ----------

def _check(ops) -> list[dict]:
    if not isinstance(ops, list) or not ops or len(ops) > MAX_OPS:
        raise ValueError(tr("一次最多改 {n} 处", n=MAX_OPS))
    for op in ops:
        if not isinstance(op, dict) or op.get("op") not in OPS or (op["op"] == "add" and not isinstance(op.get("scene"), dict)):
            raise ValueError(tr("看不懂的修改指令"))
    return ops


def _in_concept(op: dict) -> bool:
    ref = op.get("after") if op["op"] == "add" else op.get("scene")
    return isinstance(ref, str) and ref.startswith(_CONCEPT)


def _figure(raw, concept: bool) -> dict | None:
    """op 의 fig. null 이면 그림을 뺀다. 검사에 걸리면 조용히 버리지 않고 알려 준다."""
    if raw is None:
        return None
    fig = normalize.figure(raw)
    if not fig or (concept and fig["kind"] == "road"):
        raise ValueError(tr("画图的内容不对，没法用"))
    unseen = svg_clean.hidden(fig["svg"]) if fig["kind"] == "svg" else 0
    if unseen:  # 칠할 class 가 없는 도형은 투명하게 그려진다: 저장하지 않고 고칠 길을 알려 준다
        raise ValueError(tr("图里有 {n} 个图形没有 class，画面上看不见。线加 class=\"ln\"（颜色 sa sb sc st，细线 thin），面加 pa pb pc pt pi", n=unseen))
    return fig


def _missing(sid) -> ValueError:
    return ValueError(tr("讲解里没有这一步：{id}", id=str(sid)[:60]))


def _index(scenes: list[dict], sid) -> int:
    return next((i for i, s in enumerate(scenes) if s.get("id") == sid), -1)


def _edited(old: dict, op: dict, keys: set[str], steps: int | None) -> dict:
    raw = {**old, **{k: op[k] for k in ("title", "body", "eq") if k in op}}
    fig = _figure(op["fig"], steps is None) if "fig" in op else old.get("fig")
    raw["fig"] = fig
    new = normalize.scene(raw, set(), keys, steps)
    if not new:
        raise ValueError(tr("改完之后这一步是空的"))
    new["id"] = old["id"]
    if old.get("idea"):
        new["idea"] = old["idea"]
    if "fig" not in op:
        new["fig"] = fig  # 손대지 않은 그림은 만든 결과（render）째로 둔다
    return new


def _added(op: dict, ids: set[str], keys: set[str], steps: int | None, at) -> dict:
    src = op["scene"]
    sid = re.sub(r"[^a-z0-9_-]", "", str(src.get("id") or "").lower())
    raw = {**src, "id": "more" if sid in ("", "road", "whole", "concept", "film") else sid}
    raw.pop("use", None)
    if "fig" in src:
        raw["fig"] = _figure(src["fig"], steps is None)
    if steps is not None and not (raw.get("at") in ("intro", "end") or str(raw.get("at")).isdigit() and 1 <= int(raw["at"]) <= steps):
        raw["at"] = at
    new = normalize.scene(raw, ids, keys, steps)
    if not new:
        raise ValueError(tr("新的一步没有内容"))
    return new


def _change_lesson(lesson: dict, ops: list[dict], gone_concept: set[str]) -> dict:
    """설명에 ops 를 적용한 새 설명. gone_concept 는 빠진 개념 장면 id（그 자리를 짚던 곳을 지운다）."""
    out = copy.deepcopy(lesson)
    scenes, steps = out.setdefault("scenes", []), len(out.get("steps") or [])
    keys = {t.get("key") for t in out.get("terms") or [] if t.get("key")} | {"stem", "answer"}
    gone = {_CONCEPT + s for s in gone_concept}
    for op in ops:
        if op["op"] == "add":
            after = op.get("after")
            if after:
                i = _index(scenes, after)
                if i < 0:
                    raise _missing(after)
                i += 1
            else:
                i = next((n for n, s in enumerate(scenes) if s.get("at") == "end"), len(scenes))
            near = scenes[i - 1] if i else (scenes[0] if scenes else {})
            scenes.insert(i, _added(op, {s["id"] for s in scenes}, keys, steps, near.get("at", "end")))
            continue
        i = _index(scenes, op.get("scene"))
        if i < 0:
            raise _missing(op.get("scene"))
        if op["op"] == "remove":
            gone.add(scenes.pop(i)["id"])
        elif scenes[i].get("use") == "concept":
            raise _missing(op.get("scene"))
        else:
            scenes[i] = _edited(scenes[i], op, keys, steps)
    if not any(s.get("use") != "concept" for s in scenes):
        raise ValueError(tr("不能把讲解的步骤全删掉"))
    for step in out.get("steps") or []:
        if step.get("scene") in gone:
            step["scene"] = ""
    out["spots"] = [s for s in out.get("spots") or [] if s.get("scene") not in gone]
    if ops and out.get("explanation"):
        # 계산에서 파생한 영상은 편집 전 판본과 함께 보존한다.
        scenes[:] = [s for s in scenes if not (s.get("id") == "film" and (s.get("fig") or {}).get("rise"))]
        out["explanation"] = {"version": 1, "rule": "edited", "steps": {}, "edited": True}
    return out


def _change_concept(concept: dict, ops: list[dict]) -> tuple[dict, set[str]]:
    """(개념에 ops 를 적용한 새 개념, 빠진 장면 id). short 가 고친 장면의 사본이면 같이 고친다."""
    out = copy.deepcopy(concept)
    scenes, short = out.setdefault("scenes", []), out.get("short") or None
    keys = {t.get("key") for t in out.get("terms") or [] if t.get("key")}
    gone: set[str] = set()
    for op in ops:
        ref = op.get("after") if op["op"] == "add" else op.get("scene")
        sid = str(ref)[len(_CONCEPT):]
        i = _index(scenes, sid)
        only_short = i < 0 and op["op"] == "edit" and bool(short) and short.get("id") == sid
        if i < 0 and not only_short:
            raise _missing(ref)
        if op["op"] == "add":
            ids = {s["id"] for s in scenes} | ({short["id"]} if short else set())
            scenes.insert(i + 1, _added(op, ids, keys, None, None))
        elif op["op"] == "remove":
            if len(scenes) < 2:
                raise ValueError(tr("不能把讲解的步骤全删掉"))
            gone.add(scenes.pop(i)["id"])
            if sid == "film":
                out["film"] = False  # 뺀 영상을 다음 설명 때 다시 넣지 않는다
            if short and short.get("id") == sid:
                short = copy.deepcopy(next((s for s in scenes if s.get("id") != "film"), scenes[0]))
        elif only_short:
            short = _edited(short, op, keys, None)
        else:
            copied = bool(short) and short == scenes[i]
            scenes[i] = _edited(scenes[i], op, keys, None)
            if copied:
                short = copy.deepcopy(scenes[i])
    if short:
        out["short"] = short
    return out, gone


# ---------- 버전 ----------

def _dir(ws, pid: str):
    return files.folder(ws) / "edits" / pid


def _versions(ws, pid: str) -> list[str]:
    return sorted(p.stem for p in _dir(ws, pid).glob("*.json") if _VERSION.fullmatch(p.stem))


def _before(snap: dict) -> dict:
    """고치거나 뺀 장면의 고치기 전 글 {화면의 장면 id: {title, body, eq}}. 적용한 뒤에도 카드가 무엇이 바뀌었는지 보여 준다."""
    scenes = {s.get("id"): s for s in (snap.get("lesson") or {}).get("scenes") or []}
    concept = snap.get("concept") or {}
    scenes.update({_CONCEPT + s["id"]: s for s in [concept.get("short"), *(concept.get("scenes") or [])] if s})
    return {sid: {k: scenes[sid].get(k) for k in ("title", "body", "eq")} for sid in snap.get("touched") or [] if sid in scenes}


def _screen_ids(lesson: dict, concept: dict | None) -> list[str]:
    """화면에서 부르는 장면 id 들（개념 장면은 concept/ 를 붙인다）. 순서대로, 겹침 없이."""
    ids = [s["id"] for s in lesson.get("scenes") or [] if s.get("use") != "concept" and s.get("id")]
    c = concept or {}
    ids += [_CONCEPT + s["id"] for s in [*(c.get("scenes") or []), c.get("short")] if s and s.get("id")]
    return list(dict.fromkeys(ids))


def history(ws, pid: str) -> list[dict]:
    """[{version, source, at, before, scenes, removed}] 오래된 것부터. source 는 제안 카드가 '이미 적용했나'를 아는 표시."""
    if not files.load_lesson(ws, pid):
        return []
    out = []
    for v in _versions(ws, pid):
        snap = store.read_json(_dir(ws, pid) / f"{v}.json") or {}
        out.append({"version": v, "source": snap.get("source", ""), "at": snap.get("at", ""), "before": _before(snap),
                    "scenes": snap.get("scenes") or [], "removed": snap.get("removed") or []})
    return out


def _save(ws, pid: str, snap: dict) -> str:
    folder = _dir(ws, pid)
    folder.mkdir(parents=True, exist_ok=True)
    last = _versions(ws, pid)
    version = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    if last and version <= last[-1]:  # 시계가 같은 값을 주거나 뒤로 가도 차례는 지킨다
        version = last[-1] + "-1"
    store.write_json_atomic(folder / f"{version}.json", snap)
    for old in _versions(ws, pid)[:-KEEP]:
        (folder / f"{old}.json").unlink(missing_ok=True)
    return version


def _result(ws, pid: str, lesson: dict, version: str, app_jobs) -> dict:
    jobs = app_jobs.render_pending(ws, pid) if app_jobs else []
    lesson = files.load_lesson(ws, pid) or lesson  # render_pending 이 그림에 상태를 적는다
    return {"lesson": lesson, "concept": files.concepts(ws).get(lesson.get("concept") or ""), "version": version, "jobs": jobs}


def _current(ws, pid: str) -> dict:
    lesson = files.load_lesson(ws, pid) if files.problem(ws, pid) else None
    if not lesson:
        raise ValueError(tr("这道题还没有讲解"))
    return lesson


# ---------- 밖에서 부르는 것 ----------

def apply(ws, pid: str, ops, app_jobs=None, source: str = "") -> dict:
    """ops 를 모두 적용한다. 하나라도 틀리면 아무것도 쓰지 않는다. → {lesson, concept, version, jobs, scenes, removed, show}
    scenes 는 고친 장면과 더한 장면의 화면 id, removed 는 뺀 장면의 화면 id, show 는 더한 첫 장면 아니면 고친 첫 장면."""
    ops = _check(ops)
    lesson = _current(ws, pid)
    mine = [op for op in ops if not _in_concept(op)]
    shared = [op for op in ops if _in_concept(op)]
    cid = lesson.get("concept") or ""
    concept = files.concepts(ws).get(cid)
    # 먼저 사본에 해 보아 둘 다 되는지 본다
    if shared and not concept:
        raise _missing(shared[0].get("scene") or shared[0].get("after"))
    gone = _change_concept(concept, shared)[1] if shared else set()
    _change_lesson(lesson, mine, gone)

    ids_before = _screen_ids(lesson, concept)
    before = {"concept": None, "cid": cid}
    if shared:
        def on_concept(fresh):
            before["concept"] = fresh
            return _change_concept(fresh, shared)[0]
        files.update_concept(ws, cid, on_concept)

    def on_lesson(fresh):
        before["lesson"] = fresh
        return _change_lesson(fresh, mine, gone)
    new = files.update_lesson(ws, pid, on_lesson)
    ids_after = _screen_ids(new, files.concepts(ws).get(cid))
    added = [i for i in ids_after if i not in ids_before]
    changed = [i for i in dict.fromkeys(str(op.get("scene")) for op in ops if op["op"] == "edit") if i in ids_after and i not in added]
    removed = [i for i in ids_before if i not in ids_after]
    version = _save(ws, pid, {"at": datetime.now().astimezone().isoformat(timespec="milliseconds"),
                              "source": str(source or "")[:120],
                              "touched": [str(op.get("scene")) for op in ops if op["op"] != "add"],
                              "scenes": changed + added, "removed": removed, **before})
    return {**_result(ws, pid, new, version, app_jobs), "scenes": changed + added, "removed": removed,
            "show": (added or changed or [""])[0]}


def _restored(doc: dict) -> dict:
    """되살린 문서. 만드는 중이던 그림 상태는 지워 다시 쌓이게 한다（그 작업은 이미 없다）."""
    for s in [*(doc.get("scenes") or []), doc.get("short")]:
        fig = (s or {}).get("fig")
        if isinstance(fig, dict) and (fig.get("render") or {}).get("state") in ("queued", "running"):
            del fig["render"]
    return doc


def undo(ws, pid: str, version, app_jobs=None) -> dict:
    """version 을 적용하기 전으로. 그 뒤에 생긴 version 도 함께 없앤다."""
    lesson = _current(ws, pid)
    later = [v for v in _versions(ws, pid) if v >= str(version)]
    if not later or later[0] != version:
        raise ValueError(tr("找不到可以撤销的记录"))
    snaps = [store.read_json(_dir(ws, pid) / f"{v}.json") or {} for v in later]
    old = snaps[0].get("lesson")
    if not old or old.get("at") != lesson.get("at"):
        raise ValueError(tr("讲解重新生成过，不能撤销了"))
    with_concept = next((s for s in snaps if s.get("concept")), None)
    if with_concept:
        files.update_concept(ws, with_concept["cid"], lambda _: _restored(with_concept["concept"]))
    new = files.update_lesson(ws, pid, lambda _: _restored(old))
    for v in later:
        (_dir(ws, pid) / f"{v}.json").unlink(missing_ok=True)
    rest = _versions(ws, pid)
    return _result(ws, pid, new, rest[-1] if rest else "", app_jobs)
