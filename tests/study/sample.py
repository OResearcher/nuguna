"""문제집 모드 시험용 예제 문서.

13쪽짜리 PDF를 그려서 문헌 폴더에 넣는다. 12쪽에는 직접 지은 문제 3개와 정답 줄이 있고, 13쪽에는 문제 1개가 있다(아직 찾지 않은 쪽).
with_study=True면 tests/study/fixtures의 자료를 study/ 폴더에 깐다(12쪽을 찾았고, 1번 문제의 해설 보드가 있는 상태).

    python -m tests.study.sample <문헌 폴더>     # 폴더에 예제 문서를 만들고 id를 찍는다
"""
from __future__ import annotations

import atexit
import functools
import json
import shutil
import sys
import tempfile
from pathlib import Path

PID = "demo0study01"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
PAGES = 13
W, H = 1240, 1754  # A4, 150 dpi

PAGE_12 = [  # (x, y, 글) 비율 좌표. 문제 상자는 fixtures/page-012.json의 boxes와 맞춘다
    (0.08, 0.105, "1. 저항 50 Ω과 코일 200 mH를 직렬로"),
    (0.08, 0.13, "    연결한 회로의 시정수[s]는? (예제 1회)"),
    (0.09, 0.17, "① 4×10^3          ② 4×10^-3"),
    (0.09, 0.2, "③ 0.25×10^3       ④ 0.25×10^-3"),
    (0.08, 0.335, "2. 저항이 10 Ω인 RL 직렬 회로의 시정수가"),
    (0.08, 0.36, "    0.05초일 때 코일의 인덕턴스[mH]는?"),
    (0.09, 0.4, "① 5        ② 50        ③ 200        ④ 500"),
    (0.52, 0.105, "3. 다음 중 저압으로 구분하는 교류"),
    (0.52, 0.13, "    전압의 범위로 옳은 것은?"),
    (0.53, 0.17, "① 600 V 이하       ② 750 V 이하"),
    (0.53, 0.2, "③ 1 kV 이하          ④ 7 kV 이하"),
    (0.08, 0.93, "정답   1 ②     2 ④     3 ③"),
]
PAGE_3 = [  # 서로 다른 분야의 문제 다섯. 아직 찾지 않은 쪽이고, preview_study.py 가 문제로 넣는다（KINDS）
    (0.08, 0.105, "1. 저항 3 Ω, 코일의 리액턴스 8 Ω,"),
    (0.08, 0.13, "    콘덴서의 리액턴스 4 Ω을 직렬로 잇고"),
    (0.08, 0.155, "    교류 100 V를 걸 때 전류[A]는?"),
    (0.09, 0.19, "① 10     ② 20     ③ 25     ④ 33.3"),
    (0.08, 0.335, "2. 진공 중의 점전하에서 2 m 떨어진 곳의"),
    (0.08, 0.36, "    전계의 세기가 90 V/m이다. 같은 전하에서"),
    (0.08, 0.385, "    6 m 떨어진 곳의 전계[V/m]는?"),
    (0.09, 0.42, "① 10     ② 15     ③ 30     ④ 45"),
    (0.08, 0.565, "3. 부품의 1 %가 불량이다. 검사기는 불량품을"),
    (0.08, 0.59, "    99 % 잡아내지만 좋은 부품도 5 %는 불량"),
    (0.08, 0.615, "    이라고 한다. 불량이라고 나온 부품이 정말"),
    (0.08, 0.64, "    불량일 확률은 약 몇 %인가?"),
    (0.09, 0.675, "① 99     ② 95     ③ 50     ④ 17"),
    (0.52, 0.105, "4. 전달함수가 G(s) = 25 / (s² + 6s + 25)인"),
    (0.52, 0.13, "    2차 제어계의 감쇠비는?"),
    (0.53, 0.17, "① 0.3     ② 0.6     ③ 1.2     ④ 3"),
    (0.52, 0.335, "5. 전선의 색으로 구분할 때 중성선(N)의"),
    (0.52, 0.36, "    색으로 옳은 것은?"),
    (0.53, 0.395, "① 갈색    ② 흑색    ③ 회색    ④ 청색"),
    (0.08, 0.93, "정답   1 ②     2 ①     3 ④     4 ②     5 ④"),
]
PAGE_11 = [  # 역 라플라스 변환. 아직 찾지 않은 쪽이고, preview_study.py 가 문제로 넣는다
    (0.08, 0.105, "7. 다음 함수의 역 라플라스 변환은?"),
    (0.14, 0.15, "F(s) = 3 / { (s + 1)(s + 4) }"),
    (0.09, 0.2, "① e^-t + e^-4t        ② e^-t - e^-4t"),
    (0.09, 0.23, "③ e^t - e^4t            ④ 3(e^-t - e^-4t)"),
    (0.08, 0.93, "정답   7 ②"),
]
PAGE_13 = [
    (0.08, 0.105, "4. 저항 4 Ω과 코일 20 mH를 직렬로"),
    (0.08, 0.13, "    연결한 회로의 시정수[ms]는?"),
    (0.09, 0.17, "① 0.2        ② 5        ③ 80        ④ 200"),
    (0.08, 0.93, "정답   4 ②"),
]


def _font(size: int):
    from PIL import ImageFont
    for name in ("malgun.ttf", "AppleSDGothicNeo.ttc", "NotoSansCJK-Regular.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_page(n: int):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    font, small = _font(25), _font(22)
    d.text((W * 0.08, H * 0.04), "예제 문제집 · 회로이론", font=small, fill="#555")
    d.text((W * 0.9, H * 0.96), str(n), font=small, fill="#555", anchor="ra")
    d.line((W * 0.5, H * 0.09, W * 0.5, H * 0.88), fill="#bbb", width=2)
    for x, y, text in {3: PAGE_3, 11: PAGE_11, 12: PAGE_12, 13: PAGE_13}.get(n, []):
        d.text((W * x, H * y), text, font=font, fill="black")
    return img


@functools.lru_cache(maxsize=1)
def _book() -> Path:
    """학습 자료가 없는 예제 책. 13쪽을 그려 WebP 로 줄이는 데 4초가 들어 한 번만 만들고 make 가 복사해 쓴다."""
    from easyread.pdf import pdfwork
    folder = tempfile.mkdtemp(prefix="nuguna-sample-")
    atexit.register(shutil.rmtree, folder, ignore_errors=True)
    root = Path(folder) / PID
    root.mkdir(parents=True)
    pages = [draw_page(n) for n in range(1, PAGES + 1)]
    pages[0].save(root / "source.pdf", "PDF", resolution=150, save_all=True, append_images=pages[1:])
    meta_pages = pdfwork.render_pages(root / "source.pdf", root / "pages", scale=2.0)
    paper = {"schema": 2, "meta": {"title_en": "예제 문제집", "title_zh": "", "authors": "", "pages": meta_pages,
                                    "source": "sample.pdf", "pdf": "source.pdf", "target": "ko"},
             "blocks": [], "translation": {}}
    (root / "paper.json").write_text(json.dumps(paper, ensure_ascii=False, indent=1), encoding="utf-8")
    return root


# 해설을 만드는 AI 가 한 일의 본보기: (도구, 붙는 것, [(앱이 짚은 종류, 글)])
WORK = [
    ("problem", {}, []),
    ("help", {"card": "board"}, []),
    ("calc", {"n": 3}, []),
    ("edit", {"steps": "all", "whole": True}, [("problem", "14: unknown word 'colour'")]),
    ("edit", {"steps": "one"}, [("crowded", '31: the text "R = 3" overlaps "X = 8" (line 29)')]),
    ("look", {"steps": "all", "n": 3}, [("crowded", '31: the text "R = 3" overlaps "X = 8" (line 29)')]),
    ("finish", {"back": True}, [("crowded", '31: the text "R = 3" overlaps "X = 8" (line 29)')]),
    ("edit", {"steps": "one"}, []),
    ("look", {"steps": "one", "n": 1}, []),
    ("finish", {}, []),
]


def board(pid: str, version: int = 1, path: Path = FIXTURES / "rl.board") -> dict:
    """저장된 해설 하나. 원고는 fixtures/rl.board."""
    source = Path(path).read_text(encoding="utf-8")
    steps = [line.lstrip("=").strip().split(" ", 1) for line in source.splitlines() if line.startswith("===")]
    return {"schema": 3, "id": pid, "version": version, "at": "2026-12-17T10:00:00.000+09:00", "by": {"model": "sonnet", "engine": "claude", "effort": ""}, "from": "make",
            "title": source.splitlines()[0].removeprefix("title "), "steps": [{"id": i, "title": t} for i, t in steps], "source": source}


def make(library: Path, with_study: bool = True) -> Path:
    """예제 문서 폴더를 만들고 그 경로를 돌려준다. 이미 있으면 새로 만든다."""
    root = Path(library) / PID
    shutil.rmtree(root, ignore_errors=True)
    shutil.copytree(_book(), root)
    if with_study:
        study = root / "study"
        (study / "pages").mkdir(parents=True, exist_ok=True)
        (study / "boards" / "p012-01").mkdir(parents=True, exist_ok=True)
        shutil.copy(FIXTURES / "page-012.json", study / "pages" / "page-012.json")
        shutil.copy(FIXTURES / "state.json", study / "state.json")
        shutil.copy(FIXTURES / "answers.json", study / "answers.json")
        (study / "boards" / "p012-01" / "board.json").write_text(json.dumps(board("p012-01"), ensure_ascii=False, indent=1), encoding="utf-8")
    return root


if __name__ == "__main__":
    print(make(Path(sys.argv[1])).name)
