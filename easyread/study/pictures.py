"""모델에게 보여 줄 그림과 글자: 쪽 그림, 문제 하나를 잘라 낸 그림, 쪽 글자와 글자 상자."""
from __future__ import annotations

import json
from contextlib import closing
from pathlib import Path

from PIL import Image

from ..pdf import pdfwork
from ..pdf.render_limits import render_page

MARGIN = 0.015
SCALE = 3.0
GAP = 8  # 이어 붙인 조각 사이의 흰 띠（pt）. web/js/study/clip.js 의 GAP 과 같다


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


def spots(problem: dict) -> list[tuple[int, list[float]]]:
    """문제가 놓인 자리 전부: 자기 쪽의 상자들, 그다음 이어지는 쪽（more）의 상자들."""
    out = [(int(problem["page"]), b) for b in problem.get("boxes") or [] if isinstance(b, list) and len(b) == 4]
    return out + [(int(m["page"]), b) for m in problem.get("more") or [] for b in m["boxes"]]


def cut(ws, places: list[tuple[int, list[float]]], out: Path, scale: float = SCALE, margin: float = MARGIN) -> dict:
    """쪽에서 자리들을 잘라 위에서 아래로 이어 붙인 그림 하나를 out 에 쓴다.
    → {size: [W, H], parts: [{page, box（실제로 자른 쪽 비율）, at（그림 안의 픽셀 자리）}]}."""
    if not places:
        raise ValueError("problem has no boxes")
    parts, made = [], []
    try:
        with pdfwork.open_pdf(ws.source_pdf) as doc:
            for n in dict.fromkeys(p for p, _ in places):
                with closing(doc[n - 1]) as page, closing(render_page(page, scale)) as bitmap:
                    unit = bitmap.width / page.get_width()
                    with bitmap.to_pil() as raw, raw.convert("RGB") as img:
                        W, H = img.size
                        for i, (m, b) in enumerate(places):
                            if m != n:
                                continue
                            want = wrap_box([b], margin)
                            px = [int(want[0] * W), int(want[1] * H), max(int(want[0] * W) + 1, round(want[2] * W)), max(int(want[1] * H) + 1, round(want[3] * H))]
                            made.append((i, n, [round(px[0] / W, 4), round(px[1] / H, 4), round(px[2] / W, 4), round(px[3] / H, 4)], img.crop(tuple(px)), unit))
        made.sort(key=lambda r: r[0])
        gap = round(GAP * made[0][4])
        size = [max(r[3].width for r in made), sum(r[3].height for r in made) + gap * (len(made) - 1)]
        out.parent.mkdir(parents=True, exist_ok=True)
        with Image.new("RGB", tuple(size), "white") as whole:
            y = 0
            for _, n, box, img, _ in made:
                whole.paste(img, (0, y))
                parts.append({"page": n, "box": box, "at": [0, y, img.width, y + img.height]})
                y += img.height + gap
            whole.save(out, "JPEG", quality=85)
    finally:
        for r in made:
            r[3].close()
    return {"size": size, "parts": parts}


def back(layout: dict, box: list[float]) -> list[tuple[int, list[float]]]:
    """cut 이 만든 그림 안의 상자（0~1） → 책의 자리들 [(쪽, 상자)…]."""
    W, H = layout["size"]
    x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
    out = []
    for p in layout["parts"]:
        a0, b0, a1, b1 = p["at"]
        l, t, r, d = max(x0, a0), max(y0, b0), min(x1, a1), min(y1, b1)
        if r - l < 2 or d - t < 2:
            continue
        w, h = p["box"][2] - p["box"][0], p["box"][3] - p["box"][1]
        out.append((p["page"], [round(p["box"][0] + (l - a0) / (a1 - a0) * w, 4), round(p["box"][1] + (t - b0) / (b1 - b0) * h, 4),
                                round(p["box"][0] + (r - a0) / (a1 - a0) * w, 4), round(p["box"][1] + (d - b0) / (b1 - b0) * h, 4)]))
    return out


def text_in(ws, places: list[tuple[int, list[float]]]) -> str:
    """그림을 못 보는 모델에게 줄, 자리 안의 글자. 글자 상자가 없으면 그 쪽의 글자 전부."""
    out = []
    for n, b in places:
        line, last = "", None
        for c in page_chars(ws, n):
            if not (b[0] - .005 <= (c[1] + c[3]) / 2 <= b[2] + .005 and b[1] - .005 <= (c[2] + c[4]) / 2 <= b[3] + .005):
                continue
            if last is not None and abs(c[2] - last) > .008:
                line += "\n"
            line, last = line + str(c[0]), c[2]
        out.append(line)
    return "\n\n".join(x for x in out if x.strip()) or "\n\n".join(page_text(ws, n) for n in dict.fromkeys(p for p, _ in places))


def problem_image(ws, problem: dict) -> tuple[Path, list[float]]:
    """문제를 3배로 렌더링해 잘라 study/work/<id>.jpg 로 저장한다. 상자가 여럿이면 위에서 아래로 이어 붙인다. 첫 조각의 비율 상자도 돌려준다."""
    out = ws.root / "study" / "work" / f"{problem['id']}.jpg"
    return out, cut(ws, spots(problem), out)["parts"][0]["box"]
