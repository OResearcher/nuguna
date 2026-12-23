"""“问 AI”的对话记录：每篇论文一个 chat.json，里面可以有多个对话（像聊天客户端那样新建、切换、删除）。

{"threads": [{"id", "title", "model", "answer_style", "created", "updated",
              "messages": [{"role": "user", "content", "anchor", "quote", "note", "at"},
                           {"role": "assistant", "id", "content", "model", "answer_style", "anchor", "note", "at"}]}]}
旧版只有一个顶层 "messages"，读的时候当成第一个对话。
"mode" 는 어디서 물었나（paper / study）. 없으면 문제가 붙은 질문이 있는지로 안다.
지운 대화는 chat-trash.json 에 30일 둔다: {"threads": [{…대화, "deleted", "batch"}]}. 한 번에 지운 것은 batch 가 같다.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import threading
from contextlib import contextmanager
from uuid import uuid4

from ..app.i18n import tr
from . import answer_styles
from ..library.paperdata import add_discussion
from ..library.store import Workspace, now_iso


TRASH = "chat-trash"
TRASH_DAYS = 30
_IMAGE = re.compile(r"chat-media/[0-9a-f]{32}\.png")
_busy: set[tuple[str, str]] = set()
_busy_lock = threading.Lock()


def _normalize(chat: dict) -> dict:
    if chat is None:
        chat = {}
    threads = chat.setdefault("threads", [])
    legacy = chat.pop("messages", None)
    if legacy:
        threads.insert(0, {"id": "t-first", "title": _title(legacy[0].get("content", "")), "model": "",
                           "created": legacy[0].get("at", ""), "updated": legacy[-1].get("at", ""), "messages": legacy})
    for t in threads:
        t.setdefault("mode", answer_styles.STUDY if any(m.get("study") for m in t.get("messages", [])) else answer_styles.PAPER)
        for x in (t, *t.get("messages", [])):
            style = x.setdefault("answer_style", answer_styles.DEFAULT)
            x["answer_style"] = answer_styles.OLD.get(style, style) if isinstance(style, str) else answer_styles.DEFAULT
    return chat


def _title(q: str) -> str:
    q = " ".join((q or "").split())
    return (q[:22] + "…") if len(q) > 22 else (q or tr("新对话"))


def threads(ws: Workspace) -> list[dict]:
    """最近用过的在前。"""
    return sorted(_normalize(ws.load("chat")).get("threads", []), key=lambda t: t.get("updated", ""), reverse=True)


def get(ws: Workspace, tid: str | None) -> dict | None:
    return next((t for t in threads(ws) if t["id"] == tid), None) if tid else None


def new_id() -> str:
    return "t" + uuid4().hex


def append(ws: Workspace, tid: str, user: dict, answer: str, model_id: str, model_name: str, used: dict | None = None,
           *, sources=None, missing=None) -> dict:
    """存一问一答；对话不存在就新建（标题取第一个问题）。回答页边笔记里的问题时，同时写成那条笔记的回复。"""
    stamp = now_iso()
    style = answer_styles.parse(user.get("answer_style"))
    msg = {"id": "m" + uuid4().hex, "role": "assistant", "content": answer, "at": stamp,
           "model": model_name, "anchor": user.get("anchor"), "note": user.get("note"), "answer_style": style}
    if user.get("answer_style_name"):
        msg["answer_style_name"] = user["answer_style_name"]
    for key in ("study", "study_turn", "study_edits"):  # 문제집 채팅은 답에도 보던 곳, turn, 고친 해설을 남긴다
        if user.get(key):
            msg[key] = user[key]
    if sources is not None:
        msg.update(sources=sources, missing=missing or [])
    if used and used.get("calls"):
        msg["usage"] = used  # 这条回答的 token 用量（usage.Meter 的快照）

    def apply(chat):
        _normalize(chat)
        t = next((x for x in chat["threads"] if x["id"] == tid), None)
        if not t:
            t = {"id": tid, "title": _title(user["content"]), "created": stamp, "messages": []}
            chat["threads"].append(t)
        t["messages"] += [{**user, "role": "user", "at": stamp, "answer_style": style}, msg]
        t.update(updated=stamp, model=model_id, answer_style=style, chat_options=user.get("chat_options", {}),
                 mode=answer_styles.STUDY if user.get("study") else answer_styles.mode_of(user.get("mode")))
    ws.update("chat", apply)
    note_id = user.get("note")
    if note_id and answer.strip():
        disc = ws.load("discussion").get("entries", [])
        old = next((d for d in disc if d.get("reply_to") == note_id and d.get("kind") == "reply" and d.get("live")), None)
        entry = {"reply_to": note_id, "kind": "reply", "body": answer.strip(), "by": model_name, "live": True}
        if old:
            entry["id"] = old["id"]
        add_discussion(ws, [entry])
    return msg


def rename(ws: Workspace, tid: str, title: str) -> None:
    def apply(chat):
        for t in _normalize(chat)["threads"]:
            if t["id"] == tid:
                t["title"] = (title or "").strip()[:60] or t["title"]
    ws.update("chat", apply)


@contextmanager
def answering(ws: Workspace, tid: str):
    """답하는 동안 그 대화는 지우지 않는다: 지우면 답이 저장되면서 앞이 잘린 대화로 되살아난다."""
    key = (str(ws.root), tid)
    with _busy_lock:
        _busy.add(key)
    try:
        yield
    finally:
        with _busy_lock:
            _busy.discard(key)


def _ids(tids) -> list[str]:
    if not isinstance(tids, list) or not all(isinstance(t, str) for t in tids):
        raise ValueError(tr("没有选中对话"))
    return tids


def delete(ws: Workspace, tids: list[str]) -> dict:
    """대화를 휴지통으로 옮긴다. 휴지통에 먼저 적고 목록에서 뺀다: 중간에 꺼져도 대화가 사라지지 않는다."""
    with _busy_lock:
        busy = {tid for root, tid in _busy if root == str(ws.root)}
    want = set(_ids(tids))
    found = [t for t in threads(ws) if t["id"] in want]
    gone = [t for t in found if t["id"] not in busy]
    batch, stamp = "b" + uuid4().hex[:16], now_iso()
    if gone:
        ids = {t["id"] for t in gone}

        def put(trash):
            rows = [t for t in trash.get("threads", []) if t["id"] not in ids]
            trash["threads"] = rows + [{**t, "deleted": stamp, "batch": batch} for t in gone]
        ws.update(TRASH, put)
        ws.update("chat", lambda chat: _normalize(chat).update(threads=[t for t in chat["threads"] if t["id"] not in ids]))
        _sweep(ws)
    return {"batch": batch if gone else "", "deleted": [t["id"] for t in gone], "busy": [t["id"] for t in found if t["id"] in busy]}


def trashed(ws: Workspace) -> list[dict]:
    """지운 대화의 목록（내용은 빼고）. 나중에 지운 것이 앞. 날짜가 지난 것이 있으면 이때 치운다."""
    if len(_trash(ws)) < len(_normalize(ws.load(TRASH))["threads"]):
        _sweep(ws)
    keep = ("id", "title", "mode", "updated", "deleted", "batch")
    rows = [{**{k: t.get(k, "") for k in keep}, "count": len(t.get("messages", []))} for t in _trash(ws)]
    return sorted(rows, key=lambda t: (t["deleted"], t["updated"]), reverse=True)


def _trash(ws: Workspace) -> list[dict]:
    limit = dt.datetime.now().astimezone() - dt.timedelta(days=TRASH_DAYS)
    return [t for t in _normalize(ws.load(TRASH))["threads"] if not _older(t.get("deleted"), limit)]


def _older(stamp, limit: dt.datetime) -> bool:
    try:
        when = dt.datetime.fromisoformat(stamp)
    except (TypeError, ValueError):
        return False  # 날짜를 모르면 지우지 않는다
    return (when if when.tzinfo else when.astimezone()) < limit


def restore(ws: Workspace, batch: str = "", tids: list[str] | None = None) -> dict:
    """한 번에 지운 묶음, 또는 고른 대화를 되돌린다."""
    want = set(_ids(tids or []))
    back = [t for t in _trash(ws) if t["id"] in want or (batch and t.get("batch") == batch)]
    if not back:
        raise ValueError(tr("没有可以恢复的对话"))
    ids = {t["id"] for t in back}

    def put(chat):
        here = {t["id"] for t in _normalize(chat)["threads"]}
        chat["threads"] += [{k: v for k, v in t.items() if k not in ("deleted", "batch")} for t in back if t["id"] not in here]
    ws.update("chat", put)
    ws.update(TRASH, lambda trash: _normalize(trash).update(threads=[t for t in trash["threads"] if t["id"] not in ids]))
    return {"restored": [t["id"] for t in back]}


def purge(ws: Workspace, tids: list[str] | None = None) -> None:
    """휴지통에서 아주 지운다. tids 가 없으면 모두."""
    _drop(ws, {t["id"] for t in _normalize(ws.load(TRASH))["threads"]} if tids is None else set(_ids(tids)))


def _sweep(ws: Workspace) -> None:
    kept = {t["id"] for t in _trash(ws)}
    _drop(ws, {t["id"] for t in _normalize(ws.load(TRASH))["threads"]} - kept)


def _drop(ws: Workspace, ids: set[str]) -> None:
    if not ids:
        return
    gone: list[dict] = []

    def apply(trash):
        rows = _normalize(trash)["threads"]
        gone.extend(t for t in rows if t["id"] in ids)
        trash["threads"] = [t for t in rows if t["id"] not in ids]
    ws.update(TRASH, apply)
    images = {n for t in gone for m in t.get("messages", []) for n in m.get("images") or [] if isinstance(n, str) and _IMAGE.fullmatch(n)}
    if images:  # 붙여 넣은 그림도 함께 지운다. 다른 대화나 메모가 쓰는 것은 둔다
        rest = "".join(json.dumps(ws.load(name), ensure_ascii=False) for name in ("chat", TRASH, "discussion", "reader"))
        for name in images:
            if name not in rest:
                (ws.root / name).unlink(missing_ok=True)


def pin(ws: Workspace, tid: str, mid: str) -> None:
    """把一条回答放到页边，成为那段旁边的一条 AI 讨论。"""
    t = get(ws, tid)
    msgs = (t or {}).get("messages", [])
    i = next((k for k, m in enumerate(msgs) if m.get("id") == mid and m.get("role") == "assistant"), None)
    if i is None:
        raise KeyError(mid)
    ans, q = msgs[i], (msgs[i - 1] if i and msgs[i - 1].get("role") == "user" else {})
    blocks = {b.get("id") for b in ws.load("paper").get("blocks", [])}
    entry = {"kind": "qa", "q": q.get("content", ""), "body": ans["content"], "by": ans.get("model", "")}
    if ans.get("anchor") in blocks:
        entry["anchor"] = ans["anchor"]
    add_discussion(ws, [entry])
