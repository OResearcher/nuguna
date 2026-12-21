"""그림 부품. 장면 그림은 물건을 새로 그리지 않고 {{이름}} 으로 자리만 적는다. 그래서 같은 물건이 장면마다 똑같이 보인다.

  {{이름}}                 무대에 놓은 물건（draw.stage 가 정한 자리에）
  {{부품@x,y k=v …}}        부품을 그 자리에 하나 더
  {{arrow@x1,y1>x2,y2 a}}   코드가 그리는 화살표
  {{coil@x,y …}}            코드가 그리는 코일. 자기장의 방향은 감은 방향과 전류로 계산한다

방향이 틀리면 거꾸로 배우므로, 방향이 있는 것은 AI 에게 맡기지 않는다. AI 가 그린 부품은 study/parts.json 에 모아 다음 해설도 쓴다.
"""
from __future__ import annotations

import math
import re

from ...library import store
from .. import files, svg_clean

TOKEN = re.compile(r"\{\{([^{}]{1,160})\}\}")
KEEP = 80  # 모아 두는 부품 수
_NAME = re.compile(r"[a-z][a-z0-9_-]{0,30}")
ROLES = ("a", "b", "c", "t")

KIT = """\
# 코드가 그리는 부품 (방향은 적은 대로 코드가 맞게 그립니다. 화살촉을 직접 그리지 않습니다)
- 화살표 {{arrow@x1,y1>x2,y2 a}}: 첫 점에서 둘째 점으로. 뒤의 a b c t는 색(없으면 글자색), thin을 더하면 가늘게.
- 코일 {{coil@x,y w=200 h=110 turns=3 wind=A in=left field=on dot=on i=a m=c}}: (x,y)는 왼쪽 위. 누운 통에 감은 선입니다. wind는 감은 방향 A 또는 B(서로 반대). in은 전류가 들어오는 쪽 left 또는 right이고, 적으면 감은 선에 전류 방향이 보입니다. field=on이면 그 전류가 만드는 자기장을 오른손 법칙대로 화살표로 그립니다. dot=on이면 극성 점. i와 m은 전류와 자기장의 색. 전선을 이을 자리는 A이면 (x,y)와 (x+w,y), B이면 (x,y+h)와 (x+w,y+h)입니다."""


def _n(v: float) -> str:
    return f"{v:.1f}".rstrip("0").rstrip(".")


def arrow(x1: float, y1: float, x2: float, y2: float, role: str = "", thin: bool = False) -> str:
    size = math.hypot(x2 - x1, y2 - y1)
    if size < 1:
        return ""
    ux, uy, head = (x2 - x1) / size, (y2 - y1) / size, min(size * 0.6, 12 if thin else 18)
    bx, by, half = x2 - ux * head, y2 - uy * head, head * 0.5
    line = f'<path class="ln{" thin" if thin else ""}{" s" + role if role else ""}" d="M{_n(x1)} {_n(y1)}L{_n(bx)} {_n(by)}"/>'
    tip = " ".join(f"{_n(px)},{_n(py)}" for px, py in ((x2, y2), (bx - uy * half, by + ux * half), (bx + uy * half, by - ux * half)))
    return f'<g>{line}<polygon class="p{role or "i"}" points="{tip}"/></g>'


def _opts(text: str) -> dict:
    return dict(kv.split("=", 1) for kv in text.split() if "=" in kv)


def _size(o: dict, key: str, default: float, low: float, high: float) -> float:
    try:
        return min(high, max(low, float(o.get(key, default))))
    except ValueError:
        return default


def field_right(wind: str, side: str) -> bool:
    """전류가 side 로 들어올 때 코일 속 자기장이 오른쪽인가. wind A 는 왼쪽에서 들어온 전류가 앞면에서 아래로 흐른다.
    앞면이 아래로 흐르면 오른손의 엄지가 오른쪽을 가리킨다."""
    return (wind == "A") == (side == "left")


def coil(text: str) -> dict:
    """옵션 글 → {svg, w, h, ports}."""
    o = _opts(text)
    w, h, turns = _size(o, "w", 200, 80, 600), _size(o, "h", 110, 50, 300), round(_size(o, "turns", 3, 1, 12))
    wind = "B" if o.get("wind", "A").upper() == "B" else "A"
    side = o.get("in") if o.get("in") in ("left", "right") else ""
    ic, mc = (o.get(k) if o.get(k) in ROLES else "" for k in ("i", "m"))
    lead, top, low = w * 0.14, 0.0, h
    pitch = (w - 2 * lead) / turns
    first, last = (top, low) if wind == "A" else (low, top)  # 앞면이 시작하는 높이, 끝나는 높이
    cls = f"ln s{ic}" if ic else "ln"
    back = "".join(f'<path class="ln thin" d="M{_n(lead + pitch * (k + 0.5))} {_n(last)}L{_n(lead + pitch * (k + 1))} {_n(first)}"/>' for k in range(turns))
    front = "".join(f'<path class="{cls}" d="M{_n(lead + pitch * k)} {_n(first)}L{_n(lead + pitch * (k + 0.5))} {_n(last)}"/>' for k in range(turns))
    tube = f'<path class="ln thin" d="M{_n(lead * 0.6)} {_n(h * 0.12)}H{_n(w - lead * 0.6)}M{_n(lead * 0.6)} {_n(h * 0.88)}H{_n(w - lead * 0.6)}"/>' + "".join(
        f'<ellipse class="ln thin" cx="{_n(x)}" cy="{_n(h / 2)}" rx="{_n(h * 0.09)}" ry="{_n(h * 0.38)}"/>' for x in (lead * 0.6, w - lead * 0.6))
    leads = f'<path class="{cls}" d="M0 {_n(first)}H{_n(lead)}M{_n(w - lead)} {_n(first)}H{_n(w)}"/>'
    svg = tube + back
    if side and o.get("field") == "on":
        reach = max(24.0, w * 0.16)
        ends = (-reach, w + reach) if field_right(wind, side) else (w + reach, -reach)
        svg += arrow(ends[0], h / 2, ends[1], h / 2, mc)
    svg += leads + front
    if side:
        down = (last > first) == (side == "left")  # 들어온 쪽에서 나가는 쪽으로 흐를 때 앞면에서 아래로 가나
        for k in range(turns):
            x0, x1 = lead + pitch * k, lead + pitch * (k + 0.5)
            ux, uy = (x1 - x0) / math.hypot(x1 - x0, h), (last - first) / math.hypot(x1 - x0, h)
            if (uy > 0) != down:
                ux, uy = -ux, -uy
            mx, my = (x0 + x1) / 2, h / 2
            tip = " ".join(f"{_n(px)},{_n(py)}" for px, py in ((mx + ux * 11, my + uy * 11), (mx - ux * 7 - uy * 9, my - uy * 7 + ux * 9), (mx - ux * 7 + uy * 9, my - uy * 7 - ux * 9)))
            svg += f'<polygon class="p{ic or "i"}" points="{tip}"/>'
    if o.get("dot") == "on":
        x = lead * 0.5 if wind == "A" else w - lead * 0.5  # 이 끝으로 들어온 전류가 오른쪽 자기장을 만든다
        svg += f'<circle class="pi" cx="{_n(x)}" cy="{_n(first + (-16 if wind == "A" else 16))}" r="6"/>'
    return {"svg": f"<g>{svg}</g>", "w": w, "h": h, "ports": {"left": [0, first], "right": [w, first]}}


# ---------- AI 가 그려 모아 둔 부품 ----------

def _path(ws):
    return files.folder(ws) / "parts.json"


def load(ws) -> dict[str, dict]:
    got = (store.read_json(_path(ws)) or {}).get("parts")
    return got if isinstance(got, dict) else {}


def clean(raw) -> dict | None:
    """AI 가 그린 부품 하나 → {id, what, w, h, ports, svg}. 못 쓰면 None."""
    if not isinstance(raw, dict) or not isinstance(raw.get("id"), str) or not isinstance(raw.get("svg"), str):
        return None
    pid = raw["id"].strip().lower()
    if not _NAME.fullmatch(pid) or pid in ("arrow", "coil"):
        return None
    w, h = raw.get("w"), raw.get("h")
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and 5 <= v <= 940 for v in (w, h)):
        return None
    whole = svg_clean.clean(f'<svg viewBox="0 0 {w} {h}">{raw["svg"]}</svg>')
    if not whole or svg_clean.hidden(whole):
        return None
    inner = re.sub(r"^<svg\b[^>]*>|</svg>$", "", whole)
    ports = {str(k)[:20]: [float(v[0]), float(v[1])] for k, v in (raw.get("ports") if isinstance(raw.get("ports"), dict) else {}).items()
             if isinstance(v, (list, tuple)) and len(v) == 2 and all(isinstance(c, (int, float)) and not isinstance(c, bool) for c in v)}
    return {"id": pid, "what": str(raw.get("what") or "")[:80], "w": w, "h": h, "ports": ports, "svg": inner} if inner else None


def save(ws, new: list[dict], by: dict) -> None:
    """새 부품을 모아 둔다. 같은 id 가 있으면 먼저 것을 지킨다. KEEP 을 넘으면 오래된 것부터 뺀다."""
    if not new:
        return
    with store.dir_lock(files.folder(ws)):
        parts = load(ws)
        for p in new:
            parts.setdefault(p["id"], {**p, "by": by, "at": store.now_iso()})
        for old in sorted(parts, key=lambda k: parts[k].get("at", ""))[:max(0, len(parts) - KEEP)]:
            del parts[old]
        store.write_json_atomic(_path(ws), {"schema": 1, "parts": parts})


# ---------- 놓기 ----------

def shape(ref: str, options: str, kit: dict[str, dict]) -> dict | None:
    """부품 이름과 옵션 → {svg, w, h, ports}."""
    return coil(options) if ref == "coil" else kit.get(ref)


_AT = re.compile(r"^([a-z][a-z0-9_-]*)@(-?[\d.]+)\s*,\s*(-?[\d.]+)(?:\s+(.*))?$")
_ARROW = re.compile(r"^arrow@(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*>\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)(.*)$")


def expand(svg: str, placed: dict[str, dict], kit: dict[str, dict]) -> tuple[str, list[str]]:
    """{{…}} 를 그림으로 바꾼 글과, 알 수 없던 것들. placed 는 이 장면에 놓인 물건 {이름: {part, set, at}}."""
    unknown: list[str] = []

    def put(ref: str, options: str, x: float, y: float) -> str:
        got = shape(ref, options, kit)
        if not got:
            unknown.append(ref)
            return ""
        return f'<g transform="translate({_n(x)},{_n(y)})">{got["svg"]}</g>'

    def one(m: re.Match) -> str:
        body = m.group(1).strip()
        try:
            if a := _ARROW.match(body):
                words = a.group(5).split()
                return arrow(*(float(a.group(k)) for k in range(1, 5)), role=next((w for w in words if w in ROLES), ""), thin="thin" in words)
            if body in placed:
                o = placed[body]
                return put(o["part"], o.get("set", ""), *o["at"])
            if p := _AT.match(body):
                return put(p.group(1), p.group(4) or "", float(p.group(2)), float(p.group(3)))
        except ValueError:
            pass
        unknown.append(body[:40])
        return ""
    return TOKEN.sub(one, svg), unknown
