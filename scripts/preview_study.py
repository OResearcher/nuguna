"""Serve the study-mode sample (tests/study/sample.py) in a disposable library.

    python scripts/preview_study.py --port 18830 [--lang ko]

Then open http://127.0.0.1:18830/study/demo0study01 . No model is configured, so
asking AI or generating lessons only queues work; the sample already has one lesson.

--structured generates both Korean series RL lessons locally and blocks model calls during generation.

--demo-jobs adds problems on pages 7-11 and a fake engine: finding problems and making
explanations take --job-seconds (default 25) and then save a copy of the sample, so the
job list, the clock and "clear finished" can be seen working.

--film <folder> puts a rendered film (<name>.mp4 and its <name>.json, as manim_run writes them)
in front of the sample concept's scenes, as scene "film". A poster is cut with ffmpeg if missing.
"""
import argparse
import json
import logging
import os
import shutil
import subprocess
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

    def make_lesson(ws, pid, ecfg, by, cancel, meter=None, tell=None):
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


def add_film(library: Path, folder: Path):
    """만든 영상 하나를 예제 공통 개념의 맨 앞 장면（id "film"）으로 끼운다."""
    from tests.study import sample
    study = library / sample.PID / "study"
    info = next(p for p in sorted(folder.glob("*.json")) if p.with_suffix(".mp4").exists())
    render = json.loads(info.read_text(encoding="utf-8"))
    render = {k: render[k] for k in ("file", "dur", "sections", "cues", "poster", "issues") if render.get(k)}
    media = study / "media"
    media.mkdir(exist_ok=True)
    shutil.copy(folder / render["file"], media / render["file"])
    poster = render.get("poster") or info.stem + ".jpg"
    if (folder / poster).exists():
        shutil.copy(folder / poster, media / poster)
    elif shutil.which("ffmpeg"):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", "2", "-i", str(media / render["file"]), "-frames:v", "1", str(media / poster)], check=True)
    if (media / poster).exists():
        render["poster"] = poster
    path = study / "concepts.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    for concept in data["concepts"].values():
        concept["scenes"].insert(0, {"id": "film", "title": "왜 그런지 영상으로", "body": ["자막을 따라가며 보세요."],
                                     "fig": {"kind": "manim", "alt": "두 전류 화살표를 이어 붙여 √3배를 보여 주는 영상",
                                             "render": {"state": "done", "key": "preview", **render}}})
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def structured_sample(root: Path):
    """실제 생성 경로를 거쳐 예제 두 문제를 만든다. 실수로 모델을 호출하면 즉시 실패한다."""
    import threading
    from unittest.mock import patch

    from easyread.library.store import Workspace
    from easyread.study import generate

    with patch.object(generate.engines, "run", side_effect=RuntimeError("Expected a local lesson")):
        for pid in ("p012-01", "p012-02"):
            generate.make_lesson(Workspace(root), pid, {"engine": "none"}, {"model": "local"}, threading.Event())


def serve_study(home: Path, port: int, lang: str, demo: bool = False, seconds: float = 25, film: str = "", structured: bool = False):
    library = home / "library"
    library.mkdir(parents=True)
    os.environ.update(EASYREAD_HOME=str(home), EASYREAD_LIBRARY=str(library), EASYREAD_SYSTEM_LANG=lang, EASYREAD_LANG=lang)
    sys.path.insert(0, str(ROOT))
    from easyread.server.launch import serve
    from tests.study import sample

    root = sample.make(library, with_study=True)
    if structured:
        structured_sample(root)
    if demo:
        demo_jobs(library, seconds)
    if film:
        add_film(library, Path(film))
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
    parser.add_argument("--structured", action="store_true", help="preview the two local Korean RL lessons")
    parser.add_argument("--demo-jobs", action="store_true", help="more problems and a slow fake engine")
    parser.add_argument("--job-seconds", type=float, default=25)
    parser.add_argument("--film", default="", help="folder with a rendered film (.mp4 and .json)")
    args = parser.parse_args()
    if args.structured and (args.lang != "ko" or args.film or args.demo_jobs):
        parser.error("--structured requires ko and cannot be combined with --demo-jobs or --film")
    with tempfile.TemporaryDirectory(prefix="easyread-study-") as tmp:
        serve_study(Path(tmp), args.port, args.lang, args.demo_jobs, args.job_seconds, args.film, args.structured)
