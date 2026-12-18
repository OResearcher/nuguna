"""장면 코드를 쓰는 AI 에게 보여 줄 글: 그리기 도구 안내（kit/GUIDE*.md）와 본보기 영상（films/*.film）.

본보기는 첫 줄들의 `# tags: rotor, plot` 로 고른다. 확장자가 .py 가 아닌 것은 PyInstaller 가 .py 원문을 담지 않기 때문이다.
"""
from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
TOOLS = ("formula", "rotor", "plot", "space", "circuit", "tape", "field")  # 대본의 tools 가 고를 수 있는 이름 = kit 의 파일
_TAGS = re.compile(r"^#\s*tags:\s*(.+)$", re.M)


@lru_cache(maxsize=1)
def guide() -> str:
    return "\n\n".join(p.read_text(encoding="utf-8").strip() for p in sorted((HERE / "kit").glob("GUIDE*.md")))


@lru_cache(maxsize=1)
def _films() -> list[tuple[str, frozenset, str]]:
    out = []
    for p in sorted((HERE / "films").glob("*.film")):
        code = p.read_text(encoding="utf-8").strip()
        m = _TAGS.search(code)
        out.append((p.stem, frozenset(t.strip() for t in m.group(1).split(",")) if m else frozenset(), code))
    return out


def examples(tools, n: int = 2) -> list[str]:
    """tools 와 가장 많이 겹치는 본보기 코드 n 개. 겹치는 것이 없어도 첫 번째는 준다（짜임을 본받게）."""
    want = set(tools or ())
    ranked = sorted(_films(), key=lambda f: -len(want & f[1]))
    hit = [code for _, tags, code in ranked if want & tags][:n]
    return hit or [code for _, _, code in ranked[:1]]
