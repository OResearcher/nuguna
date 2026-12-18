"""Manim 장면 하나를 별도 프로세스에서 렌더한다: python -m easyread.study.visuals.manim_run <장면.py> <out_dir> <key>
얼린 앱에서는 easyread-backend --manim-render 로 같은 main 을 부른다（scripts/backend_entry.py）.
stdout 마지막 줄에 JSON. 모양은 visuals/__init__.py 의 Render. 작업 폴더는 부른 쪽이 만든 임시 폴더다."""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

SCENE = "Lesson"  # 장면 클래스 이름（고정）


def _chapters(beats: list[dict], total: float) -> list[dict]:
    """장마다 {"name", "at", "dur"}. 움직임이 없던 장은 뺀다."""
    ends = [b["at"] for b in beats[1:]] + [total]
    return [{**b, "dur": round(end - b["at"], 2)} for b, end in zip(beats, ends) if end - b["at"] > 0.05]


def render(code_file: Path, out_dir: Path, key: str) -> dict:
    import manim

    work = Path.cwd()
    manim.config.update({"pixel_width": 1280, "pixel_height": 720, "frame_rate": 30,
                         "media_dir": str(work / "media"), "disable_caching": True, "verbosity": "ERROR",
                         "progress_bar": "none", "format": "mp4"})
    from .kit import api, theme

    theme.apply()
    sys.modules["nuguna_manim"] = api
    space: dict = {"__name__": "nuguna_lesson"}
    exec("from manim import *\nfrom nuguna_manim import *\n", space)  # noqa: S102
    exec(compile(code_file.read_text(encoding="utf-8"), "lesson.py", "exec"), space)  # noqa: S102  AI 코드
    cls = space.get(SCENE)
    if not (isinstance(cls, type) and issubclass(cls, manim.Scene)):
        raise RuntimeError(f"class {SCENE}(Film) 가 없습니다")
    scene = cls()
    scene.render()
    movie = Path(scene.renderer.file_writer.movie_file_path)
    if not movie.is_file():
        raise RuntimeError("동영상이 만들어지지 않았습니다（self.play 나 self.wait 가 필요합니다）")
    total = round(float(scene.renderer.time or 0), 2)
    out_dir.mkdir(parents=True, exist_ok=True)
    name = f"{key}.mp4"
    shutil.move(str(movie), out_dir / name)
    sections = _chapters(scene.beats, total)
    result = {"file": name, "dur": total, "sections": sections, "cues": scene.cues, "warns": scene.warns}
    try:  # 살펴볼 그림과 대표 그림은 없어도 영상은 성공이다
        from .sheet import make

        sheet, poster = f"{key}-sheet.png", f"{key}-poster.jpg"
        make(out_dir / name, sections or [{"at": 0, "dur": total}], out_dir / sheet, out_dir / poster)
        result.update(sheet=sheet, poster=poster)
    except Exception as err:  # noqa: BLE001
        print(f"sheet: {err}", file=sys.stderr)
    return result


def main(argv: list[str]) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    code_file, out_dir, key = argv
    result = render(Path(code_file), Path(out_dir), key)
    print("\n" + json.dumps(result, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
