"""대본을 쓰는 AI 에게 가는 글과 답 읽기. ctx 는 film/__init__.py. 트리의 셈(상한·순환·순서)은 tree.py 가 한다."""
from __future__ import annotations

import json

from ....app.i18n import tr
from ....engines import engines
from ... import prompts
from .. import library, manual
from . import tree
from .model import Issue, Script

FILM = "concept/film"  # 개념 영상의 장면 id

RULES = f"""{prompts.LEARNER}
**바닥**(이미 아는 것)은 사칙연산, 분수, 제곱근, 간단한 일차식뿐입니다. 그 밖은 모두 모른다고 봅니다.

# 역지식트리
"물음에 답하려면 먼저 무엇을 알아야 하나"를 거꾸로 묻습니다. 나온 것마다 하나를 고릅니다.
- 없어도 답이 되면 **뺍니다**.
- floor: 이미 압니다(바닥).
- swap: 깊은 수학이지만 그림·숫자로 대신할 수 있습니다(미분 → "1초당 변화", 지수 → 1, 0.37, 0.14 로 줄어드는 막대). swap 칸에 대신할 말을 적습니다. change 를 적으면 한 장, 비우면 부모 장의 자막에서 짚고 끝냅니다.
- film: "이미 영상이 있는 개념"에 있습니다. id 는 그 목록의 id 그대로, 부모 장의 자막에서 한 문장으로만 짚습니다.
- explain: 정말 필요해서 한 장으로 설명합니다. needs 가 있는 것은 explain 뿐이고, 모든 가지의 끝은 floor·swap·film 입니다.
상한: 물음에서 {tree.DEPTH}단계까지, 한 노드(와 물음) 바로 아래 {tree.WIDTH}개까지, 장이 되는 노드는 {tree.CHAPTERS}개까지.
서로를 먼저 알아야 하면 쪼갭니다. 뜻이 서로 물리면 A(그림으로) → B → A(식으로), 돌고 도는 현상이면 시간 순서로.

# 보여 주는 법
- 차례: 물음(짐작과 실제가 어긋나는 자리에서 시작해 5초 안에 보임) → 바닥부터 한 칸씩 → 물음으로 돌아가 답 확인.
- 장 안에서는 그림 → 쉬운 말 → 숫자 → 기호. 식은 그림의 길이·넓이·개수가 옮겨 가서 됩니다. 교재 공식(law)은 마지막 장에서 그림과 같은 색으로 잇습니다.
- 그림 하나(picture)를 골라 끝까지 변형합니다. 장 하나에 그림의 변화(change)는 하나, 자막은 한 문장이고, 앞 장의 그림에서 이어집니다. change 에 "그다음", "그동안"이 필요하면 장을 나눕니다. 한 장은 6~14초입니다.
- why 는 "그래서 무엇이 납득되나"입니다. 결과만 나타나는 장은 쓰지 않습니다.
- say 는 자막입니다(음성 없음). 장마다 한 문장(40자 안팎), 그 순간 화면에 보이는 것을 가리켜 쉬운 낱말로 씁니다.
- 물리와 수학이 맞아야 합니다(방향, 부호, 합). 입체는 높이나 깊이가 뜻을 가질 때만.

# 기호와 숫자
- 새 기호는 처음 나오는 장의 say 에서 무엇인지 말합니다(예: "1초마다 지금 값의 몇 배로 변하는지를 s 라고 불러요"). 말로 쓴 식을 기호로 바꾸는 것도 그것만으로 한 장입니다.
- symbols: 식에 나오는 기호는 빠짐없이 뜻·값·단위·색·그림에서의 자리·처음 설명하는 노드(물음 장이면 "open"). 색은 A·B·C(값), G(구하는 것).
- facts: 숫자를 계산으로 검산합니다. expr 에는 exp, sqrt, sin, cos, log, pi, ** 만 씁니다.
- 자막에 나오는 소수와 10보다 큰 수는 facts 나 symbols 에 있어야 합니다.
- same: 같아야 하는 식 변형의 쌍(계산할 수 있는 식으로)."""

EXAMPLE = json.dumps({
    "question": "왜 s² + 3s + 2 = 0 의 두 답이 -1 과 -2 인가", "answer": "곱해서 2, 더해서 3 인 1 과 2 로 두 조각이 나뉘기 때문",
    "picture": "한 변이 s 인 정사각형에 띠와 작은 네모를 붙인 큰 직사각형", "places": "왼쪽에 직사각형, 맨 위에 식 한 줄",
    "open": {"title": "어디서 나온 수", "say": "식에는 3과 2뿐인데 답은 -1과 -2입니다", "change": "식만 띄운다", "sec": 8},
    "needs": ["factor"],
    "nodes": [
        {"id": "factor", "title": "곱으로 바꾸기", "how": "explain", "needs": ["area", "zero"], "say": "두 변은 s+1과 s+2입니다",
         "change": "조각을 모아 직사각형 하나로", "why": "합이 곱이 된다", "sec": 12},
        {"id": "area", "title": "넓이로 보기", "how": "swap", "needs": [], "say": "구하는 수를 s 라고 하고, 한 변이 s 인 정사각형을 놓습니다",
         "change": "정사각형 옆에 띠 3개와 네모 2개", "why": "식이 그림이 된다", "swap": "s²은 정사각형의 넓이", "sec": 12},
        {"id": "zero", "title": "곱이 0", "how": "floor", "needs": []}],
    "order": ["area", "factor"],
    "close": {"title": "답", "say": "한 변이 0이 되는 s가 -1과 -2입니다", "change": "두 변이 차례로 0으로 줄어든다", "sec": 10},
    "symbols": [{"tex": "s", "name": "구하는 수", "value": "-1, -2", "unit": "", "color": "G", "where": "정사각형의 한 변", "node": "area"}],
    "facts": [{"id": "root", "say": "s=-1 을 넣은 값", "expr": "(-1)**2+3*(-1)+2", "value": 0, "node": "open"}],
    "same": [["s**2+3*s+2", "(s+1)*(s+2)"]],
    "formulas": [{"tex": "(s+1)(s+2)=0", "node": "factor", "source": "직사각형의 두 변"}],
    "law": {"tex": "s^2+3s+2=0", "parts": [["s^2", "정사각형"], ["3s", "띠 세 개"]]},
    "tools": ["formula"], "manim": ["Brace"]}, ensure_ascii=False)


def _length(ctx: dict) -> str:
    if ctx.get("scene") == FILM:
        return "개념 영상: 물음과 답을 넣어 장 5~7개, 60~110초."
    return "문제의 장면: 물음과 답을 넣어 장 5~7개, 50~90초."


def _material(ctx: dict) -> str:
    known = "\n".join(f"- {k.get('id')}: {k.get('name')} — {k.get('one') or ''}" for k in ctx.get("known") or [])
    answer = f"\n# 문제의 정답\n{ctx['answer']}\n" if ctx.get("answer") else ""
    return f"""# 이미 영상이 있는 개념
{known or "(없음)"}
{answer}
# 설명의 글（{prompts.DATA_ONLY}）
{ctx.get("about") or ""}"""


def write_prompt(fig: dict, ctx: dict) -> str:
    lang = ctx.get("lang") or "한국어"
    return f"""설명 영상의 대본을 씁니다. 보는 사람은 이 분야가 처음이고, 아직 코드는 쓰지 않습니다.
question 이 비어 있거나 낱말뿐이면 설명의 글에서 가장 이해가 안 되는 "왜"를 골라 물음으로 씁니다.
화면에 나올 글(title, say, 이름표)은 {lang}로 씁니다.

{RULES}

# 만들 영상
{json.dumps({**(fig.get("brief") or {}), "alt": fig.get("alt") or ""}, ensure_ascii=False)}
길이: {_length(ctx)} 장마다 sec 에 예상 초를 적습니다.

{_material(ctx)}

tools 는 다음에서 필요한 것만 고릅니다: {", ".join(library.TOOLS)}
manim 은 이 그림을 움직이는 데 쓸 Manim 기능입니다. 아래에서 많아야 6개 고릅니다.
{manual.index()}

아래 예와 같은 모양의 JSON 만 답합니다(내용은 베끼지 않습니다. 교재 공식이 없으면 law 는 뺍니다).
needs 는 물음 바로 아래의 노드, order 는 장이 되는 노드의 차례입니다.
{EXAMPLE}"""


def mend_prompt(script: Script, issues: list[Issue], ctx: dict) -> str:
    lang = ctx.get("lang") or "한국어"
    found = "\n".join(f"- {f'[{i.node}] ' if i.node else ''}{i.what}" for i in issues)
    return f"""설명 영상의 대본이 검사에 걸렸습니다. 걸린 것만 고치고 나머지는 그대로 둡니다. 화면에 나올 글은 {lang}로 씁니다.

{RULES}
길이: {_length(ctx)}

{_material(ctx)}

# 대본
{json.dumps(script.to_json(), ensure_ascii=False)}

# 걸린 것
{found}

# 답하는 법
바뀐 것만 JSON 으로 답합니다: {{"nodes":[바뀐 노드나 새 노드의 전체], "remove":["뺄 노드 id"], 그 밖에 바뀐 맨 위 칸(symbols, facts, needs, open 등은 그 칸 전체)}}"""


def _parse(answer: str):
    try:
        return engines.parse_json(answer)
    except engines.EngineError:
        return None


def _tidy(script: Script) -> Script:
    script.tools = [t for t in script.tools if t in library.TOOLS]
    return script


def write(fig: dict, ctx: dict) -> Script:
    """brief 와 설명의 글로 대본을 쓴다. 쓸 수 없는 답이 두 번이면 RuntimeError."""
    prompt = write_prompt(fig, ctx)
    for _ in range(2):
        script = Script.from_json(_parse(ctx["ask"](prompt)))
        if script:
            return tree.arrange(_tidy(script))
    raise RuntimeError(tr("画图的内容不对，没法用"))


def _merged(script: Script, change: dict) -> Script | None:
    """바뀐 노드는 id 로 갈아 끼우고, remove 는 빼고(가리키던 needs 도), 맨 위 칸은 덮어쓴다."""
    raw = script.to_json()
    nodes = {n["id"]: n for n in raw["nodes"]}
    new = {n["id"]: n for n in change.get("nodes") or [] if isinstance(n, dict) and isinstance(n.get("id"), str)}
    gone = {x for x in change.get("remove") or [] if isinstance(x, str)} - set(new)
    nodes.update(new)
    raw.update({k: v for k, v in change.items() if k in raw and k != "nodes"})
    for holder in (raw, *nodes.values()):
        if isinstance(holder.get("needs"), list):
            holder["needs"] = [x for x in holder["needs"] if not (isinstance(x, str) and x in gone)]
    raw["nodes"] = [n for id, n in nodes.items() if id not in gone]
    return Script.from_json(raw)


def mend(script: Script, issues: list[Issue], ctx: dict) -> Script:
    """검사에 걸린 것만 고친 대본. 쓸 수 없는 답이면 받은 대본 그대로."""
    change = _parse(ctx["ask"](mend_prompt(script, issues, ctx)))
    better = _merged(script, change) if isinstance(change, dict) else None
    return tree.arrange(tree.merge_cycles(_tidy(better))) if better else script
