"""문제집 모드 /api/p/<id>/study… 접수. rest는 'study/' 뒤의 조각. 모르는 경로는 None(→ 404). 계약서 4절."""
from __future__ import annotations

from ..app.i18n import tr
from ..study import edits, files, live, manage, visuals, whys
from ..study.jobs import MAX_KEYS
from ..study.teach import run


def get(app, ws, rest: list[str]) -> dict | None:
    if not rest:
        whys.move(ws)  # 옛 "왜?" 기록은 채팅 대화로
        return files.overview(ws, app.study.list(ws.id))
    if rest == ["jobs"]:
        return {"jobs": app.study.list(ws.id)}
    if len(rest) == 2 and rest[0] == "lesson":
        lesson = files.load_lesson(ws, rest[1])
        concept = files.concepts(ws).get((lesson or {}).get("concept") or "")
        # 설정이 꺼져 있어도 사용자가 직접 만들 수는 있다
        can = visuals.can_film(lesson, concept) and visuals.get("manim").available()
        return {"lesson": lesson, "concept": concept, "can": {"film": can}}
    if len(rest) == 2 and rest[0] == "edits":
        return {"edits": edits.history(ws, rest[1])}
    if rest == ["manage"]:  # 해설 관리（manage.py）
        return manage.inventory(ws, app.study.list(ws.id))
    return None


def _list(body: dict, key: str, kind: str) -> list:
    v = body.get(key)
    if not isinstance(v, list) or not v or len(v) > MAX_KEYS[kind]:
        raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
    return v


def _submit(app, ws, kind: str, keys: list, body: dict, ahead: bool = False) -> dict:
    if not keys:  # 이미 해 둔 것뿐이면 새 작업이 없다
        return {"jobs": []}
    return {"jobs": app.study.submit(ws, kind, keys, str(body.get("model") or ""), str(body.get("effort") or ""), ahead=ahead)}


def post(app, ws, rest: list[str], body: dict) -> dict | None:
    action = rest[0] if len(rest) == 1 else ""
    again = body.get("again") is True
    if action == "state":
        return files.post_state(ws, body.get("ops") or [], str(body.get("client", ""))[:40])
    if action == "edit":
        pid, source = str(body.get("problem") or ""), str(body.get("source") or "")[:80]
        if body.get("undo"):
            done = edits.undo(ws, pid, str(body["undo"]), app.study)
            live.publish(ws.id, source, pid, done, undo=True)
            return done
        done = edits.apply(ws, pid, body.get("ops"), app.study, source)
        live.publish(ws.id, source, pid, done)  # 채팅 중 MCP 도구가 고친 것이면 그 채팅 스트림으로 바로 알린다
        return done
    if action == "scan":
        pages = _list(body, "pages", "scan")
        if any(isinstance(n, bool) or not isinstance(n, int) for n in pages):
            raise ValueError(tr("页码不对：{page}", page=str(pages)[:20]))
        return _submit(app, ws, "scan", [n for n in pages if again or files.load_page(ws, n) is None], body)
    if action == "lesson":
        ids = _list(body, "problems", "lesson")
        return _submit(app, ws, "lesson", [i for i in ids if again or files.load_lesson(ws, i) is None], body,
                       ahead=body.get("ahead") is True)
    if action == "figures":  # 화면이 그려진 그림을 찍어 보냈다: 글과 견줘 고친다（teach/look.py）
        pid = str(body.get("problem") or "")
        busy = any(j["kind"] in ("lesson", "look") and j["key"] == pid and j["state"] in ("queued", "running") for j in app.study.list(ws.id))
        if busy or not files.problem(ws, pid) or not run.receive(ws, pid, body.get("shots"), str(body.get("at") or "")):
            return {"jobs": []}
        return _submit(app, ws, "look", [pid], body)
    if action == "render":  # 다시 만들기: scene 이 없으면 문제의 모든 그림
        pid = str(body.get("problem") or "")
        if not files.problem(ws, pid):
            raise ValueError(tr("没有这道题：{id}", id=pid[:40]))
        redo = visuals.fresh if body.get("fresh") is True else visuals.reset
        redo(ws, pid, str(body.get("scene") or "")[:90])
        return {"jobs": app.study.render_pending(ws, pid, str(body.get("model") or ""), str(body.get("effort") or ""))}
    if action == "film":  # 영상 넣기: 옛 해설은 공통 개념에, 새 해설은 가장 어려운 까닭의 장면 뒤에
        pid = str(body.get("problem") or "")
        lesson = files.load_lesson(ws, pid) if files.problem(ws, pid) else None
        cid = (lesson or {}).get("concept") or ""
        if not lesson or (cid and cid not in files.concepts(ws)):
            raise ValueError(tr("这道题还没有讲解"))
        if not visuals.get("manim").available():
            raise ValueError(tr("这台电脑没有安装视频工具 Manim。请安装：pip install \".[video]\""))
        if cid:
            visuals.ensure_film(ws, cid, force=True)  # 사용자가 시킨 것
        else:
            visuals.lesson_film(ws, pid)
        return {"jobs": app.study.render_pending(ws, pid, str(body.get("model") or ""), str(body.get("effort") or ""))}
    if action == "cancel":
        return {"jobs": app.study.cancel(ws.id, str(body.get("job") or ""))}
    if action == "clear":  # 끝난 작업 지우기（job을 주면 그 하나만）
        return {"jobs": app.study.clear(ws.id, str(body.get("job") or ""))}
    if action == "purge":  # 캐시 비우기（manage.py）
        return manage.purge(ws, str(body.get("what") or ""), str(body.get("problem") or ""), app.study.list(ws.id))
    if action == "drop":  # 해설 지우기
        return manage.drop(app, ws, _list(body, "problems", "lesson"))
    if action == "reveal":  # study 폴더 열기
        return manage.reveal(ws)
    if action == "snapshot":  # 쪽이 고친 뒤 다시 그린 장면을 찍어 보낸다（live.py）
        ok = live.put_shot(ws.id, body.get("turn"), body.get("problem"), body.get("scene"), body.get("source"), body.get("image"))
        return {"ok": ok}
    if action == "look":  # MCP view: 지금 장면의 사진（고친 뒤면 다시 그린 사진을 기다린다）
        wait = body.get("wait") if isinstance(body.get("wait"), (int, float)) else 0
        return live.look(ws.id, body.get("turn"), str(body.get("after") or ""), wait)
    return None
