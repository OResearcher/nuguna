"""옛 "왜?" 질문과 답(state.json의 whys + answers.json)을 채팅 대화로 옮긴다. 문제마다 대화 하나.
원래 기록은 지우지 않는다. 옮긴 id는 answers.json의 moved에 남겨 두 번 옮기지 않는다."""
from __future__ import annotations

import re
from uuid import uuid4

from ..app.i18n import tr
from ..library import store
from . import files

_COLOR = re.compile(r"\[\[[abct]\|(.*?)\]\]", re.S)
_MACRO = re.compile(r"\\c[abct](?=\{)")


def _plain(text: str) -> str:
    """채팅 화면이 그리지 못하는 문제집의 색 표시를 뺀다."""
    return _MACRO.sub("", _COLOR.sub(r"\1", text or ""))


def _name(ws, pid: str, key: str) -> str:
    m = re.fullmatch(r"p(\d+)-(\d+)", pid)
    p = files.problem(ws, pid) or {}
    return tr(key, page=p.get("page") or (int(m[1]) if m else "?"), no=p.get("no") or (int(m[2]) if m else "?"))


def _messages(ws, wid: str, why: dict, answer: dict) -> list[dict]:
    pid, scene = why.get("problem") or "", str(why.get("scene") or "")
    at = why.get("at") or ""
    label = _name(ws, pid, "第 {page} 页 {no} 题")
    if scene and why.get("title"):
        label += " · " + why["title"]
    out = [{"role": "user", "content": why.get("text") or tr("这一步为什么是这样？"), "anchor": None, "quote": "", "note": None,
            "study": {"problem": pid, "scene": scene}, "study_label": label, "why": wid, "at": at}]
    if answer.get("text"):
        out.append({"role": "assistant", "id": "m" + uuid4().hex, "content": _plain(answer["text"]),
                    "model": (answer.get("by") or {}).get("model") or "AI", "anchor": None, "note": None, "at": answer.get("at") or at})
    return out


def move(ws) -> None:
    whys = files.load_state(ws).get("whys") or {}
    if not whys:
        return
    path = files.folder(ws) / "answers.json"
    with store.dir_lock(path.parent):
        data = store.read_json(path) or {"schema": files.SCHEMA, "answers": {}}
        done = set(data.get("moved") or [])
        rows = sorted((w.get("at") or "", i, w) for i, w in whys.items()
                      if i not in done and not w.get("deleted") and w.get("problem"))
        if not rows:
            return
        groups: dict[str, list] = {}
        for _, wid, why in rows:
            groups.setdefault(why["problem"], []).append(_messages(ws, wid, why, (data.get("answers") or {}).get(wid) or {}))

        def apply(chat):
            threads = chat.setdefault("threads", [])
            for pid, turns in groups.items():
                tid = "twhy-" + pid
                t = next((x for x in threads if x.get("id") == tid), None)
                if not t:
                    t = {"id": tid, "title": _name(ws, pid, "第 {page} 页 {no} 题的提问"), "model": "",
                         "created": turns[0][0]["at"], "updated": "", "messages": []}
                    threads.append(t)
                seen = {m.get("why") for m in t["messages"]}  # 표시를 남기기 전에 끊겼어도 겹치지 않게
                for turn in turns:
                    if turn[0]["why"] not in seen:
                        t["messages"] += turn
                        t["updated"] = max(t["updated"], turn[-1]["at"])
        ws.update("chat", apply)
        data["moved"] = sorted(done | {wid for _, wid, _ in rows})
        store.write_json_atomic(path, data)
