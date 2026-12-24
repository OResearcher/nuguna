"""Serve the workbook sample (tests/study/sample.py) in a disposable library.

    python scripts/preview_study.py --port 18830 [--lang ko]
    electron scripts/board_room.cjs http://127.0.0.1:18830     # only needed to make or edit lessons

Then open http://127.0.0.1:18830/study/demo0study01 . Page 12 is already scanned and its first problem
has a lesson; page 11 has an inverse Laplace problem and page 3 five problems of different kinds, all without one. Models already set up on this PC
(Claude Code, Codex) can be used; settings are written to the disposable home only.

--demo-jobs replaces the models with a fake: finding problems and making lessons take --job-seconds
(default 25) and then save a copy of the sample, so the job list and the waiting screen can be seen working.
Finding page 12 again (or reading one problem or a framed area again) gives one of each: same, changed, new, not seen.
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



def _kind(i: int, box: list, text: str, choices: list, no: int, topic: str, kind: str = "calc") -> dict:
    return {"id": f"p003-{i:02d}", "page": 3, "no": str(i), "boxes": [box], "text": text, "choices": choices, "answer": {"no": no, "text": choices[no - 1], "box": None, "from": "book"},
            "kind": kind, "topic": topic, "source": "", "figure": False}


KINDS = [  # 회로, 전자기, 확률, 제어, 암기: 해설이 분야를 가리지 않는지 본다
    _kind(1, [0.07, 0.095, 0.48, 0.215], "저항 $3\\,\\Omega$, 코일의 리액턴스 $8\\,\\Omega$, 콘덴서의 리액턴스 $4\\,\\Omega$을 직렬로 잇고 교류 $100\\,\\mathrm{V}$를 걸 때 전류[A]는?", ["10", "20", "25", "33.3"], 2, "RLC 직렬 회로"),
    _kind(2, [0.07, 0.325, 0.48, 0.445], "진공 중의 점전하에서 $2\\,\\mathrm{m}$ 떨어진 곳의 전계의 세기가 $90\\,\\mathrm{V/m}$이다. 같은 전하에서 $6\\,\\mathrm{m}$ 떨어진 곳의 전계[V/m]는?", ["10", "15", "30", "45"], 1, "점전하의 전계"),
    _kind(3, [0.07, 0.555, 0.49, 0.7], "부품의 1 %가 불량이다. 검사기는 불량품을 99 % 잡아내지만 좋은 부품도 5 %는 불량이라고 한다. 불량이라고 나온 부품이 정말 불량일 확률은 약 몇 %인가?", ["99", "95", "50", "17"], 4, "조건부 확률"),
    _kind(4, [0.51, 0.095, 0.95, 0.195], "전달함수가 $G(s)=\\dfrac{25}{s^2+6s+25}$인 2차 제어계의 감쇠비는?", ["0.3", "0.6", "1.2", "3"], 2, "감쇠비"),
    _kind(5, [0.51, 0.325, 0.95, 0.42], "전선의 색으로 구분할 때 중성선(N)의 색으로 옳은 것은?", ["갈색", "흑색", "회색", "청색"], 4, "전선의 색", "memory"),
]


def more(study: Path, copies: int) -> None:
    """11쪽의 역 라플라스 문제, 3쪽의 다섯 문제, 그리고 copies 개의 해설 있는 문제."""
    from tests.study import sample
    for n, problems in ((3, KINDS), (11, [LAPLACE])):
        page = {"schema": 1, "page": n, "at": "2026-12-17T10:00:00.000+09:00", "by": {"model": "sonnet"}, "problems": problems}
        (study / "pages" / f"page-{n:03d}.json").write_text(json.dumps(page, ensure_ascii=False), encoding="utf-8")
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
    from easyread.study import generate, reread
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

    def make(app, ws, pid, ecfg, by, cancel, meter=None, tell=None, request="", trace=None):
        ids = [s["id"] for s in sample.board("p012-01")["steps"]]
        for n, (do, more, found) in enumerate(sample.WORK):  # 기록 창도 진짜처럼 채운다
            row = trace.open(do)
            trace.note(row, **{**more, "steps": ids if more.get("steps") == "all" else ids[:1] if more.get("steps") else []})
            for kind, text in found:
                trace.found(row, kind, [text])
            tell({"problem": "read", "edit": "write", "look": "look"}.get(do, "calc"), min(n // 2, len(ids)), len(ids))
            if cancel.wait(seconds / len(sample.WORK)):
                raise Cancelled()
            trace.close(row)
            trace.said("두 글자가 겹쳐서 아래로 옮길게요." if do == "look" and found else "")
        if "실패" in request:
            raise ValueError("Claude Code의 출력이 없습니다")
        b = sample.board("p012-01")
        return store.save(ws, pid, b["source"], b["title"], b["steps"], by, "make", seconds=round(trace.seconds()), log=trace.rows(), request=request, usage={"calls": 1, "input": 387740, "cached": 328377, "output": 12811})

    def scan_page(ws, n, ecfg, by, cancel, meter=None):
        wait(cancel)
        from easyread.study import files
        if n % 4 == 0 and n != 12:
            raise RuntimeError("가짜 엔진: 이 쪽은 일부러 실패시켰어요")
        page = json.loads((sample.FIXTURES / "page-012.json").read_text(encoding="utf-8"))
        for i, q in enumerate(page["problems"], 1):
            q["id"], q["page"] = f"p{n:03d}-{i:02d}", n
        if files.scanned(ws, n):
            _, second, third = page["problems"]
            second["choices"] = ["$5$", "$50$", "$200$", "$5000$"]
            added = {**third, "no": "9", "text": "새로 보인 문제: 코일에 저장되는 에너지 $W$를 나타낸 식은?", "choices": ["$\\frac{1}{2}LI^2$", "$LI$", "$LI^2$", "$\\frac{1}{2}LI$"], "boxes": [[0.51, 0.5, 0.95, 0.6]]}
            page["problems"] = [page["problems"][0], second, added]
        reread.found(ws, n, page["problems"], by)

    def read_problem(ws, key, ask, ecfg, by, cancel, meter=None):
        wait(cancel)
        q = json.loads((sample.FIXTURES / "page-012.json").read_text(encoding="utf-8"))["problems"][0]
        q.update(page=ask["page"], boxes=ask["boxes"], more=ask["more"], choices=["$4 \\times 10^{3}$", "$4 \\times 10^{-3}$", "$0.25$", "$2.5$"])
        reread.hold(ws, key, ask["kind"], [q], by, ask["hint"])
    agent.make, agent.ready, generate.scan_page, generate.read_problem = make, lambda room, ecfg: None, scan_page, read_problem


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
