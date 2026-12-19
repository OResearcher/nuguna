"""Manim 장면 하나를 별도 프로세스에서 다룬다. 얼린 앱에서는 easyread-backend --manim-render 로 같은 main 을 부른다(scripts/backend_entry.py).

  manim_run --dry <장면.py> <out_dir> <key>     시운전: 그리지 않고 움직임마다 끝 상태로 건너뛰며 끝까지 돈다. 몇 초.
      → {"dur", "sections", "issues", "sheet"}
  manim_run <장면.py> <out_dir> <key>           동영상. 장마다 한 프로세스가 앞 장을 건너뛰고 자기 장만 그린 뒤 잇는다.
      → {"file", "dur", "sections", "cues", "poster", "issues"}
  manim_run --part <장 번호> …                  위가 부르는 것

작업 폴더(부른 쪽이 만든 임시 폴더)에 있으면 읽는 것: script.json(film/model.py 의 Script), dry.json(시운전의 결과. 장의 수와 길이).
issues 는 film/model.py 의 Issue.to_json() 목록(checks.run("seen", …)), sheet 는 장의 경계 화면을 모은 out_dir 안의 PNG 이름.
stdout 마지막 줄에 JSON. 장면 코드가 틀리면 종료 코드가 0 이 아니고 stderr 끝에 lesson.py 의 줄 번호가 있는 오류가 남는다."""
from __future__ import annotations

import json
import os
import random
import shutil
import subprocess
import sys
import time
from pathlib import Path

SCENE = "Lesson"  # 장면 클래스 이름（고정）
NOTE = "# nuguna: "
FPS = 30
CHECK_FPS = 4
WORKERS = 4
SIZE = (1280, 720)


def split_note(code: str) -> tuple[str, dict]:
    """(장면 코드, 예행연습에서 안 것)"""
    body, mark, tail = code.rpartition("\n" + NOTE)
    if not mark:
        return code, {}
    try:
        note = json.loads(tail)
    except ValueError:
        return code, {}
    return body.rstrip() + "\n", note if isinstance(note, dict) else {}


def with_note(code: str, note: dict) -> str:
    return f"{split_note(code)[0].rstrip()}\n\n{NOTE}{json.dumps(note, ensure_ascii=False)}\n"


def _chapters(beats: list[dict], total: float) -> list[dict]:
    """장마다 {"name", "at", "dur"}. 움직임이 없던 장은 뺀다."""
    ends = [b["at"] for b in beats[1:]] + [total]
    return [{**b, "dur": round(end - b["at"], 2)} for b, end in zip(beats, ends) if end - b["at"] > 0.05]


def _scene(code_file: Path, fps: int):
    import manim
    import numpy as np

    manim.config.update({"pixel_width": SIZE[0], "pixel_height": SIZE[1], "frame_rate": fps,
                         "media_dir": str(Path.cwd() / "media"), "disable_caching": True, "verbosity": "ERROR",
                         "progress_bar": "none", "format": "mp4"})
    from .kit import api, theme, watch

    theme.apply()
    watch.trace()
    sys.modules["nuguna_manim"] = api
    random.seed(0)  # 나눠 그려도 같은 그림이 나오게
    np.random.seed(0)
    space: dict = {"__name__": "nuguna_lesson"}
    exec("from manim import *\nfrom nuguna_manim import *\n", space)  # noqa: S102
    exec(compile(code_file.read_text(encoding="utf-8"), watch.LESSON, "exec"), space)  # noqa: S102  AI 코드
    cls = space.get(SCENE)
    if not (isinstance(cls, type) and issubclass(cls, manim.Scene)):
        raise RuntimeError(f"class {SCENE}(Film) 가 없습니다")
    return cls()


# ---------- 예행연습 ----------

def check(code_file: Path, out_dir: Path, key: str) -> dict:
    import numpy as np

    scene = _scene(code_file, CHECK_FPS)
    from .kit import watch

    look, renderer = watch.Watch(), scene.renderer
    draw, blank = renderer.update_frame, np.zeros((1, 1, 4), dtype=np.uint8)
    shots: list[tuple] = []  # (장, 몇 번째 play, 그 순간의 물체들). 글자를 옮길 만큼을 안 다음에 그린다
    rests: list[list] = []              # 지금 장에서 쉬던 순간들
    clock = [0.0]

    def step(_frame, num_frames=1):
        dur = num_frames / CHECK_FPS
        look.see(scene, dur)
        renderer.time += dur

    def keep():
        frame = getattr(scene.camera, "frame", None)
        rests.append((renderer.num_plays, [m.copy().clear_updaters() for m in scene.mobjects], frame and frame.copy()))

    def close():
        n = len(scene.beats)
        if n and scene.mobjects:
            keep()
            picks = rests if len(rests) < 3 else [rests[(len(rests) - 1) // 2], rests[-1]]
            shots.extend((n, *pick) for pick in picks[-2:])
        rests.clear()

    frozen = renderer.freeze_current_frame

    def rest(duration):
        if duration >= 0.5 and renderer.time - clock[0] > 2:  # 물체를 베끼는 값이 있어 성기게
            clock[0] = renderer.time
            keep()
        frozen(duration)

    renderer.update_frame = lambda *a, **k: None
    renderer.get_frame = lambda: blank
    renderer.add_frame = step
    renderer.freeze_current_frame = rest
    renderer.file_writer.begin_animation = renderer.file_writer.end_animation = lambda *a, **k: None
    renderer.file_writer.finish = lambda *a, **k: None
    scene.on_beat = close
    scene.render()
    close()
    total = round(float(renderer.time or 0), 2)
    if total <= 0:
        raise RuntimeError("동영상이 만들어지지 않습니다（self.play 나 self.wait 가 필요합니다）")
    nudges, issues = look.settle()
    sections = _chapters(scene.beats, total)
    result = {"dur": total, "sections": sections, "nudges": nudges, "issues": issues}
    try:  # 살펴볼 그림은 없어도 된다
        from .sheet import make

        images, renderer.static_image = [], None
        for n, play, mobs, frame in shots:
            if frame:
                scene.camera.frame.become(frame)
            with watch.moved(mobs, nudges, play):
                draw(scene, mobs)
            images.append((n, renderer.camera.get_image().copy()))
        out_dir.mkdir(parents=True, exist_ok=True)
        names = {i: b["name"] for i, b in enumerate(scene.beats, 1)}
        make([(n, names.get(n, ""), image) for n, image in images], out_dir / f"{key}-sheet.png")
        result["sheet"] = f"{key}-sheet.png"
    except Exception as err:  # noqa: BLE001
        print(f"sheet: {err!r}", file=sys.stderr)
    return result


# ---------- 렌더 ----------

def part(code_file: Path, out_dir: Path, key: str, first: int = 0, last: int = 10 ** 6) -> dict:
    """first~last 장（1부터. 첫 장 앞은 첫 장에 넣는다）만 그린다. 나머지는 셈만 하고 건너뛴다."""
    _, note = split_note(code_file.read_text(encoding="utf-8"))
    scene = _scene(code_file, FPS)
    from .kit import watch

    renderer, nudges = scene.renderer, note.get("nudges") or {}
    if nudges:
        draw = renderer.update_frame

        def update_frame(scene_, mobjects=None, *a, **k):
            alpha = min(1.0, float(scene_.last_t or 0) / scene_.duration) if getattr(scene_, "duration", 0) else 1.0
            with watch.moved(mobjects or [*scene_.mobjects, *scene_.foreground_mobjects], nudges, renderer.num_plays, alpha):
                draw(scene_, mobjects, *a, **k)
        renderer.update_frame = update_frame
    clock = {"start": 0.0, "end": None}

    def on_beat():
        n = len(scene.beats) + 1  # 이제 여는 장
        skip = not (max(first, 1) <= n <= last)
        if n == first and first > 1:
            clock["start"] = float(renderer.time or 0)
        if skip and n > last and clock["end"] is None:
            clock["end"] = float(renderer.time or 0)
            raise _Enough
        renderer._original_skipping_status = skip

    scene.on_beat = on_beat
    renderer._original_skipping_status = first > 1
    construct = scene.construct

    def until_enough():
        try:
            construct()
        except _Enough:  # 맡은 장을 다 그렸다
            pass
    scene.construct = until_enough
    scene.render()
    movie = Path(renderer.file_writer.movie_file_path)
    if not movie.is_file():
        raise RuntimeError("동영상이 만들어지지 않았습니다（self.play 나 self.wait 가 필요합니다）")
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.move(str(movie), out_dir / f"{key}.mp4")
    start = clock["start"]
    end = float(renderer.time or 0) if clock["end"] is None else clock["end"]
    mine = lambda xs: [{**x, "at": round(x["at"] - start, 2)} for x in xs if start - 1e-6 <= x["at"] < end]  # noqa: E731
    return {"file": f"{key}.mp4", "dur": round(end - start, 2), "beats": mine(scene.beats), "cues": mine(scene.cues)}


class _Enough(Exception):
    pass


def _shares(durs: list[float], n: int) -> list[tuple[int, int]]:
    """장들을 이어진 n 묶음으로. 가장 긴 묶음이 가장 짧게 → [(처음, 끝)]."""
    best: dict[tuple[int, int], tuple[float, list]] = {}

    def solve(start: int, k: int):
        if (start, k) not in best:
            if k == 1 or start == len(durs) - 1:
                best[start, k] = sum(durs[start:]), [(start + 1, len(durs))]
            else:
                best[start, k] = min(((max(sum(durs[start:cut]), rest[0]), [(start + 1, cut), *rest[1]])
                                      for cut in range(start + 1, len(durs)) for rest in [solve(cut, k - 1)]), key=lambda x: x[0])
        return best[start, k]
    return solve(0, min(n, len(durs)))[1]


def _join(files: list[Path], out: Path) -> None:
    """같은 설정으로 만든 mp4 들을 다시 압축하지 않고 잇는다."""
    import av

    listing = out.with_suffix(".txt")
    listing.write_text("".join(f"file 'file:{p.as_posix()}'\n" for p in files), encoding="utf-8")
    with av.open(str(listing), options={"safe": "0"}, format="concat") as src, av.open(str(out), "w") as dst:
        video = src.streams.video[0]
        # PyAV 14 부터 이름이 바뀌었다. 파이썬 3.10 에는 예전 것이 깔린다
        stream = dst.add_stream_from_template(video) if hasattr(dst, "add_stream_from_template") else dst.add_stream(template=video)
        for packet in src.demux(video):
            if packet.dts is None:
                continue
            packet.stream = stream
            dst.mux(packet)
    listing.unlink(missing_ok=True)


def _command() -> list[str]:
    if getattr(sys, "frozen", False):
        return [sys.executable, "--manim-render"]
    return [sys.executable, "-m", "easyread.study.visuals.manim_run"]


def _spawn(code_file: Path, work: Path, n: int, first: int, last: int) -> subprocess.Popen:
    home = work / f"part{n}"
    home.mkdir()
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    with open(home / "out.log", "wb") as out, open(home / "err.log", "wb") as err:
        return subprocess.Popen([*_command(), "--part", str(first), str(last), str(code_file.resolve()), str(home), "part"],
                                cwd=home, stdin=subprocess.DEVNULL, stdout=out, stderr=err, **flags)


def render(code_file: Path, out_dir: Path, key: str) -> dict:
    code, note = split_note(code_file.read_text(encoding="utf-8"))
    durs = [float(d) for d in note.get("beats") or []]
    n = min(WORKERS, max(1, (os.cpu_count() or 2) // 2), len(durs))
    parts, work = None, Path.cwd()
    if n > 1:
        try:
            parts = _together(code_file, _shares(durs, n))
            _join([home / r["file"] for home, r in parts], work / "joined.mp4")
        except Exception as err:  # noqa: BLE001  나눠 그리지 못하면 혼자 그린다
            print(f"parts: {err}", file=sys.stderr)
            parts = None
    parts = parts or [(work / "whole", part(code_file, work / "whole", "part"))]
    out_dir.mkdir(parents=True, exist_ok=True)
    movie = out_dir / f"{key}.mp4"
    if len(parts) == 1:
        shutil.move(str(parts[0][0] / parts[0][1]["file"]), movie)
    else:
        shutil.move(str(work / "joined.mp4"), movie)
    beats, cues, at = [], [], 0.0
    for _, r in parts:
        beats += [{**b, "at": round(at + b["at"], 2)} for b in r["beats"]]
        cues += [{**c, "at": round(at + c["at"], 2)} for c in r["cues"]]
        at += r["dur"]
    total = round(at, 2)
    sections = _chapters(beats, total)
    result = {"file": movie.name, "dur": total, "sections": sections, "cues": cues}
    try:  # 대표 그림은 없어도 영상은 성공이다
        from .sheet import poster

        poster(movie, sections or [{"at": 0, "dur": total}], out_dir / f"{key}-poster.jpg")
        result["poster"] = f"{key}-poster.jpg"
    except Exception as err:  # noqa: BLE001
        print(f"poster: {err}", file=sys.stderr)
    return result


def _together(code_file: Path, shares: list[tuple[int, int]]) -> list[tuple[Path, dict]]:
    work = Path.cwd()
    procs = [_spawn(code_file, work, i, a, b) for i, (a, b) in enumerate(shares)]
    try:
        while any(p.poll() is None for p in procs):
            if any(p.poll() for p in procs):
                break
            time.sleep(0.1)
    finally:
        for p in procs:
            if p.poll() is None:
                p.kill()
                p.wait()
    out = []
    for i, p in enumerate(procs):
        home = work / f"part{i}"
        if p.returncode:
            raise RuntimeError((home / "err.log").read_text(encoding="utf-8", errors="replace").strip()[-1500:] or f"exit {p.returncode}")
        out.append((home, json.loads((home / "out.log").read_text(encoding="utf-8").strip().splitlines()[-1])))
    return out


def main(argv: list[str]) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    if argv[0] == "--check":
        result = check(Path(argv[1]), Path(argv[2]), argv[3])
    elif argv[0] == "--part":
        result = part(Path(argv[3]), Path(argv[4]), argv[5], int(argv[1]), int(argv[2]))
    elif argv[0] == "--manual":  # 설치 파일에 공식 설명서가 담겼는지 볼 때（scripts/smoke_backend.py）
        from easyread.study.visuals import manual
        result = {"basics": len(manual.basics()), "page": manual.pages(argv[1:]), "index": len(manual.index())}
    else:
        result = render(Path(argv[0]), Path(argv[1]), argv[2])
    print("\n" + json.dumps(result, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
