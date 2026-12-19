"""장면의 눈: 시운전과 렌더가 도는 동안 글자와 선의 자리를 적어 두고, 겹치는 글자 같은 것을 찾는다.

    look = Watch(); look.see(scene, 초)   # 걸음마다
    look._find()                          # 문제들. 사람이 읽는 글은 film/checks/layout.py 가 만든다
    look.formulas                         # 화면에 만든 식 [(tex, 줄 번호), …]

글자의 열쇠 = "<만든 줄>:<글>"（숫자는 # 로. 값이 변하는 이름표도 하나로 센다）. 식은 바뀌어 가도（Morph）첫 식의 열쇠를 이어받는다.
글자가 도중에 자리를 옮기면 머문 자리마다 따로 세고, 옮겨 가는 동안은 더 봐준다. 여럿이 나눠 본 것은 snaps 를 이으면 된다.
"""
from __future__ import annotations

import re
import sys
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
DRIFT = 0.08       # 한 play 에서 이만큼 움직이면 옮겨 가는 중이다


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


def stamp(mob):
    """베껴 온 물체에 지금 만든 줄을 다시 적는다."""
    line = _line()
    for m in mob.get_family():
        m.made = line
    return mob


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


@dataclass
class Word:
    key: str              # 글자의 열쇠（같은 줄에서 만든 같은 글）
    name: str
    line: int
    box: np.ndarray       # x0, y0, x1, y1
    axis: bool            # 그래프의 눈금 글자: 선이 지나가도 된다
    halo: bool            # 둘레에 바탕색 테두리가 있어 가는 선 위에서도 읽힌다
    tex: bool
    order: int            # 그리는 차례. 뒤에 그린 면이 앞의 글자를 가린다
    unit: str = ""        # 머문 자리마다 다른 이름（_units）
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
    formulas: list[tuple[str, int]] = field(default_factory=list)

    def see(self, scene, dur: float, at: float | None = None) -> None:
        """지금 화면을 at 초부터 dur 초 보이는 것으로 적는다. 실패해도 영상은 만든다."""
        try:
            self.snaps.append(self._snap(scene, dur, at))
        except Exception as e:  # noqa: BLE001
            print(f"watch: {e!r}", file=sys.stderr)

    def _snap(self, scene, dur: float, at: float | None) -> Snap:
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
            if "parts" in mob.__dict__:  # Formula
                made = (text, getattr(mob, "made", 0))
                if made not in self.formulas:
                    self.formulas.append(made)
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
        at = float(scene.renderer.time or 0) if at is None else at
        return Snap(scene.renderer.num_plays, round(at, 2), dur, beat, words, lines,
                    np.concatenate(owner) if owner else np.zeros(0, dtype=int), shapes, covers, not seen[0])

    # ---------- 살피기 ----------

    def _units(self) -> None:
        """글자마다 머문 자리로 나눠 unit 과 going 을 적는다. 옮겨 가는 play 는 다음 자리에 넣는다."""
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

    @staticmethod
    def _unit(runs: dict, key: str, play: int) -> str:
        return next(unit for at, unit in reversed(runs[key]) if at <= play)

    def _find(self) -> list[dict]:
        """문제들 {"what", "keys": 글자 열쇠들, "line": 선을 만든 줄, "at", "dur", "beat", "boxes"}. 오래 보이는 것부터."""
        self._units()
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
            boxes = np.array([w.box for w in s.words])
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
