"""모델에게 보여 줄 그림과 글자: 쪽 그림, 문제 하나를 잘라 낸 그림, 쪽 글자와 글자 상자."""
from __future__ import annotations

import json
from contextlib import closing
from pathlib import Path

from ..pdf import pdfwork
from ..pdf.render_limits import render_page

MARGIN = 0.015
SCALE = 3.0


def page_image(ws, n: int) -> Path:
    """쪽 전체 그림(extract/page-012.jpg)."""
    return pdfwork.engine_image(ws.root, n)


def page_text(ws, n: int) -> str:
    """책에서 뽑은 그 쪽의 글자. 없으면 빈 문자열."""
    path = ws.root / "extract" / f"page-{n:03d}.txt"
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return ""


def page_chars(ws, n: int) -> list[list]:
    """글자 상자 [[글자, x0, y0, x1, y1], …] (비율). 없으면 빈 목록."""
    path = ws.root / "extract" / f"page-{n:03d}.chars.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [c for c in data if isinstance(c, list) and len(c) >= 5] if isinstance(data, list) else []


def wrap_box(boxes: list[list[float]], margin: float = MARGIN) -> list[float]:
    """문제 상자들을 모두 감싸는 상자에 사방 여백을 더해 0~1로 자른다."""
    x0 = min(b[0] for b in boxes) - margin
    y0 = min(b[1] for b in boxes) - margin
    x1 = max(b[2] for b in boxes) + margin
    y1 = max(b[3] for b in boxes) + margin
    return [max(0.0, x0), max(0.0, y0), min(1.0, x1), min(1.0, y1)]


def problem_image(ws, problem: dict) -> tuple[Path, list[float]]:
    """문제를 3배로 렌더링해 잘라 study/work/<id>.jpg 로 저장한다. 실제로 자른 비율 상자도 돌려준다."""
    boxes = [b for b in problem.get("boxes") or [] if isinstance(b, list) and len(b) == 4]
    if not boxes:
        raise ValueError("problem has no boxes")
    want = wrap_box(boxes)
    out = ws.root / "study" / "work" / f"{problem['id']}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    with pdfwork.open_pdf(ws.source_pdf) as doc:
        with closing(doc[int(problem["page"]) - 1]) as page, closing(render_page(page, SCALE)) as bitmap:
            with bitmap.to_pil() as raw, raw.convert("RGB") as img:
                W, H = img.size
                px = [int(want[0] * W), int(want[1] * H), max(int(want[0] * W) + 1, round(want[2] * W)), max(int(want[1] * H) + 1, round(want[3] * H))]
                with img.crop(tuple(px)) as part:
                    part.save(out, "JPEG", quality=85)
    return out, [round(px[0] / W, 4), round(px[1] / H, 4), round(px[2] / W, 4), round(px[3] / H, 4)]
