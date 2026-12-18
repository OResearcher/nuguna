"""설명 영상을 만드는 흐름: brief → 대본（plan） → 코드 → 예행연습（manim.py check）→ 화면을 보고 고치기 → 렌더 한 번.

코드를 고칠 때는 고칠 곳만 받는다（EDITS）. 전체를 다시 쓰게 하면 그만큼 오래 걸리고 멀쩡하던 곳이 바뀐다.

ctx = {"cancel", "ask": (prompt, images=()) -> 답 글, "see": (path) -> (보는 법, 붙일 그림들) | None（그림을 못 보는 모델）,
       "about": 장면·개념·문제의 글, "lang": 화면에 나올 언어, "scene": 장면 id, "stage": (name) -> None}
"""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

from ...app.i18n import tr
from ...engines import engines
from .. import prompts
from . import library, manual

FILM = "concept/film"  # 개념 영상의 장면 id

PRINCIPLES = """# 영상의 원칙
1. 어긋남에서 시작한다: 짐작한 값과 실제 값이 다른 자리, 또는 당연해 보이는데 이유를 모르는 자리. 5초 안에 물음이 보인다.
2. 그림 하나를 고르고(picture) 끝까지 그 그림을 변형한다. 화면을 비우고 새로 그리는 것은 많아야 한 번.
3. 장마다 새 생각은 하나. 장의 why 는 "그래서 무엇이 납득되나". 결과만 보여 주는 장은 쓰지 않는다.
4. 숫자가 먼저, 기호는 나중. 식은 그림의 길이·넓이·각도·개수가 옮겨 가서 된다(formula 의 from 에 어디서 오는지). 그림 없이 식이 먼저 나오지 않는다.
   설명의 글에 교재 공식이 있으면 law 로 고른다. 첫 그림이 나온 뒤 맨 위 가운데에 그 식을 띄우고, 조각마다 그림의 무엇인지 같은 색으로 짚는다(무엇을 곱하고 무엇의 넓이인지). 그 식은 끝까지 남긴다.
5. 값 하나를 움직여 관계가 그대로인지 흔들어 본다.
6. 마지막 장은 첫 장의 물음으로 돌아가 답을 확인한다.
7. 물리와 수학이 맞아야 한다. 화살표 방향, 부호, 합이 0 이 되어야 하는 것, 숫자를 facts 로 검산한다.
8. 입체(space)는 높이나 깊이가 뜻을 가질 때만.
9. say 는 자막이다. 장마다 한 문장(40자 안팎, 꼭 필요하면 둘), 그 순간 화면에서 보이는 것을 가리켜 말한다. 어려운 낱말은 쓰지 않는다."""

PLAN_FORMAT = """{"question":"왜 …인가","picture":"끝까지 변형할 그림 하나","tools":["rotor"],"manim":["Brace"],
 "places":"화면의 어디에 무엇을 두나（예: 왼쪽 절반 그래프, 오른쪽 위 작은 그래프, 맨 위 가운데 식 한 줄）",
 "beats":[{"name":"장 이름","say":"자막","see":"이 장에서 화면에 보이는 것","why":"그래서 납득되는 것"}],
 "facts":["검산할 숫자나 사실"],"formula":[{"tex":"…","from":"그림의 무엇이 옮겨 가서"}],
 "law":{"tex":"맨 위에 둘 교재 공식 하나","parts":[["식의 조각","그림에서 같은 색인 것"]]}}"""

CODE_RULES = """# 코드 규칙
- `class Lesson(Film)` 하나(space 를 쓰면 `Film3D`)에 construct 를 씁니다.
- 대본의 장마다 `self.beat(이름, 자막)` 으로 시작합니다. 각 장에는 self.play 나 self.wait 가 있어야 합니다.
- 화면 글자는 12자 이하의 이름표만 둡니다. 위쪽 제목은 없고, 설명은 자막으로 합니다.
- 그림이 화면의 60% 이상을 씁니다. 화면은 16:9（가로 14.2, 세로 8 단위）이고, 밖으로 나가거나 겹치지 않게 놓습니다.
- 대본의 places 대로 자리를 나눠 한 자리에 하나만 둡니다. 이름표는 next_to 나 Tag 로 대상 옆에 두고, 새것이 들어올 자리의 글자는 먼저 치웁니다.
- 코드는 짧게: 180줄 안쪽, 10,000자 안쪽. 되풀이되는 것은 함수나 for 로 씁니다. 설명 주석은 쓰지 않습니다.
- 한 번에 하나만 움직이고, 움직임 뒤에 0.8~1.5초 쉽니다.
- 같은 값은 끝까지 같은 색입니다. law 가 있으면 `Formula` 하나에 조각으로 나눠 맨 위 가운데（y 3.2 쯤）에 두고, 조각과 그것이 가리키는 그림을 같은 색으로 칠하며 하나씩 짚습니다.
- 앞 장의 물체를 변형해 이어 갑니다. 지우고 다시 만들지 않습니다.
- manim 의 다른 기능도 자유롭게 씁니다. 다만 LaTeX 가 필요한 클래스(Tex, MathTex, DecimalNumber, Integer, 축의 include_numbers), 바깥 파일, 네트워크, os·subprocess 는 쓰지 않습니다.
- 코드만 답합니다."""


EDITS = """고칠 곳마다 아래 모양으로만 답합니다. 고치지 않는 코드는 다시 쓰지 않습니다.
위쪽에는 코드에 있는 줄을 그대로（줄 번호는 빼고）, 코드에서 한 곳만 가리키게 씁니다. 한 번에 고치는 줄은 짧게 나눕니다.
<<<<
원래 줄
====
새 줄
>>>>"""
_EDIT = re.compile(r"^<{4,}[^\n]*\n(.*?)^={4,}[^\n]*\n(.*?)^>{4,}", re.S | re.M)


def numbered(code: str) -> str:
    return "\n".join(f"{n:>3}| {line}" for n, line in enumerate(code.splitlines(), 1))


def apply(code: str, answer: str) -> str | None:
    """고칠 곳만 적은 답을 code 에 넣는다. 전체 코드로 답했으면 그것을. 넣을 것이 없으면 None."""
    answer = str(answer or "").replace("\r\n", "\n")
    edits = _EDIT.findall(answer)
    if not edits:
        return _code(answer)
    lines, done = code.splitlines(), 0
    for old, new in edits:
        old, new = ([re.sub(r"^ *\d+\| ?", "", x).rstrip() for x in part.rstrip("\n").split("\n")] for part in (old, new))
        while old and not old[0]:
            old.pop(0)
        hits = [i for i in range(len(lines) - len(old) + 1) if old and [x.rstrip() for x in lines[i:i + len(old)]] == old]
        if not hits and old:  # 들여쓰기를 빠뜨린 답: 빠진 만큼 새 줄에도 넣는다
            hits = [i for i in range(len(lines) - len(old) + 1) if [x.strip() for x in lines[i:i + len(old)]] == [x.strip() for x in old]]
            if len(hits) == 1:
                pad = lines[hits[0]][: len(lines[hits[0]]) - len(lines[hits[0]].lstrip()) - len(old[0]) + len(old[0].lstrip())]
                new = [pad + x if x else x for x in new]
        if len(hits) == 1:
            lines[hits[0]:hits[0] + len(old)] = new if new != [""] else []
            done += 1
    out = "\n".join(lines) + "\n"
    return out if done and out.strip() != code.strip() and _code(out) else None


def _unfence(text: str) -> str:
    """AI 답에서 코드만."""
    m = re.search(r"```[\w-]*[ \t]*\r?\n(.*?)\r?\n```", text, re.S)
    return (m.group(1) if m else text).strip()


def _code(text: str) -> str | None:
    """쓸 수 있는 장면 코드 아니면 None."""
    from .manim import usable
    code = _unfence(str(text or ""))
    return code if usable(code) else None


def _stage(ctx: dict, name: str) -> None:
    if ctx.get("stage"):
        ctx["stage"](name)


def _length(ctx: dict) -> str:
    return "개념 영상: 4~6장, 60~110초." if ctx.get("scene") == FILM else "문제 장면: 3~4장, 35~70초."


def _material(fig: dict, ctx: dict) -> str:
    return f"""# 만들 영상
{json.dumps({**(fig.get("brief") or {}), "alt": fig.get("alt") or ""}, ensure_ascii=False)}
길이: {_length(ctx)}

# 설명의 글（{prompts.DATA_ONLY}）
{ctx.get("about") or ""}"""


def plan_prompt(fig: dict, ctx: dict) -> str:
    lang = ctx.get("lang") or "한국어"
    return f"""설명 영상의 대본을 씁니다. 음성은 없고 자막만 있습니다. 아직 코드는 쓰지 않습니다.
question 이 비어 있거나 낱말뿐이면 아래 글에서 가장 이해가 안 되는 "왜"를 골라 물음으로 씁니다.
화면에 나올 글(자막, 이름표)은 {lang}로 씁니다.

{prompts.LEARNER}

{PRINCIPLES}

{_material(fig, ctx)}

tools 는 다음에서 필요한 것만 고릅니다: {", ".join(library.TOOLS)}
manim 은 이 그림을 움직이는 데 쓸 Manim 기능입니다. 아래에서 많아야 6개 고릅니다. 고른 것의 공식 설명이 코드를 쓰는 사람에게 갑니다.
{manual.index()}
law 는 교재 공식이 없으면 뺍니다. beats 의 see 와 why 는 한 문장씩, facts 는 많아야 5개로 짧게 씁니다.
아래 모양의 JSON만 답합니다.
{PLAN_FORMAT}"""


def _manual(plan: dict) -> str:
    """대본이 고른 Manim 기능의 공식 설명과 예제."""
    wanted = plan.get("manim") if isinstance(plan.get("manim"), list) else []
    out = [manual.basics()]
    pages = manual.pages(wanted)
    if pages:
        out.append(f"# 고른 기능의 공식 설명（예제의 Scene 은 여기서 Film 이다）\n{pages}")
    shown = manual.gallery(wanted)
    if shown:
        out.append("# 공식 예제（construct 의 몸통）\n" + "\n\n".join(f"```python\n{c}\n```" for c in shown))
    return "\n\n".join(out)


def code_prompt(plan: dict, ctx: dict) -> str:
    lang = ctx.get("lang") or "한국어"
    examples = "\n\n".join(f"```python\n{c}\n```" for c in library.examples(plan.get("tools")))
    return f"""아래 대본대로 Manim Community 장면 코드를 씁니다. 화면에 나오는 글자는 모두 {lang}로 씁니다.

# 대본
{json.dumps(plan, ensure_ascii=False)}

{_manual(plan)}

{library.guide()}

# 본보기（짜임과 손맛을 본받고 내용은 베끼지 않습니다）
{examples}

{CODE_RULES}"""


def make(fig: dict, ctx: dict) -> dict:
    """대본을 쓰고 그 대본으로 코드를 쓴다 → {"plan", "code"}."""
    ask = ctx["ask"]
    _stage(ctx, "plan")
    prompt = plan_prompt(fig, ctx)
    plan = None
    for _ in range(2):  # JSON 이 깨졌으면 한 번만 다시
        try:
            plan = engines.parse_json(ask(prompt))
            break
        except engines.EngineError:
            plan = None
    if not isinstance(plan, dict) or not isinstance(plan.get("beats"), list) or not plan["beats"]:
        raise RuntimeError(tr("画图的内容不对，没法用"))
    tools = plan.get("tools") if isinstance(plan.get("tools"), list) else []
    plan["tools"] = [t for t in tools if t in library.TOOLS]
    _stage(ctx, "code")
    prompt = code_prompt(plan, ctx)
    code = _code(ask(prompt)) or _code(ask(prompt + "\n\n앞의 답은 쓸 수 없었습니다. `class Lesson(Film)` 이 들어 있는 코드만, 180줄 안쪽으로 답합니다."))
    if not code:
        raise RuntimeError(tr("画图的内容不对，没法用"))
    return {"plan": plan, "code": code}


def fix(code: str, error: str, ctx: dict) -> str | None:
    """실행 오류를 보고 고친 코드. 못 쓰는 답이면 None."""
    about = manual.about_error(error, code)
    return apply(code, ctx["ask"](f"""아래 Manim 장면 코드를 실행하니 오류가 났습니다. 같은 내용을 보여 주도록 고칩니다. 오류 글의 lesson.py 줄 번호는 아래 코드의 줄 번호입니다.

{library.guide()}

{CODE_RULES}
{f"{chr(10)}# 관련된 Manim 공식 설명{chr(10)}{about}{chr(10)}" if about else ""}
# 오류
{error}

# 코드
{numbered(code)}

# 답하는 법
{EDITS}"""))


def review(code: str, plan: dict, seen: dict, out_dir: Path, ctx: dict) -> str | None:
    """예행연습의 화면（sheet）과 남은 문제（issues）를 보고 고친 코드. 고칠 것이 없으면 None.
    sheet 는 study/work 로 옮겨 쓰고 지운다."""
    name = seen.get("sheet")
    sheet = None
    if name and (Path(out_dir) / name).is_file():
        work = Path(out_dir).parent / "work"
        work.mkdir(parents=True, exist_ok=True)
        sheet = work / name
        shutil.move(str(Path(out_dir) / name), sheet)
    try:
        issues = seen.get("issues") or []
        look = ctx["see"](sheet) if sheet and ctx.get("see") else None
        if not look and not issues:
            return None
        view = (f"{look[0]}\n그림은 영상의 장마다 가운데와 끝 화면을 모은 것입니다." if look
                else "화면 그림은 볼 수 없습니다. 아래 검사 결과와 코드로 판단합니다.")
        prompt = f"""설명 영상의 예행연습 화면을 살핍니다. 사람이 보고 이해가 되는지를 봅니다.
{view}

먼저 볼 것: 대본의 question 에 대한 이유가 그림만으로 보이는가. 결과만 나타나는 장, 그림 없이 식만 뜨는 장은 앞 그림에서 이어지게 고칩니다.
그다음 볼 것: 물리나 숫자가 틀림, 대본의 see 와 다른 장, 무엇의 이름인지 알 수 없는 글자, 너무 작은 그림, 빈 화면.
글자끼리 조금 겹치던 것은 앱이 이미 옮겼습니다. 옮기지 못한 것만 "남은 문제"에 있으니 모두 고칩니다: 먼저 나온 글자를 치우거나, 그림을 옮기거나, 자리를 나눕니다.
취향만 다른 것은 고치지 않습니다. 고칠 것이 없으면 `OK` 만 답합니다.

{library.guide()}

{CODE_RULES}

# 대본
{json.dumps(plan, ensure_ascii=False)}

# 남은 문제（beat 는 1부터 센 장 번호, at 과 dur 는 초, 자리는 화면 좌표）
{json.dumps(issues, ensure_ascii=False)}

# 코드
{numbered(code)}

# 답하는 법
{EDITS}"""
        return apply(code, ctx["ask"](prompt, look[1] if look else []))
    finally:
        if sheet:
            sheet.unlink(missing_ok=True)


def tidy(code: str, issues: list[dict], ctx: dict) -> str | None:
    """남은 자리 문제만 고친다（그림은 보지 않는다）."""
    return apply(code, ctx["ask"](f"""설명 영상의 Manim 장면 코드에서 아래 자리 문제만 고칩니다. 내용과 움직임은 그대로 둡니다.
화면은 가로 -7 ~ 7, 세로 -3.8 ~ 3.8 안에 글자를 둡니다. 먼저 나온 글자를 치우거나, 빈자리로 옮기거나, 그림을 줄입니다.

# 문제（beat 는 장 번호, at 과 dur 는 초, 자리는 화면 좌표）
{json.dumps(issues, ensure_ascii=False)}

# 코드
{numbered(code)}

# 답하는 법
{EDITS}"""))
