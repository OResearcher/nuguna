"""Manim 장면 하나를 별도 프로세스에서 렌더한다: python -m easyread.study.visuals.manim_run <장면.py> <out_dir> <key>
얼린 앱에서는 easyread-backend --manim-render 로 같은 main 을 부른다（scripts/backend_entry.py）.
stdout 마지막 줄에 {"file", "sections": [{"name", "file", "dur"}]} JSON. 작업 폴더는 부른 쪽이 만든 임시 폴더다."""
from __future__ import annotations

import json
import shutil
import sys
import types
from pathlib import Path

SCENE = "Lesson"  # 장면 클래스 이름（고정）
FONT = {"win32": "Malgun Gothic", "darwin": "Apple SD Gothic Neo"}.get(sys.platform, "Noto Sans CJK KR")
# 흰 종이 위에서 읽히고, 어두운 화면에 놓여도 튀지 않는 중간 톤
COLORS = {"PAPER": "#FFFFFF", "INK": "#22252B", "MUTED": "#868C96", "NG_BLUE": "#2F6FD0", "NG_RED": "#D0493F",
          "NG_GREEN": "#2E8B57", "NG_ORANGE": "#C9741A", "NG_PURPLE": "#7A55C0"}


def _helpers() -> types.ModuleType:
    """AI 코드가 쓰는 도우미 모듈 nuguna_manim. manim 의 기본색도 흰 종이에 맞춘다."""
    import manim
    import ziamath

    ink = COLORS["INK"]
    # 기본색이 흰색인 것들: 흰 바탕에서 사라지지 않게
    for cls in (manim.VMobject, manim.Rectangle, manim.Square, manim.Dot):
        cls.set_default(color=ink)
    for cls in (manim.Text, manim.MarkupText):
        cls.set_default(color=ink, font=FONT)
    ziamath.config.svg2 = False  # <symbol>/<use> 없이 path 로（manim 의 SVG 읽기가 그대로 받는다）
    count = [0]

    def Formula(latex: str, **kw):
        """LaTeX 설치 없이 수식: ziamath 가 SVG 로 그리고 SVGMobject 가 읽는다."""
        count[0] += 1
        path = Path.cwd() / f"formula-{count[0]}.svg"
        path.write_text(ziamath.Latex(latex, size=48).svg(), encoding="utf-8")
        color = kw.pop("color", ink)
        scale = kw.pop("scale", 1)
        sized = "height" in kw or "width" in kw
        mob = manim.SVGMobject(str(path), **{"height": None, **kw})
        if not sized:  # 글자 크기가 식마다 같게: SVG 48px 글자 ≈ 화면 0.6 단위
            mob.scale(0.0125)
        mob.set_fill(color, opacity=1).set_stroke(width=0)
        return mob.scale(scale)

    def T(text: str, **kw):
        kw.setdefault("font_size", 32)
        return manim.Text(str(text), **kw)

    mod = types.ModuleType("nuguna_manim")
    mod.__dict__.update(COLORS, Formula=Formula, T=T, FONT=FONT)
    mod.__all__ = [*COLORS, "Formula", "T", "FONT"]
    sys.modules["nuguna_manim"] = mod
    return mod


def render(code_file: Path, out_dir: Path, key: str) -> dict:
    import manim

    work = Path.cwd()
    manim.config.update({"pixel_width": 854, "pixel_height": 480, "frame_rate": 30, "save_sections": True,
                         "media_dir": str(work / "media"), "disable_caching": True, "verbosity": "ERROR",
                         "progress_bar": "none", "format": "mp4",
                         "background_color": COLORS["PAPER"]})
    _helpers()
    space: dict = {"__name__": "nuguna_lesson"}
    exec("from manim import *\nfrom nuguna_manim import *\n", space)  # noqa: S102
    exec(compile(code_file.read_text(encoding="utf-8"), "lesson.py", "exec"), space)  # noqa: S102  AI 코드
    cls = space.get(SCENE)
    if not (isinstance(cls, type) and issubclass(cls, manim.Scene)):
        raise RuntimeError(f"class {SCENE}(Scene) 가 없습니다")
    scene = cls()
    scene.render()
    writer = scene.renderer.file_writer
    movie = Path(writer.movie_file_path)
    if not movie.is_file():
        raise RuntimeError("동영상이 만들어지지 않았습니다（self.play 나 self.wait 가 필요합니다）")
    out_dir.mkdir(parents=True, exist_ok=True)
    full = f"{key}-0.mp4"
    shutil.move(str(movie), out_dir / full)
    sections = []
    folder = Path(writer.sections_output_dir)
    for index in folder.glob("*.json"):
        for n, row in enumerate(json.loads(index.read_text(encoding="utf-8")), 1):
            name = f"{key}-{n}.mp4"
            shutil.move(str(folder / row["video"]), out_dir / name)
            label = "" if row.get("name") in ("autocreated", "unnamed") else str(row.get("name") or "")
            sections.append({"name": label, "file": name, "dur": round(float(row.get("duration") or 0), 2)})
    return {"file": full, "sections": sections}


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
