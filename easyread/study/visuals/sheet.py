"""살펴볼 그림: 영상의 장마다 프레임을 뽑아 한 장으로 모으고, 대표 그림（poster）을 만든다."""
from __future__ import annotations

import sys
from pathlib import Path

CELL = (560, 315)
BAND = 28  # 칸마다 프레임 위에 두는 글 띠
MANY = 8  # 장이 이보다 많으면 끝 프레임만
FONTS = {
    "win32": ("malgun.ttf",),
    "darwin": ("/System/Library/Fonts/AppleSDGothicNeo.ttc",),
}.get(sys.platform, ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "NotoSansCJK-Regular.ttc"))


def _frames(movie: Path, times: list[float]) -> list:
    """times 각각에 처음으로 닿는 프레임（PIL 그림）. 영상 끝을 넘으면 마지막 프레임."""
    import av

    order = sorted(range(len(times)), key=times.__getitem__)
    found: list = [None] * len(times)
    with av.open(str(movie)) as container:
        last, n = None, 0
        for frame in container.decode(video=0):
            last = frame
            image = None
            while n < len(order) and frame.time >= times[order[n]] - 1e-3:
                image = image or frame.to_image()
                found[order[n]] = image
                n += 1
            if n == len(order):
                break
        if n < len(order):
            if last is None:
                raise RuntimeError("영상에 프레임이 없습니다")
            image = last.to_image()
            for i in order[n:]:
                found[i] = image
    return found


def _font():
    from PIL import ImageFont

    for name in FONTS:
        try:
            return ImageFont.truetype(name, 20), True
        except OSError:
            continue
    return ImageFont.load_default(), False


def make(movie: Path, sections: list[dict], sheet_path: Path, poster_path: Path) -> None:
    """sections = [{"name", "at", "dur"}]. sheet 는 가로 2칸 PNG, poster 는 가로 1280 JPEG."""
    from PIL import Image, ImageDraw

    if not sections:
        raise ValueError("장이 없습니다")
    shots = []  # (번호와 장 이름, 중간·끝, 시각)
    for n, s in enumerate(sections, 1):
        end = max(s["at"], s["at"] + s["dur"] - 0.1)
        title = f"{n} {s.get('name', '')}".strip()
        if len(sections) <= MANY:
            shots.append(((n, title), "중간", s["at"] + s["dur"] * 0.55))
        shots.append(((n, title), "끝", end))
    cover = sections[-2] if len(sections) > 1 else sections[-1]
    times = [t for _, _, t in shots] + [max(cover["at"], cover["at"] + cover["dur"] - 0.1)]
    images = _frames(Path(movie), times)

    font, korean = _font()
    rows = (len(shots) + 1) // 2
    sheet = Image.new("RGB", (CELL[0] * 2, (CELL[1] + BAND) * rows), "black")
    draw = ImageDraw.Draw(sheet)
    for i, (((n, title), where, _), image) in enumerate(zip(shots, images)):
        x, y = CELL[0] * (i % 2), (CELL[1] + BAND) * (i // 2)
        sheet.paste(image.resize(CELL, Image.LANCZOS), (x, y + BAND))
        label = f"{title} · {where}" if korean else str(n)
        draw.text((x + 10, y + 2), label, font=font, fill="white")
        draw.rectangle((x, y, x + CELL[0] - 1, y + BAND + CELL[1] - 1), outline=(90, 90, 90))
    sheet.save(sheet_path, "PNG")

    poster = images[-1].convert("RGB")
    if poster.width != 1280:
        poster = poster.resize((1280, round(poster.height * 1280 / poster.width)), Image.LANCZOS)
    poster.save(poster_path, "JPEG", quality=85)
