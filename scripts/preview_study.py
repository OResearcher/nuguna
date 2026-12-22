"""Serve the workbook sample (tests/study/sample.py) in a disposable library.

    python scripts/preview_study.py --port 18830 [--lang ko]
    electron scripts/board_room.cjs http://127.0.0.1:18830     # only needed to make or edit lessons

Then open http://127.0.0.1:18830/study/demo0study01 . Page 12 is already scanned and its first problem
has a lesson; page 11 has an inverse Laplace problem without one. Models already set up on this PC
(Claude Code, Codex) can be used; settings are written to the disposable home only.

--demo-jobs replaces the models with a fake: finding problems and making lessons take --job-seconds
(default 25) and then save a copy of the sample, so the job list and the waiting screen can be seen working.
--board p011-01=<file> puts a board source on that problem.
--copies N gives problems on pages 5-10 the sample lesson too, to try selecting and deleting many.
"""
import argparse
import copy
import json
import logging
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAPLACE = {"id": "p011-01", "page": 11, "no": "7", "boxes": [[0.07, 0.095, 0.62, 0.25]], "text": "다음 함수의 역 라플라스 변환은?\n$F(s)=\\dfrac{3}{(s+1)(s+4)}$",
           "choices": ["$e^{-t}+e^{-4t}$", "$e^{-t}-e^{-4t}$", "$e^{t}-e^{4t}$", "$3(e^{-t}-e^{-4t})$"],
           "answer": {"no": 2, "text": "$e^{-t}-e^{-4t}$", "box": None, "from": "book"}, "kind": "calc", "topic": "역 라플라스 변환", "source": "", "figure": False}


def more(study: Path, copies: int) -> None:
    """11쪽의 역 라플라스 문제, 그리고 copies 개의 해설 있는 문제."""
    from tests.study import sample
    page = {"schema": 1, "page": 11, "at": "2026-12-17T10:00:00.000+09:00", "by": {"model": "sonnet"}, "problems": [LAPLACE]}
    (study / "pages" / "page-011.json").write_text(json.dumps(page, ensure_ascii=False), encoding="utf-8")
    base = json.loads((sample.FIXTURES / "page-012.json").read_text(encoding="utf-8"))
    left = copies
    for n in range(5, 11):
        if left <= 0:
            break
        page = copy.deepcopy(base)
        page["page"] = n
        for i, q in enumerate(page["problems"], 1):
            q["id"], q["page"], q["no"] = f"p{n:03d}-{i:02d}", n, str((n - 5) * 3 + i)
            if left > 0:
                folder = study / "boards" / q["id"]
                folder.mkdir(parents=True)
                (folder / "board.json").write_text(json.dumps(sample.board(q["id"]), ensure_ascii=False), encoding="utf-8")
                left -= 1
        (study / "pages" / f"page-{n:03d}.json").write_text(json.dumps(page, ensure_ascii=False), encoding="utf-8")


def fake_models(seconds: float) -> None:
    from easyread.engines.engines import Cancelled
    from easyread.study import files, generate
    from easyread.study.board import agent, store
    from tests.study import sample

    def wait(cancel, tell=None):
        done = sample.board("p012-01")
        for i, stage in enumerate(("read", "calc", "write", "look", "write", "look")):
            if tell:
                tell(stage, i // 2, len(done["steps"]))
            if cancel.wait(seconds / 6):
                raise Cancelled()
        return done

    def make(app, ws, pid, ecfg, by, cancel, meter=None, tell=None, request=""):
        b = wait(cancel, tell)
        return store.save(ws, pid, b["source"], b["title"], b["steps"], by, "make")

    def scan_page(ws, n, ecfg, by, cancel, meter=None):
        wait(cancel)
        if n % 4 == 0:
            raise RuntimeError("가짜 엔진: 이 쪽은 일부러 실패시켰어요")
        page = json.loads((sample.FIXTURES / "page-012.json").read_text(encoding="utf-8"))
        for i, q in enumerate(page["problems"], 1):
            q["id"], q["page"] = f"p{n:03d}-{i:02d}", n
        files.save_page(ws, n, page["problems"], by)
    agent.make, agent.ready, generate.scan_page = make, lambda room, engine: None, scan_page


def serve_study(home: Path, port: int, lang: str, demo: bool = False, seconds: float = 25, copies: int = 0, given: tuple = ()):
    library = home / "library"
    library.mkdir(parents=True)
    os.environ.update(EASYREAD_HOME=str(home), EASYREAD_LIBRARY=str(library), EASYREAD_SYSTEM_LANG=lang, EASYREAD_LANG=lang)
    sys.path.insert(0, str(ROOT))
    from easyread.server.launch import serve
    from tests.study import sample

    more(sample.make(library, with_study=True) / "study", copies)
    for pid, path in (x.split("=", 1) for x in given):
        folder = library / sample.PID / "study" / "boards" / pid
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "board.json").write_text(json.dumps(sample.board(pid, 1, Path(path)), ensure_ascii=False), encoding="utf-8")
    if demo:
        fake_models(seconds)
    (home / "config.json").write_text(json.dumps({"engine": "none", "auto_translate": False,
        "check_updates": False, "library_dir": str(library)}), encoding="utf-8")
    print(f"study sample: http://127.0.0.1:{port}/study/{sample.PID}", flush=True)
    try:
        serve(port)
    finally:
        logging.shutdown()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--port", type=int, default=18830)
    parser.add_argument("--lang", default="ko", help="UI language: ko, en, zh-CN, zh-Hant")
    parser.add_argument("--demo-jobs", action="store_true", help="a slow fake instead of the models")
    parser.add_argument("--job-seconds", type=float, default=25)
    parser.add_argument("--copies", type=int, default=0, help="this many more problems with a lesson (at most 18)")
    parser.add_argument("--board", action="append", default=[], metavar="PROBLEM=FILE", help="a lesson to start with")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="easyread-study-") as tmp:
        serve_study(Path(tmp), args.port, args.lang, args.demo_jobs, args.job_seconds, args.copies, tuple(args.board))
