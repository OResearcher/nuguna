"""예행연습의 눈: 장면을 그리지 않고 끝까지 돌리며 글자와 선의 자리를 적어 두고, 겹치는 글자를 빈자리로 옮길 만큼을 구한다.

    look = Watch(); look.see(scene, 초)   # 걸음마다
    nudges, issues = look.settle()        # {글자의 열쇠: [[몇 번째 play 부터, dx, dy], …]}, 옮겨도 남은 문제

글자의 열쇠 = "<만든 줄>:<글>"（숫자는 # 로. 값이 변하는 이름표도 하나로 센다）. 렌더는 같은 열쇠로 글자를 옮겨 그린다（moved）.
식은 바뀌어 가도（Morph）첫 식의 열쇠를 이어받아 같은 만큼 옮겨지므로 도중에 튀지 않는다.
글자가 도중에 자리를 옮기면 머문 자리마다 따로 구하고, 옮겨 가는 play 동안 앞의 값에서 뒤의 값으로 미끄러진다.
"""
from __future__ import annotations

import re
import sys
from contextlib import contextmanager
from dataclasses import dataclass, field

import manim
import numpy as np

LESSON = "lesson.py"  # 실행기가 장면 코드에 붙이는 파일 이름

SAFE = (-7.0, -3.87, 7.0, 3.87)  # 글자가 있어도 되는 자리. 자막은 영상 밖 아래에 나온다
SEEN = 0.35        # 이보다 흐리면 나타나거나 사라지는 중이다
GAP = 0.05         # 글자 둘레에 두는 여유. 닿을 듯한 것도 겹쳐 보인다
OVERLAP = 0.06     # 작은 쪽 넓이에서 겹쳐도 되는 비율（여유를 더한 상자로 잰다）
LASTING = 0.75     # 이보다 짧게 겹치는 것은 지나가는 것이다（초）
CROSSING = 1.2     # 선이 글자를 지나는 것은 조금 더 봐준다（초）
PASSING = 2.2      # 옮겨 가는 글자는 더 봐준다. 앞 식에서 떠나는 식은 처음에 겹치기 마련이다（초）
MIN_HEIGHT = 0.16  # 이보다 낮은 글자는 읽기 어렵다
EMPTY = 1.5        # 빈 화면（초）
REACH = 1.3        # 글자를 옮겨도 되는 거리. 더 멀면 무엇의 이름인지 모르게 된다
DRIFT = 0.08       # 한 play 에서 이만큼 움직이면 옮겨 가는 중이다
MAX_ISSUES = 10


def _line() -> int:
    f = sys._getframe(2)
    while f is not None:
        if f.f_code.co_filename == LESSON:
            return f.f_lineno
        f = f.f_back
    return 0


def trace() -> None:
    """물체마다 만든 줄（made）을 적게 한다. 실행기가 장면 코드를 돌리기 전에 한 번 부른다."""
    init = manim.Mobject.__init__
    if getattr(init, "traced", False):
        return

    def made(self, *args, **kw):
        init(self, *args, **kw)
        self.made = _line()
    made.traced = True
    manim.Mobject.__init__ = made


def word_key(mob, text: str) -> str:
    plain = re.sub(r"[0-9][0-9.,]*", "#", " ".join(text.split()))
    return f"{getattr(mob, 'made', 0)}:{plain[:40]}"


def _text_of(mob) -> str | None:
    """글자면 그 글, 아니면 None. 식은 조각으로 흩어져 있어도 식이다（formula.py 가 tex 를 적어 둔다）."""
    if isinstance(mob, (manim.Text, manim.MarkupText)):
        return " ".join(str(getattr(mob, "original_text", "") or mob.text).split())
    return mob.__dict__.get("tex")


def _key_of(mob, text: str) -> str:
    return mob.__dict__.get("word") or word_key(mob, text)


def _ink(m) -> tuple[float, float]:
    """(면의 짙기, 선의 짙기)"""
    fill = float(m.get_fill_opacity()) if len(m.points) else 0.0
    return fill, float(m.get_stroke_opacity()) if m.get_stroke_width() > 0.5 else 0.0


def words_in(mobs):
    """물체들 안의 글자 물체와 그 글."""
    for mob in mobs:
        text = _text_of(mob)
        if text is not None:
            yield mob, text
        else:
            yield from words_in(mob.submobjects)


def _offset(steps: list, play: int, alpha: float) -> tuple[float, float]:
    """play 번째 움직임이 alpha 만큼 지났을 때 옮길 만큼."""
    before, now, start = (0.0, 0.0), (0.0, 0.0), None
    for at, dx, dy in steps:
        if at <= play:
            before, now, start = now if start is not None else (dx, dy), (dx, dy), at
    if start != play:
        return now
    k = min(1.0, alpha / 0.4)  # 새 자리에서 비킬 만큼을 일찍 비킨다
    k = k * k * (3 - 2 * k)
    return before[0] + (now[0] - before[0]) * k, before[1] + (now[1] - before[1]) * k


@contextmanager
def moved(mobs, nudges: dict, play: int, alpha: float = 1.0):
    """이 안에서만 글자가 옮겨져 있다. 장면의 셈에는 손대지 않으려고 그릴 때마다 옮겼다 되돌린다."""
    kept, done = [], set()  # manim 은 묶음과 그 안의 조각을 한 목록에 같이 주기도 한다
    for mob, text in words_in(mobs) if nudges else ():
        by = _offset(nudges.get(_key_of(mob, text)) or (), play, alpha)
        if any(by):
            for m in mob.family_members_with_points():
                if id(m) not in done:
                    done.add(id(m))
                    kept.append((m, m.points))
                    m.points = m.points + np.array([by[0], by[1], 0.0])
    try:
        yield
    finally:
        for m, points in kept:
            m.points = points


@dataclass
class Word:
    key: str              # 글자의 열쇠（같은 줄에서 만든 같은 글）
    name: str
    line: int
    box: np.ndarray       # x0, y0, x1, y1
    axis: bool            # 그래프의 눈금 글자: 옮기지 않는다
    halo: bool            # 둘레에 바탕색 테두리가 있어 가는 선 위에서도 읽힌다
    tex: bool
    order: int            # 그리는 차례. 뒤에 그린 면이 앞의 글자를 가린다
    held: bool = False    # 네모 같은 면 안에 들어 있다: 옮기지 않는다
    unit: str = ""        # 머문 자리마다 다른 이름（_units）. 옮길 만큼은 이 단위로 구한다
    going: bool = False   # 옮겨 가는 중


@dataclass
class Snap:
    play: int
    at: float
    dur: float
    beat: int
    words: list[Word]
    segs: np.ndarray          # (n, 4) 선의 토막
    owner: np.ndarray         # 토막이 속한 그림의 번호
    shapes: list[tuple]       # (만든 줄, 굵은가)
    covers: list[tuple]       # 글자를 가릴 수 있는 짙은 면: (그리는 차례, 만든 줄, 둘레의 점들)
    bare: bool = False        # 아무것도 안 보인다
    zoom: float = 1.0         # 카메라가 다가간 배율. 자리는 모두 다가간 화면의 자리다


def _boxes_meet(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """상자들 a（n, 4）와 b（m, 4）가 겹친 넓이가 작은 쪽에서 차지하는 비율（n, m）."""
    w = np.minimum(a[:, None, 2], b[None, :, 2]) - np.maximum(a[:, None, 0], b[None, :, 0])
    h = np.minimum(a[:, None, 3], b[None, :, 3]) - np.maximum(a[:, None, 1], b[None, :, 1])
    size = lambda q: np.maximum((q[:, 2] - q[:, 0]) * (q[:, 3] - q[:, 1]), 1e-6)  # noqa: E731
    return np.clip(w, 0, None) * np.clip(h, 0, None) / np.minimum(size(a)[:, None], size(b)[None, :])


def _inside(segs: np.ndarray, boxes: np.ndarray) -> np.ndarray:
    """토막들（n, 4）이 상자들（m, 4）안을 지나는 길이（m, n）."""
    p, d = segs[None, :, :2], (segs[:, 2:] - segs[:, :2])[None]
    lo, hi = boxes[:, None, :2], boxes[:, None, 2:]
    flat = np.abs(d) < 1e-9
    safe = np.where(flat, 1.0, d)
    t0, t1 = (lo - p) / safe, (hi - p) / safe
    near, far = np.minimum(t0, t1), np.maximum(t0, t1)
    within = (p >= lo) & (p <= hi)
    near = np.where(flat, np.where(within, -np.inf, np.inf), near)
    far = np.where(flat, np.where(within, np.inf, -np.inf), far)
    a, b = np.clip(near.max(axis=2), 0, 1), np.clip(far.min(axis=2), 0, 1)
    return np.clip(b - a, 0, None) * np.linalg.norm(d, axis=2)


def _padded(boxes: np.ndarray) -> np.ndarray:
    return boxes + np.array([-GAP, -GAP, GAP, GAP])


def _core(boxes: np.ndarray) -> np.ndarray:
    """글자의 속. 끝에 닿기만 한 선은 지나간 것이 아니다."""
    w, h = boxes[:, 2] - boxes[:, 0], boxes[:, 3] - boxes[:, 1]
    return boxes + np.stack([w * 0.05, h * 0.16, -w * 0.05, -h * 0.16], axis=1)


def _encloses(poly: np.ndarray, x: float, y: float) -> bool:
    """점이 닫힌 선（n, 2）안에 있나."""
    a, b = poly, np.roll(poly, -1, axis=0)
    up = (a[:, 1] > y) != (b[:, 1] > y)
    if not up.any():
        return False
    a, b = a[up], b[up]
    return bool(np.count_nonzero(x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]) % 2)


@dataclass
class Watch:
    snaps: list[Snap] = field(default_factory=list)

    def see(self, scene, dur: float) -> None:
        """지금 화면을 적는다. 실패해도 영상은 만든다."""
        try:
            self.snaps.append(self._snap(scene, dur))
        except Exception as e:  # noqa: BLE001
            print(f"watch: {e!r}", file=sys.stderr)

    def _snap(self, scene, dur: float) -> Snap:
        fixed = set(scene.camera.fixed_in_frame_mobjects) if isinstance(scene, manim.ThreeDScene) else None
        words: list[Word] = []
        shapes, segs, owner, solid = [], [], [], []
        order = [0]
        seen = [False]

        def word(mob, text, axis):
            parts = [m for m in mob.family_members_with_points() if max(_ink(m)) > SEEN]
            if not parts:
                return
            seen[0] = True
            if fixed is not None and not any(m in fixed for m in mob.get_family()):
                return  # 입체 안의 글자는 카메라가 정한 자리다
            pts = np.concatenate([m.points[:, :2] for m in parts])
            tex = not isinstance(mob, (manim.Text, manim.MarkupText))
            halo = not tex and float(parts[0].get_stroke_width(background=True)) > 2
            words.append(Word(_key_of(mob, text), text, getattr(mob, "made", 0), np.r_[pts.min(0), pts.max(0)], axis, halo, tex, order[0]))

        def walk(mob, axis):
            order[0] += 1
            text = _text_of(mob)
            if text is not None:
                word(mob, text, axis)
                return
            axis = axis or mob.__dict__.get("axis_text", False)
            if len(mob.points) and isinstance(mob, manim.VMobject):
                shape(mob)
            if isinstance(mob, manim.DashedLine):
                if mob.submobjects and max(_ink(mob.submobjects[0])) > SEEN:
                    line(mob, mob.submobjects[0].points[0], mob.submobjects[-1].points[-1])
                return
            for child in mob.submobjects:
                walk(child, axis)

        def line(mob, a, b):
            seen[0] = True
            shapes.append((getattr(mob, "made", 0), False))
            segs.append(np.array([[a[0], a[1], b[0], b[1]]]))
            owner.append(np.full(1, len(shapes) - 1))

        def shape(mob):
            fill, stroke = _ink(mob)
            if max(fill, stroke) < 0.1:
                return
            seen[0] = True
            if fixed is not None or max(fill, stroke) < 0.3 or len(mob.points) < 4:
                return
            p = mob.points[: len(mob.points) // 4 * 4, :2].reshape(-1, 4, 2)
            if len(p) > 80:  # 잘게 나눈 곡선은 성기게
                p = p[np.linspace(0, len(p) - 1, 80).astype(int)]
            mid = (p[:, 0] + 3 * p[:, 1] + 3 * p[:, 2] + p[:, 3]) / 8
            shapes.append((getattr(mob, "made", 0), stroke > 0 and mob.get_stroke_width() > 4))
            segs.append(np.concatenate([np.c_[p[:, 0], mid], np.c_[mid, p[:, 3]]]))
            owner.append(np.full(len(p) * 2, len(shapes) - 1))
            if fill > 0.2 or len(p) >= 3 and np.allclose(p[0, 0], p[-1, 3], atol=1e-3):
                solid.append((order[0], fill, p[:, 0], getattr(mob, "made", 0)))

        for top in [*scene.mobjects, *(m for m in scene.foreground_mobjects if m not in scene.mobjects)]:
            walk(top, False)
        for w in words:
            x, y = (w.box[0] + w.box[2]) / 2, (w.box[1] + w.box[3]) / 2
            for at, fill, poly, made in solid:
                low, high = poly.min(0), poly.max(0)
                if not (low[0] <= x <= high[0] and low[1] <= y <= high[1]) or not _encloses(poly, x, y):
                    continue
                # 글자보다 크지 않게 감싼 면（칸, 막대）안의 글자는 그 칸의 이름이다
                if (high[0] - low[0]) * (high[1] - low[1]) < 14 * (w.box[2] - w.box[0]) * max(w.box[3] - w.box[1], 0.3):
                    w.held = True
        beat = max(len(getattr(scene, "beats", ())), 1)
        low = min((w.order for w in words), default=0)
        covers = [(at, made, poly) for at, fill, poly, made in solid if fill > 0.75 and at > low]
        lines = np.concatenate(segs) if segs else np.zeros((0, 4))
        frame = getattr(scene.camera, "frame", None) if fixed is None else None
        zoom = float(manim.config.frame_width / frame.width) if frame is not None else 1.0
        if frame is not None and (abs(zoom - 1) > 1e-3 or np.abs(frame.get_center()).max() > 1e-3):
            mid = np.tile(frame.get_center()[:2], 2)
            lines = (lines - mid) * zoom
            covers = [(at, made, (poly - mid[:2]) * zoom) for at, made, poly in covers]
            for w in words:
                w.box = (w.box - mid) * zoom
        return Snap(scene.renderer.num_plays, round(float(scene.renderer.time or 0), 2), dur, beat, words,
                    lines,
                    np.concatenate(owner) if owner else np.zeros(0, dtype=int), shapes, covers, not seen[0], zoom)

    # ---------- 살피기 ----------

    def _units(self) -> dict[str, list[tuple[int, str]]]:
        """글자마다 머문 자리로 나눈다 → {열쇠: [(시작 play, 단위 이름), …]}. 옮겨 가는 play 는 다음 자리에 넣는다."""
        path: dict[str, dict[int, list]] = {}
        for s in self.snaps:
            for key in dict.fromkeys(w.key for w in s.words):
                mid = np.mean([(w.box[:2] + w.box[2:]) / 2 for w in s.words if w.key == key], axis=0)
                path.setdefault(key, {}).setdefault(s.play, []).append(mid)
        runs: dict[str, list[tuple[int, str]]] = {}
        going: set[tuple[str, int]] = set()
        for key, plays in path.items():
            last, n, runs[key] = None, 0, []
            stays = 0  # 지금 자리에서 머문 play 의 수
            for play, mids in plays.items():
                all_mids = ([last] if last is not None else []) + mids
                drift = np.ptp(np.array(all_mids), axis=0).max() > DRIFT
                if not runs[key] or drift and stays:
                    n, stays = n + 1, 0
                    runs[key].append((play, f"{key}@{n}"))
                if drift:
                    going.add((key, play))
                else:
                    stays += 1
                last = mids[-1]
            if len(runs[key]) > 1 and not stays:  # 움직이다 사라졌다: 앞자리의 값을 그대로 쓴다
                runs[key].pop()
        settled = {unit for s in self.snaps for w in s.words if (w.key, s.play) not in going for unit in [self._unit(runs, w.key, s.play)]}
        for s in self.snaps:
            for w in s.words:
                w.unit = self._unit(runs, w.key, s.play)
                w.going = (w.key, s.play) in going and w.unit in settled
        return runs

    @staticmethod
    def _unit(runs: dict, key: str, play: int) -> str:
        return next(unit for at, unit in reversed(runs[key]) if at <= play)

    def _find(self, nudges: dict) -> list[dict]:
        """문제들 {"what", "keys": 글자 열쇠들, "line": 선을 만든 줄, "at", "dur", "beat", "boxes"}. 오래 보이는 것부터."""
        found: dict[tuple, dict] = {}

        def note(kind, keys, snap, names, boxes, made=0):
            key = (kind, tuple(sorted(keys)), made)
            hit = found.setdefault(key, {"kind": kind, "keys": list(keys), "names": names, "made": made, "at": snap.at,
                                         "dur": 0.0, "beat": snap.beat, "boxes": boxes, "last": None})
            if hit["last"] is not snap:  # 한 식의 조각이 여럿 겹쳐도 같은 순간은 한 번만 센다
                hit["dur"], hit["last"] = hit["dur"] + snap.dur, snap

        for s in self.snaps:
            if s.bare:
                note("empty", (f"{s.beat}",), s, [], [])
            if not s.words:
                continue
            boxes = self._shifted(s, nudges)
            out = (boxes[:, 0] < SAFE[0]) | (boxes[:, 1] < SAFE[1]) | (boxes[:, 2] > SAFE[2]) | (boxes[:, 3] > SAFE[3])
            for i in np.flatnonzero(out):
                note("out", (s.words[i].unit,), s, [s.words[i]], [boxes[i]])
            meet = np.triu(_boxes_meet(_padded(boxes), _padded(boxes)), 1)
            for i, j in zip(*np.nonzero(meet > OVERLAP)):
                a, b = s.words[i], s.words[j]
                if self._same(a, b, boxes[i], boxes[j]):
                    continue
                note("pass" if a.going or b.going else "meet", (a.unit, b.unit), s, [a, b], [boxes[i], boxes[j]])
            for i, w in enumerate(s.words):
                for order, made, poly in s.covers:
                    if order > w.order and not w.going and _encloses(poly, *((boxes[i][:2] + boxes[i][2:]) / 2)):
                        note("cover", (w.unit,), s, [w], [boxes[i]], made)
                        break
            for i, w in enumerate(s.words):
                if not w.tex and not w.axis and w.box[3] - w.box[1] < MIN_HEIGHT and any(c.isalnum() for c in w.name):
                    note("small", (w.unit,), s, [w], [boxes[i]])
            for i, n in self._crossed(s, boxes):
                note("line", (s.words[i].unit,), s, [s.words[i]], [boxes[i]], s.shapes[n][0])
        need = {"line": CROSSING, "empty": EMPTY, "pass": PASSING}
        return sorted((f for f in found.values() if f["dur"] >= need.get(f["kind"], LASTING)), key=lambda f: -f["dur"])

    @staticmethod
    def _same(a: Word, b: Word, box_a, box_b) -> bool:
        """한 식의 조각들, 같은 자리에 겹쳐 둔 같은 글, 한 그래프의 눈금끼리."""
        return a.key == b.key or a.axis and b.axis and a.line == b.line \
            or a.name == b.name and np.abs(box_a - box_b).max() < 0.05

    @staticmethod
    def _shifted(s: Snap, nudges: dict) -> np.ndarray:
        boxes = np.array([w.box for w in s.words])
        for i, w in enumerate(s.words):
            by = nudges.get(w.unit)
            if by:
                boxes[i] += np.array([by[0], by[1], by[0], by[1]]) * s.zoom
        return boxes

    @staticmethod
    def _crossed(s: Snap, boxes: np.ndarray):
        """선이 속을 지나는 (글자 번호, 그림 번호)."""
        if not len(s.segs):
            return []
        pick = [i for i, w in enumerate(s.words) if not w.axis and not w.going]
        if not pick:
            return []
        core = _core(boxes[pick])
        length = _inside(s.segs, core)
        out = []
        for row, i in enumerate(pick):
            total = np.bincount(s.owner, weights=length[row], minlength=len(s.shapes))
            need = 0.3 * min(core[row, 2] - core[row, 0], core[row, 3] - core[row, 1])
            for n in np.flatnonzero(total > max(need, 0.03)):
                if s.words[i].halo and not s.shapes[n][1]:
                    continue
                out.append((i, int(n)))
        return out

    # ---------- 옮기기 ----------

    def _cost(self, unit: str, nudges: dict, tries: np.ndarray) -> np.ndarray:
        """unit 의 글자를 tries（n, 2）만큼씩 옮겨 볼 때 문제가 보이는 시간（n）."""
        snaps = [s for s in self.snaps if any(w.unit == unit for w in s.words)]
        if len(snaps) > 70:
            keep = np.unique(np.linspace(0, len(snaps) - 1, 70).astype(int))
            scale = sum(s.dur for s in snaps) / max(sum(snaps[i].dur for i in keep), 1e-6)
            snaps = [snaps[i] for i in keep]
        else:
            scale = 1.0
        cost = np.zeros(len(tries))
        for s in snaps:
            boxes = self._shifted(s, {k: v for k, v in nudges.items() if k != unit})
            mine = [i for i, w in enumerate(s.words) if w.unit == unit]
            rest = [i for i, w in enumerate(s.words) if w.unit != unit]
            bad = np.zeros(len(tries), dtype=bool)
            for i in mine:
                at = boxes[i] + np.c_[tries, tries] * s.zoom
                bad |= (at[:, 0] < SAFE[0]) | (at[:, 1] < SAFE[1]) | (at[:, 2] > SAFE[2]) | (at[:, 3] > SAFE[3])
                if rest:
                    others = boxes[rest] + [-0.07, -0.05, 0.07, 0.05]  # 닿을 듯한 자리도 피한다
                    same = np.array([self._same(s.words[i], s.words[j], boxes[i], boxes[j]) for j in rest])
                    bad |= ((_boxes_meet(_padded(at), others) > 0.005) & ~same).any(axis=1)
                    # 가까운 글자와 위아래가 뒤바뀌면 무엇의 이름인지 헷갈린다
                    gap = (others[:, 1] + others[:, 3] - boxes[i][1] - boxes[i][3]) / 2
                    close = ~same & (np.abs(gap) > 0.12) & (np.abs(gap) < 1.2) \
                        & (np.minimum(others[:, 2], boxes[i][2]) > np.maximum(others[:, 0], boxes[i][0]))
                    flip = (np.sign(gap[close][None] - tries[:, 1:2] * s.zoom) != np.sign(gap[close])[None]).any(axis=1)
                    cost += flip * 0.4 * s.dur * scale
                for order, _, poly in s.covers:
                    if order > s.words[i].order:
                        bad |= np.array([_encloses(poly, *mid) for mid in (at[:, :2] + at[:, 2:]) / 2])
                if len(s.segs):
                    core = at + [-0.04, -0.04, 0.04, 0.04]  # 옮길 자리는 선에 닿지도 않게
                    near = (np.minimum(s.segs[:, 0], s.segs[:, 2]) < core[:, 2].max()) \
                        & (np.maximum(s.segs[:, 0], s.segs[:, 2]) > core[:, 0].min()) \
                        & (np.minimum(s.segs[:, 1], s.segs[:, 3]) < core[:, 3].max()) \
                        & (np.maximum(s.segs[:, 1], s.segs[:, 3]) > core[:, 1].min())
                    if near.any():
                        hit = _inside(s.segs[near], core)
                        thick = np.array([b for _, b in s.shapes])[s.owner[near]]
                        if s.words[i].halo:  # 가는 선 위는 읽히지만 빈자리가 있으면 거기가 낫다
                            cost += (hit[:, ~thick].sum(axis=1) > 0.03) * 0.15 * s.dur * scale
                            hit = hit[:, thick]
                        bad |= hit.sum(axis=1) > 0.03
            cost += bad * s.dur * scale * (0.5 if s.words[mine[0]].going else 1)
        return cost

    def settle(self) -> tuple[dict, list[dict]]:
        """겹친 글자를 가까운 빈자리로 옮긴다 → (옮긴 만큼, 남은 문제)."""
        turns = np.array([0, 8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15]) * np.pi / 8
        tries = np.array([[r * np.cos(a), r * np.sin(a)] for r in np.arange(0.1, REACH + 0.01, 0.1) for a in turns]).round(3)
        runs = self._units()
        before = {unit: units[n - 1][1] for units in runs.values() for n, (_, unit) in enumerate(units) if n}
        first: dict[str, float] = {}
        stuck: dict[str, bool] = {}
        for s in self.snaps:
            for w in s.words:
                first.setdefault(w.unit, s.at)
                stuck[w.unit] = stuck.get(w.unit, False) or w.axis or w.held and not w.going
        nudges: dict[str, list[float]] = {}
        given_up: set[tuple] = set()
        for _ in range(30):
            todo = next((f for f in self._find(nudges) if f["kind"] in ("out", "meet", "pass", "line", "cover")
                         and (f["kind"], *f["keys"], f["made"]) not in given_up), None)
            if not todo:
                break
            best = None
            # 나중에 나온 글자부터 옮겨 본다
            for unit in sorted((k for k in todo["keys"] if not stuck.get(k)), key=lambda k: -first.get(k, 0)):
                now = self._cost(unit, nudges, np.array([nudges.get(unit, [0.0, 0.0])]))[0]
                cost = self._cost(unit, nudges, tries)
                # 조금 더 낫다고 멀리 보내지 않고, 앞자리에서 옮긴 쪽으로 이어 간다
                far = np.hypot(*tries.T) + 0.5 * np.hypot(*(tries - nudges.get(before.get(unit), [0.0, 0.0])).T)
                i = int(np.argmin(cost + far * 0.4))
                if cost[i] < min(now * 0.4, now - 0.5) and (best is None or cost[i] < best[0] - 0.25):
                    best = (cost[i], unit, tries[i])
            if best is None:
                given_up.add((todo["kind"], *todo["keys"], todo["made"]))
                continue
            nudges[best[1]] = [float(v) + 0.0 for v in best[2]]
        issues = [self._say(f) for f in self._find(nudges)[:MAX_ISSUES]]
        steps = {key: [[at, *nudges.get(unit, (0.0, 0.0))] for at, unit in units] for key, units in runs.items()
                 if any(unit in nudges for _, unit in units)}
        return steps, issues

    @staticmethod
    def _say(f: dict) -> dict:
        def name(w: Word) -> str:
            return f"{'식' if w.tex else '글자'} ‘{w.name[:24]}’({w.line}행)"

        def where(box) -> str:
            return f"가로 {box[0]:.1f}~{box[2]:.1f}, 세로 {box[1]:.1f}~{box[3]:.1f}"
        names = [name(w) for w in f["names"]]
        what = {
            "out": lambda: f"{names[0]}: 화면 밖으로 나갑니다 [{where(f['boxes'][0])}]",
            "meet": lambda: f"{names[0]} [{where(f['boxes'][0])}] 와 {names[1]} [{where(f['boxes'][1])}] 가 겹칩니다",
            "line": lambda: f"{names[0]} [{where(f['boxes'][0])}] 위로 {f['made']}행의 선이 지나갑니다",
            "cover": lambda: f"{names[0]}: {f['made']}행의 면에 가려집니다",
            "small": lambda: f"{names[0]}: 너무 작아 읽기 어렵습니다",
            "empty": lambda: "화면이 비어 있습니다",
        }["meet" if f["kind"] == "pass" else f["kind"]]()
        return {"beat": f["beat"], "at": round(f["at"], 1), "dur": round(f["dur"], 1), "what": what}
