"""API 형식마다 다른 것만 모은다: 주소, 키 보내는 법, 보낼 내용, 답 읽는 법.

보내기, 다시 시도하기, 멈추기, 스트림 나누기는 모든 형식이 openai_api.py 의 것을 같이 쓴다.
- azure：OpenAI Chat 과 같고 키를 보내는 머리글만 다르다
- anthropic：POST {base}/messages
- google：POST {base}/models/{모델}:streamGenerateContent
"""
from __future__ import annotations

import base64
import mimetypes
from collections.abc import Iterator
from pathlib import Path
from urllib.parse import quote

from ..app.i18n import tr

KINDS = ("chat", "responses", "anthropic", "google", "azure")
MAX_TOKENS = 32000        # Anthropic 형식은 답의 최대 길이를 꼭 적어야 한다
SMALL_MAX_TOKENS = 8192   # 그 길이를 받지 않는 모델에 다시 보낼 때


def _inline(paths: list[Path]) -> list[tuple[str, str]]:
    return [(mimetypes.guess_type(str(p))[0] or "image/png", base64.b64encode(Path(p).read_bytes()).decode()) for p in paths]


class Anthropic:
    @staticmethod
    def path(o: dict) -> str:
        return "/messages"

    @staticmethod
    def auth(key: str) -> dict:
        return {"x-api-key": key, "anthropic-version": "2023-06-01"}

    @staticmethod
    def body(o: dict, prompt: str, images: list[Path]) -> dict:
        content = [{"type": "image", "source": {"type": "base64", "media_type": kind, "data": data}} for kind, data in _inline(images)]
        body = {"model": o["model"], "max_tokens": MAX_TOKENS, "stream": True,
                "messages": [{"role": "user", "content": [*content, {"type": "text", "text": prompt}]}]}
        if o.get("reasoning_effort"):
            body["output_config"] = {"effort": o["reasoning_effort"]}
        return body

    @staticmethod
    def pieces(events: Iterator[dict | None], meter=None) -> Iterator[str]:
        from .engines import EngineError
        from .openai_api import _truncated
        from .stream_recovery import StreamInterrupted
        used = {}
        for ev in events:
            t = (ev or {}).get("type")
            if t == "error" or (ev or {}).get("error"):
                err = ev.get("error") or ev
                raise EngineError(tr("接口返回出错：{err}", err=err.get("message") if isinstance(err, dict) and err.get("message") else err))
            if t == "message_start":
                used.update((ev.get("message") or {}).get("usage") or {})
            elif t == "content_block_delta" and (ev.get("delta") or {}).get("type") == "text_delta":
                yield ev["delta"].get("text") or ""
            elif t == "message_delta":
                used.update({k: v for k, v in (ev.get("usage") or {}).items() if v is not None})
                reason = (ev.get("delta") or {}).get("stop_reason")
                if reason == "max_tokens":
                    raise _truncated()
                if reason == "refusal":
                    raise EngineError(tr("模型输出被服务商的内容过滤器中断了。"))
            elif t == "message_stop":
                if meter is not None and used:
                    cached = int(used.get("cache_read_input_tokens") or 0)
                    meter.add(input=int(used.get("input_tokens") or 0) + cached + int(used.get("cache_creation_input_tokens") or 0),
                              cached=cached, output=int(used.get("output_tokens") or 0))
                return
        raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))


class Google:
    @staticmethod
    def path(o: dict) -> str:
        return f"/models/{quote(o['model'].removeprefix('models/'), safe='')}:streamGenerateContent?alt=sse"

    @staticmethod
    def auth(key: str) -> dict:
        return {"x-goog-api-key": key}

    @staticmethod
    def body(o: dict, prompt: str, images: list[Path]) -> dict:
        parts = [{"inlineData": {"mimeType": kind, "data": data}} for kind, data in _inline(images)]
        body = {"contents": [{"role": "user", "parts": [*parts, {"text": prompt}]}]}
        if o.get("reasoning_effort"):
            body["generationConfig"] = {"thinkingConfig": {"thinkingLevel": o["reasoning_effort"]}}
        return body

    @staticmethod
    def pieces(events: Iterator[dict | None], meter=None) -> Iterator[str]:
        from .engines import EngineError
        from .openai_api import _truncated
        from .stream_recovery import StreamInterrupted
        finished, used = "", {}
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
                if part.get("text") and not part.get("thought"):
                    yield part["text"]
            finished = candidate.get("finishReason") or finished
        if meter is not None and used:
            meter.add(input=int(used.get("promptTokenCount") or 0), cached=int(used.get("cachedContentTokenCount") or 0),
                      output=int(used.get("candidatesTokenCount") or 0) + int(used.get("thoughtsTokenCount") or 0))
        if finished == "MAX_TOKENS":
            raise _truncated()
        if finished and finished != "STOP":
            raise EngineError(tr("模型未完成回答：{reason}", reason=finished))
        if not finished:
            raise StreamInterrupted(tr("接口连接提前结束，回答未完成，请重试。"))


WIRES = {"anthropic": Anthropic, "google": Google}


def guess(base_url: str) -> str:
    """주소만 보고 형식을 짐작한다. 모르면 가장 흔한 chat."""
    url = (base_url or "").lower()
    if "openai.azure.com" in url or "services.ai.azure.com" in url:
        return "azure"
    if "anthropic" in url:
        return "anthropic"
    if "googleapis.com" in url or "/v1beta" in url:
        return "chat" if "/openai" in url else "google"
    return "chat"
