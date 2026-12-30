"""AI 가 보드 하나를 보고 고치는 자리. 도구 여섯 개와 선택 도구 `workspace`, `program` 의 뜻이 여기 있다.

두 가지 쓰임이 있다.
- make: 해설을 새로 만든다. 원고는 초안으로 쌓이고 finish 가 받아들여야 저장된다.
- chat: 채팅 중에 고친다. 오류 없는 edit 마다 바로 새 판으로 저장하고 화면에 알린다.
AI 엔진은 MCP（mcp_server.py）로, 그 서버는 POST study/tool 로 여기에 닿는다.
"""
from __future__ import annotations

import base64
import json
import re
import secrets
import threading

from ...app.i18n import tr
from ...app.log import log
from .. import files, mcp_server
from . import calc, prompt, reuse, runtime, skills, store
from .room import RoomError
from .results import Results
from .repair import RepairLoop
from .trace import Trace
from .workspace import ArtifactWorkspace

LOOK_MAX = 4  # 한 번에 보는 사진 수
ASK_LIMIT = 15  # 저장된 도구의 목록이나 제작 방법만 묻고 기다리는 시간(초). 답이 없어도 하던 일은 계속한다
_SHOWN = {"search", "fork", "write", "preview", "publish"}  # 화면의 진행 표시에 "workspace-…" 로 알리는 workspace 의 일
_SYMBOLS = re.compile(r"^symbols[ \t]*\n(?:[ \t]+.*\n|[ \t]*\n)*", re.M)  # 머리의 symbols 칸
_open: dict[str, "Session"] = {}
_lock = threading.Lock()


class ToolError(Exception):
    """AI 가 읽고 고칠 수 있는 오류."""


class Session:
    def __init__(self, room, ws, pid: str, mode: str, by: dict, cancel=None, view: dict | None = None, tell=None, saved=None, picture=None, trace=None):
        """view: 채팅에서 배우는 사람이 지금 보는 자리. tell(stage, done, total): 만드는 중의 진행. saved(board, show): 새 판을 쓴 뒤.
        picture(): 문제 그림 파일（못 만들면 None）. trace: 한 일을 적는 곳（trace.py）."""
        self.id = secrets.token_hex(8)
        self.room, self.ws, self.pid, self.mode, self.by = room, ws, pid, mode, by
        self.cancel, self.view = cancel, view or {}
        self._tell, self._saved, self._picture = tell or (lambda *a: None), saved or (lambda *a: None), picture or (lambda: None)
        now = store.load(ws, pid) or {}
        self.results = Results(now)
        self.repairs = RepairLoop()
        self.workspace = ArtifactWorkspace(
            send=lambda work: self.room.run({"kind": "artifact", "paper": str(ws.id), "session": self.id, **work}, cancel=self.cancel, limit=runtime.LIMIT),
            saved=self._kept, keep=self.results.publish, shelf=reuse.Shelf(ws, pid, self._kept, self._programs),
            methods=skills.Skills(lambda work: self.room.run({"kind": "skill", "paper": str(ws.id), "session": self.id, **work}, cancel=self.cancel, limit=ASK_LIMIT)))
        self.source = "" if mode == "make" else now.get("source", "")
        self.old = now.get("source", "") if mode == "make" else ""
        self.steps: list[dict] = []  # 마지막으로 그려 본 단계들 {id, title, line, end, …}
        self.title, self.problems, self.unclear = now.get("title", ""), [], []
        self.crowded: list[dict] = []  # 그림에서 겹치거나 잘린 글자. 알려만 주고 막지 않는다
        self.seen: dict[str, str] = {}  # 단계 id → 사진으로 본 원고 조각
        self.finished, self.answer = False, None
        self.asked: set[str] = set()  # 맺기 전에 한 번만 되묻는 것（once）
        self.trace, self._row = trace or Trace(), {}  # 지금 하는 일의 줄
        self._busy = threading.Lock()  # 도구 하나씩: 원고를 두 손이 고치지 않는다

    # ---------- 열고 닫기 ----------
    def __enter__(self):
        with _lock:
            _open[self.id] = self
        return self

    def __exit__(self, *_):
        with _lock:
            _open.pop(self.id, None)

    def call(self, name: str, args: dict) -> dict:
        """{"text", "images": [base64 JPEG], "error"}"""
        fn = getattr(self, "tool_" + name, None) if name in mcp_server.tools() else None
        if not fn or (name == "finish" and self.mode != "make"):
            return _bad(f"unknown tool: {name}")
        with self._busy:
            self._row = self.trace.open(name)
            try:
                out = fn(args if isinstance(args, dict) else {})
                return {"images": [], "error": False, **(out if isinstance(out, dict) else {"text": out})}
            except (ToolError, RoomError, ValueError) as e:
                if not self._row.get("found"):
                    self.trace.found(self._row, "error", [str(e)])
                return _bad(str(e))
            except Exception as e:  # noqa: BLE001
                log.exception("보드 도구 오류 %s", name)
                self.trace.found(self._row, "error", [str(e)])
                return _bad(f"internal error: {e}")
            finally:
                self.trace.close(self._row)

    # ---------- 보기 ----------
    def tool_problem(self, args: dict) -> dict:
        self._stage("read")
        p = files.problem(self.ws, self.pid) or {}
        rows = ["Problem " + json.dumps({k: p.get(k) for k in ("no", "text", "choices", "answer", "topic", "source")}, ensure_ascii=False)]
        if (p.get("answer") or {}).get("from") == "ai":
            rows.append("The book shows no answer; this one came from an AI, so check it with calc.")
        elif not (p.get("answer") or {}).get("from"):
            rows.append("The book shows no answer. Work it out, check it with calc, and give it to finish(answer).")
        if self.view:
            rows.append("The learner is looking at " + json.dumps(self.view, ensure_ascii=False))
        source = self.source or self.old
        if source:
            what = "Current board" if self.source else "The old board, for reference only (your board is empty)"
            rows.append(f"{what}, with line numbers:\n" + number(source))
        else:
            rows.append("The board is empty.")
        path = self._picture()
        return {"text": "\n\n".join(rows), "images": [base64.b64encode(path.read_bytes()).decode("ascii")] if path else []}

    def tool_help(self, args: dict) -> str:
        name, cards = str(args.get("card") or "").strip(), prompt.cards()
        self.trace.note(self._row, card=name)
        if name in cards:
            return cards[name]
        return ("No such card. " if name else "") + "Cards:\n- board: 보드 원고 쓰는 법\n" + prompt.card_list()

    def tool_look(self, args: dict) -> dict:
        """그려진 모습. shots 로 여러 장, 없으면 step 하나."""
        if not self.source:
            raise ToolError("the board is empty; write it with edit first")
        shots = args.get("shots") if isinstance(args.get("shots"), list) and args.get("shots") else [args]
        if len(shots) > LOOK_MAX:
            raise ToolError(f"at most {LOOK_MAX} pictures per call")
        if not self.steps:
            self._check()
        known = {s["id"]: s for s in self.steps}
        work = []
        for shot in shots:
            shot = shot if isinstance(shot, dict) else {}
            step = str(shot.get("step") or self.view.get("step") or next(iter(known), ""))
            if step not in known:
                raise ToolError(f"no step called {step or '(none)'}; steps: {', '.join(known) or 'none'}")
            names = {x["name"] for x in known[step].get("sliders") or []}
            values = {str(k): float(v) for k, v in (shot.get("values") or {}).items() if isinstance(v, (int, float))} if isinstance(shot.get("values"), dict) else {}
            if set(values) - names:
                raise ToolError(f"step {step} has no slider {', '.join(sorted(set(values) - names))}; it has {', '.join(sorted(names)) or 'none'}")
            work.append({"step": step, "values": values, "parts": int(shot.get("parts") or 0) or None, "theme": "dark" if shot.get("dark") else "light", "width": 420 if shot.get("phone") else 860})
        self._stage("look")
        self.trace.note(self._row, steps=list(dict.fromkeys(w["step"] for w in work)), n=len(work))
        res = self.room.run(self._work("look", shots=work), self.cancel)
        images, rows = [], []
        for shot, got in zip(work, res.get("shots") or []):
            self.seen[shot["step"]] = self._piece(known[shot["step"]])
            images += got.get("images") or []
            row = f"{shot['step']}: height {got.get('height')}" + (f", values {json.dumps(got.get('values'), ensure_ascii=False)}" if got.get("values") else "")
            if got.get("empty"):
                row += f"; lines {', '.join(map(str, got['empty']))} show nothing at these values"
            if len(got.get("images") or []) > 1:
                row += f"; tall, so cut into {len(got['images'])} pictures from top to bottom"
            self.trace.found(self._row, "crowded", got.get("crowded"))
            self.trace.found(self._row, "visual", got.get("visual"))
            rows.append(row + _listed(got.get("crowded"), "; text in the picture that may be hard to read:")
                        + _listed(got.get("visual"), "; check the plot at these values:"))
        left = self._unseen()
        if self.mode == "make" and left:
            rows.append("not looked at since the last change: " + ", ".join(left))
        self._stage("look")
        return {"text": "\n".join(rows), "images": images}

    # ---------- 고치기 ----------
    def tool_edit(self, args: dict) -> str:
        """source 로 통째로 쓰거나 edits 로 조각을 바꾼다. 그려 보고 오류 줄을 돌려준다."""
        self._stage("write")
        if self.mode == "chat" and self.source and not self.steps:  # 무엇이 바뀌었는지 알려면 고치기 전의 단계도 알아야 한다
            self._check()
        before = {s["id"]: self._piece(s) for s in self.steps}
        text = self._changed(args)
        if text == self.source:
            raise ToolError("nothing changed")
        kept = self.source, self.steps, self.title, self.problems, self.unclear, self.crowded
        self.source = text
        try:
            self._check()
            if not self.problems:
                attached = self.results.attached(self.steps)
        except Exception:
            self.source, self.steps, self.title, self.problems, self.unclear, self.crowded = kept
            raise
        changed = [s["id"] for s in self.steps if before.get(s["id"]) != self._piece(s)]
        self.trace.note(self._row, steps=changed, whole=bool(args.get("source")))
        self.trace.found(self._row, "problem", self.problems)
        self.trace.found(self._row, "crowded", self.crowded)
        if self.problems:
            listed = "\n".join(f"{p['line']}: {p['message']}" + self._quote(p["line"]) for p in self.problems)
            if self.mode == "chat":  # 배우는 사람의 해설을 깨진 채로 두지 않는다
                broken = self.source
                self.source, self.steps, self.title, self.problems, self.unclear, self.crowded = kept
                return _bad(f"not saved; the board stays as it was. Problems (line: message) in your version:\n{listed}\n\nYour version around them:\n{around(broken, listed)}")
            return f"Written, with problems to fix (line: message):\n{listed}\n\n{self._outline()}"
        if self.mode == "make":
            store.save_draft(self.ws, self.pid, self.source, self.title, self.steps, **attached)
            self._stage("write")
            return f"Written without problems. Changed steps: {', '.join(changed) or 'none'}. Look at them.\n{self._outline()}" + _listed(self.crowded, CROWDED)
        board = store.save(self.ws, self.pid, self.source, self.title, self.steps, self.by, "chat",
                           seconds=round(self.trace.seconds()), log=self.trace.rows(), **attached)
        show = str(args.get("show") or "")
        show = show if any(s["id"] == show for s in self.steps) else (changed[0] if changed else "")
        self._saved(board, changed, show)
        return f"Saved as version {board['version']}; the learner sees it now. Changed steps: {', '.join(changed) or 'none'}.\n{self._outline()}" + self._doubts() + _listed(self.crowded, CROWDED)

    def _changed(self, args: dict) -> str:
        whole, edits = args.get("source"), args.get("edits")
        if isinstance(whole, str) and whole.strip():
            return whole.replace("\r\n", "\n").strip("\n") + "\n"
        if not isinstance(edits, list) or not edits:
            raise ToolError("give source (the whole board) or edits ([{\"old\": …, \"new\": …}])")
        text = self.source
        for i, e in enumerate(edits, 1):
            old, new = (e.get("old"), e.get("new")) if isinstance(e, dict) else (None, None)
            if not isinstance(old, str) or not isinstance(new, str):
                raise ToolError(f"edit {i} needs old and new text")
            old, new = old.replace("\r\n", "\n"), new.replace("\r\n", "\n")
            if not old:  # 빈 old 는 맨 끝에 덧붙인다
                text = text.rstrip("\n") + "\n\n" + new.strip("\n") + "\n"
                continue
            n = text.count(old)
            if n != 1:
                raise ToolError(f"edit {i}: the old text appears {n} times, it must appear exactly once; nothing was changed")
            text = text.replace(old, new)
        return text

    def tool_calc(self, args: dict) -> str:
        lines = args.get("lines")
        lines = [lines] if isinstance(lines, str) else lines
        if not isinstance(lines, list) or not lines:
            raise ToolError("give lines, e.g. [\"F = 3/((s+1)*(s+4))\", \"apart(F, s)\"]")
        self._stage("calc")
        rows, done = [], calc.run([str(x) for x in lines])
        self.trace.note(self._row, n=len(done))
        self.trace.found(self._row, "error", [f"{r['line']}: {r['error']}" for r in done if r.get("error")])
        for r in done:
            rows.append(f"{r['line']}\n  " + (f"ERROR {r['error']}" if r.get("error") else r["value"] + (f"  ≈ {r['number']}" if r.get("number") else "") + (f"  TeX: {r['tex']}" if r.get("tex") else "")))
        return "\n".join(rows)

    def tool_workspace(self, args: dict) -> str | dict:
        """선택 도구: 실험 파일은 workspace.py 가 들고, 실행은 Electron 이 한다. 기록에는 한 일과 개수만 남긴다."""
        return self.workspace.execute(
            args, note=lambda **facts: self.trace.note(self._row, **facts),
            failed=lambda text: self.trace.found(self._row, "error", [text]),
            begin=lambda action: self._stage("workspace-" + action) if action in _SHOWN else None)

    def _kept(self) -> dict:
        """지금 저장된 해설에 든 결과. 만드는 중인 초안의 것은 아니다."""
        return Results(store.load(self.ws, self.pid) or {}).items

    def _programs(self, query: str) -> dict:
        """검색이 묻는 것: 코드 설정과 query 에 맞는 저장 도구. 실행도 권한 요청도 하지 않는다."""
        ask = {"action": "suggest", "task": query} if query else {"action": "list", "limit": 1}
        res = self.room.run(runtime.work(ask, self.ws.id, self.id), cancel=self.cancel, limit=ASK_LIMIT)
        answer = json.loads(runtime.result(res, structured=True))
        return {**answer, "tools": []} if self.repairs.stopped and isinstance(answer, dict) else answer

    def tool_program(self, args: dict) -> str:
        """선택 도구: 코드 실행은 Electron 이 한다. 앱이 준 권한·결과 글만 다룬다."""
        work = runtime.work(args, self.ws.id, self.id)
        self.trace.note(self._row, action=work["action"], language=work.get("language"), name=work.get("name"),
                        toolId=work.get("toolId"), baseId=work.get("baseId"))
        text = self.repairs.execute(
            work, lambda job: self.room.run(job, cancel=self.cancel, limit=runtime.LIMIT),
            lambda **facts: self.trace.note(self._row, **facts))
        if "output" in work:
            return self.results.add(work["output"], text)
        return (self.results.drawn(text) or runtime.short(text)) if work["action"] == "run" else text

    def tool_finish(self, args: dict) -> str:
        if not self.source:
            raise ToolError("the board is empty")
        if self.problems:
            self._back("problem", self.problems)
            raise ToolError("fix these first:\n" + "\n".join(f"{p['line']}: {p['message']}" for p in self.problems))
        left = self._unseen()
        if left:
            self._back("unseen", [", ".join(left)])
            raise ToolError("look at these steps first (they changed since you last saw them): " + ", ".join(left))
        ask = [p for p in self.unclear if p.get("once") and p["message"] not in self.asked]
        if ask:  # 앱이 옳고 그름을 가릴 수 없는 것: 한 번 더 생각하게 하고, 그래도 이대로면 받는다
            self.asked |= {p["message"] for p in ask}
            self._back("doubt", ask)
            raise ToolError("think again about this, once:\n" + "\n".join(f"{p['line']}: {p['message']}" + self._quote(p["line"]) for p in ask) + "\nIf this problem truly has no such place, do not invent one; call finish again as it is.")
        tight = [p for p in self.crowded if f"{p['line']}: {p['message']}" not in self.asked]
        if tight:  # 일부러 겹친 그림일 수도 있으니 한 번만 묻는다
            self.asked |= {f"{p['line']}: {p['message']}" for p in tight}
            self._back("crowded", tight)
            raise ToolError("some text in the pictures may be hard to read:" + _listed(tight, "") + "\nMove it if it is a mistake. If you drew it that way on purpose, call finish again as it is.")
        answer = args.get("answer")
        if isinstance(answer, dict):
            no = answer.get("no") if isinstance(answer.get("no"), int) and not isinstance(answer.get("no"), bool) and answer["no"] > 0 else 0
            text = str(answer.get("text") or "")[:400]
            self.answer = {"no": no, "text": text} if no or text else None
        self.finished = True
        return "Accepted. You are done; stop here."

    # ---------- 안쪽 ----------
    def _back(self, kind: str, rows: list) -> None:
        self.trace.note(self._row, back=True)
        self.trace.found(self._row, kind, rows)

    def _work(self, kind: str, **more) -> dict:
        if self.results.items and kind == "check":
            # A cheap prefilter only. The board parser decides which references are cells.
            more["results"] = {k: v for k, v in self.results.items.items() if k in self.source}
        elif self.results.items and kind == "look":
            shown = {shot["step"] for shot in more["shots"]}
            more.update(self.results.attached(s for s in self.steps if s["id"] in shown))
        return {"kind": kind, "source": self.source, "photo": photo(self.ws, self.pid), "lang": files.target(self.ws), **more}

    def _check(self) -> None:
        res = self.room.run(self._work("check"), self.cancel)
        self.steps, self.title, self.problems = res.get("steps") or [], str(res.get("title") or ""), res.get("problems") or []
        self.unclear, self.crowded = res.get("unclear") or [], res.get("crowded") or []
        if self.mode == "chat":
            self.unclear = [p for p in self.unclear if not p.get("making")]
        if self.mode == "make":  # 새 해설은 헷갈릴 것이 없어야 끝난다. 이미 있는 해설을 고칠 때는 알려만 준다
            self.problems = sorted(self.problems + [p for p in self.unclear if not p.get("once")], key=lambda p: p["line"])

    def _piece(self, step: dict) -> str:
        """단계의 글, 모두가 쓰는 머리 부분, 이 단계에 보이는 글자의 뜻. 이것이 같으면 화면도 같다."""
        lines = self.source.split("\n")
        first = min((s["line"] for s in self.steps), default=len(lines) + 1)
        head = _SYMBOLS.sub("", "\n".join(lines[:first - 1]) + "\n").rstrip()  # 글자 하나의 뜻을 더했다고 모든 단계를 다시 보게 하지 않는다
        return "\0".join([head, "\n".join(lines[step["line"] - 1:step["end"]]).rstrip(), *(step.get("symbols") or [])])

    def _unseen(self) -> list[str]:
        return [s["id"] for s in self.steps if self.seen.get(s["id"]) != self._piece(s)]

    def _outline(self) -> str:
        return "Steps: " + "; ".join(f"{s['id']} (lines {s['line']}-{s['end']}" + (", sliders " + " ".join(x["name"] for x in s["sliders"]) if s.get("sliders") else "") + ")" for s in self.steps)

    def _doubts(self) -> str:
        """채팅에서 고친 뒤: 뜻이 없는 글자처럼 배우는 사람이 헷갈릴 것들."""
        rows = [f"{p['line']}: {p['message']}" for p in self.unclear[:8]]
        return "\n\nSaved, but the learner could get lost here. Fix what belongs to your change (meanings of letters go in the symbols block, not in a table or text):\n" + "\n".join(rows) if rows else ""

    def _quote(self, n: int) -> str:
        lines = self.source.split("\n")
        return f"   ⟨{lines[n - 1].strip()[:120]}⟩" if 0 < n <= len(lines) else ""

    def _stage(self, name: str) -> None:
        self._tell(name, len(self.steps) - len(self._unseen()), len(self.steps))


CROWDED = "\n\nText in the pictures that may be hard to read (move it unless you meant it; the drawing itself is up to you):"
TOOLS = mcp_server.TOOLS


def _bad(text: str) -> dict:
    return {"text": text or "failed", "images": [], "error": True}


def _listed(found: list | None, head: str) -> str:
    """줄 번호를 단 목록. 없으면 빈 글."""
    return head + "".join(f"\n{p['line']}: {p['message']}" for p in found) if found else ""


def number(source: str) -> str:
    return "\n".join(f"{i:>3} {line}" for i, line in enumerate(source.rstrip("\n").split("\n"), 1))


def around(source: str, listed: str) -> str:
    """오류 난 줄의 앞뒤 두 줄씩."""
    want, lines = set(), source.split("\n")
    for row in listed.split("\n"):
        n = row.split(":", 1)[0]
        if n.isdigit():
            want |= set(range(max(1, int(n) - 2), min(len(lines), int(n) + 2) + 1))
    return "\n".join(f"{n:>3} {lines[n - 1]}" for n in sorted(want))[:4000]


def photo(ws, pid: str) -> dict | None:
    """보드의 photo 칸이 쓸 문제 그림: 쪽 그림의 주소와 문제 상자."""
    p = files.problem(ws, pid) or {}
    pages = ((ws.load("paper") or {}).get("meta") or {}).get("pages") or []

    def part(n, boxes):
        page = pages[n - 1] if 0 < int(n or 0) <= len(pages) else {}
        return {"src": f"/p/{ws.id}/{page['img']}?w=1400", "w": page.get("w") or 1, "h": page.get("h") or 1, "boxes": boxes} if page.get("img") and boxes else None
    first = part(p.get("page"), p.get("boxes"))
    more = [x for m in p.get("more") or [] if (x := part(m["page"], m["boxes"]))]
    return first and ({**first, "more": more} if more else first)


def get(session_id: str, ws_id: str) -> Session | None:
    with _lock:
        s = _open.get(str(session_id or ""))
    return s if s and s.ws.id == ws_id else None


def call(ws, body: dict) -> dict:
    """POST study/tool: MCP 서버가 부른다."""
    s = get(body.get("session"), ws.id)
    return s.call(str(body.get("name") or ""), body.get("args")) if s else _bad(tr("这次制作已经结束"))
