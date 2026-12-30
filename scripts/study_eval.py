"""Evaluate lesson making with a real model on seven synthetic problems. Opt-in: nothing runs without --real or --fixture.

    python scripts/study_eval.py --list
    python scripts/study_eval.py --fixture                      # no model: checks this harness and the desktop
    python scripts/study_eval.py --real --case electrical       # uses the signed-in Claude Code subscription
    python scripts/study_eval.py --real --concurrency 2         # all seven

The lesson agent, MCP server, board session and Electron windows are the app's own. The library, settings
and saved tools live in a temporary folder. See docs/study-evaluation.ko.md.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(Path(__file__).resolve().parent)]

import study_eval_cases as cases  # noqa: E402
import study_eval_report as report  # noqa: E402

PREFIX = "mcp__nuguna__"
MAX_CONCURRENCY = 3
TIMEOUT, MIN_TIMEOUT, MAX_TIMEOUT = 1500, 60, 2900  # The app itself stops a lesson at 3000 seconds.


class Refused(RuntimeError):
    """The run would leave the bounds of the evaluation."""


# ---------- the model process ----------
def clean_env(env) -> None:
    """Drop keys, other endpoints and an outer agent's session, so only the CLI's own sign-in is left."""
    for key in list(env):
        if key.upper().startswith(("ANTHROPIC_", "CLAUDE")) and key.upper() != "CLAUDE_CONFIG_DIR":
            del env[key]


def bounded(args: list[str]) -> list[str]:
    """The app's Claude command with its built-in tools and the user's hooks, plugins and settings left out."""
    out = list(args)
    try:
        tools, allowed = out.index("--tools") + 1, out.index("--allowedTools") + 1
    except ValueError:
        raise Refused("this Claude Code cannot limit its tools") from None
    out[tools] = ""
    out[allowed] = ",".join(t for t in out[allowed].split(",") if t.startswith(PREFIX))
    return [*out, "--setting-sources", "", "--restricted"]


class Observed:
    """The CLI's output, passed on unchanged while its own account of the run is noted."""

    def __init__(self, stream, seen: dict, refuse):
        self.stream, self.seen, self.refuse = stream, seen, refuse

    def __iter__(self):
        for line in self.stream:
            self._note(line)
            yield line

    def __getattr__(self, name):
        return getattr(self.stream, name)

    def _note(self, line: str) -> None:
        try:
            event = json.loads(line)
        except ValueError:
            return
        if event.get("type") == "system" and event.get("subtype") == "init":
            tools = event.get("tools") or []
            self.seen.update(model=event.get("model"), cli=event.get("claude_code_version"), key_source=event.get("apiKeySource"),
                             tools=sorted(t.removeprefix(PREFIX) for t in tools),
                             mcp=[{k: s.get(k) for k in ("name", "status")} for s in event.get("mcp_servers") or []])
            beyond = [t for t in tools if not t.startswith(PREFIX)]
            if beyond or event.get("apiKeySource") not in (None, "none"):
                self.seen["refused"] = "tools outside the study flow: " + ", ".join(beyond) if beyond else "an API key would be charged"
                self.refuse()
        elif event.get("type") == "result":
            self.seen["result"] = {k: event.get(k) for k in ("subtype", "is_error", "num_turns", "terminal_reason")}
            self.seen["denied"] = len(event.get("permission_denials") or [])


def owned(command: list[str]) -> list[str]:
    """On Windows, ending the returned process also ends everything it started."""
    job = ROOT / "easyread" / "study" / "board" / "windows_job.py"  # By path: the model's folder is not this repository
    return [sys.executable, "-I", str(job), *command] if os.name == "nt" else command


_case = threading.local()  # what the CLI started by this thread said about itself


@contextmanager
def real_model():
    from easyread.engines import engines
    launch = engines._popen
    children = []

    def popen(args, cwd):
        proc = launch(owned(bounded(args)), cwd)
        children.append(proc)
        proc.stdout = Observed(proc.stdout, _case.seen, proc.kill)
        return proc

    with patch.object(engines, "_popen", popen):
        try:
            yield
        finally:
            # Streaming may stop at the result event before the CLI exits. Reap
            # the owned jobs and break the Observed -> proc.kill reference cycle.
            for proc in children:
                if proc.poll() is None:
                    proc.kill()
                proc.wait(timeout=20)
                proc.stdout = proc.stdout.stream
                proc.stdout.close()
                proc.stderr.close()


# ---------- the stand-in ----------
class McpClient:
    """Talks to the app's MCP server the way a CLI does."""

    def __init__(self, kit: dict, cwd: Path):
        self.proc = subprocess.Popen([kit["command"], *kit["args"]], cwd=cwd, env={**os.environ, **kit["env"]},
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")

    def request(self, method: str, **params) -> dict:
        self.proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}) + "\n")
        self.proc.stdin.flush()
        return json.loads(self.proc.stdout.readline())["result"]

    def call(self, tool: str, **args) -> str:
        res = self.request("tools/call", name=tool, arguments=args)
        text = res["content"][0]["text"]
        if res.get("isError"):
            raise RuntimeError(f"{tool}: {text[:500]}")
        return text

    def close(self) -> None:
        self.proc.stdin.close()
        try:
            self.proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def fixture_files(case: cases.Case) -> dict[str, str]:
    fields = "\n".join(f'<label>{x.label} <input id="{x.id}" type="number" min="{x.low:g}" max="{x.high:g}" step="{x.step:g}" value="{x.default:g}"></label>' for x in case.inputs)
    ids = json.dumps([x.id for x in case.inputs])
    return {"index.html": f'{fields}\n<p>{cases.READOUT}: <output id="out"></output> {case.unit}</p>',
            "main.js": f"const ids = {ids};\nfunction show() {{\n  const v = Object.fromEntries(ids.map(id => [id, Number(document.getElementById(id).value)]));\n"
                       f"  document.getElementById('out').textContent = ({case.script}).toFixed(3);\n}}\n"
                       "for (const id of ids) document.getElementById(id).addEventListener('input', show);\nshow();\n"}


def fixture_model(case: cases.Case):
    """Not a model: a fixed order of tool calls that proves the way from MCP to the replay works."""
    def play(ecfg, text, cwd, stop, meter, kit, limit):
        client = McpClient(kit, cwd)
        try:
            names = {t["name"] for t in client.request("tools/list")["tools"]}
            _case.seen.update(tools=sorted(names))
            client.call("problem")
            cell = ""
            if case.surface == "experiment":
                client.call("workspace", action="write", files=fixture_files(case))
                client.call("workspace", action="preview")
                done = json.loads(client.call("workspace", action="publish", title=case.topic, description="조건을 바꾸며 관찰값을 봅니다."))
                cell = done["cell"] + "\n"
            client.call("edit", source=f"title {case.topic}\n=== only 확인\ntext\n  평가 도구를 점검하는 글이에요.\n{cell}")
            client.call("look", shots=[{"step": "only"}])
            client.call("finish", answer={"no": case.answer, "text": case.choices[case.answer - 1]})
            yield "fixture"
        finally:
            client.close()
    return play


# ---------- the app around it ----------
def make_book(library: Path) -> Path:
    """A PDF with one problem per page, imported the way the study tests do. Nothing in it comes from a real book."""
    from PIL import Image, ImageDraw
    from easyread.pdf import pdfwork
    from tests.study.sample import _font

    root = library / "studyeval01"
    (root / "study" / "pages").mkdir(parents=True)
    width, height, font = 1240, 1754, _font(27)
    pages = []
    for n, case in enumerate(cases.CASES, 1):
        page = Image.new("RGB", (width, height), "white")
        draw, y = ImageDraw.Draw(page), 170
        words, line, lines = case.text.split(), "", []
        for word in words:
            if draw.textlength(f"{line} {word}", font=font) > width * 0.8:
                lines, line = [*lines, line], ""
            line = f"{line} {word}".strip()
        marks = "   ".join(f"{'①②③④'[i]} {c}" for i, c in enumerate(case.choices))
        for text in [*lines, line, "", marks]:
            draw.text((width * 0.1, y), text, font=font, fill="black")
            y += 48
        pages.append(page)
        problem = {"id": cases.pid(case), "page": n, "no": str(n), "boxes": [[0.08, 0.08, 0.92, round((y + 20) / height, 4)]],
                   "text": case.text, "choices": list(case.choices), "answer": {"no": 0, "text": "", "box": None, "from": ""},
                   "kind": "calc", "topic": case.topic, "source": "", "figure": False}
        (root / "study" / "pages" / f"page-{n:03d}.json").write_text(json.dumps(
            {"schema": 1, "page": n, "at": "2026-12-30T00:00:00.000+09:00", "by": {"model": ""}, "problems": [problem]}, ensure_ascii=False), encoding="utf-8")
    pages[0].save(root / "source.pdf", "PDF", resolution=150, save_all=True, append_images=pages[1:])
    meta = {"title_en": "Evaluation problems", "title_zh": "", "authors": "", "source": "sample.pdf", "pdf": "source.pdf", "target": "ko",
            "pages": pdfwork.render_pages(root / "source.pdf", root / "pages", scale=2.0)}
    (root / "paper.json").write_text(json.dumps({"schema": 2, "meta": meta, "blocks": [], "translation": {}}, ensure_ascii=False), encoding="utf-8")
    return root


def electron_path(modules: Path) -> Path:
    package = modules / "electron"
    try:
        exe = package / "dist" / (package / "path.txt").read_text(encoding="utf-8").strip()
    except OSError:
        raise SystemExit(f"No Electron in {modules}. Pass --node-modules with the node_modules folder of an installed checkout.") from None
    for name in ("three", "pyodide"):
        if not (modules / name / "package.json").is_file():
            raise SystemExit(f"{name} is missing in {modules}")
    return exe


@contextmanager
def desktop(tmp: Path, modules: Path, *, learning: bool = False):
    """The app's server and its Electron side. Yields (app, workspace, child process)."""
    from easyread.app import config
    from easyread.library.store import Workspace
    from easyread.server import server

    exe = electron_path(modules)
    ws = Workspace(make_book(tmp / "library"))
    app = server.App(config.load())

    class Handler(server.Handler):
        def handle(self):
            try:
                super().handle()
            except (ConnectionResetError, BrokenPipeError):
                pass  # The preview queue drops its long poll when the desktop stops.

    Handler.app = app
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as httpd:
        app.base = f"http://127.0.0.1:{httpd.server_port}"
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        env = {**os.environ, "NUGUNA_ROOM_KEY": app.room_key, "STUDY_EVAL_BASE": app.base,
               "STUDY_EVAL_HOME": str(tmp), "STUDY_EVAL_MODULES": str(modules),
               "STUDY_EVAL_LEARNING": "1" if learning else "0"}
        env.pop("ELECTRON_RUN_AS_NODE", None)
        child = subprocess.Popen(owned([str(exe), str(Path(__file__).with_suffix(".cjs"))]), cwd=ROOT, env=env)
        try:
            for _ in range(300):
                if app.board_room.open():
                    break
                if child.poll() is not None:
                    raise RuntimeError(f"Desktop exited during startup ({child.returncode})")
                time.sleep(0.1)
            else:
                raise TimeoutError("Desktop did not connect to the preview queue")
            yield app, ws, child
        finally:
            child.kill()
            child.wait(timeout=20)
            httpd.shutdown()


# ---------- one case ----------
def replay(app, ws, case: cases.Case, item: dict, folder: Path) -> list[dict]:
    """Open the published files again and compare what they show with this harness's own numbers."""
    from easyread.study.board import artifact, runtime

    rows = []
    for i, point in enumerate(({}, *case.points)):
        actions = [{"type": "input", "id": k, "value": f"{v:g}"} for k, v in point.items()]
        row = {"inputs": {**case.defaults, **point}, "changed": sorted(point)}
        res = app.board_room.run({"kind": "artifact", "paper": str(ws.id), "session": "evaluation", "files": item["files"],
                                  "libraries": item["libraries"], "actions": actions}, limit=runtime.LIMIT)
        image, text = artifact.answer(res)
        if res["ok"]:
            (folder / f"replay-{i}.jpg").write_bytes(base64.b64decode(image))
            row.update(report.compare(case.expected(point), text))
        else:
            row.update(expected=case.expected(point), shown=None, ok=False, error=text[:300])
        rows.append(row)
    return rows


def run_case(app, ws, child, case: cases.Case, args, out: Path, stop: threading.Event) -> dict:
    from easyread.engines import engines
    from easyread.engines.usage import Meter
    from easyread.study import files
    from easyread.study.board import agent, results, store
    from easyread.study.board.trace import Trace

    row = {"case": case.id, "subject": case.subject, "topic": case.topic}
    if stop.is_set():
        return {**row, "status": "not_run", "reasons": ["stopped"]}
    folder, pid = out / case.id, cases.pid(case)
    folder.mkdir(parents=True, exist_ok=True)
    seen, trace, meter, cancel, late = {}, Trace(), Meter("claude"), threading.Event(), threading.Event()
    _case.seen = seen

    def expire():
        late.set()
        cancel.set()

    def follow():  # Ctrl+C reaches every running lesson
        while not cancel.wait(0.5):
            if stop.is_set():
                cancel.set()

    timer = threading.Timer(args.timeout, expire)
    timer.daemon = True
    timer.start()
    threading.Thread(target=follow, daemon=True).start()
    ecfg = {"engine": "claude", "claude": {"command": args.command, "model": args.model, "reasoning_effort": args.effort}}
    by = {"model": args.model if args.real else "fixture", "engine": "claude", "effort": args.effort}
    started, status, reasons, detail, board = time.monotonic(), "", [], "", None
    say(f"{case.id}: started")
    try:
        board = agent.make(app, ws, pid, ecfg, by, cancel, meter, request=case.request, trace=trace,
                           tell=lambda stage, done, total: say(f"{case.id}: {stage} {done}/{total} at {trace.seconds():.0f}s"))
    except Exception as error:  # noqa: BLE001 - every ending is part of the report
        detail = str(error)[:400]
        ended = seen.get("result") or {}
        if late.is_set():
            status, reasons = "timeout", [f"over {args.timeout} s"]
        elif stop.is_set():
            status, reasons = "cancelled", ["stopped"]
        elif seen.get("refused"):
            status, reasons = "error", [seen["refused"]]
        elif isinstance(error, engines.EngineError) and ended and not ended.get("is_error") and child.poll() is None:
            status, reasons = "failed", ["unfinished"]  # The model stopped by itself
        else:
            status, reasons = "error", [type(error).__name__]
    finally:
        timer.cancel()
        cancel.set()
    seconds = round(time.monotonic() - started, 1)
    row.update(status=status, reasons=reasons, seconds=seconds, usage=report.usage(meter.snapshot()),
               work=report.work(trace.rows()), engine={k: v for k, v in seen.items() if k != "refused"})
    if detail:
        row["detail"] = detail
    (folder / "trace.json").write_text(json.dumps(trace.rows(), ensure_ascii=False, indent=1), encoding="utf-8")
    if board is None:
        return row
    saved = results.playback(store.load(ws, pid))
    (folder / "lesson.board").write_text(saved["source"], encoding="utf-8")
    items = [x for x in (saved.get("results") or {}).values() if x["kind"] == "artifact"]
    for n, item in enumerate(items):
        (folder / f"experiment-{n}.json").write_text(json.dumps(item, ensure_ascii=False, indent=1), encoding="utf-8")
    answer = (files.problem(ws, pid) or {}).get("answer") or {}
    try:
        replays = replay(app, ws, case, items[0], folder) if items and case.surface == "experiment" else []
    except Exception as error:  # noqa: BLE001 - the desktop failed, not the lesson
        return {**row, "status": "error", "reasons": ["replay_unavailable"], "detail": str(error)[:400]}
    return {**row, **report.judge(case, answer if answer.get("from") == "ai" else None, len(items), replays)}


# ---------- the whole run ----------
_print = threading.Lock()


def say(text: str) -> None:
    with _print:
        print(text, flush=True)


def write(out: Path, args, results: list[dict]) -> dict:
    order = [c.id for c in cases.CASES]
    results = sorted(results, key=lambda r: order.index(r["case"]))
    source = "model" if args.real else "fixture"
    data = {"schema": 1, "source": source, "at": datetime.now().astimezone().isoformat(timespec="seconds"),
            "requested_model": args.model if args.real else "", "effort": args.effort if args.real else "",
            "models": sorted({m for r in results if (m := (r.get("engine") or {}).get("model"))}),
            "timeout": args.timeout, "concurrency": args.concurrency, "summary": report.summary(results, source), "results": results}
    for name, text in (("report.json", json.dumps(data, ensure_ascii=False, indent=1)), ("report.md", report.markdown(data))):
        part = out / (name + ".part")
        part.write_text(text, encoding="utf-8")
        part.replace(out / name)
    return data


def signed_in(command: str) -> None:
    exe = shutil.which(command)
    if not exe:
        raise SystemExit(f"{command} is not installed")
    got = subprocess.run([exe, "auth", "status"], capture_output=True, text=True, encoding="utf-8", timeout=60)
    try:
        state = json.loads(got.stdout)
    except ValueError:
        state = {}
    if not state.get("loggedIn") or state.get("authMethod") != "claude.ai":
        raise SystemExit("Sign in to Claude Code with a subscription first (claude auth login). API keys are not used here.")


def parse(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    kind = parser.add_mutually_exclusive_group(required=True)
    kind.add_argument("--list", action="store_true", help="show the cases and stop")
    kind.add_argument("--fixture", action="store_true", help="scripted stand-in instead of a model; never a model result")
    kind.add_argument("--real", action="store_true", help="use the signed-in Claude Code CLI; spends its quota")
    parser.add_argument("--case", action="append", choices=list(cases.BY_ID), help="repeat for several; default all")
    parser.add_argument("--model", default="sonnet")
    parser.add_argument("--effort", default="", choices=["", "low", "medium", "high", "xhigh", "max"])
    parser.add_argument("--command", default="claude", help="Claude Code command")
    parser.add_argument("--timeout", type=int, default=TIMEOUT, help=f"seconds per case, {MIN_TIMEOUT}-{MAX_TIMEOUT}")
    parser.add_argument("--concurrency", type=int, default=1, help=f"lessons at once, 1-{MAX_CONCURRENCY}")
    parser.add_argument("--node-modules", type=Path, default=ROOT / "node_modules")
    parser.add_argument("--out", type=Path, help="a new folder; default outputs/study-eval/<time>")
    args = parser.parse_args(argv)
    if not MIN_TIMEOUT <= args.timeout <= MAX_TIMEOUT:
        parser.error(f"--timeout must be {MIN_TIMEOUT}-{MAX_TIMEOUT}")
    if not 1 <= args.concurrency <= MAX_CONCURRENCY:
        parser.error(f"--concurrency must be 1-{MAX_CONCURRENCY}")
    return args


def main(argv=None) -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    args = parse(argv)
    if args.list:
        for case in cases.CASES:
            print(f"{case.id:12} {case.subject} · {case.topic} · {case.surface}")
        return 0
    clean_env(os.environ)
    if args.real:
        signed_in(args.command)
    chosen = [cases.BY_ID[i] for i in dict.fromkeys(args.case or cases.BY_ID)]
    out = (args.out or ROOT / "outputs" / "study-eval" / time.strftime("%Y%m%d-%H%M%S")).resolve()
    out.mkdir(parents=True)  # An earlier report is never overwritten.
    stop, done = threading.Event(), []

    with tempfile.TemporaryDirectory(prefix="nuguna-eval-", ignore_cleanup_errors=True) as folder:
        tmp = Path(folder)
        # Before the first easyread import: the app reads these once.
        os.environ.update(EASYREAD_HOME=str(tmp), EASYREAD_LIBRARY=str(tmp / "library"), EASYREAD_LANG="ko",
                          NUGUNA_ROOM_KEY=secrets.token_hex(16), NUGUNA_STUDY_PROGRAMS="1")
        with desktop(tmp, args.node_modules.resolve()) as (app, ws, child):
            def one(case):
                if args.real:
                    return run_case(app, ws, child, case, args, out, stop)
                with patch("easyread.chat.chat.agent", fixture_model(case)):
                    return run_case(app, ws, child, case, args, out, stop)

            workers = args.concurrency if args.real else 1  # The stand-in is patched in one at a time.
            with real_model(), ThreadPoolExecutor(workers) as pool:
                waiting = [pool.submit(one, case) for case in chosen]
                try:
                    for job in waiting:
                        while not job.done():
                            time.sleep(0.2)  # Ctrl+C must get through on Windows
                        done.append(job.result())
                        write(out, args, done)
                        say(f"{done[-1]['case']}: {done[-1]['status']} {' '.join(done[-1]['reasons'])} in {done[-1].get('seconds', 0):g}s")
                except KeyboardInterrupt:
                    stop.set()
                    say("Stopping; the report keeps what is finished")
                    done += [job.result() for job in waiting[len(done):]]
                except BaseException:
                    stop.set()  # A fault here must not leave queued lessons spending quota
                    raise
    data = write(out, args, done)
    say(f"\n{'MODEL' if args.real else 'FIXTURE (not a model result)'}: {json.dumps(data['summary'], ensure_ascii=False)}\n{out / 'report.md'}")
    return report.exit_code(data["summary"])


if __name__ == "__main__":
    sys.exit(main())
