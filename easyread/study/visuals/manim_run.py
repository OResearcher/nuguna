"""Manim 장면 하나를 별도 프로세스에서 다룬다. 얼린 앱에서는 easyread-backend --manim-render 로 같은 main 을 부른다(scripts/backend_entry.py).

  manim_run --dry <장면.py> <out_dir> <key>     시운전: 그리지 않고 움직임마다 끝 상태로 건너뛰며 끝까지 돈다. 몇 초.
      → {"dur", "sections", "beats", "issues", "sheet"}
  manim_run <장면.py> <out_dir> <key>           동영상. 장마다 한 프로세스가 앞 장을 건너뛰고 자기 장만 그린 뒤 잇는다.
      → {"file", "dur", "sections", "cues", "poster", "issues"}
  manim_run --part <처음 장> <끝 장> …          위가 부르는 것. 그리며 본 것과 잰 값은 out_dir/seen.pickle 에 둔다

작업 폴더(부른 쪽이 만든 임시 폴더)에 있으면 읽는 것: script.json(film/model.py 의 Script), dry.json(시운전의 결과. 장의 수와 길이).
issues 는 film/model.py 의 Issue.to_json() 목록(checks.run("seen", …)), sheet 는 장의 끝 화면을 모은 out_dir 안의 PNG 이름,
beats 는 움직임이 없는 장까지 모든 장의 길이.
stdout 마지막 줄에 JSON. 장면 코드가 틀리면 종료 코드가 0 이 아니고 stderr 끝에 lesson.py 의 줄 번호가 있는 오류가 남는다."""
from __future__ import annotations

import json
import os
import pickle
import random
import shutil
import subprocess
import sys
import time
from pathlib import Path

SCENE = "Lesson"  # 장면 클래스 이름（고정）
FPS = 30
CHECK_FPS = 4  # 그리는 동안 화면을 적는 빈도
WORKERS = 8
SIZE = (1280, 720)


def _lengths(beats: list[dict], total: float) -> list[float]:
    return [round(end - b["at"], 2) for b, end in zip(beats, [b["at"] for b in beats[1:]] + [total])]


def _chapters(beats: list[dict], total: float) -> list[dict]:
    """장마다 {"name", "at", "dur"}. 움직임이 없던 장은 뺀다."""
    return [{**b, "dur": d} for b, d in zip(beats, _lengths(beats, total)) if d > 0.05]


def _scene(code_file: Path):
    import manim
    import numpy as np

    manim.config.update({"pixel_width": SIZE[0], "pixel_height": SIZE[1], "frame_rate": FPS,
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
    space["__file__"] = str(code_file.resolve())
    exec(compile(code_file.read_text(encoding="utf-8"), watch.LESSON, "exec"), space)  # noqa: S102  AI 코드
    cls = space.get(SCENE)
    if not (isinstance(cls, type) and issubclass(cls, manim.Scene)):
        raise RuntimeError(f"class {SCENE}(Film) 가 없습니다")
    return cls()


def _issues(look, measures: list[dict], cues: list[dict]) -> list[dict]:
    """본 것과 잰 값의 검사. 작업 폴더에 대본이 있으면 대본과도 견준다."""
    from .film import checks
    from .film.model import Script

    try:
        script = Script.from_json(json.loads(Path("script.json").read_text(encoding="utf-8")))
    except (OSError, ValueError):
        script = None
    return [i.to_json() for i in checks.run("seen", checks.Subject(script=script, seen=look, measures=measures, cues=cues))]


# ---------- 시운전 ----------

def dry(code_file: Path, out_dir: Path, key: str) -> dict:
    import numpy as np

    scene = _scene(code_file)
    from .kit import watch

    look, renderer = watch.Watch(), scene.renderer
    draw, play, blank = renderer.update_frame, renderer.play, np.zeros((1, 1, 4), dtype=np.uint8)
    shots: list[tuple] = []  # (장, 이름, 끝 화면)

    def see(scene_, *a, **k):
        before = float(renderer.time or 0)
        play(scene_, *a, **k)
        look.see(scene_, float(renderer.time) - before, at=before)

    def edge():
        if scene.beats:
            renderer.static_image = None
            draw(scene)
            shots.append((len(scene.beats), scene.beats[-1]["name"], renderer.camera.get_image().copy()))

    renderer.play = see
    renderer._original_skipping_status = True
    renderer.update_frame = lambda *a, **k: None
    renderer.get_frame = lambda: blank
    renderer.file_writer.begin_animation = renderer.file_writer.end_animation = lambda *a, **k: None
    renderer.file_writer.finish = lambda *a, **k: None
    scene.on_beat = edge
    scene.render()
    edge()
    total = round(float(renderer.time or 0), 2)
    if total <= 0:
        raise RuntimeError("동영상이 만들어지지 않습니다（self.play 나 self.wait 가 필요합니다）")
    beats = _lengths(scene.beats, total)
    result = {"dur": total, "sections": _chapters(scene.beats, total), "beats": beats, "issues": _issues(look, scene.measures, scene.cues)}
    try:  # 살펴볼 그림은 없어도 된다
        from .sheet import make

        out_dir.mkdir(parents=True, exist_ok=True)
        make([s for s in shots if beats[s[0] - 1] > 0.05], out_dir / f"{key}-sheet.png")
        result["sheet"] = f"{key}-sheet.png"
    except Exception as err:  # noqa: BLE001
        print(f"sheet: {err!r}", file=sys.stderr)
    return result


# ---------- 렌더 ----------

class _Enough(Exception):
    pass


def part(code_file: Path, out_dir: Path, key: str, first: int = 1, last: int = 10 ** 6) -> dict:
    """first~last 장（1부터. 첫 장 앞은 첫 장에 넣는다）만 그린다. 나머지는 끝 상태로 건너뛴다."""
    scene = _scene(code_file)
    from .kit import watch

    look, renderer = watch.Watch(), scene.renderer
    clock = {"start": 0.0, "end": None, "seen": 0.0}  # seen: 여기까지 적었다

    def now() -> float:
        return float(renderer.time or 0)

    def see():
        if now() - clock["seen"] > 1e-6:
            look.see(scene, now() - clock["seen"], at=clock["seen"])
            clock["seen"] = now()

    add = renderer.add_frame

    def add_frame(frame, num_frames=1):
        add(frame, num_frames)
        if not renderer.skip_animations and now() - clock["seen"] >= 1 / CHECK_FPS - 1e-6:
            see()

    def on_beat():
        n = len(scene.beats) + 1  # 이제 여는 장
        if first <= max(n - 1, 1) <= last:
            see()
        if n == first and first > 1:
            clock["start"] = now()
        if n > last:
            clock["end"] = now()
            raise _Enough
        clock["seen"] = now()
        renderer._original_skipping_status = n < first

    renderer.add_frame = add_frame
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
    if clock["end"] is None:
        see()
    movie = Path(renderer.file_writer.movie_file_path)
    if not movie.is_file():
        raise RuntimeError("동영상이 만들어지지 않았습니다（self.play 나 self.wait 가 필요합니다）")
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.move(str(movie), out_dir / f"{key}.mp4")
    start = clock["start"]
    end = now() if clock["end"] is None else clock["end"]
    mine = lambda xs: [{**x, "at": round(x["at"] - start, 2)} for x in xs if start - 1e-6 <= x["at"] < end]  # noqa: E731
    for snap in look.snaps:
        snap.at = round(snap.at - start, 2)
    # 잰 값은 장 번호로 고른다: 영상 맨 끝에서 잰 것은 시각으로는 빠진다
    measures = [{**m, "at": round(m["at"] - start, 2)} for m in scene.measures if first <= m["beat"] <= last]
    (out_dir / "seen.pickle").write_bytes(pickle.dumps((look, measures)))
    return {"file": f"{key}.mp4", "dur": round(end - start, 2), "beats": mine(scene.beats), "cues": mine(scene.cues)}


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


def _spawn(home: Path, *args) -> subprocess.Popen:
    """home 을 작업 폴더로 실행기를 하나 더 띄운다. 출력은 home 의 out.log·err.log."""
    home.mkdir()
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    with open(home / "out.log", "wb") as out, open(home / "err.log", "wb") as err:
        return subprocess.Popen([*_command(), *map(str, args)], cwd=home, stdin=subprocess.DEVNULL, stdout=out, stderr=err, **flags)


def _result(proc: subprocess.Popen, home: Path) -> dict:
    if proc.returncode:
        raise RuntimeError((home / "err.log").read_text(encoding="utf-8", errors="replace").strip()[-1500:] or f"exit {proc.returncode}")
    return json.loads((home / "out.log").read_text(encoding="utf-8").strip().splitlines()[-1])


def _beats(code_file: Path) -> list[float]:
    """장마다의 길이. 부른 쪽이 시운전 결과를 주지 않았으면 직접 한 번 돌린다. 모르면 [](혼자 그린다)."""
    try:
        return [float(d) for d in json.loads(Path("dry.json").read_text(encoding="utf-8"))["beats"]]
    except (OSError, ValueError, KeyError, TypeError):
        pass
    home = Path.cwd() / "dry"
    try:
        proc = _spawn(home, "--dry", code_file.resolve(), home, "dry")
        proc.wait()
        return _result(proc, home)["beats"]
    except Exception as err:  # noqa: BLE001  코드 탓이면 혼자 그리다가 같은 오류가 난다
        print(f"dry: {err}", file=sys.stderr)
        return []


def _jobs(durs: list[float]) -> list[tuple[int, int, float]]:
    """(처음 장, 끝 장, 길이). 장 하나가 일 하나. 움직임이 없는 장은 옆의 일에 붙인다."""
    jobs, first = [], 1
    for n, dur in enumerate(durs, 1):
        if dur > 0.05:
            jobs.append((first, n, dur))
            first = n + 1
    if jobs:
        jobs[-1] = (jobs[-1][0], 10 ** 6, jobs[-1][2])
    return jobs


def _together(code_file: Path, jobs: list[tuple], workers: int) -> list[tuple[Path, dict]]:
    """긴 장부터 workers 개씩 함께 그린다 → 장의 차례대로 (폴더, 결과)."""
    work = Path.cwd()
    queue = sorted(jobs, key=lambda j: -j[2])
    running: dict[subprocess.Popen, tuple] = {}
    done: dict[int, tuple[Path, dict]] = {}
    try:
        while queue or running:
            while queue and len(running) < workers:
                first, last, _ = queue.pop(0)
                home = work / f"part{first}"
                running[_spawn(home, "--part", first, last, code_file.resolve(), home, "part")] = (first, home)
            time.sleep(0.1)
            for proc in [p for p in running if p.poll() is not None]:
                first, home = running.pop(proc)
                done[first] = home, _result(proc, home)
    finally:
        for proc in running:
            proc.kill()
            proc.wait()
    return [done[first] for first, _, _ in jobs]


def render(code_file: Path, out_dir: Path, key: str) -> dict:
    parts, work = None, Path.cwd()
    cores = min(WORKERS, max(1, (os.cpu_count() or 2) // 2))
    jobs = _jobs(_beats(code_file)) if cores > 1 else []
    if len(jobs) > 1:
        try:
            parts = _together(code_file, jobs, min(cores, len(jobs)))
            _join([home / r["file"] for home, r in parts], work / "joined.mp4")
        except Exception as err:  # noqa: BLE001  나눠 그리지 못하면 혼자 그린다
            print(f"parts: {err}", file=sys.stderr)
            parts = None
    parts = parts or [(work / "whole", part(code_file, work / "whole", "part"))]
    out_dir.mkdir(parents=True, exist_ok=True)
    movie = out_dir / f"{key}.mp4"
    shutil.move(str(work / "joined.mp4" if len(parts) > 1 else parts[0][0] / parts[0][1]["file"]), movie)
    from .kit import watch

    look, measures, beats, cues, at = watch.Watch(), [], [], [], 0.0
    for home, r in parts:  # 장의 시각을 이어 붙인 영상의 시각으로
        seen, mine = pickle.loads((home / "seen.pickle").read_bytes())
        for snap in seen.snaps:
            snap.at = round(at + snap.at, 2)
        look.snaps += seen.snaps
        look.formulas += [f for f in seen.formulas if f not in look.formulas]
        measures += [{**m, "at": round(at + m["at"], 2)} for m in mine]
        beats += [{**b, "at": round(at + b["at"], 2)} for b in r["beats"]]
        cues += [{**c, "at": round(at + c["at"], 2)} for c in r["cues"]]
        at += r["dur"]
    total = round(at, 2)
    sections = _chapters(beats, total)
    result = {"file": movie.name, "dur": total, "sections": sections, "cues": cues, "issues": _issues(look, measures, cues)}
    try:  # 대표 그림은 없어도 영상은 성공이다
        from .sheet import poster

        poster(movie, sections or [{"at": 0, "dur": total}], out_dir / f"{key}-poster.jpg")
        result["poster"] = f"{key}-poster.jpg"
    except Exception as err:  # noqa: BLE001
        print(f"poster: {err}", file=sys.stderr)
    return result


def main(argv: list[str]) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    if argv[0] == "--dry":
        result = dry(Path(argv[1]), Path(argv[2]), argv[3])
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
