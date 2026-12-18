"""장이 끝난 화면을 기계로 살핀다: 글자가 화면 밖으로 나갔나, 글자끼리 겹쳤나. 담당: W2."""
from __future__ import annotations

MARGIN = 0.2       # 화면 안쪽 여백
OVERLAP = 0.12     # 작은 쪽 넓이에서 겹쳐도 되는 비율
MIN_HEIGHT = 0.16  # 이보다 낮은 글자는 읽기 어렵다
MAX_LINES = 4


def look(scene) -> list[str]:
    """고쳐야 할 것을 한 줄씩（한국어）. 문제가 없으면 []. 예외를 내지 않는다."""
    try:
        return _look(scene)
    except Exception:  # noqa: BLE001  살피기가 실패해도 영상은 만든다
        return []


def _visible(mob) -> list:
    """눈에 보이는 선·면을 가진 구성원."""
    shown = []
    for m in mob.family_members_with_points():
        fill = m.get_fill_opacity() if hasattr(m, "get_fill_opacity") else 1
        stroke = m.get_stroke_opacity() if hasattr(m, "get_stroke_opacity") and m.get_stroke_width() > 0 else 0
        if max(fill, stroke) > 0.05:
            shown.append(m)
    return shown


def _texts(scene) -> list[tuple]:
    """(이름, 상자(x0, y0, x1, y1), 묶음, 글인가)"""
    import manim

    fixed = None
    if isinstance(scene, manim.ThreeDScene):
        fixed = set(scene.camera.fixed_in_frame_mobjects)
    found, seen = [], set()

    def walk(mob, parent):
        is_text = isinstance(mob, (manim.Text, manim.MarkupText))
        if not (is_text or isinstance(mob, manim.SVGMobject)):
            for child in mob.submobjects:
                walk(child, mob)
            return
        if id(mob) in seen:
            return
        seen.add(id(mob))
        if fixed is not None and not any(m in fixed for m in mob.get_family()):
            return
        shown = _visible(mob)
        if not shown:
            return
        points = [p for m in shown for p in m.points]
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        name = "수식"
        if is_text:
            raw = " ".join(str(getattr(mob, "original_text", "") or mob.text).split())
            name = f"‘{raw[:16]}’"
        readable = is_text and any(c.isalnum() for c in name)
        found.append((name, (min(xs), min(ys), max(xs), max(ys)), parent, readable))

    for top in scene.mobjects:
        walk(top, None)
    return found


def _josa(name: str, with_final: str, without: str) -> str:
    """이름 끝 글자에 받침이 있으면 with_final."""
    last = next((c for c in reversed(name) if c.isalnum()), "")
    if "가" <= last <= "힣":
        final = (ord(last) - 0xAC00) % 28 > 0
    else:
        final = last in "013678LMNRlmnr"
    return with_final if final else without


def _look(scene) -> list[str]:
    import manim

    half_w = manim.config.frame_width / 2 - MARGIN
    half_h = manim.config.frame_height / 2 - MARGIN
    texts = _texts(scene)
    lines: list[str] = []
    for name, (x0, y0, x1, y1), _, _ in texts:
        if x0 < -half_w or x1 > half_w or y0 < -half_h or y1 > half_h:
            lines.append(f"{name}{_josa(name, '이', '가')} 화면 밖으로 나갑니다")
    for i, (name, a, parent, _) in enumerate(texts):
        for other, b, parent2, _ in texts[i + 1:]:
            if parent is not None and parent is parent2:
                continue
            w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
            small = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
            if w > 0 and h > 0 and w * h > OVERLAP * small:
                lines.append(f"{name}{_josa(name, '과', '와')} {other}{_josa(other, '이', '가')} 겹칩니다")
    for name, (_, y0, _, y1), _, readable in texts:
        if readable and y1 - y0 < MIN_HEIGHT:
            lines.append(f"{name} 글자가 너무 작습니다")
    return list(dict.fromkeys(lines))[:MAX_LINES]
