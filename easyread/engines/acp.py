"""이 PC 에 깔린 에이전트를 ACP(Agent Client Protocol)로 부른다: OpenCode, Antigravity, DeepSeek Harness.

프로그램 하나를 띄워 한 줄에 JSON 하나씩 주고받는다(https://agentclientprotocol.com). 일 하나에 프로그램 하나를 쓰고,
빈 임시 폴더에서 돌린다. 에이전트마다 다른 것은 AGENTS 표 한 줄과 잠그는 함수 하나뿐이다.

잠금: 앱의 일(번역, 질문, 해설)에는 파일 쓰기와 명령 실행이 필요 없다. 묻지 않고 하는 에이전트가 있어서
허락을 거절하는 것만으로는 막히지 않으므로, 에이전트 자체의 설정으로도 막는다. 잠그지 못하면 실행하지 않는다.

에이전트마다 다른 점을 표로 모으는 방식은 stablyai/orca(MIT)와 lidge-jun/opencodex(MIT)를 참고했다.
"""
from __future__ import annotations

import base64
import json
import mimetypes
import os
import queue
import re
import shutil
import subprocess
import tempfile
import threading
import time
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from pathlib import Path

from ..app.i18n import tr
from ..app.log import log
from . import netcheck
from .chat_tools import mcp_names, opencode_permissions

STARTUP = 60        # 켜지고 대화가 열릴 때까지. DeepSeek Harness 가 7초쯤 걸린다
STOP_GRACE = 3      # 멈추라고 한 뒤 기다리는 시간
PAPER_FILES = ("paper.json", "reader.json")  # 질문할 때 에이전트가 읽어도 되는 파일
PAPER_IMAGES = ("pages/page-*.webp", "figures/*.webp")  # paper.json 이 가리키는 쪽 그림과 그림 조각
IMAGES_LIMIT = 40_000_000  # 두꺼운 책은 질문마다 복사하기에 너무 크다. 넘으면 글만 준다
DENIED = "그 도구는 여기서 쓸 수 없습니다. 이미 받은 내용과 지금 폴더의 파일만으로 처음 질문에 답하세요."
ATTACHED = "# Attached images\nOpen these files with your read tool, in this order, before you answer:\n"
_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
_LOGIN = re.compile(r"\b(log ?in|sign(ed)? ?(in|out)|auth\w*|unauthori[sz]ed|api key|credentials?)\b", re.I)


@dataclass
class Launch:
    """잠금 함수가 돌려주는 것: 덧붙일 인수와 환경 변수."""
    args: list[str] = field(default_factory=list)
    env: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class Agent:
    name: str
    command: str
    args: tuple[str, ...]
    login: str                                  # 로그인이 풀렸을 때 알려 줄 명령
    lock: Callable[[str, Path, bool], Launch]   # (실행 파일, 따로 쓸 폴더, 질문인가)
    forget: Callable[[str], None] | None = None  # 끝난 대화 지우기 (대화 번호). session/delete 가 되는 에이전트는 필요 없다
    tool_images: str = "inline"                 # 도구가 준 사진을 보나: inline 그대로 / file 작업 폴더의 파일로 줘야 봄


# ---------- 에이전트마다 다른 것 ----------
def _opencode_lock(exe: str, work: Path, chat: bool) -> Launch:
    permission = {**opencode_permissions(chat), "nuguna_*": "allow"}
    env = {"OPENCODE_DISABLE_AUTOUPDATE": "true", "OPENCODE_DISABLE_CLAUDE_CODE": "true", "OPENCODE_DISABLE_AUTOCOMPACT": "true",
           "OPENCODE_DISABLE_DEFAULT_PLUGINS": "true", "OPENCODE_PERMISSION": json.dumps(permission),
           # OPENCODE_PERMISSION 만으로는 ACP 에서 막히지 않는다. 설정에도 같은 규칙을 넣어야 한다
           "OPENCODE_CONFIG_CONTENT": json.dumps({"autoupdate": False, "share": "disabled", "permission": permission})}
    if chat:
        env["OPENCODE_ENABLE_EXA"] = "true"  # 웹 검색
    return Launch(env=env)


AGY_DIR = "nuguna"  # 사용자가 쓰는 설정과 섞이지 않게 앱 전용 폴더를 쓴다. 로그인은 그대로 이어진다


def _agy_home() -> Path:
    return Path.home() / ".gemini" / "antigravity-cli" / AGY_DIR


def _agy_lock(exe: str, work: Path, chat: bool) -> Launch:
    want = {"permissions": {"deny": ["write_file(*)", "command(*)"]}, "agentMode": "default", "allowNonWorkspaceAccess": False}
    path = _agy_home() / "settings.json"
    try:
        now = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        now = {}
    if any(now.get(k) != v for k, v in want.items()):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({**now, **want}, indent=2), encoding="utf-8")
    return Launch(args=["--cli_dir_name", AGY_DIR])


def _agy_forget(session: str) -> None:
    """Antigravity 는 ACP 로 대화를 지울 수 없다. 앱이 연 바로 그 번호의 파일만 지운다."""
    if not re.fullmatch(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", session):
        return
    home = _agy_home().parent
    shutil.rmtree(home / "brain" / session, ignore_errors=True)
    for file in (home / "annotations" / f"{session}.pbtxt", *(home / "conversations" / f"{session}.db{end}" for end in ("", "-shm", "-wal"))):
        file.unlink(missing_ok=True)


_DSH_ROW = re.compile(r"^\s*-\s+id:\s*(\S+)\s*\n\s*name:\s*['\"]?([^'\"\n]+)", re.M)
# 사용자가 따로 이어 둔 도구와 훅, 제목을 지으려고 모델을 한 번 더 부르는 것은 끈다
_DSH_OFF = ("dsh-mcp-client", "dsh-hooks-claude-code", "dsh-session-title-first-prompt-llm", "dsh-session-title-all-prompts-llm")


def _dsh_lock(exe: str, work: Path, chat: bool) -> Launch:
    dump = subprocess.run([exe, "--profile", "acp", "--dump-config"], stdin=subprocess.DEVNULL, capture_output=True, text=True,
                          encoding="utf-8", errors="replace", timeout=30, env=netcheck.proxy_env(), creationflags=_NO_WINDOW)
    rows = _DSH_ROW.findall(dump.stdout or "")
    if not any(name.endswith("/dsh-session") for _, name in rows):
        raise OSError("dsh --dump-config: " + (dump.stderr or dump.stdout or "")[-300:])
    patch = [f"- id: {i}\n  disabled: true" for i, name in rows if name.rsplit("/", 1)[-1] in _DSH_OFF]
    keep = next((i for i, name in rows if name.endswith("/dsh-session-persistence-jsonl")), None)
    if keep:  # 대화 기록을 임시 폴더에 두면 끝날 때 같이 사라진다
        patch.append(f"- id: {keep}\n  config:\n    root: {json.dumps((work / 'sessions').as_posix())}")
    path = work / "nuguna.patch.yml"
    path.write_text("\n".join(patch) + "\n", encoding="utf-8")
    return Launch(args=["--patch", str(path)], env={"DSH_PERMISSION_MODE": "read-only"})


AGENTS = {
    "opencode": Agent("OpenCode", "opencode", ("acp",), "opencode auth login", _opencode_lock),
    "agy": Agent("Antigravity", "agy", ("acp",), "agy", _agy_lock, _agy_forget, tool_images="file"),
    "dsh": Agent("DeepSeek Harness", "dsh", ("--profile", "acp"), "dsh", _dsh_lock),
}
ENGINES = tuple(AGENTS)


def path(engine: str, c: dict) -> str | None:
    return shutil.which(c.get("command") or AGENTS[engine].command)


# ---------- 주고받기 ----------
class ModelMissing(RuntimeError):
    """설정한 모델이 에이전트가 준 목록에 없다."""


class AcpError(RuntimeError):
    def __init__(self, error: dict):
        data = error.get("data")
        detail = (data.get("message") or data.get("details") or "") if isinstance(data, dict) else str(data or "")
        super().__init__(": ".join(filter(None, (str(error.get("message") or ""), str(detail)))) or str(error))
        self.code = error.get("code")


class Peer:
    """띄운 프로그램 하나. 읽는 일만 따로 돌고, 나머지는 부른 쪽 흐름에서 차례로 한다."""

    def __init__(self, args: list[str], cwd: Path, env: dict[str, str]):
        self.proc = subprocess.Popen(args, cwd=str(cwd), env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.PIPE, creationflags=_NO_WINDOW)
        self._in: queue.Queue = queue.Queue()
        self._id = 0
        self._tail = b""
        self._readers = [(threading.Thread(target=work, daemon=True), pipe) for work, pipe in ((self._read, self.proc.stdout), (self._drain, self.proc.stderr))]
        for t, _ in self._readers:
            t.start()

    def _read(self) -> None:
        for line in self.proc.stdout:
            try:
                message = json.loads(line)
            except ValueError:
                continue  # 시작할 때 안내문을 찍는 프로그램이 있다
            if isinstance(message, dict):
                self._in.put(message)
        self._in.put(None)

    def _drain(self) -> None:
        for line in self.proc.stderr:
            self._tail = (self._tail + line)[-4000:]

    def stderr(self) -> str:
        return self._tail.decode("utf-8", "replace").strip()

    def send(self, message: dict) -> None:
        try:
            self.proc.stdin.write(json.dumps({"jsonrpc": "2.0", **message}).encode() + b"\n")
            self.proc.stdin.flush()
        except (OSError, ValueError):
            pass  # 이미 꺼졌으면 읽는 쪽에서 알게 된다

    def call(self, method: str, params: dict, deadline: float, cancel=None, on_request=None) -> Iterator[dict]:
        """요청을 보내고 답이 올 때까지 오는 알림을 하나씩 준다. 마지막 결과는 return 값(yield from 으로 받는다)."""
        from .engines import Cancelled, EngineError
        self._id += 1
        mine = self._id
        self.send({"id": mine, "method": method, "params": params})
        while True:
            if cancel is not None and cancel.is_set():
                raise Cancelled()
            if time.monotonic() > deadline:
                raise EngineError(tr("等待超时，已停止"))
            try:
                message = self._in.get(timeout=0.2)
            except queue.Empty:
                continue
            if message is None:
                raise AcpError({"message": self.stderr()[-400:] or tr("程序意外退出")})
            if "method" not in message:
                if message.get("id") != mine:
                    continue
                if message.get("error"):
                    raise AcpError(message["error"])
                return message.get("result") or {}
            if "id" in message:
                answer = on_request(message["method"], message.get("params") or {}) if on_request else None
                self.send({"id": message["id"], "result": answer} if answer is not None else
                          {"id": message["id"], "error": {"code": -32601, "message": "Method not found"}})
            else:
                yield message

    def result(self, method: str, params: dict, deadline: float, cancel=None) -> dict:
        """알림은 버리고 결과만."""
        calls = self.call(method, params, deadline, cancel)
        while True:
            try:
                next(calls)
            except StopIteration as done:
                return done.value

    def close(self) -> None:
        try:
            self.proc.stdin.close()
        except OSError:
            pass
        try:
            self.proc.wait(STOP_GRACE)
        except subprocess.TimeoutExpired:
            kill_tree(self.proc)
        for t, pipe in self._readers:  # 다 읽은 뒤에 닫는다
            t.join(1)
            if not t.is_alive():
                pipe.close()


def kill_tree(proc) -> None:
    """opencode.cmd, dsh.cmd 는 껍데기라 그것만 끄면 진짜 프로그램이 남는다. 자식까지 끈다."""
    if proc.poll() is None:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, creationflags=_NO_WINDOW)
        else:
            subprocess.run(["pkill", "-TERM", "-P", str(proc.pid)], capture_output=True)
            proc.terminate()
    try:
        proc.wait(5)
    except subprocess.TimeoutExpired:
        proc.kill()


# ---------- 고를 수 있는 것 ----------
def option(options: list[dict], category: str) -> dict:
    return next((o for o in options or [] if o.get("category") == category), {})


def choices(opt: dict) -> list[dict]:
    """묶여 있으면 풀어서 [{value, name, group}]."""
    out = []
    for item in opt.get("options") or []:
        if "options" in item:
            out += [{**x, "group": item.get("name") or item.get("group") or ""} for x in item["options"]]
        else:
            out.append({**item, "group": ""})
    return out


TEMP_PREFIX = "nuguna-acp-"


def sweep() -> None:
    """에이전트가 늦게 꺼지거나 앱이 갑자기 꺼지면 작업 폴더가 남는다. 하루 지난 것은 다음에 띄울 때 지운다."""
    for old in Path(tempfile.gettempdir()).glob(TEMP_PREFIX + "*"):
        try:
            if time.time() - old.stat().st_mtime > 86400:
                shutil.rmtree(old, ignore_errors=True)
        except OSError:
            pass


class Session:
    """잠그고 띄워서 대화를 연 상태. with 로 쓰고, 나올 때 끄고 치운다."""

    def __init__(self, engine: str, c: dict, cwd: Path | None = None, chat: bool = False, mcp: dict | None = None, cancel=None):
        self.engine, self.agent, self.c = engine, AGENTS[engine], c
        self.chat, self.mcp, self.cancel = chat, mcp, cancel
        self.source = cwd
        self.id, self.inline, self.can_delete, self.denied = "", False, False, False
        self.options: list[dict] = []
        self.peer: Peer | None = None

    def __enter__(self) -> "Session":
        from .engines import EngineError
        self.exe = path(self.engine, self.c)
        if not self.exe:
            raise EngineError(tr("找不到 {name} 命令：{cmd}（先装好并登录）", name=self.agent.name, cmd=self.c.get("command") or self.agent.command))
        sweep()
        self._temp = tempfile.TemporaryDirectory(prefix=TEMP_PREFIX, ignore_cleanup_errors=True)
        try:
            return self._open()
        except BaseException:
            self.__exit__(None, None, None)
            raise

    def _open(self) -> "Session":
        from .engines import EngineError
        side, self.work = Path(self._temp.name).resolve() / "side", Path(self._temp.name).resolve() / "work"
        side.mkdir()
        self.work.mkdir()
        if self.chat and self.source:
            for name in PAPER_FILES:
                if (self.source / name).is_file():
                    shutil.copyfile(self.source / name, self.work / name)
            images = [p for pattern in PAPER_IMAGES for p in self.source.glob(pattern)]
            if sum(p.stat().st_size for p in images) <= IMAGES_LIMIT:
                for p in images:  # 원본을 이어 두지 않고 복사한다: 에이전트가 무엇을 하든 원본은 그대로다
                    to = self.work / p.relative_to(self.source)
                    to.parent.mkdir(exist_ok=True)
                    shutil.copyfile(p, to)
        try:
            launch = self.agent.lock(self.exe, side, self.chat)
        except (OSError, subprocess.SubprocessError) as e:
            log.warning("%s 잠금 실패: %s", self.engine, e)
            raise EngineError(tr("没能限制 {name} 的写文件和运行命令权限，所以没有运行。", name=self.agent.name)) from None
        env = {**(netcheck.proxy_env() or os.environ), **launch.env, "PWD": str(self.work)}
        self.peer = Peer([self.exe, *self.agent.args, *launch.args, *(self.c.get("extra_args") or [])], self.work, env)
        deadline = time.monotonic() + STARTUP
        try:
            hello = self.peer.result("initialize", {
                "protocolVersion": 1, "clientInfo": {"name": "nuguna", "title": "Nuguna", "version": "1"},
                "clientCapabilities": {"fs": {"readTextFile": False, "writeTextFile": False}, "terminal": False}}, deadline, self.cancel)
            can = hello.get("agentCapabilities") or {}
            self.inline = bool((can.get("promptCapabilities") or {}).get("image"))
            self.can_delete = "delete" in (can.get("sessionCapabilities") or {})
            servers = []
            if self.mcp:
                vars = {**self.mcp["env"], **({"NUGUNA_PICTURES": str(self.work)} if self.agent.tool_images == "file" else {})}
                servers = [{"name": "nuguna", "command": self.mcp["command"], "args": list(self.mcp["args"]),
                            "env": [{"name": k, "value": v} for k, v in vars.items()]}]
            new = self.peer.result("session/new", {"cwd": str(self.work), "mcpServers": servers}, deadline, self.cancel)
        except AcpError as e:
            raise self._explain(e) from None
        self.id, self.options = new.get("sessionId") or "", new.get("configOptions") or []
        return self

    def __exit__(self, *_exc) -> None:
        if self.peer:
            if self.id and self.can_delete:  # 앱이 연 대화가 사용자의 대화 목록에 쌓이지 않게 한다
                try:
                    self.peer.result("session/delete", {"sessionId": self.id}, time.monotonic() + STOP_GRACE)
                except Exception:  # noqa: BLE001
                    log.info("%s 대화 지우기 실패", self.engine, exc_info=True)
            self.peer.close()
            if self.id and self.agent.forget:
                try:
                    self.agent.forget(self.id)
                except OSError:
                    log.info("%s 대화 지우기 실패", self.engine, exc_info=True)
        self._temp.cleanup()

    def _explain(self, e: Exception):
        from .engines import EngineError
        if getattr(e, "code", None) == -32000 or _LOGIN.search(str(e)):
            return EngineError(tr("{name} 需要登录。请在终端运行 {cmd} 登录后重试。", name=self.agent.name, cmd=self.agent.login) + "\n" + str(e)[:300])
        return EngineError(tr("{name} 出错：{msg}", name=self.agent.name, msg=str(e)[:500]))

    # ----- 모델과 추론 레벨 -----
    def set(self, category: str, value: str) -> None:
        opt = option(self.options, category)
        if not opt or opt.get("currentValue") == value:
            return
        try:
            done = self.peer.result("session/set_config_option", {"sessionId": self.id, "configId": opt["id"], "value": value},
                                    time.monotonic() + STARTUP, self.cancel)
        except AcpError as e:
            raise self._explain(e) from None
        self.options = done.get("configOptions") or self.options  # 모델을 바꾸면 추론 레벨 목록도 바뀐다

    def choose(self) -> str:
        """설정한 모델과 추론 레벨로 맞추고, 실제로 쓰는 모델을 돌려준다."""
        want = (self.c.get("model") or "").strip()
        models = option(self.options, "model")
        if want and models:
            found = match(want, [m["value"] for m in choices(models)])
            if found is None:
                raise ModelMissing(tr("{name} 的模型列表里没有 {model}。请在设置 → AI 模型里重新选择。", name=self.agent.name, model=want))
            self.set("model", found)
        effort = self.c.get("reasoning_effort") or ""
        if effort and effort in {x["value"] for x in choices(option(self.options, "thought_level"))}:
            self.set("thought_level", effort)
        return option(self.options, "model").get("currentValue") or want

    # ----- 허락 -----
    def _request(self, method: str, params: dict) -> dict | None:
        if method != "session/request_permission":
            return None
        call = params.get("toolCall") or {}
        kind = "allow_once" if self.allows(call) else "reject_once"
        self.denied = self.denied or kind == "reject_once"
        pick = next((o for o in params.get("options") or [] if o.get("kind") == kind), None)
        log.info("%s 도구 허락 %s: %s", self.engine, kind, str(call.get("title"))[:120])
        return {"outcome": {"outcome": "selected", "optionId": pick["optionId"]} if pick else {"outcome": "cancelled"}}

    def allows(self, call: dict) -> bool:
        title = str(call.get("title") or "")
        server = (call.get("rawInput") or {}).get("ServerName")  # Antigravity 는 제목에 도구 이름만 쓴다
        if server not in (None, self.mcp and self.mcp["name"]):
            return False
        if self.mcp and re.fullmatch(r"(?:nuguna[_/.:]|mcp__nuguna__|MCP Tool )(?:%s)" % "|".join(mcp_names(self.mcp)), title):
            return True
        if call.get("kind") == "fetch":
            return self.chat
        if call.get("kind") not in ("read", "search"):
            return False
        places = [x.get("path") for x in call.get("locations") or [] if x.get("path")]
        return bool(places) and all((self.work / p).resolve().is_relative_to(self.work) for p in places)

    # ----- 묻기 -----
    def ask(self, prompt: str, images: list[Path], deadline: float, meter=None) -> Iterator[str]:
        from .engines import Cancelled, EngineError, OutputLimitReached
        parts = [{"type": "text", "text": prompt}]
        if images and not self.inline:  # 사진을 붙일 수 없는 에이전트는 작업 폴더에 둔 파일을 스스로 읽는다
            names = [f"image-{i}{Path(p).suffix or '.png'}" for i, p in enumerate(images, 1)]
            for p, name in zip(images, names):
                shutil.copyfile(p, self.work / name)
            parts[0]["text"] += "\n\n" + ATTACHED + "\n".join(str(self.work / name) for name in names)
        elif images:
            parts += [{"type": "image", "mimeType": mimetypes.guess_type(str(p))[0] or "image/png",
                       "data": base64.b64encode(Path(p).read_bytes()).decode()} for p in images]
        calls = self.peer.call("session/prompt", {"sessionId": self.id, "prompt": parts}, deadline, self.cancel, self._request)
        tail, broke, again = "", False, False  # 도구를 쓰고 다시 쓰는 글은 앞 글과 문단을 나눈다
        while True:
            try:
                update = (next(calls).get("params") or {}).get("update") or {}
            except StopIteration as done:
                res = done.value
                if meter is not None and res.get("usage"):
                    meter.add(**usage(res["usage"]))
                if self.denied and not tail.strip() and res.get("stopReason") in ("end_turn", "cancelled") and not again:
                    again = True  # Antigravity 는 거절당하면 답 없이 끝낸다. 한 번 이어서 답하게 한다
                    calls = self.peer.call("session/prompt", {"sessionId": self.id, "prompt": [{"type": "text", "text": DENIED}]}, deadline, self.cancel, self._request)
                    continue
                break
            except AcpError as e:
                raise self._explain(e) from None
            except (Cancelled, EngineError):
                self.peer.send({"method": "session/cancel", "params": {"sessionId": self.id}})
                raise
            kind = update.get("sessionUpdate")
            if kind in ("tool_call", "tool_call_update"):
                broke = bool(tail)
            elif kind == "agent_message_chunk":
                text = (update.get("content") or {}).get("text") or ""
                if not text:
                    continue
                if broke:
                    yield "\n" * max(0, 2 - (len(tail) - len(tail.rstrip("\n"))))
                    broke = False
                tail = (tail + text)[-8:]
                yield text
        reason = res.get("stopReason")
        if reason == "max_tokens":
            raise OutputLimitReached(tr("模型输出被截断了。请提高服务商的单次输出上限，或改用支持更长输出的模型。"))
        if reason == "cancelled":
            raise Cancelled()
        if reason == "refusal":
            raise EngineError(tr("{name} 拒绝了这次请求。", name=self.agent.name))
        if not tail.strip():  # 로그인이 풀렸는데 오류 없이 빈 답으로 끝나는 도구가 있다
            raise EngineError(tr("{name} 没有给出回答。请确认已登录：在终端运行 {cmd}。", name=self.agent.name, cmd=self.agent.login))


def match(want: str, values: list[str]) -> str | None:
    """저장해 둔 모델 이름 → 지금 목록의 값. DeepSeek Harness 의 값은 ["제공사","모델"] 꼴이라 모델 이름만 적어도 찾는다."""
    if want in values:
        return want
    tails = []
    for v in values:
        try:
            pair = json.loads(v)
        except ValueError:
            pair = None
        bare = pair[-1] if isinstance(pair, list) and pair else v.rsplit("/", 1)[-1]
        if bare == want.rsplit("/", 1)[-1] and ("/" not in want or isinstance(pair, list)):
            tails.append(v)
    return tails[0] if len(tails) == 1 else None


def usage(u: dict) -> dict:
    """ACP 의 토큰 수 → 앱이 세는 방식(input 에 캐시까지 포함)."""
    n = {k: int(u.get(k) or 0) for k in ("inputTokens", "outputTokens", "cachedReadTokens", "cachedWriteTokens", "thoughtTokens", "totalTokens")}
    out = n["outputTokens"] + n["thoughtTokens"]
    whole = n["inputTokens"] + n["cachedReadTokens"] + n["cachedWriteTokens"]
    if n["totalTokens"] and n["totalTokens"] < whole + out:  # 이미 포함해서 세는 에이전트
        whole = max(n["inputTokens"], n["totalTokens"] - out)
    return {"input": whole, "output": out, "cached": n["cachedReadTokens"]}


def stream(engine: str, c: dict, prompt: str, cwd: Path, images: list[Path] | None = None, cancel=None, meter=None, on_model=None) -> Iterator[str]:
    """c["_chat"]: 논문 읽기와 웹 검색을 허락한다. c["_mcp"]: 문제집 도구(study.mcp_server.kit)를 잇는다."""
    deadline = time.monotonic() + int(c.get("timeout") or 1200)
    yield from _stream(engine, c, prompt, cwd, images, cancel, meter, on_model, deadline, not c.get("model"))


def _stream(engine, c, prompt, cwd, images, cancel, meter, on_model, deadline, last) -> Iterator[str]:
    from .engines import EngineError
    with Session(engine, c, cwd, bool(c.get("_chat")), c.get("_mcp"), cancel) as s:
        try:
            model = s.choose()
        except ModelMissing as e:
            if last:
                raise EngineError(str(e)) from None
            model = None
        if model is not None:
            if on_model and model:
                row = next((x for x in choices(option(s.options, "model")) if x.get("value") == model), {})
                on_model(row.get("name") or model)  # dsh 의 번호는 ["deepseek-official","…"] 같은 모양이라 이름을 보여 준다
            yield from s.ask(prompt, images or [], deadline, meter)
            go_on = (c.get("_mcp") or {}).get("go_on")
            while go_on and (more := go_on()):  # 일을 다 하지 않고 멈췄으면 같은 대화에서 이어 시킨다
                yield "\n\n"
                yield from s.ask(more, [], deadline, meter)
            return
    # OpenCode 는 드물게 목록을 덜 준 채로 켜진다. 새로 켜서 한 번 더 찾는다
    log.info("%s 목록에 %s 이 없어 다시 켬", engine, c.get("model"))
    yield from _stream(engine, c, prompt, cwd, images, cancel, meter, on_model, deadline, True)


def run(engine: str, c: dict, prompt: str, cwd: Path, images: list[Path] | None = None, cancel=None, meter=None) -> str:
    return "".join(stream(engine, c, prompt, cwd, images, cancel, meter)).strip()


def catalog(engine: str, c: dict) -> dict:
    """고를 수 있는 모델과, 모델마다 다른 추론 레벨. 질문은 보내지 않으므로 요금이 들지 않는다."""
    with Session(engine, c) as s:
        opt = option(s.options, "model")
        default, rows = opt.get("currentValue") or "", []
        for m in choices(opt):
            try:
                s.set("model", m["value"])
                levels = [x["value"] for x in choices(option(s.options, "thought_level")) if x["value"] != "default"]
            except Exception:  # noqa: BLE001  한 모델이 안 되어도 나머지는 보여 준다
                log.info("%s 모델 %s 의 추론 레벨을 못 읽음", engine, m["value"], exc_info=True)
                levels = []
            rows.append({"id": m["value"], "name": m.get("name") or m["value"], "group": m["group"], "levels": levels})
        return {"models": rows, "default": default}
