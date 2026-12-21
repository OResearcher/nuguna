"""글 쓰기와 길잡이. 프롬프트와, 모델의 답을 저장 모양으로 바꾸는 일만 한다（부르는 일은 run.py）.

글 쓰기（scenes）는 한 번에 전부 쓴다. 단계로 나눠 쓴 것보다 이해 점수가 높았다（설계 4절）.
길잡이（outline）는 다 쓴 글을 보고 걸음·낱말·책의 자리·장면 이름표를 붙인다. 글 쓰는 일에 섞지 않는다.
"""
from __future__ import annotations

import json
import re

from .. import normalize
from . import rules
from .floor import LEARNER

AS = ("picture", "graph", "table", "lines", "none")  # 장면의 그림 갈래. 다이어그램을 켰으면 "flow" 도 된다
_KEEP = {"road", "whole", "concept", "film"}  # 화면이 따로 쓰는 장면 id


def _json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


def _problem(problem: dict) -> str:
    return _json({k: problem.get(k) for k in ("no", "text", "choices", "answer", "kind", "topic", "source")})


# ---------- 글 쓰기 ----------

def scenes_prompt(problem: dict, see: str, lang: str, flow: bool = False) -> str:
    answer = problem.get("answer") or {}
    goal = ("책의 답을 알고 있습니다. 그래도 먼저 스스로 풀어서 mine에 적고, 책의 답과 같은지 same에 적습니다. 다르면 책의 답에 억지로 맞추지 말고 note에 무엇이 다른지 한 문장으로 알립니다. 설명은 맞다고 판단한 답으로 씁니다."
            if answer.get("from") in ("book", "user") else
            "책에서 답을 찾지 못했습니다. 직접 풀어서 mine에 적고 same은 true, note는 \"\"로 둡니다.")
    ways = '"picture"(물건을 그린 그림), "graph"(가로축과 세로축이 있는 그래프), "table"(견주는 표), "lines"(계산 줄마다 짧은 말), ' + ('"flow"(순서나 갈래를 보이는 흐름도), ' if flow else "") + '"none"(그림이 필요 없음)'
    return f"""\
당신은 어려운 것을 초등학생과 할머니에게도 이해시키는 선생님입니다. 아래 문제를 완전히 처음인 사람에게 **장면 {rules.MAX_SCENES}장 이하**로 가르칩니다. 필요한 생각을 속으로 바닥까지 나눠 본 다음 글을 씁니다. 글은 {lang}로 씁니다.
{see}
{rules.DATA_ONLY}

# 문제 (글자 인식이 틀렸을 수 있으니 그림을 믿습니다)
{_problem(problem)}

# 답 확인
{goal}

{LEARNER}

{rules.PLAN}

{rules.WRITING}

{rules.MARKUP}

# 그림 지시
- as: 이 장면의 그림이 무엇인지 하나만 고릅니다. {ways}. 되도록 끝까지 쓰는 그림 하나를 이어 가고, 계산하는 장면은 lines, 보기를 견주는 장면은 table이 좋습니다.
- picture에는 그림 그리는 사람에게 줄 지시를 적습니다: 무엇을 어디에, 화살표는 어느 쪽으로, 이름표는 무엇, 앞 장면과 달라진 한 군데. 그림 그리는 사람은 이 글만 봅니다.
- eq는 이 장면의 식 하나를 따로 크게 보여 줄 때만 LaTeX 한 줄로 적습니다($ 없이). 아니면 "".
- colors에는 이 해설에서 a, b, c, t 색이 뜻하는 것을 짧은 이름으로 적습니다. 안 쓰면 "".

# 출력 (JSON만)
{{"mine":{{"no":2,"text":"따로 풀어 본 답"}},"same":true,"note":"","world":"끝까지 쓰는 그림: 어떤 물건들이 어디에 있나","colors":{{"a":"전류","b":"","c":"","t":"구하는 답"}},
"scenes":[{{"title":"…","body":["문단","문단"],"eq":"","as":"picture","picture":"…"}}]}}"""


def _str(v) -> str:
    return v.strip() if isinstance(v, str) else ""


def scenes(raw, flow: bool = False) -> dict:
    """모델의 답 → {mine, same, note, world, colors, scenes:[{title, body[], eq, as, picture}]}. 장면이 없으면 ValueError."""
    if not isinstance(raw, dict):
        raise ValueError("lesson text is not an object")
    out = []
    for s in raw.get("scenes") if isinstance(raw.get("scenes"), list) else []:
        if not isinstance(s, dict):
            continue
        body = [b.strip() for b in (s["body"] if isinstance(s.get("body"), list) else [s.get("body")]) if isinstance(b, str) and b.strip()]
        if not _str(s.get("title")) or not body:
            continue
        way = s.get("as") if s.get("as") in AS or (flow and s.get("as") == "flow") else "picture"
        out.append({"title": _str(s["title"]), "body": body, "eq": _str(s.get("eq")).strip("$"), "as": way if _str(s.get("picture")) else "none", "picture": _str(s.get("picture"))})
    if not out:
        raise ValueError("lesson has no scenes")
    colors = raw.get("colors") if isinstance(raw.get("colors"), dict) else {}
    return {"mine": raw.get("mine"), "same": raw.get("same") if isinstance(raw.get("same"), bool) else True, "note": _str(raw.get("note")),
            "world": _str(raw.get("world")), "colors": {k: _str(colors.get(k))[:40] for k in "abct"}, "scenes": out[:rules.MAX_SCENES + 4]}


def plain(text: str) -> str:
    """색 표시와 수식 표시를 걷어 사람이 보는 글로（검사하는 AI 가 읽고, 인용을 찾을 때 쓴다）."""
    s = re.sub(r"\[\[\w\|(.+?)\]\]", r"\1", text)
    s = re.sub(r"\\c[abct]\{((?:[^{}]|\{[^{}]*\})*)\}", r"\1", s)
    return s.replace("**", "")


def numbered(items: list[dict]) -> str:
    return plain("\n\n".join(f"[{n}] {s['title']}\n" + "\n".join(s["body"]) + (f"\n식: {s['eq']}" if s.get("eq") else "") for n, s in enumerate(items, 1)))


# ---------- 길잡이 ----------

def outline_prompt(problem: dict, text: dict, see: str, lang: str) -> str:
    return f"""\
문제 하나를 가르치는 해설의 글이 다 써졌습니다. 글은 고치지 않고 **길잡이**만 붙입니다. 길잡이는 {lang}로 씁니다.
{see}
{rules.DATA_ONLY}

# 문제
{_problem(problem)}

# 해설의 글 ([번호]가 장면 번호)
{numbered(text["scenes"])}

# 붙일 것
1. steps: 답까지 가는 걸음 1~4개. 숫자가 바뀌어도 같은 걸음으로 풀 수 있게 나눕니다. n은 그 걸음을 시작하는 장면 번호이고 걸음마다 커집니다. name은 짧은 이름, plan은 하는 일 한 문장, need는 필요한 것, full은 이 문제의 숫자로 쓴 LaTeX 식 한 줄($ 없이, 식이 없으면 ""). ask와 answer는 나중에 해설을 가리고 떠올려 볼 질문과 답입니다. 외운 식이 아니라 왜 그런지를 묻습니다.
2. end: 다 풀고 나서 정리하거나 다른 숫자에 써 보는 첫 장면의 번호. 없으면 0.
3. terms: 이 해설에서 배우는 낱말과 기호 2~7개. n은 뜻을 처음 말하는 장면 번호. 색이 있는 것에는 그 색의 key를 줍니다({_json(text["colors"])}). sym에는 L, R, \\\\tau 같은 짧은 LaTeX 기호만 넣고 낱말이면 "". note는 쉬운 말 한 문장.
4. spots: 책의 그림에서 그 값이 적힌 자리. key는 terms의 key, 좌표는 그림의 왼쪽 위가 (0,0), 오른쪽 아래가 (1000,1000)인 정수, n은 그 값을 말하는 장면. 확실히 보이는 것만 적고 없으면 빈 목록.
5. scenes: 장면마다 id(영어 소문자 한두 낱말, 겹치지 않게)와 idea(그 장면이 가르치는 생각의 짧은 이름, 2~10글자).
6. why: 이 해설에서 가장 이해하기 어려운 까닭 하나를 묻는 질문과, 그 까닭을 보여 주는 장면 번호.

{rules.MARKUP}

# 출력 (JSON만)
{{"steps":[{{"n":3,"name":"…","plan":"…","need":"…","full":"…","ask":"…","answer":"…"}}],"end":14,
"terms":[{{"key":"a","sym":"I","name":"전류","note":"…","n":2}}],"spots":[{{"key":"a","box":[0,0,0,0],"n":2}}],
"scenes":[{{"n":1,"id":"open","idea":"…"}}],"why":{{"q":"왜 …인가","n":5}}}}"""


def _n(v, top: int) -> int:
    k = normalize._int(v)
    return k if 1 <= k <= top else 0


def outline(raw, count: int) -> dict:
    """모델의 답 → {steps, end, terms, spots, ids[], ideas[], why}. 걸음이 없으면 ValueError."""
    if not isinstance(raw, dict):
        raise ValueError("lesson outline is not an object")
    steps, last = [], 0
    for s in raw.get("steps") if isinstance(raw.get("steps"), list) else []:
        n = _n(s.get("n"), count) if isinstance(s, dict) else 0
        if n > last and (_str(s.get("name")) or _str(s.get("plan"))) and len(steps) < normalize.MAX_STEPS:
            steps.append({"n": n, **{k: _str(s.get(k)) for k in ("name", "plan", "need", "full", "ask", "answer")}})
            last = n
    if not steps:
        raise ValueError("lesson has no steps")
    end = _n(raw.get("end"), count)
    names = {_n(s.get("n"), count): s for s in (raw.get("scenes") if isinstance(raw.get("scenes"), list) else []) if isinstance(s, dict)}
    ids, ideas = [], []
    for n in range(1, count + 1):
        base = re.sub(r"[^a-z0-9_-]", "", _str(names.get(n, {}).get("id")).lower())[:24] or f"s{n}"
        if base in _KEEP:
            base = f"s{n}"
        sid, k = base, 2
        while sid in ids:
            sid, k = f"{base}{k}", k + 1
        ids.append(sid)
        ideas.append(_str(names.get(n, {}).get("idea"))[:40])
    why = raw.get("why") if isinstance(raw.get("why"), dict) else {}
    terms = [t for t in (raw.get("terms") if isinstance(raw.get("terms"), list) else []) if isinstance(t, dict)]
    return {"steps": steps, "end": end if end > steps[-1]["n"] else 0, "terms": terms, "spots": raw.get("spots") if isinstance(raw.get("spots"), list) else [],
            "ids": ids, "ideas": ideas, "why": {"q": _str(why.get("q"))[:200], "n": _n(why.get("n"), count)}}


# ---------- 저장 모양 ----------

def lesson(problem: dict, text: dict, guide: dict, crop: list[float]) -> dict:
    """글과 길잡이 → 저장할 해설（schema 2 의 몸）. 그림이 필요한 장면에는 {"kind": "wait"} 를 둔다（draw 가 채운다）."""
    count, steps = len(text["scenes"]), guide["steps"]

    def at(n: int):
        if guide["end"] and n >= guide["end"]:
            return "end"
        return next((k for k in range(len(steps), 0, -1) if steps[k - 1]["n"] <= n), "intro")

    terms = normalize._terms(guide["terms"])
    keys = {t["key"] for t in terms if t["key"]}
    spots, near = [], {}
    for sp in guide["spots"]:
        b = normalize.box(sp.get("box"), crop) if isinstance(sp, dict) else None
        n = _n(sp.get("n"), count) if b else 0
        if n and sp.get("key") in keys:
            spots.append({"key": sp["key"], "box": b, "scene": guide["ids"][n - 1]})
            near.setdefault(n, []).append(sp["key"])
    out = []
    for n, s in enumerate(text["scenes"], 1):
        look = [*dict.fromkeys(near.get(n, []))] or (["stem"] if n == 1 else ["answer"] if n == count else [])
        out.append({"id": guide["ids"][n - 1], "at": at(n), "title": s["title"], "body": s["body"], "eq": s["eq"],
                    "fig": None if s["as"] == "none" else {"kind": "wait"}, "spots": look, "idea": guide["ideas"][n - 1]})
    check = {"same": text["same"], "mine": normalize._s(text["mine"].get("text") if isinstance(text["mine"], dict) else text["mine"]), "note": text["note"]}
    return {"goal": normalize._goal(problem, text["mine"]), "check": check, "colors": text["colors"], "terms": terms, "spots": spots,
            "steps": [{**{k: s[k] for k in ("name", "plan", "need", "full", "ask", "answer")}, "scene": guide["ids"][s["n"] - 1]} for s in steps],
            "why": {"q": guide["why"]["q"], "scene": guide["ids"][guide["why"]["n"] - 1] if guide["why"]["n"] else ""},
            "concept": "", "scenes": out}
