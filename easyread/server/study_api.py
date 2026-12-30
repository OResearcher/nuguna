"""문제집 모드 /api/p/<id>/study… 접수. rest는 'study/' 뒤의 조각. 모르는 경로는 None(→ 404). 모든 책에 걸친 것은 /api/study/…, 그려 보는 방은 /api/board-room/…."""
from __future__ import annotations

from ..app.i18n import tr
from ..study import files, manage, reread, whys
from ..study.board import session, share
from ..study.board.results import playback
from ..study.board import store as boards
from ..study.jobs import MAX_KEYS


def get(app, ws, rest: list[str]) -> dict | None:
    if not rest:
        whys.move(ws)  # 옛 "왜?" 기록은 채팅 대화로
        return {**files.overview(ws, app.study.list(ws.id)), "can_make": app.board_room.open()}
    if rest == ["jobs"]:
        return {"jobs": app.study.list(ws.id)}
    if len(rest) == 2 and rest[0] == "lesson":
        making = any(j["kind"] == "lesson" and j["key"] == rest[1] and j["state"] == "running" for j in app.study.list(ws.id))
        board = boards.load(ws, rest[1])
        return {"lesson": playback(board), "draft": playback(boards.load_draft(ws, rest[1])) if making else None,
                "photo": session.photo(ws, rest[1]), "shared": share.shared(ws, rest[1])}
    if len(rest) == 2 and rest[0] == "history":
        return {"versions": boards.history(ws, rest[1])}
    if len(rest) == 2 and rest[0] == "record":  # 누가 어떻게 만들었나. job: 만드는 중이거나 마지막에 실패한 작업
        return {"versions": boards.records(ws, rest[1]), "job": app.study.record(ws.id, rest[1])}
    if rest == ["manage"]:  # 해설 관리（manage.py）
        return manage.inventory(ws, app.study.list(ws.id))
    return None


def _list(body: dict, key: str, kind: str) -> list:
    v = body.get(key)
    if not isinstance(v, list) or not v or len(v) > MAX_KEYS[kind]:
        raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
    return v


def _submit(app, ws, kind: str, keys: list, body: dict, **more) -> dict:
    if not keys:  # 이미 해 둔 것뿐이면 새 작업이 없다
        return {"jobs": []}
    return {"jobs": app.study.submit(ws, kind, keys, str(body.get("model") or ""), str(body.get("effort") or ""), **more)}


def post(app, ws, rest: list[str], body: dict) -> dict | None:
    action = rest[0] if len(rest) == 1 else ""
    again = body.get("again") is True
    if action == "state":
        return files.post_state(ws, body.get("ops") or [], str(body.get("client", ""))[:40])
    if action == "tool":  # AI 의 도구（mcp_server.py → board/session.py）
        return session.call(ws, body)
    if action == "scan":
        pages = _list(body, "pages", "scan")
        if any(isinstance(n, bool) or not isinstance(n, int) for n in pages):
            raise ValueError(tr("页码不对：{page}", page=str(pages)[:20]))
        return _submit(app, ws, "scan", [n for n in pages if again or not files.scanned(ws, n)], body)
    if action == "read":  # 문제 하나나 잡은 범위만 다시 읽기（reread.py）. 결과는 GET 의 reads 로 온다
        asks = reread.asks(ws, body)
        if not 1 <= len(asks) <= MAX_KEYS["read"]:
            raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS["read"]))
        return _submit(app, ws, "read", list(asks), body, asks=asks)
    if action == "take":  # 다시 읽은 결과에서 고른 줄만 넣기
        return {"problems": reread.take(ws, str(body.get("key") or ""), str(body.get("at") or ""), body.get("rows"))}
    if action == "leave":  # 다시 읽은 결과를 버리고 그대로 두기
        reread.leave(ws, str(body.get("key") or ""))
        return {}
    if action == "add":  # AI 없이 문제를 손으로 넣기
        return {"problem": reread.add(ws, body)}
    if action == "lesson":
        ids = _list(body, "problems", "lesson")
        ahead = body.get("ahead") is True
        skip = set() if again else boards.ids(ws) | (manage.dropped(ws) if ahead else set())  # 지운 해설을 저절로 다시 만들지 않는다
        return _submit(app, ws, "lesson", [i for i in ids if i not in skip], body, ahead=ahead, request=str(body.get("request") or ""))
    if action == "back":  # 이전 판으로（다시 부르면 되돌리기 전으로）
        version = body.get("version")
        board = boards.back(ws, str(body.get("problem") or ""), version if isinstance(version, int) and not isinstance(version, bool) else 0)
        if not board:
            raise ValueError(tr("没有更早的版本"))
        return {"lesson": board}
    if action == "share":  # 실험 하나를 이 책의 다른 문제에서 베껴 쓰게 허용하거나 거두기. 배우는 사람만 한다（AI 도구에는 없다）
        pid = str(body.get("problem") or "")
        return {"problem": pid, "shared": share.change(ws, pid, body.get("result"), body.get("on"))}
    if action == "cancel":
        return {"jobs": app.study.cancel(ws.id, str(body.get("job") or ""))}
    if action == "clear":  # 끝난 작업 지우기（job을 주면 그 하나만）
        return {"jobs": app.study.clear(ws.id, str(body.get("job") or ""))}
    if action == "drop":  # 해설 지우기: 문제 id 목록이나 "all"
        problems = body.get("problems")
        if problems != "all" and (not isinstance(problems, list) or not problems):
            raise ValueError(tr("没有选中讲解"))
        return manage.drop(app, ws, problems, body.get("stop") is True)
    if action == "restore":
        return manage.restore(ws, str(body.get("batch") or ""))
    if action == "clean":
        return manage.clean(ws, str(body.get("what") or ""))
    if action == "reveal":  # study 폴더 열기
        return manage.reveal(ws)
    return None


def library_get(app, rest: list[str]) -> dict | None:
    return manage.everywhere(app) if rest == ["lessons"] else None


def library_post(app, rest: list[str], body: dict) -> dict | None:
    """모든 책의 해설 지우기·되살리기·옛 해설 치우기, 도구 초안 쓰기."""
    action = rest[0] if len(rest) == 1 else ""
    if action == "tool-draft":  # 글만 돌려준다. 실행과 저장은 데스크톱 앱이 확인하고 한다（tool_draft.py）
        return app.study.drafts.make(body)
    if action == "tool-plan":  # 도구 조합의 계획만（tool_plan.py）
        return app.study.drafts.plan(body)
    if action == "tool-draft-cancel":  # 초안과 계획이 함께 쓴다
        return app.study.drafts.cancel(body)
    if action == "drop":
        out = []
        for book in manage.everywhere(app)["books"]:
            ws = app.lib.ws(book["id"])
            done = manage.drop(app, ws, "all", body.get("stop") is True)
            out.append({"id": ws.id, **done})
        return {"books": out}
    if action == "restore":
        rows = body.get("books")
        out = []
        for row in rows if isinstance(rows, list) else []:
            ws = app.lib.ws(str((row or {}).get("id") or ""))
            if ws and row.get("batch"):
                out.append({"id": ws.id, **manage.restore(ws, str(row["batch"]))})
        return {"books": out}
    if action == "clean":
        return {"freed": sum(manage.clean(app.lib.ws(b["id"]), "old")["freed"] for b in manage.everywhere(app)["books"])}
    return None
