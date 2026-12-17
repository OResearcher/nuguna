"""Serve the study-mode sample (tests/study/sample.py) in a disposable library.

    python scripts/preview_study.py --port 18830 [--lang ko]

Then open http://127.0.0.1:18830/study/demo0study01 . No model is configured, so
asking AI or generating lessons only queues work; the sample already has one lesson.
"""
import argparse
import json
import logging
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def serve_study(home: Path, port: int, lang: str):
    library = home / "library"
    library.mkdir(parents=True)
    os.environ.update(EASYREAD_HOME=str(home), EASYREAD_LIBRARY=str(library), EASYREAD_SYSTEM_LANG=lang, EASYREAD_LANG=lang)
    sys.path.insert(0, str(ROOT))
    from easyread.server.launch import serve
    from tests.study import sample

    sample.make(library, with_study=True)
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
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="easyread-study-") as tmp:
        serve_study(Path(tmp), args.port, args.lang)
