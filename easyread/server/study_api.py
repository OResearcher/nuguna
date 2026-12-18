"""문제집 모드 /api/p/<id>/study… 접수. rest는 'study/' 뒤의 조각. 모르는 경로는 None(→ 404). 계약서 4절."""
from __future__ import annotations

from ..app.i18n import tr
from ..study import edits, files, whys
from ..study.jobs import MAX_KEYS


def get(app, ws, rest: list[str]) -> dict | None:
    if not rest:
        whys.move(ws)  # 옛 "왜?" 기록은 채팅 대화로
        return files.overview(ws, app.study.list(ws.id))
    if rest == ["jobs"]:
        return {"jobs": app.study.list(ws.id)}
    if len(rest) == 2 and rest[0] == "lesson":
        lesson = files.load_lesson(ws, rest[1])
        concept = files.concepts(ws).get((lesson or {}).get("concept") or "")
        return {"lesson": lesson, "concept": concept}
    if len(rest) == 2 and rest[0] == "edits":
        return {"edits": edits.history(ws, rest[1])}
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
        pid = str(body.get("problem") or "")
        if body.get("undo"):
            return edits.undo(ws, pid, str(body["undo"]), app.study)
        return edits.apply(ws, pid, body.get("ops"), app.study, str(body.get("source") or ""))
    if action == "scan":
        pages = _list(body, "pages", "scan")
        if any(isinstance(n, bool) or not isinstance(n, int) for n in pages):
            raise ValueError(tr("页码不对：{page}", page=str(pages)[:20]))
        return _submit(app, ws, "scan", [n for n in pages if again or files.load_page(ws, n) is None], body)
    if action == "lesson":
        ids = _list(body, "problems", "lesson")
        return _submit(app, ws, "lesson", [i for i in ids if again or files.load_lesson(ws, i) is None], body,
                       ahead=body.get("ahead") is True)
    if action == "cancel":
        return {"jobs": app.study.cancel(ws.id, str(body.get("job") or ""))}
    if action == "clear":  # 끝난 작업 지우기（job을 주면 그 하나만）
        return {"jobs": app.study.clear(ws.id, str(body.get("job") or ""))}
    return None
