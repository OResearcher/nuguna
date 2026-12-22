"""문제집 도구를 MCP(stdio)로 내놓는 작은 서버. Claude Code·Codex 채팅이 지금 보는 해설을 읽고 바로 고친다. 담당: W1.

도구: view, read_lesson, edit_lesson, undo_edit（서버 이름 nuguna → Claude 에서는 mcp__nuguna__view 처럼 보인다）.
앱 HTTP API(X-Token)를 부르는 얇은 손님이다. 고치기의 source 는 "turn:<turn id>:m<k>"（live.py 참고）.
얼린 앱에는 python 이 없으므로 실행 파일 자신을 --study-mcp 로 다시 띄운다（scripts/backend_entry.py）.
의존 패키지 없이 JSON-RPC 2.0 을 한 줄에 하나씩 주고받는다（MCP stdio）. stdout 에는 응답만 쓰고 로그는 stderr 로.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote

ENGINES = ("claude", "codex")
TOOLS = ("view", "read_lesson", "edit_lesson", "undo_edit")
PROTOCOL = "2025-06-18"
TIMEOUT = 120  # 그림을 더하는 고치기는 느리다
LOOK_WAIT = 10  # 고친 뒤 쪽이 다시 그려 찍어 보낼 때까지 기다리는 초
READ_CHARS = 30000  # read_lesson 이 그림 원본까지 통째로 돌려주는 크기


def supported(engine: str) -> bool:
    """이 엔진의 채팅에 MCP 도구를 붙일 수 있나."""
    return engine in ENGINES


def launch_spec(base: str, token: str, paper: str, turn: str, view: dict) -> dict:
    """채팅 엔진에 넘길 MCP 서버 실행 정보."""
    frozen = bool(getattr(sys, "frozen", False))
    env = {"NUGUNA_BASE": base, "NUGUNA_TOKEN": token, "NUGUNA_PAPER": paper, "NUGUNA_TURN": turn,
           "NUGUNA_VIEW": json.dumps(view, ensure_ascii=False), "PYTHONIOENCODING": "utf-8"}
    if frozen:
        return {"name": "nuguna", "command": sys.executable, "args": ["--study-mcp"], "env": env}
    env["PYTHONPATH"] = str(Path(__file__).resolve().parents[2])  # easyread 가 들어 있는 폴더
    return {"name": "nuguna", "command": sys.executable, "args": ["-m", "easyread.study.mcp_server"], "env": env}


class ToolError(Exception):
    """모델이 읽고 고칠 수 있는 한 줄 오류."""


def _obj(props: dict, required: list[str] | None = None) -> dict:
    return {"type": "object", "properties": props, "required": required or [], "additionalProperties": False}


_PROBLEM = {"type": "string", "description": "Problem id. Defaults to the problem the user is looking at."}
_OPS = {
    "type": "array", "minItems": 1, "maxItems": 8,
    "description": ("Edit operations, at most 8, applied together as one version. Scene ids are the ones shown by view / read_lesson "
                    "(concept scenes keep their `concept/` prefix). Three shapes: "
                    '{"op":"edit","scene":"<scene id>","title":"…","body":["…"],"eq":"…","fig":…} changes only the fields given '
                    "(body is 1-2 paragraphs; \"fig\": null removes the figure, leaving fig out keeps it); "
                    '{"op":"add","after":"<scene id>","scene":{"title":"…","body":["…"],"eq":"","fig":null}} inserts a new scene '
                    "(leave `after` out to append; never give the new scene an id); "
                    '{"op":"remove","scene":"<scene id>"} deletes a scene.'),
    "items": {"type": "object", "properties": {"op": {"type": "string", "enum": ["edit", "add", "remove"]}}, "required": ["op"]},
}
DEFS = [
    {"name": "view", "description": (
        "Show what the learner is looking at right now: the view (problem, scene, position, current step), the problem's statement and answer, "
        "the scene list of its lesson (the generated explanation, not the book's answer key), the current scene in full with its figure source, "
        "and a picture of that figure exactly as the learner's screen draws it. "
        "Call this first when the question refers to 'this', 'here' or the current scene. "
        "After edit_lesson or undo_edit, call view again: it waits for the page to redraw and returns the new picture, so you can check that the figure really shows what you meant."),
     "inputSchema": _obj({})},
    {"name": "read_lesson", "description": (
        "Read the generated lesson of a problem: scenes in reading order with id, title, body, eq (equation) and fig (the figure source: svg markup, "
        "graph/table/lines data, or a video/diagram plan). Concept scenes (shared explanation of the underlying concept) have ids starting with `concept/`. "
        "Use `scenes` to read only some of them; a long lesson read whole returns figure kind/alt only."),
     "inputSchema": _obj({"problem": _PROBLEM, "scenes": {"type": "array", "items": {"type": "string"}, "description": "Scene ids to return."}})},
    {"name": "edit_lesson", "description": (
        "Change the lesson immediately: rewrite a scene, add a scene or remove one. The learner's page re-renders in place and the edit is undoable, "
        "so use it as soon as the learner asks for a fix or an extra explanation; do not ask for confirmation first. "
        "A figure (fig) follows the figure rules in your instructions: graph, svg (every shape needs a class: lines ln, fills pa pb pc pt pi; "
        "unclassed shapes are invisible and the edit is refused), table or lines. "
        "Use video (manim) or diagram kinds only when the learner explicitly asked for a video, animation or diagram. "
        "Write what the learner asked about first: if they ask what something is, the body must say what it is. "
        "Returns the new version, the changed scene ids and removed ids; then call view to look at the redrawn figure."),
     "inputSchema": _obj({"problem": _PROBLEM, "ops": _OPS}, ["ops"])},
    {"name": "undo_edit", "description": (
        "Undo an edit: restores the lesson to the state before `version`, dropping that version and every later one. "
        "Without `version`, undoes the newest edit made in this chat turn."),
     "inputSchema": _obj({"version": {"type": "string", "description": "Version id returned by edit_lesson."}, "problem": _PROBLEM})},
]


def _http(base: str, token: str):
    """실제 HTTP 호출. 오류 본문의 {"error": …} 글을 ToolError 로 올린다."""
    def request(method: str, path: str, body: dict | None = None) -> dict:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        req = urllib.request.Request(base.rstrip("/") + path, data=data, method=method)
        req.add_header("X-Token", token)
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return json.loads(r.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                msg = str(json.loads(raw).get("error") or "")
            except (ValueError, AttributeError):
                msg = ""
            raise ToolError(msg or f"HTTP {e.code}: {raw[:200]}") from None
        except (urllib.error.URLError, OSError, TimeoutError) as e:
            raise ToolError(f"cannot reach the Nuguna app: {getattr(e, 'reason', e)}") from None
        except ValueError:
            raise ToolError("the Nuguna app sent an unreadable answer") from None
    return request


class Server:
    def __init__(self, env: dict | None = None, request=None):
        env = dict(os.environ if env is None else env)
        self.paper = env.get("NUGUNA_PAPER", "")
        self.turn = env.get("NUGUNA_TURN", "")
        try:
            view = json.loads(env.get("NUGUNA_VIEW") or "{}")
        except ValueError:
            view = {}
        self.view = view if isinstance(view, dict) else {}
        self.request = request or _http(env.get("NUGUNA_BASE", ""), env.get("NUGUNA_TOKEN", ""))
        self.k = 0  # 이 프로세스의 고치기 호출 수（성공·실패 모두）
        self.last = ""  # 마지막으로 성공한 고치기의 source: view 는 그 고치기를 다시 그린 사진을 기다린다

    # ---- JSON-RPC ----
    def handle(self, msg: dict) -> dict | None:
        """요청 하나 → 응답（알림이면 None）."""
        method, mid = msg.get("method"), msg.get("id")
        params = msg.get("params") if isinstance(msg.get("params"), dict) else {}
        if mid is None:  # 알림（notifications/initialized 등）은 답하지 않는다
            return None
        if method == "initialize":
            ver = params.get("protocolVersion")
            from .. import __version__
            return self._ok(mid, {"protocolVersion": ver if isinstance(ver, str) and ver else PROTOCOL, "capabilities": {"tools": {}},
                                  "serverInfo": {"name": "nuguna", "version": __version__}})
        if method == "ping":
            return self._ok(mid, {})
        if method == "tools/list":
            return self._ok(mid, {"tools": DEFS})
        if method == "tools/call":
            return self._ok(mid, self.call(str(params.get("name") or ""), params.get("arguments")))
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"method not found: {method}"}}

    @staticmethod
    def _ok(mid, result: dict) -> dict:
        return {"jsonrpc": "2.0", "id": mid, "result": result}

    def call(self, name: str, args) -> dict:
        args = args if isinstance(args, dict) else {}
        fn = getattr(self, "tool_" + name, None) if name in TOOLS else None
        try:
            if not fn:
                raise ToolError(f"unknown tool: {name}")
            return self._text(fn(args))
        except ToolError as e:
            return {"content": [{"type": "text", "text": str(e) or "failed"}], "isError": True}
        except Exception as e:  # noqa: BLE001 —— 서버가 죽지 않게
            return {"content": [{"type": "text", "text": f"internal error: {e}"}], "isError": True}

    @staticmethod
    def _text(value) -> dict:
        """도구 결과. dict 의 "_image"（PNG base64）는 글 뒤에 그림 칸으로 붙인다."""
        image = value.pop("_image", None) if isinstance(value, dict) else None
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        content = [{"type": "text", "text": text}]
        if image:
            content.append({"type": "image", "data": image, "mimeType": "image/png"})
        return {"content": content}

    # ---- 도구 ----
    def _path(self, *parts: str) -> str:
        return f"/api/p/{quote(self.paper, safe='')}/study" + "".join("/" + quote(p, safe="") for p in parts)

    def _pid(self, args: dict) -> str:
        pid = args.get("problem") or self.view.get("problem") or ""
        if not isinstance(pid, str) or not pid:
            raise ToolError("no problem id: pass `problem` or call view first")
        return pid

    def _lesson(self, pid: str) -> tuple[dict, list[dict]]:
        """(lesson, 읽는 순서의 장면들). 개념 장면은 id 앞에 concept/ 를 붙인다."""
        res = self.request("GET", self._path("lesson", pid))
        lesson, concept = res.get("lesson"), res.get("concept") or {}
        if not isinstance(lesson, dict):
            raise ToolError(f"problem {pid} has no lesson yet")
        out = []
        for sc in lesson.get("scenes") or []:
            if sc.get("use") == "concept":
                out += [{**c, "id": "concept/" + str(c.get("id"))} for c in concept.get("scenes") or []]
            else:
                out.append(sc)
        return lesson, out

    def tool_view(self, args: dict) -> dict:
        pid = self._pid({})
        out: dict = {"view": self.view}
        ov = self.request("GET", self._path())
        prob = next((p for p in ov.get("problems") or [] if p.get("id") == pid), None)
        if prob:
            keep = ("id", "page", "no", "text", "answer")
            out["problem"] = {k: v for k, v in prob.items() if k in keep or (isinstance(v, (str, int)) and len(str(v)) <= 120 and k not in ("box", "boxes"))}
        try:
            _, scenes = self._lesson(pid)
        except ToolError as e:
            out["lesson"] = str(e)
            return out
        here = self.view.get("scene")
        out["scenes"] = [{"id": s.get("id"), "title": s.get("title", ""), **({"current": True} if s.get("id") == here else {})} for s in scenes]
        now = next((s for s in scenes if s.get("id") == here), None)
        if now:
            out["current_scene"] = self._row(now, True)
        out.update(self._picture())
        return out

    def _picture(self) -> dict:
        """배우는 사람 화면의 그림 사진. 이 turn 에서 고쳤으면 쪽이 다시 그려 찍어 보낼 때까지 기다린다."""
        try:
            got = self.request("POST", self._path("look"), {"turn": self.turn, "after": self.last, "wait": LOOK_WAIT if self.last else 0})
        except ToolError as e:
            return {"picture": f"no picture: {e}"}
        if got.get("image"):
            return {"picture": f"attached below: the figure of scene {got.get('scene') or '?'} as the learner's screen draws it now", "_image": got["image"]}
        why = {"not-drawn": "the page did not redraw this edit in time (the learner may be on another problem or scene); judge from the figure source",
               "no-picture": "the learner's screen has no drawn figure to capture (no figure, or a table, equation lines or video)",
               "closed": "this chat turn has ended"}.get(got.get("none"), "no picture")
        return {"picture": why}

    @staticmethod
    def _row(s: dict, fig_source: bool) -> dict:
        fig = s.get("fig") if isinstance(s.get("fig"), dict) else None
        if fig and fig_source:
            fig = {k: v for k, v in fig.items() if k not in ("render", "spots", "rise") and not str(k).startswith("_")}
        elif fig:
            fig = {"kind": fig.get("kind", ""), "alt": fig.get("alt", "")}
        return {"id": s.get("id"), "title": s.get("title", ""), "body": s.get("body") or [], "eq": s.get("eq", ""), "fig": fig}

    def tool_read_lesson(self, args: dict) -> dict:
        pid = self._pid(args)
        _, scenes = self._lesson(pid)
        want = args.get("scenes")
        picked = isinstance(want, list) and bool(want)
        if picked:
            scenes = [s for s in scenes if s.get("id") in want]
        rows = [self._row(s, True) for s in scenes]
        if not picked and len(json.dumps(rows, ensure_ascii=False)) > READ_CHARS:  # 길면 그림 원본은 골라 읽게
            return {"problem": pid, "scenes": [self._row(s, False) for s in scenes],
                    "note": "figure sources left out because the lesson is long; pass scenes=[...] to read them"}
        return {"problem": pid, "scenes": rows}

    def _source(self) -> str:
        src = f"turn:{self.turn}:m{self.k}"
        self.k += 1
        return src

    def tool_edit_lesson(self, args: dict) -> dict:
        pid, ops = self._pid(args), args.get("ops")
        if not isinstance(ops, list) or not ops:
            raise ToolError("`ops` must be a non-empty list of edit/add/remove operations")
        if len(ops) > 8:
            raise ToolError("at most 8 ops per call; split them into several calls")
        source = self._source()
        res = self.request("POST", self._path("edit"), {"problem": pid, "ops": ops, "source": source})
        self.last = source
        scenes = res.get("scenes") or []
        return {"version": res.get("version"), "scenes": scenes, "removed": res.get("removed") or [], "show": res.get("show") or (scenes[0] if scenes else "")}

    def tool_undo_edit(self, args: dict) -> dict:
        pid, version = self._pid(args), args.get("version")
        if not version:
            hist = self.request("GET", self._path("edits", pid)).get("edits") or []
            mine = [h for h in hist if str(h.get("source", "")).startswith(f"turn:{self.turn}:")]
            if not mine:
                raise ToolError("no edit was made in this chat turn, so there is nothing to undo; pass `version`")
            version = mine[-1].get("version")
        source = self._source()
        res = self.request("POST", self._path("edit"), {"problem": pid, "undo": str(version), "source": source})
        self.last = source
        return {"undone": str(version), "version": res.get("version")}


def main(argv: list[str]) -> int:
    """stdio MCP 서버. 한 줄에 JSON 하나."""
    for stream in (sys.stdin, sys.stdout):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    server = Server()
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
            reply = server.handle(msg) if isinstance(msg, dict) else None
        except ValueError:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}}
        except Exception as e:  # noqa: BLE001
            print(f"nuguna mcp: {e}", file=sys.stderr)
            reply = None
        if reply is not None:
            sys.stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
