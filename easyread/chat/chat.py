"""阅读页右侧的“问 AI”：提示词和流式输出（回答一个字一个字流出来）。

- 用哪个模型：chat_models.py（设置里的一张短名单）。
- 对话记录：chat_store.py（每篇论文可以有多个对话）。
- 上下文：论文标题、摘要、读者指着的段落和前后几段、读者引用的几处原文、术语表。
  读者的标记（按颜色分好的划线、笔记、问题）只在问题提到“标红的”“划线”“笔记”时才带上，
  提到具体颜色就只带那种颜色，所以可以问“我标红的那些公式之间有什么联系”。
  所有回答方式都附带已整理正文（超长论文按段节选）；Claude Code / Codex 还可读取本地文件。
  指示用韩文写，回答语言由 answer_styles 填进去。习题集的提问另有一套：study/ask.py。
"""
from __future__ import annotations

import json
import os
import tempfile
import base64
import io
import re
import threading
from collections.abc import Iterator
from pathlib import Path
from uuid import uuid4

from . import answer_styles
from ..engines import acp, catalog, engines, netcheck, openai_api, tool_loop, usage
from ..engines import chat_tools
from ..app.i18n import tr
from ..app.log import log
from ..translate.prompts import _block_text, _glossary_items
from ..library.store import Workspace

HISTORY = 12  # 带上最近几轮对话
COLOR_NAMES = {"yellow": "노란색", "green": "초록색", "blue": "파란색", "pink": "빨간색"}
MARKS_BUDGET = 9000  # 标记部分最多带多少字
PAPER_BUDGET = 30000  # 各种问答方式都带上正文，长论文各段取节选，保留后面的结果和结论


# ---------- 提示词 ----------
def _source_text(block: dict) -> str:
    if block.get("type") == "list":
        return "\n".join("- " + (item.get("en") or item.get("zh", "")) for item in block.get("items", []))
    text = block.get("en") or block.get("caption_en") or _block_text(block)
    if block.get("type") == "table":
        rows = block.get("head", []) + block.get("rows", [])
        text += "\n" + "\n".join(" | ".join(str(cell) for cell in row) for row in rows)
    return text


def _context(ws: Workspace, anchor: str | None, quote: str, refs: list[dict] | None = None) -> str:
    paper = ws.load("paper")
    meta = paper.get("meta", {})
    blocks = paper.get("blocks", [])
    lines = ["논문: " + " / ".join(x for x in (meta.get("title_zh"), meta.get("title_en"), (meta.get("authors") or "")[:200]) if x)]
    abstract = next((_block_text(b) for b in blocks if b.get("role") == "abstract"), "")
    if abstract:
        lines.append("초록: " + abstract[:1500])
    idx = next((i for i, b in enumerate(blocks) if b.get("id") == anchor), None)
    if idx is not None:
        h = next((b for b in reversed(blocks[:idx + 1]) if b.get("type") == "heading"), None)
        if h:
            lines.append(f"지금 읽는 절: {h.get('num', '')} {h.get('zh') or h.get('en', '')}")
        selected = {anchor, *(r.get("anchor") for r in refs or [])}
        near = [b for b in blocks[max(0, idx - 3): idx + 3] if b.get("id") not in selected]
        if near:
            lines.append("가까운 문단:\n" + "\n\n".join(f"[{b['id']}] {_block_text(b)[:1200]}" for b in near))
        focus = blocks[idx]
        source, translation = _source_text(focus), _block_text(focus)
        lines.append(f"읽는 사람이 가리킨 문단 [{focus['id']}]:\n" + source)
        if translation and translation != source:
            lines.append("번역문: " + translation)
    if quote:
        lines.append(f"읽는 사람이 고른 글: 「{quote}」")
    extra = [r for r in (refs or []) if r.get("anchor") != anchor or (r.get("quote") or "") != quote]
    if extra:
        by_id = {b.get("id"): b for b in blocks}
        parts = []
        for r in extra[:12]:
            b = by_id.get(r.get("anchor")) or {}
            q = (r.get("quote") or "").strip()
            if str(r.get("anchor")).startswith("study/"):  # 习题集锚点没有论文块
                parts.append(f"[{r.get('anchor')}] 고른 글: 「{q[:800]}」")
                continue
            parts.append(f"[{r.get('anchor')}] " + (f"고른 글: 「{q[:800]}」\n  들어 있는 문단: " if q else "") + _source_text(b)[:1200])
        lines.append("함께 가리킨 곳(이들 사이의 관계를 묻는 것일 수 있습니다):\n" + "\n".join(parts))
    gl = _glossary_items(paper)
    if gl:
        lines.append("용어표: " + "; ".join(gl[:80]))
    return "\n\n".join(lines)


def _paper_context(ws: Workspace) -> str:
    """跨段或全文问题也能读到后面的结果；明确标出未提供的内容。"""
    paper = ws.load("paper")
    blocks = paper.get("blocks", [])
    parts = []
    for b in blocks:
        text = _source_text(b)
        if text:
            page = f"{b['page']}쪽" if b.get("page") else ""
            parts.append(f"[{b.get('id', '')}] {page}\n{text}")
    if not parts:
        return "논문 본문은 아직 없습니다. 초록과 고른 글, 가리킨 문단만으로 답합니다."
    complete = sum(map(len, parts)) + 2 * (len(parts) - 1) <= PAPER_BUDGET
    if not complete:
        limit = max(0, PAPER_BUDGET // len(parts) - 2)
        marker = "\n…(이 문단의 가운데는 줄임)…\n"
        clipped = []
        for part in parts:
            if len(part) > limit:
                room = max(0, limit - len(marker))
                head = (room + 1) // 2
                tail = room - head
                part = (part[:head] + marker + (part[-tail:] if tail else "")) if room else part[:limit]
            clipped.append(part)
        parts = clipped
    label = "지금까지 들여온 본문 전체" if complete else "본문 발췌(글이 길어 문단마다 일부만 남김)"
    total = paper.get("meta", {}).get("page_count")
    done = paper.get("translation", {}).get("done_pages")
    if total and done is not None and len(set(done)) < total:
        label += f" ({total}쪽 가운데 {len(set(done))}쪽만 정리됨)"
    return label + ". 여기에 없는 쪽과 줄인 부분은 읽은 것으로 치지 않습니다.\n\n" + "\n\n".join(parts)


def _marks(ws: Workspace, colors: set[str] | None = None) -> str:
    """读者的全部标记，按颜色分组；每处带上所在段落的译文（含 $TeX$），这样问“红色那些公式”也答得上。"""
    paper = ws.load("paper")
    blocks = {b.get("id"): b for b in paper.get("blocks", [])}
    order = {b.get("id"): i for i, b in enumerate(paper.get("blocks", []))}
    notes = [n for n in (ws.load("reader").get("notes") or {}).values() if not n.get("deleted")]
    if not notes:
        return ""
    notes.sort(key=lambda n: order.get(n.get("anchor"), 1e9))
    kinds = {"highlight": "밑줄", "note": "메모", "question": "질문"}
    groups: dict[str, list[str]] = {}
    shown: set[str] = set()
    for n in notes:
        color = COLOR_NAMES.get(n.get("color") or "yellow", "노란색") if n.get("quote") else NO_COLOR
        if colors and color not in colors:
            continue
        b = blocks.get(n.get("anchor")) or {}
        line = f"- [{n.get('anchor')}] {kinds.get(n.get('kind'), '메모')}"
        if n.get("quote"):
            line += f": 「{n['quote']}」" + (" (원문)" if n.get("side") == "en" else "")
        if n.get("body"):
            line += f"; 적은 글: {n['body'][:300]}"
        if b and b.get("id") not in shown:
            shown.add(b["id"])
            line += f"\n  들어 있는 문단: {_block_text(b)[:600]}"
        groups.setdefault(color, []).append(line)
    parts, used, shown_colors = [], 0, set()
    for color in ["빨간색", "노란색", "초록색", "파란색", NO_COLOR]:
        for line in groups.get(color, []):
            if used > MARKS_BUDGET:
                break
            if color not in shown_colors:
                shown_colors.add(color)
                parts.append(f"[{color}]")
            parts.append(line)
            used += len(line)
    return ("읽는 사람이 해 둔 표시입니다. 색깔별로 묶었고, \"빨간 것들\"처럼 말하면 이것을 가리킵니다. 표시마다 들어 있는 문단을 붙였습니다.\n"
            + "\n".join(parts) + ("\n(표시가 많아 일부만 실었습니다. 전부는 reader.json 에 있습니다)" if used > MARKS_BUDGET else ""))


NO_COLOR = "색 없는 메모와 질문"
MARK_WORDS = re.compile(r"标[红黄绿蓝记了过的出注]|划线|划过|划的|画线|高亮|涂|颜色|[红黄绿蓝][色的]|笔记|批注|标记|我的问题"  # i18n-ok
                        r"|밑줄|형광|하이라이트|표시한|표시해|칠한|메모|내 질문|색으로|색깔|(?:빨간|노란|초록|파란)\s*(?:색|것|거|부분|표시|글)|빨강|노랑|초록|파랑|분홍"
                        r"|highlight|underlin|my (?:notes?|marks?|questions?)|\b(?:red|yellow|green|blue|pink) (?:ones|parts?|marks?|notes?)", re.I)
MARK_COLORS = {"빨간색": r"红[色的]|标红|빨간|빨강|분홍|\bred\b|\bpink\b", "노란색": r"黄[色的]|标黄|노란|노랑|\byellow\b",  # i18n-ok
               "초록색": r"绿[色的]|标绿|초록|\bgreen\b", "파란색": r"蓝[色的]|标蓝|파란|파랑|\bblue\b"}  # i18n-ok
OWN_WORDS = re.compile(r"笔记|问题|批注|메모|질문|\bnotes?\b|\bquestions?\b", re.I)  # i18n-ok


def wants_marks(text: str) -> tuple[bool, set[str] | None]:
    """질문에 "빨간 것들", "밑줄", "내 메모" 같은 말이 있을 때만 표시를 싣는다. 색을 말하면 그 색만."""
    if not MARK_WORDS.search(text or ""):
        return False, None
    colors = {name for name, words in MARK_COLORS.items() if re.search(words, text, re.I)}
    return True, (colors | {NO_COLOR} if colors and OWN_WORDS.search(text) else colors or None)


def marks(ws: Workspace, ask: str) -> str:
    want, colors = wants_marks(ask)
    return _marks(ws, colors) if want else _marks_summary(ws)


def _marks_summary(ws: Workspace) -> str:
    notes = [n for n in (ws.load("reader").get("notes") or {}).values() if not n.get("deleted")]
    if not notes:
        return ""
    counts: dict[str, int] = {}
    for n in notes:
        k = COLOR_NAMES.get(n.get("color") or "yellow", "노란색") if n.get("quote") else NO_COLOR
        counts[k] = counts.get(k, 0) + 1
    return f"읽는 사람이 해 둔 표시가 {len(notes)}곳 있습니다(" + ", ".join(f"{k} {v}" for k, v in counts.items()) + "). 이번 질문과 상관없어 보여 싣지 않았습니다."


RULES = """# 지킬 것
- 논문에 적힌 것과 덧붙인 설명을 구분합니다. 논문에 없는 내용을 논문이 말한 것처럼 적지 않습니다.
- 가리킨 문단과 고른 글은 질문의 초점일 뿐, 참고할 수 있는 범위를 좁히지 않습니다. 여러 절에 걸친 질문은 아래에 실린 본문을 함께 보고 답합니다. 근거가 모자라면 모자란다고 밝힙니다.
""" + answer_styles.FORMULAS + """
- 이 논문의 번호 붙은 그림·표·수식·절·부록·알고리즘·코드를 말할 때는 본문과 똑같이 링크로 적습니다: [표 3](#tab:3), [그림 2](#fig:2), 식 [(5)](#eq:5), [2.1](#sec:2.1)절, [부록 C](#sec:C), [알고리즘 1](#alg:1), [코드 3](#lst:3). 링크의 글자는 답하는 언어로 쓰고, 괄호 안은 그대로 둡니다.
- 참고문헌도 본문과 똑같이 적습니다. 번호로 적는 논문이면 [13], 저자와 해로 적는 논문이면 [Jimenez et al. (2024)](#cite:Jimenez-2024) 처럼 본문에 있는 키를 씁니다.
- 그 밖의 자리는 "4쪽의 그 문단"처럼 말합니다. [p4-5] 같은 안쪽 번호는 쓰지 않습니다.
- 답만 적습니다. 인사말이나 질문 되풀이는 쓰지 않습니다."""


def prompt(ws: Workspace, messages: list[dict], anchor: str | None, quote: str, engine: str, refs: list[dict] | None = None,
           answer_style: str = answer_styles.DEFAULT, context_scope: str = "paper", evidence: str | None = None,
           custom_prompt: str = "") -> str:
    """논문을 읽다가 묻는 질문의 프롬프트. 문제집은 study/ask.py."""
    history = messages[-HISTORY:]
    convo = "\n\n".join(("읽는 사람" if m["role"] == "user" else "나") + ": " + m["content"] for m in history[:-1])
    ask = history[-1]["content"] if history else ""
    style = "# 이번 답의 방식\n" + answer_styles.text(answer_style, (ws.load("paper") or {}).get("meta"), custom_prompt=custom_prompt)
    if evidence is not None:
        focus = _context(ws, anchor, quote, refs) if anchor or refs else ""
        return "\n\n".join(filter(None, (style, evidence, focus, convo, ask)))
    if context_scope not in ("paper", "selection"):
        raise ValueError("Invalid paper context scope")
    focused = context_scope == "selection" and (anchor or refs)
    tool = ("- 전문이나 줄인 부분이 꼭 필요하면 지금 폴더의 paper.json(blocks 에 원문과 번역문)을 읽기만 합니다. 표시 전부는 reader.json 의 notes 에 있습니다."
            if engine in engines.CLI_ENGINES else "")
    return "\n\n".join(filter(None, (
        "논문을 읽는 사람 옆에서, 읽다가 생긴 질문에 답합니다.",
        style,
        RULES + ("\n" + tool if tool else ""),
        "# 자료\n" + _context(ws, anchor, quote, refs),
        "이번에는 고른 문단과 그 앞뒤만 실었습니다. 나머지 본문은 없으니, 실린 것과 직접 확인한 것으로만 답합니다." if focused else _paper_context(ws),
        marks(ws, ask),
        "# 지금까지의 대화\n앞 답의 말투와 길이는 따르지 않습니다.\n" + convo if convo else "",
        "# 지금 묻는 것\n" + ask)))


# ---------- 流式输出 ----------
def receive_images(ws: Workspace, images, ecfg: dict) -> list[str]:
    """Validate clipboard images before persisting PNGs under this paper only."""
    if images is None:
        return []
    if not isinstance(images, list) or len(images) > 4:
        raise ValueError(tr("每次最多粘贴 4 张图片"))
    if images and ecfg.get("engine") != "openai" and engines.image_mode(ecfg) == "text":
        raise ValueError(tr("当前模型未启用看图，请选择支持图片的模型"))
    from PIL import Image
    prepared, total = [], 0
    for data in images:
        if not isinstance(data, str) or len(data) > 12 * 1024 * 1024:
            raise ValueError(tr("图片过大，单张最多 8 MB"))
        match = re.fullmatch(r"data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)", data)
        if not match:
            raise ValueError(tr("仅支持 PNG、JPEG 或 WebP 图片"))
        raw = base64.b64decode(match[1], validate=True)
        total += len(raw)
        if len(raw) > 8 * 1024 * 1024 or total > 20 * 1024 * 1024:
            raise ValueError(tr("单张图片最多 8 MB，合计最多 20 MB"))
        try:
            with Image.open(io.BytesIO(raw)) as image:
                if image.format not in ("PNG", "JPEG", "WEBP") or image.width * image.height > 16000000:
                    raise ValueError(tr("图片格式不支持或尺寸过大"))
                image.load()
                out = io.BytesIO()
                image.convert("RGBA" if "A" in image.getbands() else "RGB").save(out, "PNG")
                if out.tell() > 8 * 1024 * 1024 or sum(map(len, prepared)) + out.tell() > 20 * 1024 * 1024:
                    raise ValueError(tr("图片转存后过大，请缩小图片后重新粘贴"))
                prepared.append(out.getvalue())
        except (OSError, Image.DecompressionBombError) as error:
            raise ValueError(tr("图片无法读取，请重新复制后粘贴")) from error
    names = []
    if prepared:
        folder = ws.root / "chat-media"
        folder.mkdir(exist_ok=True)
        if not folder.resolve().is_relative_to(ws.root.resolve()):
            raise ValueError(tr("图片目录无效"))
        for raw in prepared:
            name = "chat-media/" + uuid4().hex + ".png"
            with (ws.root / name).open("xb") as file:
                file.write(raw)
            names.append(name)
    return names


def image_paths(ws: Workspace, messages: list[dict]) -> list[Path]:
    paths = []
    for message in messages[-HISTORY:]:
        for name in message.get("images", []) if isinstance(message.get("images", []), list) else []:
            if isinstance(name, str) and re.fullmatch(r"chat-media/[0-9a-f]{32}\.png", name):
                path = (ws.root / name).resolve()
                if path.is_relative_to(ws.root.resolve()) and path.is_file() and path not in paths:
                    paths.append(path)
    return paths[-4:]


def stream(ecfg: dict, text: str, cwd: Path, cancel: threading.Event, on_model=None, meter=None, images: list[Path] | None = None, *, library_scope=False, mcp: dict | None = None) -> Iterator[str]:
    """on_model(实际模型名)：Claude Code 开头会报它实际用的模型。meter：传了就记下这次回答的 token 用量。
    mcp：题库模式的工具（study.mcp_server.kit）。能不能用由 catalog.no_lesson 决定。"""
    e = ecfg.get("engine")
    bad = netcheck.problem(ecfg)
    if bad:
        raise engines.EngineError(bad)
    images = images or []
    if images and e == "openai":
        ecfg["openai"]["vision"] = True  # Explicit attachments enable multimodal payloads for this request only.
    if images and engines.image_mode(ecfg) == "text":
        raise engines.EngineError(tr("当前模型未启用看图，请选择支持图片的模型"))
    if images and engines.image_mode(ecfg) == "claude":
        text += "\n\n# 그림 파일\n답하기 전에 읽기 도구로 봅니다. 순서대로:\n" + "\n".join(str(path) for path in images)
    try:
        if library_scope and e != "openai":
            ecfg[e]["lean"] = True
            yield engines.run(ecfg, text, cwd, images, cancel, meter)
            return
        if e in engines.CLI_ENGINES:
            text += chat_tools.CODEX_RESEARCH_PROMPT if e == "codex" else chat_tools.RESEARCH_PROMPT
        if e == "claude":
            yield from _stream_claude(ecfg["claude"], text, cwd, cancel, on_model, meter, mcp)
        elif e == "openai" and mcp:
            yield from tool_loop.run(ecfg["openai"], text, mcp, cancel, meter, images, catalog.context(ecfg))
        elif e == "openai":
            yield from openai_api.stream(ecfg["openai"], text, cancel, meter, images=images)
        elif e in acp.ENGINES:
            options = chat_tools.for_chat(ecfg)[e]
            yield from acp.stream(e, {**options, "_mcp": mcp} if mcp else options, text, cwd, images, cancel, meter, on_model)
        else:  # codex 没有逐字输出，整段给；不拉起用户的 MCP 和用不到的功能（见 codex_lean）
            options = chat_tools.for_chat(ecfg)
            if e == "codex" and mcp:
                options[e]["_mcp"] = mcp
            if e in engines.agent_cli.ENGINES and on_model:
                options[e]["_report_model"] = on_model
            yield engines.run(options, text, cwd, images, cancel, meter)
    except engines.EngineError as err:
        raise engines.EngineError(netcheck.explain(ecfg, str(err))) from None


def agent(ecfg: dict, text: str, cwd: Path, cancel: threading.Event, meter, mcp: dict, limit: int) -> Iterator[str]:
    """问答之外的长任务（题库的讲解制作）：同样的只读工具加上 nuguna 工具，自己一步步做完。limit：最多多少秒。"""
    e = ecfg.get("engine")
    bad = netcheck.problem(ecfg)
    if bad:
        raise engines.EngineError(bad)
    try:
        if e == "claude":
            yield from _stream_claude(ecfg["claude"], text, cwd, cancel, None, meter, mcp)
        elif e == "openai":
            yield from tool_loop.run(ecfg["openai"], text, mcp, cancel, meter, [], catalog.context(ecfg))
        else:
            options = chat_tools.for_chat(ecfg)
            options[e].update(_mcp=mcp, timeout=limit)
            yield engines.run(options, text, cwd, [], cancel, meter)
    except engines.EngineError as err:
        raise engines.EngineError(netcheck.explain(ecfg, str(err))) from None


def _stream_claude(c: dict, text: str, cwd: Path, cancel, on_model=None, meter=None, mcp: dict | None = None) -> Iterator[str]:
    """问答可读取、搜索论文和网页；保持无写入、无命令执行的工具范围。"""
    exe = engines.claude_path(c)
    if not exe:
        raise engines.EngineError(tr("找不到 Claude Code 命令（先装好并登录 Claude Code）"))
    allowed = chat_tools.READ_TOOLS
    cfg_file = None
    if mcp:  # 문제집 MCP 도구: --tools 는 내장 도구만 좁히므로 MCP 도구는 --allowedTools 로 연다
        allowed += "," + ",".join("mcp__nuguna__" + t for t in chat_tools.mcp_names(mcp))
        fd, cfg_file = tempfile.mkstemp(suffix=".json", prefix="nuguna-mcp-")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump({"mcpServers": {"nuguna": {k: mcp[k] for k in ("command", "args", "env")}}}, f, ensure_ascii=False)
    args = [exe, "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
            "--allowedTools", allowed, "--disallowedTools", chat_tools.DENIED_TOOLS,
            "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence"]
    if cfg_file:
        args += ["--mcp-config", cfg_file]
    if c.get("model"):
        args += ["--model", c["model"]]
    if c.get("reasoning_effort"):
        args += ["--effort", c["reasoning_effort"]]
    said = []
    try:
        for piece in _stream_once(args + ["--tools", chat_tools.READ_TOOLS], text, cwd, cancel, on_model, meter):
            said.append(piece)
            yield piece
    except engines.EngineError as e:
        if said or not engines.option_unknown(e):
            raise
        log.warning("Claude Code 不认 --tools，照旧调用：%s", str(e)[-300:])
        yield from _stream_once(args, text, cwd, cancel, on_model, meter)
    finally:
        if cfg_file:
            Path(cfg_file).unlink(missing_ok=True)


def _stream_once(args: list[str], text: str, cwd: Path, cancel, on_model=None, meter=None) -> Iterator[str]:
    proc = engines._popen(args, cwd)
    proc.stdin.write(text)
    proc.stdin.close()
    done = threading.Event()

    def kill_on_cancel():
        while not done.wait(0.2):
            if cancel.is_set():
                if proc.poll() is None:
                    proc.kill()
                return

    threading.Thread(target=kill_on_cancel, daemon=True).start()
    got = False
    rate = None
    tail, block = "", False  # 도구를 쓰고 다시 쓰는 글은 새 글 덩어리로 온다: 앞 글과 문단을 나눈다
    try:
        for line in proc.stdout:
            if cancel.is_set():
                raise engines.Cancelled()
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            if ev.get("type") == "system" and ev.get("subtype") == "init" and ev.get("model") and on_model:
                on_model(ev["model"])
            if ev.get("type") == "stream_event":
                e = ev.get("event") or {}
                if e.get("type") == "content_block_start" and (e.get("content_block") or {}).get("type") == "text":
                    block = got
                d = e.get("delta") or {}
                if d.get("type") == "text_delta" and d.get("text"):
                    if block:  # 앞 글 끝과 이 글 앞의 줄바꿈을 합쳐 빈 줄 하나가 되게
                        have = len(tail) - len(tail.rstrip("\n")) + len(d["text"]) - len(d["text"].lstrip("\n"))
                        if have < 2:
                            yield "\n" * (2 - have)
                    got, block, tail = True, False, (tail + d["text"])[-2:]
                    yield d["text"]
            elif ev.get("type") == "rate_limit_event":
                rate = ev
            elif ev.get("type") == "result":
                if meter is not None:
                    meter.add(**usage.from_claude(ev, rate))
                if ev.get("is_error"):
                    raise engines.EngineError(tr("Claude Code 出错：{detail}", detail=str(ev.get("result") or ev.get("subtype"))))
                if not got and ev.get("result"):
                    yield ev["result"]
                return
        err = proc.stderr.read()[-400:]
        if not got:
            raise engines.EngineError(err or tr("Claude Code 没有输出"))
    finally:
        if proc.poll() is None:
            proc.kill()
        done.set()  # 让 kill_on_cancel 线程退出
