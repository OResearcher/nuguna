"""그려진 그림 보기. 화면（js/study/fig-check.js）이 배우는 사람이 보는 그대로 찍어 보낸 그림을 글과 함께 보고, 다른 곳만 짚는다.

lesson["look"] = {"state": "wait" | "busy", "round": k, "scenes": [장면 id]}. 다 봤으면 이 칸이 없다.
  wait  화면이 이 장면들을 찍어 보내 주기를 기다린다（열린 화면이 없으면 다음에 열 때）
  busy  보고 고치는 중
한 번 고칠 때마다 다시 찍어, 고친 것이 전보다 나쁘면（겹침이 늘면）먼저 그림으로 되돌린다.
"""
from __future__ import annotations

import base64
import json

from ..live import decode_png
from . import rules, write

ROUNDS = 2  # 고치는 횟수
MAX_SHOTS = 24


def prompt(rows: list[tuple[int, str]], text: str, see: str) -> str:
    """rows = [(장면 번호, 그림을 가리키는 말)]."""
    listed = "\n".join(f"- [{n}] {ref}" for n, ref in rows)
    return f"""\
{see}
{listed}

장면의 글과 그림이 **서로 다르거나 그림이 틀린 곳**만 찾습니다: 방향, 개수, 이름표, 글이 보라고 한 것이 그림에 없음, 같은 것이 장면마다 다른 색, 이어지지 않은 전선, 잘리거나 겹쳐서 못 읽는 글자, 사실과 다른 그림. 취향은 적지 않습니다. 없으면 빈 목록입니다.
{rules.DATA_ONLY}

# 장면의 글 ([번호]가 장면 번호)
{text}

# 출력 (JSON만)
{{"bad":[{{"n":3,"what":"무엇이 다른지","fix":"그림을 어떻게 고칠지"}}]}}"""


def found(raw, asked: set[int]) -> dict[int, list[str]]:
    out: dict[int, list[str]] = {}
    for b in raw.get("bad") if isinstance(raw, dict) and isinstance(raw.get("bad"), list) else []:
        n = write._n(b.get("n"), 99) if isinstance(b, dict) else 0
        if n in asked and write._str(b.get("what")):
            out.setdefault(n, []).append(write._str(b["what"])[:400] + (" → " + write._str(b.get("fix"))[:400] if write._str(b.get("fix")) else ""))
    return out


def shots(raw, want: list[str]) -> list[dict]:
    """화면이 보낸 [{scene, image(data URL), bad[]}] → [{scene, png(bytes 또는 None), bad[]}]. 기다리던 장면만."""
    out, left = [], list(want)
    for s in (raw if isinstance(raw, list) else [])[:MAX_SHOTS]:
        if not isinstance(s, dict) or s.get("scene") not in left:
            continue
        left.remove(s["scene"])
        bad = [str(b)[:200] for b in (s.get("bad") if isinstance(s.get("bad"), list) else [])[:8] if isinstance(b, str)]
        out.append({"scene": s["scene"], "png": decode_png(s.get("image")) if s.get("image") else None, "bad": bad})
    return out


def pack(items: list[dict]) -> str:
    return json.dumps([{**s, "png": base64.b64encode(s["png"]).decode("ascii") if s["png"] else ""} for s in items], ensure_ascii=False)
