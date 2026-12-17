"""Serve the study-mode sample (tests/study/sample.py) in a disposable library.

    python scripts/preview_study.py --port 18830 [--lang ko]

Then open http://127.0.0.1:18830/study/demo0study01 . No model is configured, so
asking AI or generating lessons only queues work; the sample already has one lesson.

--demo-jobs adds problems on pages 7-11 and a fake engine: finding problems and making
explanations take --job-seconds (default 25) and then save a copy of the sample, so the
job list, the clock and "clear finished" can be seen working.
"""
import argparse
import json
import logging
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def demo_jobs(library: Path, seconds: float):
    """쪽 7~11에 문제를 더 넣고, 모델 대신 seconds 초 기다렸다가 예제를 복사해 저장하는 가짜 일꾼을 단다."""
    import copy
    from easyread.engines.engines import Cancelled
    from easyread.study import files, generate
    from tests.study import sample
    study = library / sample.PID / "study"
    base = json.loads((sample.FIXTURES / "page-012.json").read_text(encoding="utf-8"))
    topics = ["합성 인덕턴스", "추치 제어", "역 라플라스 변환", "3상 전력", "속도 편차 상수", "시정수", "전압의 구분"]
    for n in range(7, 12):
        page = copy.deepcopy(base)
        page["page"] = n
        for i, q in enumerate(page["problems"]):
            q["id"], q["page"], q["no"] = f"p{n:03d}-{i + 1:02d}", n, f"{(n - 7) * 3 + i + 1:02d}"
            q["topic"] = topics[(n + i) % len(topics)]
            q["text"] += " 단, 회로는 정상 상태에 있고 처음 전류는 0이다. 보기 가운데 가장 가까운 값을 고르시오."
        (study / "pages" / f"page-{n:03d}.json").write_text(json.dumps(page, ensure_ascii=False), encoding="utf-8")
    lesson = json.loads((sample.FIXTURES / "lesson.json").read_text(encoding="utf-8"))

    def wait(cancel):
        if cancel is not None and cancel.wait(seconds):
            raise Cancelled()

    def make_lesson(ws, pid, ecfg, by, cancel, meter=None):
        wait(cancel)
        files.save_lesson(ws, {**copy.deepcopy(lesson), "id": pid, "by": by}, None)

    def scan_page(ws, n, ecfg, by, cancel, meter=None):
        wait(cancel)
        if n % 4 == 0:
            raise RuntimeError("가짜 엔진: 이 쪽은 일부러 실패시켰어요")
        page = copy.deepcopy(base)
        for i, q in enumerate(page["problems"]):
            q["id"], q["page"] = f"p{n:03d}-{i + 1:02d}", n
        files.save_page(ws, n, page["problems"], by)
    generate.make_lesson, generate.scan_page = make_lesson, scan_page


def serve_study(home: Path, port: int, lang: str, demo: bool = False, seconds: float = 25):
    library = home / "library"
    library.mkdir(parents=True)
    os.environ.update(EASYREAD_HOME=str(home), EASYREAD_LIBRARY=str(library), EASYREAD_SYSTEM_LANG=lang, EASYREAD_LANG=lang)
    sys.path.insert(0, str(ROOT))
    from easyread.server.launch import serve
    from tests.study import sample

    sample.make(library, with_study=True)
    if demo:
        demo_jobs(library, seconds)
    (home / "config.json").write_text(json.dumps({"engine": "none", "auto_translate": False,
        "check_updates": False, "library_dir": str(library)}), encoding="utf-8")
    print(f"study sample: http://127.0.0.1:{port}/study/{sample.PID}", flush=True)
    try:
        serve(port)
    finally:
        logging.shutdown()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=18830)
    parser.add_argument("--lang", default="ko", help="UI language: ko, en, zh-CN, zh-Hant")
    parser.add_argument("--demo-jobs", action="store_true", help="more problems and a slow fake engine")
    parser.add_argument("--job-seconds", type=float, default=25)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="easyread-study-") as tmp:
        serve_study(Path(tmp), args.port, args.lang, args.demo_jobs, args.job_seconds)
