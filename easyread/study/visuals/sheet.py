"""살펴볼 그림（장마다 가운데와 끝 화면을 모은 한 장）과 대표 그림（poster）."""
from __future__ import annotations

import sys
from pathlib import Path

CELL = (640, 360)
BAND = 28  # 칸마다 화면 위에 두는 글 띠
MANY = 16  # 칸이 이보다 많으면 장마다 끝 화면만
FONTS = {
    "win32": ("malgun.ttf",),
    "darwin": ("/System/Library/Fonts/AppleSDGothicNeo.ttc",),
}.get(sys.platform, ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "NotoSansCJK-Regular.ttc"))


def _font():
    from PIL import ImageFont

    for name in FONTS:
        try:
            return ImageFont.truetype(name, 20), True
        except OSError:
            continue
    return ImageFont.load_default(), False


def make(shots: list[tuple], path: Path) -> None:
    """shots = [(장 번호, 장 이름, PIL 그림)]. 가로 2칸 PNG."""
    from PIL import Image, ImageDraw

    if not shots:
        raise ValueError("화면이 없습니다")
    if len(shots) > MANY:
        shots = list({n: (n, name, image) for n, name, image in shots}.values())
    font, korean = _font()
    rows = (len(shots) + 1) // 2
    sheet = Image.new("RGB", (CELL[0] * 2, (CELL[1] + BAND) * rows), "black")
    draw = ImageDraw.Draw(sheet)
    for i, (n, name, image) in enumerate(shots):
        x, y = CELL[0] * (i % 2), (CELL[1] + BAND) * (i // 2)
        sheet.paste(image.convert("RGB").resize(CELL, Image.LANCZOS), (x, y + BAND))
        last = i + 1 == len(shots) or shots[i + 1][0] != n
        draw.text((x + 10, y + 2), f"{n} {name} · {'끝' if last else '가운데'}" if korean else str(n), font=font, fill="white")
        draw.rectangle((x, y, x + CELL[0] - 1, y + BAND + CELL[1] - 1), outline=(90, 90, 90))
    sheet.save(path, "PNG")


def poster(movie: Path, sections: list[dict], path: Path) -> None:
    """끝에서 두 번째 장의 끝 화면을 가로 1280 JPEG 로."""
    import av
    from PIL import Image

    cover = sections[-2] if len(sections) > 1 else sections[-1]
    at = max(cover["at"], cover["at"] + cover["dur"] - 0.1)
    image = None
    with av.open(str(movie)) as src:
        video = src.streams.video[0]
        src.seek(int(at / video.time_base), stream=video)  # 앞의 열쇠 프레임부터
        for frame in src.decode(video):
            image = frame
            if frame.time is not None and frame.time >= at - 1e-3:
                break
    if image is None:
        raise RuntimeError("영상에 프레임이 없습니다")
    image = image.to_image().convert("RGB")
    if image.width != 1280:
        image = image.resize((1280, round(image.height * 1280 / image.width)), Image.LANCZOS)
    image.save(path, "JPEG", quality=85)
