"""HTTP streaming for the reader chat, including attachment lifecycle."""
import json
import threading
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory
from ..chat import answer_styles, chat, chat_models, chat_store, documents, library_search
from ..app import config
from ..app.i18n import tr
from ..app.log import log
from ..engines import catalog, engines, usage
from ..study import ask, live, mcp_server

def handle(self, ws, body: dict):
    """流式回答：一行一个 JSON，{"t": 片段} … 最后 {"done": true, "id": …} 或 {"error": …}。"""
    text = (body.get("text") or "").strip()
    if not text:
        raise ValueError(tr("问题是空的"))
    thread = chat_store.get(ws, body.get("thread"))
    style = answer_styles.parse(body.get("answer_style", (thread or {}).get("answer_style")))
    refs = [{"anchor": str(r.get("anchor") or ""), "quote": str(r.get("quote") or "")[:1000]}
            for r in (body.get("refs") or [])[:12] if isinstance(r, dict) and r.get("anchor")]
    study = ask.where(ws, body.get("study")) or ask.anchored(ws, refs)  # 문제집에서 보던 문제
    mode = answer_styles.STUDY if study else answer_styles.mode_of(body.get("mode"))
    cfg = config.load()
    settings = answer_styles.settings(cfg.get("answer_prompts"))
    if not thread and "answer_style" not in body:
        style = settings["defaults"][mode]
    style = answer_styles.parse(style, mode)
    template = next((item for item in settings["templates"] if item["id"] == style), None)
    if answer_styles.custom_id(style) and template is None:
        if "answer_style" in body:
            raise ValueError(tr("该提示词已删除，请重新选择回答方式"))
        style = answer_styles.DEFAULT
    ecfg, m = chat_models.engine_cfg(cfg, body.get("model"))
    from ..chat import chat_options
    options = chat_options.apply(ecfg, body.get("chat_options"))
    images = []
    model = chat_models.label(m)
    tid = thread["id"] if thread else chat_store.new_id()
    first = refs[0] if refs else {}
    user = {"content": text, "anchor": body.get("anchor") or first.get("anchor"), "quote": (body.get("quote") or first.get("quote") or "")[:1000],
            "note": body.get("note"), "refs": refs, "answer_style": style, "chat_options": options, "images": images, "mode": mode}
    user["documents"] = documents.extract(body.get("documents"))
    if template:
        user["answer_style_name"] = template["name"]
    past = (thread or {}).get("messages", [])
    convo = [{"role": x["role"], "content": x["content"]} for x in past] + [{"role": "user", "content": text}]
    scope = body.get("library_scope")
    if scope is not None:
        user["library_scope"] = scope
    images = chat.receive_images(ws, body.get("images"), ecfg)
    user["images"] = images
    turn, mcp, cancel = None, None, threading.Event()
    if study:
        user.update(study=study, study_label=str(body.get("study_label") or "")[:200])
        if scope is None and not catalog.no_lesson(m) and self.app.board_room.open():
            turn = live.Turn(self.app, ws, study, {"model": model, "engine": ecfg["engine"]}, cancel)
            user["study_turn"] = turn.id
            mcp = mcp_server.kit(self.app.base, self.app.token, ws.id, turn.session)
            if ecfg["engine"] == "openai":
                ecfg["openai"]["vision"] = True  # 사진을 본다고 확인된 모델이다: 문제 그림도 같이 보낸다
    self.send_response(200)
    self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
    self.send_header("Cache-Control", "no-store")
    self.send_header("Connection", "close")
    self.end_headers()
    self.close_connection = True
    sources = None
    missing = []
    pieces: list[str] = []
    meter = usage.Meter(ecfg["engine"])

    def write(obj):
        self.wfile.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
        self.wfile.flush()

    def send(obj):  # 모든 줄은 한 곳으로: turn 이 있으면 MCP 쪽 스레드와 줄이 섞이지 않게 turn 의 잠금을 지난다
        if turn:
            turn.send(obj, strict=True)
        else:
            write(obj)
    if turn:
        turn.__enter__()
        turn.attach(write)
    try:
        send({"model": model, "thread": tid, "answer_style": style,
              **({"answer_style_name": template["name"]} if template else {}),
              "documents": [{k: f[k] for k in ("name", "truncated")} for f in user["documents"]]})
        if turn:
            send({"study_turn": turn.id})
        def seen(actual):
            nonlocal model
            if m.get("engine") == "claude":
                chat_models.remember(m.get("model") or "_default", actual)
            elif not m.get("model"):
                chat_models.remember("last-default:" + m["engine"], actual)
            model = chat_models.pretty(actual)
            send({"model": model})
        attachments = chat.image_paths(ws, past + [user])[-4:]
        with chat_store.answering(ws, tid), (TemporaryDirectory(prefix="easyread-chat-") if scope is not None else nullcontext(ws.root)) as directory:
            cwd = Path(directory)
            evidence = None
            if scope is not None:
                ecfg[ecfg["engine"]]["lean"] = True
                query = "\n".join([text] + [r["quote"] for r in refs if r["quote"]])
                found = library_search.retrieve(self.app.lib, self.app.lib.passage_index, scope, query, ecfg, cwd, meter, cancel)
                sources = found["sources"]
                missing = found["missing"]
                send({"sources": sources, "missing": missing})
                evidence = library_search.evidence_prompt(found)
            custom = template["prompt"] if template else ""
            pictures = []
            if mode == answer_styles.STUDY:
                quotes = [q for q in dict.fromkeys([user["quote"], *(r["quote"] for r in refs)]) if q]
                prompt_text, pictures = ask.build(
                    ws, study, convo[-chat.HISTORY:], answer_styles.text(style, (ws.load("paper") or {}).get("meta"), mode, custom), ecfg,
                    quotes, tools=bool(mcp), marks=chat.marks(ws, text) if chat.wants_marks(text)[0] else "", evidence=evidence,
                    seen=bool(study) and any((x.get("study") or {}).get("problem") == study["problem"] for x in past))
            else:
                prompt_text = chat.prompt(ws, convo, user["anchor"], user["quote"], ecfg["engine"], refs,
                                          answer_style=style, context_scope=body.get("context_scope", "paper"), evidence=evidence, custom_prompt=custom)
            prompt_text += documents.context((past + [user])[-chat.HISTORY:])
            image_options = {"images": pictures + attachments} if pictures or attachments else {}
            if scope is not None and not sources and not (refs or study or attachments or user["documents"]):
                pieces.append(tr("没有找到相关段落"))
                send({"t": pieces[-1]})
            else:
                if scope is not None:
                    image_options["library_scope"] = True
                if mcp:
                    image_options["mcp"] = mcp
                for piece in chat.stream(ecfg, prompt_text, cwd, cancel, seen, meter, **image_options):
                    pieces.append(piece)
                    send({"t": piece})
        if turn and turn.edits:
            user["study_edits"] = turn.edits
        msg = chat_store.append(ws, tid, user, "".join(pieces), m["id"], model, meter.snapshot(), sources=sources, missing=missing)
        send({"done": True, "id": msg["id"], "usage": msg.get("usage")})
    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
        cancel.set()  # 读者点了停止或关了页面
        if pieces or (turn and turn.edits):
            if turn and turn.edits:
                user["study_edits"] = turn.edits
            chat_store.append(ws, tid, {**user, "note": None}, "".join(pieces) + "\n\n" + tr("（已停止）"), m["id"], model, meter.snapshot(), sources=sources, missing=missing)
    except engines.Cancelled:
        pass
    except Exception as e:  # noqa: BLE001
        log.exception("对话出错 %s", ws.id)
        try:
            send({"error": str(e)[:500]})
        except OSError:
            pass
    finally:
        if turn:
            turn.__exit__(None, None, None)
        saved = chat_store.get(ws, tid) or {}
        retained = {name for message in saved.get("messages", [])
                    for name in message.get("images", [])}
        for path in chat.image_paths(ws, [{"images": images}]):
            if path.relative_to(ws.root.resolve()).as_posix() not in retained:
                path.unlink(missing_ok=True)
