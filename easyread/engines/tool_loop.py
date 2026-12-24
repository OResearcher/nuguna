"""API·로컬 모델이 도구를 쓰며 일하게 한다: 묻기 → 모델이 부른 도구를 실행 → 결과를 돌려주기를 끝날 때까지 되풀이한다.

에이전트（Claude Code, OpenCode …）는 이 일을 스스로 한다. API 는 앱이 해야 해서 여기 모았다.
형식마다 다른 것（대화를 쌓는 모양, 답에서 도구 부름을 읽는 법）은 *Talk 네 개에 있고, 보내기·이벤트 나누기·오류 말은 openai_api.py 의 것을 같이 쓴다.

kit: {"defs": 도구 설명（MCP 의 tools/list 모양）, "call": (이름, 인자) → {"text", "images": [base64 JPEG], "error"},
      "go_on": () → 모델이 멈췄을 때 이어 시킬 말. 끝났으면 ""（없어도 된다）}
"""
from __future__ import annotations

import base64
import json
import mimetypes
import queue
import random
import re
import threading
import urllib.error
from collections.abc import Iterator
from dataclasses import dataclass, field
from http.client import IncompleteRead
from pathlib import Path

from ..app.i18n import tr
from ..app.log import log
from . import openai_api, usage, wires
from .engines import Cancelled, EngineError
from .stream_recovery import StreamInterrupted

ROUNDS = 150            # 한 번 시킨 일에 모델을 부르는 횟수. 헛도는 모델이 요금을 끝없이 쓰지 않게 한다
SAME_ERROR = 5          # 같은 오류만 이만큼 이어지면 멈춘다
KEEP_PICTURES = 4       # 대화가 너무 길어지면 최근 사진만 남긴다
FULL = 0.75             # 모델이 읽을 수 있는 길이의 이만큼이 차면 옛 사진을 뺀다
GONE = "[An earlier picture was removed to save space. Look again if you need it.]"
SHOWN = "Pictures returned by the tool calls above, in order."
CUT = "Your last message was cut off because it was too long. Continue in smaller pieces: write or change only a few steps per call."
_TOO_LONG = re.compile(r"context|too long|too many tokens|maximum.{0,20}length", re.I)


@dataclass
class Call:
    id: str
    name: str
    args: dict
    bad: str = ""  # 인자를 읽지 못한 까닭. 도구를 부르지 않고 이것을 돌려준다


@dataclass
class Turn:
    calls: list[Call] = field(default_factory=list)
    cut: bool = False  # 답이 길이 제한에 걸려 잘렸다


def _args(raw) -> tuple[dict, str]:
    if isinstance(raw, dict):
        return raw, ""
    try:
        got = json.loads(raw or "{}")
    except ValueError as e:
        return {}, f"The arguments were not valid JSON ({e}). They may have been cut off: send less in one call."
    return (got, "") if isinstance(got, dict) else ({}, "The arguments must be a JSON object.")


def _files(images: list[Path]) -> list[tuple[str, str]]:
    return [(mimetypes.guess_type(str(p))[0] or "image/png", base64.b64encode(Path(p).read_bytes()).decode()) for p in images]


# ---------- 형식마다 다른 것 ----------
class _Talk:
    """지금까지의 대화. items 에 쌓기만 한다: 앞부분이 그대로여야 서비스가 값싼 캐시로 읽는다."""

    def __init__(self, o: dict, prompt: str, images: list[Path], defs: list[dict]):
        self.o, self.defs, self.items = o, defs, []
        self.pictures: list[tuple[list, int]] = []  # 도구가 준 사진이 놓인 자리（목록, 번호）
        self.start(prompt, _files(images))

    def _put(self, content: list, part: dict) -> None:
        content.append(part)
        self.pictures.append((content, len(content) - 1))

    def shrink(self) -> bool:
        """옛 사진을 글로 바꾼다. 뺄 것이 없었으면 False."""
        old, self.pictures = self.pictures[:-KEEP_PICTURES], self.pictures[-KEEP_PICTURES:]
        for content, i in old:
            content[i] = self.text(GONE)
        return bool(old)


class ChatTalk(_Talk):
    text = staticmethod(lambda t: {"type": "text", "text": t})

    @staticmethod
    def _image(kind: str, data: str) -> dict:
        return {"type": "image_url", "image_url": {"url": f"data:{kind};base64,{data}"}}

    def start(self, prompt, images):
        self.items.append({"role": "user", "content": [self.text(prompt), *(self._image(*i) for i in images)] if images else prompt})

    def say(self, text):
        self.items.append({"role": "user", "content": text})

    def body(self) -> dict:
        o = self.o
        body = {"model": o["model"], "messages": self.items, "stream": True, "stream_options": {"include_usage": True},
                "tools": [{"type": "function", "function": {"name": d["name"], "description": d["description"], "parameters": d["inputSchema"]}} for d in self.defs]}
        body.update({k: o[k] for k in ("reasoning_effort", "service_tier") if o.get(k)})
        return body

    def read(self, events, meter) -> Iterator[str]:
        text, extra, calls, places, finished, used = "", {}, [], [], "", {}
        for ev in events:
            if ev is None:
                break
            if ev.get("error"):
                raise EngineError(tr("接口返回出错：{err}", err=ev["error"]))
            if ev.get("usage"):
                used = usage.from_openai(ev)  # 조각마다 누적값을 주는 곳이 있어 마지막 것만 센다
            choice = (ev.get("choices") or [{}])[0]
            finished = choice.get("finish_reason") or finished
            delta = choice.get("delta") or {}
            for key in ("reasoning_content", "reasoning"):  # 도구를 쓰는 대화에서는 생각한 글도 그대로 돌려보내야 하는 모델이 있다
                if isinstance(delta.get(key), str):
                    extra[key] = extra.get(key, "") + delta[key]
            if isinstance(delta.get("reasoning_details"), list):
                extra.setdefault("reasoning_details", []).extend(delta["reasoning_details"])
            for part in delta.get("tool_calls") or []:
                self._piece(calls, places, part)
            if delta.get("content"):
                text += delta["content"]
                yield delta["content"]
        if meter is not None and used:
            meter.add(**used)
        if finished == "content_filter":
            openai_api._check_finish(finished)
        if not finished:
            raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))
        out = Turn(cut=finished == "length")
        for i, c in enumerate(calls):
            c["id"] = c.get("id") or f"call_{len(self.items)}_{i}"
            args, bad = _args(c["function"]["arguments"])
            c["function"]["arguments"] = "{}" if bad else c["function"]["arguments"] or "{}"  # 깨진 JSON 을 돌려보내면 요청이 통째로 거절된다
            out.calls.append(Call(c["id"], c["function"]["name"], args, bad))
        if text or calls:
            self.items.append({"role": "assistant", "content": text, **extra, **({"tool_calls": calls} if calls else {})})
        return out

    @staticmethod
    def _piece(calls: list[dict], places: list, part: dict) -> None:
        """조각 하나를 맞는 도구 부름에 잇는다. 순번을 안 주는 곳은 번호나 이름이 새로 나오면 새 부름으로 본다."""
        fn, at, i = part.get("function") or {}, part.get("index"), None
        if at is not None:
            i = places.index(at) if at in places else None
        elif part.get("id"):
            i = next((n for n, c in enumerate(calls) if c["id"] == part["id"]), None)
        elif calls and not fn.get("name"):
            i = len(calls) - 1
        if i is None:
            i = len(calls)
            calls.append({"id": "", "type": "function", "function": {"name": "", "arguments": ""}})
            places.append(at)
        now = calls[i]
        now.update({k: v for k, v in part.items() if k not in ("index", "function", "type") and v})  # 모르는 칸（서명 등）도 지킨다
        now["function"]["name"] += fn.get("name") or ""
        got = fn.get("arguments")
        now["function"]["arguments"] += got if isinstance(got, str) else json.dumps(got, ensure_ascii=False) if got else ""

    def results(self, rows):
        shown = [self.text(SHOWN)]
        for call, res in rows:
            self.items.append({"role": "tool", "tool_call_id": call.id, "content": ("ERROR: " if res.get("error") else "") + (res.get("text") or "")})
        for _, res in rows:  # 도구 답에는 사진을 못 넣는 곳이 많아 바로 다음 말에 붙인다
            for data in res.get("images") or []:
                self._put(shown, self._image("image/jpeg", data))
        if len(shown) > 1:
            self.items.append({"role": "user", "content": shown})


class ResponsesTalk(_Talk):
    text = staticmethod(lambda t: {"type": "input_text", "text": t})

    @staticmethod
    def _image(kind: str, data: str) -> dict:
        return {"type": "input_image", "image_url": f"data:{kind};base64,{data}"}

    def start(self, prompt, images):
        self.items.append({"role": "user", "content": [self.text(prompt), *(self._image(*i) for i in images)]})

    def say(self, text):
        self.items.append({"role": "user", "content": [self.text(text)]})

    def body(self) -> dict:
        o = self.o
        body = {"model": o["model"], "input": self.items, "store": False, "stream": True, "include": ["reasoning.encrypted_content"],
                "tools": [{"type": "function", "name": d["name"], "description": d["description"], "parameters": d["inputSchema"], "strict": False} for d in self.defs]}
        if o.get("reasoning_effort"):
            body["reasoning"] = {"effort": o["reasoning_effort"]}
        if o.get("service_tier"):
            body["service_tier"] = o["service_tier"]
        return body

    def read(self, events, meter) -> Iterator[str]:
        items, end = [], None
        for ev in events:
            t = (ev or {}).get("type", "")
            if ev is None:
                break
            if t == "response.output_text.delta":
                yield ev.get("delta") or ""
            elif t == "response.output_item.done":
                items.append(ev.get("item") or {})
            elif t in ("response.completed", "response.incomplete", "response.failed"):
                end = ev.get("response") or {}
                end = {**end, "status": end.get("status") or t.split(".")[1]}
                break
            elif t == "error":
                raise EngineError(tr("接口返回出错：{err}", err=ev.get("error") or ev.get("message")))
        if end is None:
            raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))
        if meter is not None:
            meter.add(**usage.from_openai(end))
        out = Turn(cut=(end.get("incomplete_details") or {}).get("reason") == "max_output_tokens")
        if not out.cut:
            openai_api._check_response_status(end)
        for item in items or end.get("output") or []:
            if item.get("type") == "function_call":
                args, bad = _args(item.get("arguments"))
                item = {**item, "arguments": "{}" if bad else item.get("arguments") or "{}"}
                out.calls.append(Call(item.get("call_id") or item.get("id") or "", item.get("name") or "", args, bad))
            self.items.append(item)
        return out

    def results(self, rows):
        shown = [self.text(SHOWN)]
        for call, res in rows:
            self.items.append({"type": "function_call_output", "call_id": call.id, "output": ("ERROR: " if res.get("error") else "") + (res.get("text") or "")})
            for data in res.get("images") or []:
                self._put(shown, self._image("image/jpeg", data))
        if len(shown) > 1:
            self.items.append({"role": "user", "content": shown})


class AnthropicTalk(_Talk):
    text = staticmethod(lambda t: {"type": "text", "text": t})

    @staticmethod
    def _image(kind: str, data: str) -> dict:
        return {"type": "image", "source": {"type": "base64", "media_type": kind, "data": data}}

    def start(self, prompt, images):
        self.items.append({"role": "user", "content": [*(self._image(*i) for i in images), self.text(prompt)]})

    def say(self, text):
        if self.items[-1]["role"] == "user":  # 같은 사람이 두 번 이어 말하지 않게 한다
            self.items[-1]["content"].append(self.text(text))
        else:
            self.items.append({"role": "user", "content": [self.text(text)]})

    def body(self) -> dict:
        body = {"model": self.o["model"], "max_tokens": wires.MAX_TOKENS, "stream": True, "messages": [*self.items],
                "tools": [{"name": d["name"], "description": d["description"], "input_schema": d["inputSchema"]} for d in self.defs]}
        # 여기까지를 캐시해 달라는 표시: 처음 부탁과 마지막 말. 쌓아 둔 대화에는 남기지 않는다
        for i in {next(i for i, m in enumerate(self.items) if m["role"] == "user"), max(i for i, m in enumerate(self.items) if m["role"] == "user")}:
            m = self.items[i]
            body["messages"][i] = {**m, "content": [*m["content"][:-1], {**m["content"][-1], "cache_control": {"type": "ephemeral"}}]}
        if self.o.get("reasoning_effort"):
            body["output_config"] = {"effort": self.o["reasoning_effort"]}
        return body

    def read(self, events, meter) -> Iterator[str]:
        blocks: dict[int, dict] = {}
        raw: dict[int, str] = {}
        used, reason, ended = {}, "", False
        for ev in events:
            t = (ev or {}).get("type")
            if t == "error" or (ev or {}).get("error"):
                err = ev.get("error") or ev
                raise EngineError(tr("接口返回出错：{err}", err=err.get("message") if isinstance(err, dict) and err.get("message") else err))
            if t == "message_start":
                used.update((ev.get("message") or {}).get("usage") or {})
            elif t == "content_block_start":
                blocks[ev["index"]] = dict(ev.get("content_block") or {})
            elif t == "content_block_delta":
                block, delta = blocks.setdefault(ev["index"], {"type": "text", "text": ""}), ev.get("delta") or {}
                if delta.get("type") == "input_json_delta":
                    raw[ev["index"]] = raw.get(ev["index"], "") + (delta.get("partial_json") or "")
                else:
                    for key in ("text", "thinking", "signature"):
                        if delta.get(key):
                            block[key] = (block.get(key) or "") + delta[key]
                    if delta.get("type") == "text_delta":
                        yield delta.get("text") or ""
            elif t == "message_delta":
                used.update({k: v for k, v in (ev.get("usage") or {}).items() if v is not None})
                reason = (ev.get("delta") or {}).get("stop_reason") or reason
            elif t == "message_stop":
                ended = True
                break
        if not ended:
            raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))
        if meter is not None and used:
            cached = int(used.get("cache_read_input_tokens") or 0)
            meter.add(input=int(used.get("input_tokens") or 0) + cached + int(used.get("cache_creation_input_tokens") or 0),
                      cached=cached, output=int(used.get("output_tokens") or 0))
        if reason == "refusal":
            raise EngineError(tr("模型输出被服务商的内容过滤器中断了。"))
        out, content = Turn(cut=reason == "max_tokens"), []
        for i in sorted(blocks):
            block = blocks[i]
            if block.get("type") == "tool_use":
                block["input"], bad = _args(raw.get(i) or block.get("input") or {})
                out.calls.append(Call(block.get("id") or "", block.get("name") or "", block["input"], bad))
            elif block.get("type") == "text" and not block.get("text"):
                continue  # 빈 글 칸은 돌려보내면 거절당한다
            content.append(block)
        if content:
            self.items.append({"role": "assistant", "content": content})
        return out

    def results(self, rows):
        content = []
        for call, res in rows:
            inner = [self.text(res.get("text") or "(empty)")]
            for data in res.get("images") or []:
                self._put(inner, self._image("image/jpeg", data))
            content.append({"type": "tool_result", "tool_use_id": call.id, "content": inner, **({"is_error": True} if res.get("error") else {})})
        self.items.append({"role": "user", "content": content})


class GoogleTalk(_Talk):
    text = staticmethod(lambda t: {"text": t})

    @staticmethod
    def _image(kind: str, data: str) -> dict:
        return {"inlineData": {"mimeType": kind, "data": data}}

    def start(self, prompt, images):
        self.items.append({"role": "user", "parts": [*(self._image(*i) for i in images), self.text(prompt)]})

    def say(self, text):
        self.items.append({"role": "user", "parts": [self.text(text)]})

    def body(self) -> dict:
        body = {"contents": self.items, "tools": [{"functionDeclarations": [
            {"name": d["name"], "description": d["description"], "parametersJsonSchema": d["inputSchema"]} for d in self.defs]}]}
        if self.o.get("reasoning_effort"):
            body["generationConfig"] = {"thinkingConfig": {"thinkingLevel": self.o["reasoning_effort"]}}
        return body

    def read(self, events, meter) -> Iterator[str]:
        parts, finished, used = [], "", {}
        for ev in events:
            if ev is None:
                break
            if ev.get("error"):
                raise EngineError(tr("接口返回出错：{err}", err=ev["error"].get("message") if isinstance(ev["error"], dict) else ev["error"]))
            if (ev.get("promptFeedback") or {}).get("blockReason"):
                raise EngineError(tr("模型输出被服务商的内容过滤器中断了。"))
            used = ev.get("usageMetadata") or used
            candidate = (ev.get("candidates") or [{}])[0]
            for part in (candidate.get("content") or {}).get("parts") or []:
                parts.append(part)  # 서명（thoughtSignature）이 든 칸까지 그대로 돌려보낸다
                if part.get("text") and not part.get("thought"):
                    yield part["text"]
            finished = candidate.get("finishReason") or finished
        if meter is not None and used:
            meter.add(input=int(used.get("promptTokenCount") or 0), cached=int(used.get("cachedContentTokenCount") or 0),
                      output=int(used.get("candidatesTokenCount") or 0) + int(used.get("thoughtsTokenCount") or 0))
        if not finished or finished == "MALFORMED_FUNCTION_CALL":  # 다시 보내면 대개 된다
            raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))
        if finished not in ("STOP", "MAX_TOKENS"):
            raise EngineError(tr("模型未完成回答：{reason}", reason=finished))
        out = Turn(cut=finished == "MAX_TOKENS")
        for part in parts:
            if part.get("functionCall"):
                fn = part["functionCall"]
                out.calls.append(Call(fn.get("id") or "", fn.get("name") or "", *_args(fn.get("args") or {})))
        if parts:
            self.items.append({"role": "model", "parts": parts})
        return out

    def results(self, rows):
        parts = [{"functionResponse": {**({"id": call.id} if call.id else {}), "name": call.name,
                                       "response": {"error" if res.get("error") else "output": res.get("text") or ""}}} for call, res in rows]
        for _, res in rows:
            for data in res.get("images") or []:
                self._put(parts, self._image("image/jpeg", data))
        self.items.append({"role": "user", "parts": parts})


TALKS = {"chat": ChatTalk, "azure": ChatTalk, "responses": ResponsesTalk, "anthropic": AnthropicTalk, "google": GoogleTalk}


# ---------- 한 번 묻기 ----------
def _aside(work, cancel) -> Iterator[str]:
    """work() 를 다른 스레드에서 돌리며 조각을 넘긴다. 모델이 몇 분씩 말없이 생각하는 동안에도 멈추기가 바로 듣는다."""
    out: queue.Queue = queue.Queue()

    def run():
        try:
            pieces = work()
            while True:
                out.put(("piece", next(pieces)))
        except StopIteration as done:
            out.put(("done", done.value))
        except BaseException as e:  # noqa: BLE001  부른 쪽에서 다시 던진다
            out.put(("error", e))
    threading.Thread(target=run, daemon=True).start()
    while True:
        if cancel.is_set():
            raise Cancelled()
        try:
            kind, value = out.get(timeout=0.2)
        except queue.Empty:
            continue
        if kind == "piece":
            yield value
        elif kind == "done":
            return value
        else:
            raise value


class _Watch:
    """사용량을 meter 에 넘기면서, 이번에 읽은 길이를 기억한다."""

    def __init__(self, meter):
        self.meter, self.read = meter, 0

    def add(self, **used):
        self.read = int(used.get("input") or 0)
        if self.meter is not None:
            self.meter.add(**used)


def _turn(o: dict, talk: _Talk, cancel, watch: _Watch, patient: bool) -> Iterator[str]:
    """한 번 묻고 답을 읽는다. 잠깐의 오류는 기다렸다 다시 보낸다. patient: 이미 보여 준 글이 있어도 다시 보내도 된다（만들기）."""
    said, slow, broken = False, 0, 0

    def once():
        with openai_api._open(o, talk.body(), True) as r:
            return (yield from talk.read(openai_api._events(r, cancel), watch))
    while True:
        try:
            pieces = _aside(once, cancel)
            while True:
                try:
                    piece = next(pieces)
                except StopIteration as done:
                    return done.value
                said = said or bool(piece)
                yield piece
        except urllib.error.HTTPError as e:
            detail = getattr(e, "detail", "")
            if e.code in (400, 413) and _TOO_LONG.search(detail) and talk.shrink():
                continue
            if e.code not in (429, 500, 502, 503, 504, 524, 529) or slow >= len(openai_api._BACKOFF):
                raise openai_api._http_error(e) from None
            wait = openai_api._retry_after(e.headers.get("Retry-After") if e.headers else None, openai_api._BACKOFF[slow] * random.uniform(.8, 1.2))
            slow += 1
        except (StreamInterrupted, IncompleteRead, urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if broken >= 2 or (said and not patient):
                raise e if isinstance(e, EngineError) else EngineError(tr("连不上接口：{err}", err=e)) from None
            broken, wait = broken + 1, 3
        log.info("도구 대화를 다시 보냄 (%s초 뒤)", round(wait))
        openai_api._sleep(wait, cancel)


def run(o: dict, prompt: str, kit: dict, cancel, meter=None, images: list[Path] | None = None, context: int = 0) -> Iterator[str]:
    """도구를 쓰며 끝까지 일하게 하고, 모델이 한 말을 조각으로 준다. context: 모델이 한 번에 읽을 수 있는 길이（모르면 0）."""
    talk = TALKS[openai_api.kind(o)](o, prompt, images or [], kit["defs"])
    names, go_on, watch = {d["name"] for d in kit["defs"]}, kit.get("go_on"), _Watch(meter)
    spoke, stuck, last = False, 0, ""
    for _ in range(ROUNDS):
        turn, begun = None, False
        pieces = _turn(o, talk, cancel, watch, bool(go_on))

        def raw():
            nonlocal turn
            turn = yield from pieces
        for piece in openai_api._strip_think(raw()):
            if piece and not begun and spoke:
                yield "\n\n"  # 도구를 쓰고 다시 쓰는 글은 앞 글과 문단을 나눈다
            begun = begun or bool(piece)
            yield piece
        spoke = spoke or begun
        if turn.calls:
            rows = []
            for call in turn.calls:
                if cancel.is_set():
                    raise Cancelled()
                if call.bad or call.name not in names:
                    rows.append((call, {"text": call.bad or f"unknown tool: {call.name}", "error": True}))
                else:
                    rows.append((call, kit["call"](call.name, call.args)))
            wrong = json.dumps([res.get("text") for _, res in rows]) if all(res.get("error") for _, res in rows) else ""
            stuck, last = (stuck + 1 if wrong and wrong == last else bool(wrong)), wrong
            if stuck >= SAME_ERROR:
                raise EngineError(tr("模型一直重复同一个错误，已停止：{detail}", detail=str(rows[0][1].get("text"))[:300]))
            talk.results(rows)
        else:
            more = go_on() if go_on else ""
            if turn.cut:
                if not go_on:
                    raise openai_api._truncated()
                more = more and CUT
            if not more:
                return
            talk.say(more)
        if context and watch.read > context * FULL:
            talk.shrink()
    raise EngineError(tr("模型用了太多步还没做完，已停止"))
