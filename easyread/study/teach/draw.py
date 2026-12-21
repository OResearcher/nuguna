"""그림 그리기. 물건의 자리를 한 번 정하고（무대）, 장면마다 그 위에 달라진 것만 그린다. 프롬프트와 답 다듬기만 한다（부르는 일은 run.py）.

무대가 있으므로 같은 물건이 장면마다 다른 자리나 다른 모양으로 나올 수 없다. 방향이 있는 것（화살표·코일）은 parts.py 의 코드가 그린다.
"""
from __future__ import annotations

import json
import re

from .. import normalize, svg_clean, visuals
from . import parts, rules, write

W, H = 940, 420


def _json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


def drawable(scene: dict) -> bool:
    return scene.get("as") not in (None, "none") and bool(scene.get("picture"))


# ---------- 무대 ----------

def stage_prompt(text: dict, kit: dict[str, dict]) -> str:
    rows = [{"n": n, "picture": s["picture"]} for n, s in enumerate(text["scenes"], 1) if drawable(s) and s["as"] == "picture"]
    known = [{k: p.get(k) for k in ("id", "what", "w", "h", "ports")} for p in kit.values()]
    return f"""\
당신은 초등 과학책의 그림을 그립니다. 아래 장면들에 되풀이해서 나오는 물건을 **부품**으로 한 번씩만 그리고, 그 물건들을 놓을 **자리**를 정합니다. 나중에 장면마다 이 자리에 이 부품을 놓고 화살표와 이름표만 더합니다.

# 끝까지 쓰는 그림
{text["world"]}

# 장면들의 그림 지시 (n은 장면 번호)
{_json(rows)}

# 이미 있는 부품 (맞는 것이 있으면 새로 그리지 말고 id를 그대로 씁니다)
{_json(known) if known else "없음"}

{parts.KIT}

# 그리는 법
{rules.SVG}
- 새 부품은 (0,0)에서 시작하는 <g>…</g> 하나이고 크기를 w, h로 적습니다. 글자는 넣지 않습니다. 멀리서 봐도 무엇인지 알 수 있게 단순하고 크게 그립니다. id는 영어 소문자입니다.
- 전선이나 화살표를 이을 자리를 ports에 좌표로 적습니다. 2~6개면 충분합니다.

# 자리 정하기
- objects: 물건마다 부르는 이름, 쓸 부품(part), 코일이면 옵션(set), 판(가로 {W}, 세로 {H})에 놓을 왼쪽 위 자리(at). 이름표를 달 자리를 물건 사이와 위아래에 넉넉히 남깁니다. 물건끼리 겹치지 않습니다.
- scenes: 장면마다 보이는 물건의 이름(show). 자리나 옵션이 이 장면에서만 다르면 change에 적습니다. 다르지 않으면 적지 않습니다.
- 되풀이해서 나오는 물건이 없으면 모두 빈 목록으로 둡니다.

# 출력 (JSON만)
{{"parts":[{{"id":"battery","what":"건전지","w":120,"h":60,"ports":{{"plus":[120,30],"minus":[0,30]}},"svg":"<g>…</g>"}}],
"objects":[{{"name":"왼쪽 코일","part":"coil","set":"w=220 h=110 turns=3 wind=A","at":[120,150]}}],
"scenes":[{{"n":3,"show":["왼쪽 코일"],"change":{{"왼쪽 코일":{{"set":"w=220 h=110 turns=3 wind=A in=left field=on","at":[120,150]}}}}}}]}}"""


def _at(v) -> list[float] | None:
    p = normalize._pt(v)
    return [min(W, max(-60.0, p[0])), min(H, max(-60.0, p[1]))] if p else None


def stage(raw, kit: dict[str, dict], count: int) -> dict:
    """모델의 답 → {parts: 새 부품[], scenes: {장면 번호 글자: {이름: {part, set, at}}}}. 못 쓰는 것은 빼고, 다 빠져도 된다."""
    raw = raw if isinstance(raw, dict) else {}
    new = {}
    for p in raw.get("parts") if isinstance(raw.get("parts"), list) else []:
        got = parts.clean(p)
        if got and got["id"] not in kit:
            new[got["id"]] = got
    usable = {**kit, **new}
    objects = {}
    for o in raw.get("objects") if isinstance(raw.get("objects"), list) else []:
        name = write._str(o.get("name"))[:40] if isinstance(o, dict) else ""
        at = _at(o.get("at")) if name else None
        if name and at and "{" not in name and "@" not in name and parts.shape(str(o.get("part")), "", usable):
            objects[name] = {"part": o["part"], "set": write._str(o.get("set"))[:120], "at": at}
    placed: dict[str, dict] = {}
    for s in raw.get("scenes") if isinstance(raw.get("scenes"), list) else []:
        n = write._n(s.get("n"), count) if isinstance(s, dict) else 0
        if not n:
            continue
        change = s.get("change") if isinstance(s.get("change"), dict) else {}
        here = {}
        for name in s.get("show") if isinstance(s.get("show"), list) else []:
            if name in objects:
                c = change.get(name) if isinstance(change.get(name), dict) else {}
                here[name] = {**objects[name], "set": write._str(c.get("set"))[:120] or objects[name]["set"], "at": _at(c.get("at")) or objects[name]["at"]}
        placed[str(n)] = here
    return {"parts": list(new.values()), "scenes": placed}


def _objects(placed: dict[str, dict], kit: dict[str, dict]) -> str:
    """이 장면에 놓인 물건을 그리는 AI 에게 알리는 글: 부르는 법, 차지하는 자리, 이을 자리（판의 좌표로）."""
    rows = []
    for name, o in placed.items():
        got, (x, y) = parts.shape(o["part"], o["set"], kit), o["at"]
        if got:
            rows.append({"놓기": "{{" + name + "}}", "무엇": (kit.get(o["part"]) or {}).get("what") or f"코일({o['set']})",
                         "자리": [round(x), round(y), round(x + got["w"]), round(y + got["h"])],
                         "이을 곳": {k: [round(x + p[0]), round(y + p[1])] for k, p in got["ports"].items()}})
    return _json(rows) if rows else "없음"


# ---------- 장면 하나 ----------

def _shape(scene: dict, placed: dict, kit: dict, lang: str) -> str:
    """갈래마다 그리는 법과 출력 모양."""
    way = scene["as"]
    if way == "graph":
        return "# 출력: 그래프 (JSON만)\n" + rules.GRAPH
    if way == "table":
        return "# 출력: 표 (JSON만)\n" + rules.TABLE
    if way == "lines":
        return "# 출력: 계산 (JSON만)\n" + rules.LINES
    if way == "flow":
        return visuals.guide({"visuals": {"manim": False}}, lang) + "\n\n# 출력 (JSON만)\n위의 archify 모양 하나."
    more = [{"부품": f"{{{{{p['id']}@x,y}}}}", "무엇": p["what"], "크기": [p["w"], p["h"]]} for p in kit.values()]
    return f"""\
# 이 장면에 놓인 물건 (자리는 이미 정해져 있습니다. 옮기거나 다시 그리지 말고 {{{{이름}}}}만 적습니다)
{_objects(placed, kit)}

# 더 놓을 수 있는 부품 (꼭 필요할 때만, 왼쪽 위 자리를 적습니다)
{_json(more) if more else "없음"}

{parts.KIT}

# 그리는 법
{rules.SVG}
- 말해야 하는 것 하나만 도드라지게 합니다. 나머지는 흐리게(thin, d) 두거나 뺍니다. 이름표는 짧게, 한 그림에 5개 이하입니다.
- 두 경우를 견주는 장면이면 왼쪽과 오른쪽을 같은 모양으로 그리고 다른 점 하나만 바꿉니다.
- 전선은 물건의 이을 곳 좌표에 맞춰 잇습니다.

# 출력 (JSON만)
{{"kind":"svg","alt":"그림이 보여 주는 것 한 문장","svg":"<svg viewBox=\\"0 0 {W} {H}\\">…</svg>"}}"""


def _about(text: dict, n: int) -> str:
    s = text["scenes"][n - 1]
    before = next((p["picture"] for p in reversed(text["scenes"][:n - 1]) if drawable(p)), "없음")
    return f"""\
# 장면의 글 (그림은 이 글이 말하는 것을 눈으로 보여 줘야 합니다)
{_json({k: s[k] for k in ("title", "body", "eq")})}

# 그림 지시
{s["picture"]}

# 앞 장면의 그림 지시
{before}

{rules.MARKUP}
- {rules.colors_text(text["colors"]) or "색은 지금 볼 곳(t) 하나에만 씁니다."}"""


def scene_prompt(text: dict, n: int, placed: dict, kit: dict, lang: str) -> str:
    return f"""\
당신은 초등 과학책의 그림을 그립니다. 장면 하나의 그림을 그립니다. 그림 속 글은 {lang}로 씁니다.

{_about(text, n)}

{_shape(text["scenes"][n - 1], placed, kit, lang)}"""


def fix_prompt(text: dict, n: int, placed: dict, kit: dict, lang: str, now: str, bad: list[str]) -> str:
    return f"""\
장면 그림에 아래 문제가 있습니다. 문제만 고친 그림 전체를 다시 출력합니다. 문제가 없는 곳은 그대로 둡니다.

# 문제
{chr(10).join("- " + b for b in bad)}

# 지금 그림
{now}

{_about(text, n)}

{_shape(text["scenes"][n - 1], placed, kit, lang)}"""


def figure(raw, placed: dict, kit: dict) -> tuple[dict | None, list[str]]:
    """모델의 답 → (저장할 그림 또는 None, 코드로 찾은 문제들)."""
    if not isinstance(raw, dict):
        return None, ["JSON 객체가 아님"]
    fig = raw
    if raw.get("kind") == "svg" and isinstance(raw.get("svg"), str):
        svg, unknown = parts.expand(raw["svg"], placed, kit)
        fig, bad = {**raw, "svg": svg}, [f"없는 부품이나 물건을 놓음: {u}" for u in dict.fromkeys(unknown)]
    else:
        bad = []
    out = normalize.figure(fig)
    if not out or out["kind"] == "road":
        return None, [*bad, "그림의 모양이 틀림(닫히지 않은 태그, 빠진 칸, 너무 긴 svg)"]
    if out["kind"] == "svg":
        if n := svg_clean.hidden(out["svg"]):
            bad.append(f"class가 없어 보이지 않는 도형이 {n}개 있음. 선에는 ln, 면에는 pa pb pc pt pi")
        if not re.search(r"<(path|line|rect|circle|ellipse|polyline|polygon|text)\b", out["svg"]):
            return None, [*bad, "빈 그림"]
    if kind := visuals.get(out["kind"]):
        bad += kind.problems(out)
    return out, bad
