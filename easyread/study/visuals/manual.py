"""Manim 공식 설명서를 장면 코드를 쓰는 AI 에게 필요한 만큼 꺼내 준다.

  basics()        사용법 요약（manual/basics.md）. 늘 준다.
  index()         대본이 고를 이름들（manual/index.txt）.
  pages(이름들)    고른 이름의 공식 설명. 이 앱에 들어 있는 Manim 의 글을 그대로 읽으므로 버전이 어긋나지 않는다.
  gallery(이름들)  공식 예제 모음에서 그 이름을 쓰는 것（manual/gallery.txt）.
  about_error(오류, 코드)  오류가 난 줄에 나오는 이름의 설명.

문서와 예제는 Manim Community（https://github.com/ManimCommunity/manim）의 것이다. MIT License,
Copyright (c) 2018 3Blue1Brown LLC / Copyright (c) 2024, the Manim Community Developers.
"""
from __future__ import annotations

import inspect
import re
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent / "manual"
PAGE = 1500     # 이름 하나에 줄 글의 길이
_LATEX = re.compile(r"\b(Math)?Tex\b|include_numbers|get_axis_labels|get_graph_label|DecimalNumber|Integer\(")


def _read(name: str) -> str:
    return (HERE / name).read_text(encoding="utf-8").strip()


@lru_cache(maxsize=1)
def basics() -> str:
    return _read("basics.md")


@lru_cache(maxsize=1)
def names() -> tuple[str, ...]:
    return tuple(re.findall(r"^(\w+):", _read("index.txt"), re.M))


@lru_cache(maxsize=1)
def index() -> str:
    """"[묶음] 이름（쓰임）, …" 한 묶음에 한 줄."""
    out = []
    for line in _read("index.txt").splitlines():
        if line.startswith("["):
            out.append(line + " ")
        elif ":" in line and not line.startswith("#"):
            name, use = line.split(":", 1)
            out[-1] += f"{name}（{use.strip()}）, "
    return "\n".join(x.rstrip(", ") for x in out)


def _manim():
    """설명을 읽어 올 Manim. 설명서는 거들 뿐이라, 없으면 None 이고 사용법 요약만으로 간다."""
    try:
        import manim
    except ImportError:
        return None
    return manim


def _page(name: str) -> str:
    manim = _manim()
    thing = getattr(manim, name, None)
    doc = inspect.getdoc(thing) if thing is not None else ""
    if not doc:
        return ""
    try:
        sign = re.sub(r"(?<=[:>] )'([^']*)'", r"\1", str(inspect.signature(thing)))  # : 'float' → : float
    except (TypeError, ValueError):
        sign = "(…)"
    text, _, rest = doc.partition(".. manim::")
    text = re.split(r"\n(?:See Also|Examples?|References|Tests|Notes?)\n-+|\n\.\. (?:SEEALSO|seealso)::", text)[0]
    text = re.sub(r":\w+:`~?\.?([^`<]*?)(?: ?<[^`]*>)?`", r"\1", text)
    text = re.sub(r"\n{2,}", "\n", text).strip()
    example = ""
    for block in [".. manim::" + b for b in rest.split(".. manim::")] if rest else []:
        lines = [x for x in block.splitlines()[1:] if not re.match(r"\s*:\w+:", x)]
        body = []
        for x in lines:
            if x.strip() and not x.startswith("    "):
                break
            body.append(x[4:])
        code = "\n".join(body).strip()
        if code and not _LATEX.search(code):
            example = code
            break
    room = PAGE - min(len(example), 900)
    text = text if len(text) <= room else text[:room].rsplit("\n", 1)[0] + "\n…"
    out = f"## {name}{sign if len(sign) < 400 else '(…)'}\n{text}"
    return out + (f"\n```python\n{example[:900]}\n```" if example else "")


def pages(wanted, n: int = 6) -> str:
    """고른 이름들의 공식 설명. 모르는 이름은 뺀다."""
    known = [w for w in dict.fromkeys(map(str, wanted or ())) if re.fullmatch(r"\w+", w)]
    return "\n\n".join(p for p in (_page(w) for w in known[:n]) if p)


@lru_cache(maxsize=1)
def _gallery() -> list[tuple[frozenset, str]]:
    parts = re.split(r"^### (.+)$", _read("gallery.txt"), flags=re.M)[1:]
    return [(frozenset(t.strip() for t in tags.split(",")), code.strip()) for tags, code in zip(parts[::2], parts[1::2])]


def gallery(wanted, n: int = 2) -> list[str]:
    """고른 이름과 가장 많이 겹치는 공식 예제（construct 의 몸통）."""
    want = set(wanted or ())
    hits = sorted((g for g in _gallery() if want & g[0]), key=lambda g: -len(want & g[0]))
    return [code for _, code in hits[:n]]


def about_error(error: str, code: str) -> str:
    """오류가 난 줄과 오류 글에 나오는 Manim 이름의 설명."""
    manim = _manim()
    if not manim:
        return ""
    at = [int(x) for x in re.findall(r'lesson\.py", line (\d+)', error)]
    lines = code.splitlines()
    text = " ".join([lines[n - 1] for n in at[-2:] if 0 < n <= len(lines)] + [error[-400:]])
    found = [w for w in dict.fromkeys(re.findall(r"\b[A-Za-z_]\w+\b", text))
             if inspect.isclass(getattr(manim, w, None)) and issubclass(getattr(manim, w), (manim.Mobject, manim.Animation))]
    return pages(found, 3)
