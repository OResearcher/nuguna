"""설명 영상을 만드는 흐름: brief → 대본（plan） → 코드 → 렌더가 실패하면 고치기 → 화면을 보고 살피기. 렌더는 manim.py.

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
from . import library

FILM = "concept/film"  # 개념 영상의 장면 id

PRINCIPLES = """# 영상의 원칙
1. 어긋남에서 시작한다: 짐작한 값과 실제 값이 다른 자리, 또는 당연해 보이는데 이유를 모르는 자리. 5초 안에 물음이 보인다.
2. 그림 하나를 고르고(picture) 끝까지 그 그림을 변형한다. 화면을 비우고 새로 그리는 것은 많아야 한 번.
3. 장마다 새 생각은 하나. 장의 why 는 "그래서 무엇이 납득되나". 결과만 보여 주는 장은 쓰지 않는다.
4. 숫자가 먼저, 기호는 나중. 식은 그림의 길이·넓이·각도·개수가 옮겨 가서 된다(formula 의 from 에 어디서 오는지). 그림 없이 식이 먼저 나오지 않는다.
5. 값 하나를 움직여 관계가 그대로인지 흔들어 본다.
6. 마지막 장은 첫 장의 물음으로 돌아가 답을 확인한다.
7. 물리와 수학이 맞아야 한다. 화살표 방향, 부호, 합이 0 이 되어야 하는 것, 숫자를 facts 로 검산한다.
8. 입체(space)는 높이나 깊이가 뜻을 가질 때만.
9. say 는 자막이다. 장마다 한 문장(40자 안팎, 꼭 필요하면 둘), 그 순간 화면에서 보이는 것을 가리켜 말한다. 어려운 낱말은 쓰지 않는다."""

PLAN_FORMAT = """{"question":"왜 …인가","picture":"끝까지 변형할 그림 하나","tools":["rotor"],
 "beats":[{"name":"장 이름","say":"자막","see":"이 장에서 화면에 보이는 것","why":"그래서 납득되는 것"}],
 "facts":["검산할 숫자나 사실"],"formula":[{"tex":"…","from":"그림의 무엇이 옮겨 가서"}]}"""

CODE_RULES = """# 코드 규칙
- `class Lesson(Film)` 하나(space 를 쓰면 `Film3D`)에 construct 를 씁니다.
- 대본의 장마다 `self.beat(이름, 자막)` 으로 시작합니다. 각 장에는 self.play 나 self.wait 가 있어야 합니다.
- 화면 글자는 12자 이하의 이름표만 둡니다. 위쪽 제목은 없고, 설명은 자막으로 합니다.
- 그림이 화면의 60% 이상을 씁니다. 화면은 16:9（가로 14.2, 세로 8 단위）이고, 밖으로 나가거나 겹치지 않게 놓습니다.
- 한 번에 하나만 움직이고, 움직임 뒤에 0.8~1.5초 쉽니다.
- 같은 값은 끝까지 같은 색입니다.
- 앞 장의 물체를 변형해 이어 갑니다. 지우고 다시 만들지 않습니다.
- LaTeX 가 필요한 클래스(Tex, MathTex, DecimalNumber, Integer, 축의 include_numbers), 바깥 파일, 네트워크, os·subprocess 는 쓰지 않습니다.
- 코드만 답합니다."""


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
    return "개념 영상: 5~7장, 60~120초." if ctx.get("scene") == FILM else "문제 장면: 3~5장, 25~50초."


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
아래 모양의 JSON만 답합니다.
{PLAN_FORMAT}"""


def code_prompt(plan: dict, ctx: dict) -> str:
    lang = ctx.get("lang") or "한국어"
    examples = "\n\n".join(f"```python\n{c}\n```" for c in library.examples(plan.get("tools")))
    return f"""아래 대본대로 Manim Community 장면 코드를 씁니다. 화면에 나오는 글자는 모두 {lang}로 씁니다.

# 대본
{json.dumps(plan, ensure_ascii=False)}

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
    code = _code(ask(code_prompt(plan, ctx)))
    if not code:
        raise RuntimeError(tr("画图的内容不对，没法用"))
    return {"plan": plan, "code": code}


def fix(code: str, error: str, ctx: dict) -> str | None:
    """렌더 오류를 보고 고친 코드. 못 쓰는 답이면 None."""
    return _code(ctx["ask"](f"""아래 Manim 장면 코드가 렌더에서 실패했습니다. 같은 내용을 보여 주도록 고친 코드 전체만 답합니다.

{library.guide()}

{CODE_RULES}

# 오류
{error}

# 코드
{code}"""))


def review(code: str, plan: dict, result: dict, out_dir: Path, ctx: dict) -> str | None:
    """렌더한 화면（sheet）과 기계 검사（warns）를 보고 고칠 코드. 고칠 것이 없으면 None.
    sheet 는 study/work 로 옮겨 쓰고 지운다."""
    name = result.get("sheet")
    sheet = None
    if name and (Path(out_dir) / name).is_file():
        work = Path(out_dir).parent / "work"
        work.mkdir(parents=True, exist_ok=True)
        sheet = work / name
        shutil.move(str(Path(out_dir) / name), sheet)
    try:
        warns = result.get("warns") or []
        look = ctx["see"](sheet) if sheet and ctx.get("see") else None
        if not look and not warns:
            return None
        seen = (f"{look[0]}\n그림은 영상의 장마다 중간과 끝 화면을 모은 것입니다." if look
                else "화면 그림은 볼 수 없습니다. 아래 검사 결과와 코드로 판단합니다.")
        prompt = f"""방금 렌더한 설명 영상을 살핍니다. 사람이 보고 이해가 되는지를 봅니다.
{seen}

먼저 볼 것: 대본의 question 에 대한 이유가 그림만으로 보이는가. 결과만 나타나는 장, 그림 없이 식만 뜨는 장은 앞 그림에서 이어지게 고칩니다.
그다음 볼 것: 물리나 숫자가 틀림, 대본의 see 와 다른 장, 겹침·잘림·너무 작음, 빈 화면.
취향만 다른 것은 고치지 않습니다.
고칠 것이 없으면 `OK` 만 답합니다. 있으면 고친 코드 전체만 답합니다.

{library.guide()}

{CODE_RULES}

# 대본
{json.dumps(plan, ensure_ascii=False)}

# 기계 검사（beat 는 1부터 센 장 번호）
{json.dumps(warns, ensure_ascii=False)}

# 코드
{code}"""
        fixed = _code(ctx["ask"](prompt, look[1] if look else []))  # "OK" 는 코드가 아니라 None
        return fixed if fixed and fixed != code.strip() else None
    finally:
        if sheet:
            sheet.unlink(missing_ok=True)
