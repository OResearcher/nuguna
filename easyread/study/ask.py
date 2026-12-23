"""문제집에서 "AI에게 질문": 무엇을 함께 보내나. 논문 모드의 프롬프트（chat/chat.py）와 따로다. 책 전체를 보내지 않고 가까운 것부터 싣는다.

1. 지금 문제의 글·보기·답과, 책에서 그 문제를 잘라 낸 그림（그림을 볼 수 있는 모델）. 파일을 여는 모델이 같은 대화에서 다시 물으면
   자리만 알려 주어 필요할 때만 보게 한다. 그림을 붙여 보내는 모델은 앞 그림을 기억하지 못하므로 매번 붙인다.
2. 지금 보는 해설의 단계.
3. 질문에 나온 다른 문제（"12쪽 3번", "앞 문제", "비슷한 문제"）.
4. 책의 글이나 어느 쪽을 물으면 그 쪽의 글. 글자가 없는 스캔본이면 그 쪽의 그림.
그래도 모자라면 파일을 읽을 수 있는 모델은 쪽마다의 글（extract/）을 스스로 찾아 읽는다.
"""
from __future__ import annotations

import re
from pathlib import Path

from ..app.log import log
from ..chat import chat
from ..engines import engines
from . import files, pictures, prompts
from .board import store as boards

OTHERS = 4  # 함께 싣는 다른 문제의 수
PICTURES = 3  # 함께 싣는 그림의 수（배우는 사람이 붙인 그림은 따로 센다）
CONTENTS = 150  # 문제를 열어 두지 않았을 때 싣는 문제 목록의 길이
PAGE_CHARS = 6000  # 한 쪽에서 싣는 글자 수
_PAGE = r"(?:(?:\bp(?:age)?\.?\s*)(\d{1,4})\D{0,4}|(\d{1,4})\s*(?:쪽|페이지|页|頁)[의에 ]*)"
_NAMED = re.compile(rf"{_PAGE}?(?<!\d)(\d{{1,3}})\s*(?:번(?!째)|题|題)(\s*문제)?", re.I)
_ENGLISH = re.compile(rf"{_PAGE}?\b(?:problem|question|no\.?)\s*(\d{{1,3}})\b", re.I)
_CHOICE = re.compile(r"(?:보기|선택지|선지|选项|選項|choice|option)\s*$", re.I)
_CHOICE_AFTER = re.compile(r"\s*(?:보기|선택지|선지|选项|選項)")
_BEFORE = re.compile(r"(?:앞|이전|바로 위)\s*(?:의\s*)?문제|上一[题題]|previous (?:problem|question)", re.I)
_AFTER = re.compile(r"(?:다음|뒤)\s*(?:의\s*)?문제|下一[题題]|next (?:problem|question)", re.I)
_LIKE = re.compile(r"(?:비슷한|같은 (?:유형|개념|종류)의?)\s*문제|类似的[题]|類似的題|similar (?:problem|question)", re.I)
_BOOK = re.compile(r"(?<![가-힣])책(?:에|의|은|을|이|\s|$)|본문|교재|교과서|인쇄|이\s*(?:쪽|페이지)|(?:쪽|페이지)\s*전체|这一?页|書上|书上|textbook|this page|the book", re.I)
_PAGE_ONLY = re.compile(r"(\d{1,4})\s*(?:쪽|페이지|页|頁)|\bpage\s*(\d{1,4})", re.I)


def where(ws, study) -> dict | None:
    """채팅 요청의 study={problem, step, values, picked} 를 다듬는다. 틀리거나 없는 문제면 None."""
    if not isinstance(study, dict) or not files.is_pid(study.get("problem")) or not files.problem(ws, study["problem"]):
        return None
    out = {"problem": study["problem"], "step": _plain(study.get("step"), 40), "picked": _plain(study.get("picked"))}
    values = study.get("values")
    if isinstance(values, dict):
        out["values"] = {str(k)[:40]: round(float(v), 6) for k, v in list(values.items())[:20] if isinstance(v, (int, float)) and not isinstance(v, bool)}
    return {k: v for k, v in out.items() if v}


def anchored(ws, refs: list[dict]) -> dict | None:
    """해설에서 고른 글이나 노트로 물었을 때: 그 자리（study/p/<문제>/<단계>）에서 문제와 단계를 안다."""
    for r in refs or []:
        m = re.fullmatch(r"study/p/([^/]+)(?:/([^/]+))?", str(r.get("anchor") or ""))
        got = m and where(ws, {"problem": m[1], "step": m[2] or ""})
        if got:
            return got
    return None


def _plain(v, limit: int = 120) -> str:
    return " ".join(v.split())[:limit] if isinstance(v, str) else ""


def others(ws, problem: dict | None, text: str) -> list[tuple[dict, bool]]:
    """질문이 가리키는 다른 문제들 → [(문제, 틀림없나)]. "3번"만 있으면 보기 번호일 수도 있어 False."""
    book = files.problems(ws)
    at = next((i for i, p in enumerate(book) if problem and p["id"] == problem["id"]), None)
    out: dict[str, tuple[dict, bool]] = {}

    def add(p, sure):
        if p and (not problem or p["id"] != problem["id"]):
            out[p["id"]] = (p, sure or out.get(p["id"], (0, False))[1])
    for found in (_NAMED, _ENGLISH):
        for m in found.finditer(text or ""):
            if _CHOICE.search(text[:m.start(3)]) or _CHOICE_AFTER.match(text, m.end()):
                continue
            page, no = int(m[1] or m[2] or 0), m[3].lstrip("0")
            same = [p for p in book if str(p.get("no") or "").strip(" .번").lstrip("0") == no]
            if page:
                add(next((p for p in same if p["page"] == page), None), True)
                continue
            here = problem["page"] if problem else 0
            sure = found is _ENGLISH or bool(m[4]) or int(no or 0) > len((problem or {}).get("choices") or [])
            if problem and str(problem.get("no") or "").strip(" .번").lstrip("0") == no:
                continue  # 지금 문제를 부른 것
            add(min(same, key=lambda p: abs(p["page"] - here), default=None), sure)
    if at is not None:
        if _BEFORE.search(text or "") and at:
            add(book[at - 1], True)
        if _AFTER.search(text or "") and at + 1 < len(book):
            add(book[at + 1], True)
        if _LIKE.search(text or "") and problem.get("topic"):
            near = sorted((i for i, p in enumerate(book) if p.get("topic") == problem["topic"] and i != at), key=lambda i: abs(i - at))
            for i in near[:3]:
                add(book[i], True)
    return list(out.values())[:OTHERS]


def pages(ws, problem: dict | None, text: str, named: list[dict]) -> list[int]:
    """책의 글까지 봐야 하는 질문이면 볼 쪽（둘까지）."""
    total = len(((ws.load("paper") or {}).get("meta") or {}).get("pages") or [])
    asked = [int(m[1] or m[2]) for m in _PAGE_ONLY.finditer(text or "")]
    asked = [n for n in dict.fromkeys(asked) if 1 <= n <= total and not any(p["page"] == n for p in named)]
    if not asked and problem and _BOOK.search(text or ""):
        asked = [problem["page"], *(m["page"] for m in problem.get("more") or [])]
    return asked[:2]


def _contents(ws) -> str:
    """문제를 열어 두지 않고 물을 때: 책에 무슨 문제가 있는지. 아직 찾은 문제가 없으면 책의 글."""
    book = files.problems(ws)
    if not book:
        return "# 책의 글\n" + chat._paper_context(ws)
    rows = [f"- {p['page']}쪽 {p.get('no') or '?'}번 [{p.get('topic') or ''}] {' '.join(str(p.get('text') or '').split())[:60]}" for p in book]
    kept = rows[:CONTENTS]
    return ("# 이 책에서 찾은 문제\n지금은 열어 둔 문제가 없습니다. 한 문제를 물은 것 같은데 어느 것인지 모르겠으면 쪽과 번호를 물어봅니다.\n" + "\n".join(kept)
            + (f"\n(모두 {len(rows)}개 가운데 앞의 {len(kept)}개)" if len(rows) > len(kept) else ""))


def _picture(ws, make) -> Path | None:
    try:
        return make()
    except Exception:  # noqa: BLE001 그림이 없어도 글로 답한다
        log.exception("질문에 붙일 그림을 만들지 못했다 %s", ws.id)
        return None


def _sheet(ws, n: int) -> Path:
    out = ws.root / "study" / "work" / f"page-{n:03d}.jpg"
    pictures.cut(ws, [(n, [0, 0, 1, 1])], out, 2, 0)
    return out


def build(ws, study: dict | None, messages: list[dict], style: str, ecfg: dict, quotes: list[str] = (), tools: bool = False,
          marks: str = "", evidence: str | None = None, seen: bool = False) -> tuple[str, list[Path]]:
    """→ (프롬프트, 붙일 그림들). messages 의 마지막이 지금 질문. seen: 이 대화에서 이 문제를 이미 물었나. evidence: 서재에서 찾은 글로만 답할 때."""
    text = messages[-1]["content"] if messages else ""
    sees = engines.image_mode(ecfg) != "text"
    reads = ecfg.get("engine") in engines.CLI_ENGINES
    problem = files.problem(ws, study["problem"]) if study else None
    named = others(ws, problem, text)
    images: list[tuple[str, Path]] = []

    def show(label, make):
        path = _picture(ws, make) if sees and len(images) < PICTURES else None
        if path:
            images.append((label, path))
        return bool(path)
    again = None
    if problem and seen and engines.image_mode(ecfg) == "claude":
        again = _picture(ws, lambda: pictures.problem_image(ws, problem)[0])
    elif problem:
        show("지금 보는 문제를 책에서 잘라 낸 것", lambda: pictures.problem_image(ws, problem)[0])
    for p in [p for p, sure in named if sure][:2]:
        show(f"{p['page']}쪽 {p.get('no') or '?'}번을 책에서 잘라 낸 것", lambda p=p: pictures.problem_image(ws, p)[0])
    sheets = []
    for n in pages(ws, problem, text, [p for p, _ in named]):
        words = pictures.page_text(ws, n).strip()
        if len(words) < 40 and show(f"책 {n}쪽 전체", lambda n=n: _sheet(ws, n)):
            continue
        sheets.append((n, words[:PAGE_CHARS], len(words) > PAGE_CHARS))
    prompt = prompts.ask(
        lang=files.target_name(ws), style=style, problem=problem, board=boards.load(ws, study["problem"]) if study else None, where=study or {},
        others=named, sheets=sheets, images=[label for label, _ in images], again=str(again or ""), reads=reads, tools=tools, quotes=list(quotes), marks=marks,
        fallback="" if problem else _contents(ws), evidence=evidence, talk=messages)
    return prompt, [path for _, path in images]
