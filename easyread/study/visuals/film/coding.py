"""장면 코드를 쓰는 AI 에게 가는 글과 답 읽기. ctx 는 film/__init__.py.

고칠 때는 고칠 곳만 받는다(EDITS). 전체를 다시 쓰게 하면 그만큼 오래 걸리고 멀쩡하던 곳이 바뀐다.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from ....app.i18n import tr
from .. import library, manual
from .model import Issue, Script

CODE_RULES = """# 코드 규칙
- `class Lesson(Film)` 하나(space 를 쓰면 `Film3D`)에 construct 를 씁니다.
- 장은 대본의 차례와 이름 그대로 `self.beat(이름, 자막)` 으로 시작합니다. 하나도 빼거나 더하지 않습니다. 각 장에는 self.play 나 self.wait 가 있어야 합니다. 한 장이 12초를 넘으면 그림이 바뀌는 자리에서 `self.say` 로 지금 보이는 것을 이어 말합니다(대본에 있는 숫자와 기호만).
- 장마다 공용 그림의 변화는 하나입니다. 다음 장은 앞 장의 물체를 변형해 이어 갑니다. 지우고 다시 만들지 않습니다.
- 같은 자리에 새것이 들어올 때는 `self.play(self.put("자리", 물체))` 를 씁니다. 대본의 places 대로 자리를 나눕니다. law 가 있으면 `Formula` 하나에 조각으로 나눠 `self.put("law", …)` 로 맨 위에 두고, 조각과 그것이 가리키는 그림을 같은 색으로 칠하며 하나씩 짚습니다.
- facts 마다 그 값이 그림에 나타난 순간에 `self.measure("id", 값)` 을 부릅니다. 값은 화면의 물체에서 잽니다: `plane.p2c(dot.get_center())[0]`, `bar.width / K`. 계산식이나 tracker 값을 그대로 넣지 않습니다.
- 기호는 기호표(symbols)의 color 를 끝까지 씁니다. 같은 값은 끝까지 같은 색입니다.
- 지나간 길은 `TracedPath`, 식은 `Formula` 에 r"" 문자열로 씁니다. 색은 `colors=` 로 줍니다(`\\ct` 같은 앱 명령은 쓰지 않습니다).
- 화면 글자는 12자 이하의 이름표만 둡니다. 위쪽 제목은 없고, 설명은 자막으로 합니다. 이름표는 next_to 나 Tag 로 대상 옆에 둡니다.
- 그림이 화면의 60% 이상을 씁니다. 화면은 16:9(가로 14.2, 세로 8 단위)이고, 밖으로 나가거나 겹치지 않게 놓습니다.
- 코드는 짧게: 180줄 안쪽, 10,000자 안쪽. 되풀이되는 것은 함수나 for 로 씁니다. 설명 주석은 쓰지 않습니다.
- 한 번에 하나만 움직이고, 움직임 뒤에 0.8~1.5초 쉽니다.
- manim 의 다른 기능도 자유롭게 씁니다. 다만 LaTeX 가 필요한 클래스(Tex, MathTex, DecimalNumber, Integer, 축의 include_numbers), 바깥 파일, 네트워크, os·subprocess 는 쓰지 않습니다.
- 코드만 답합니다."""

EDITS = """고칠 곳마다 아래 모양으로만 답합니다. 고치지 않는 코드는 다시 쓰지 않습니다.
위쪽에는 코드에 있는 줄을 그대로(줄 번호는 빼고), 코드에서 한 곳만 가리키게 씁니다. 한 번에 고치는 줄은 짧게 나눕니다.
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
    from ..manim import usable
    code = _unfence(str(text or ""))
    return code if usable(code) else None


def _manual(wanted: list[str]) -> str:
    """대본이 고른 Manim 기능의 공식 설명과 예제."""
    out = [manual.basics()]
    pages = manual.pages(wanted)
    if pages:
        out.append(f"# 고른 기능의 공식 설명(예제의 Scene 은 여기서 Film 이다)\n{pages}")
    shown = manual.gallery(wanted)
    if shown:
        out.append("# 공식 예제(construct 의 몸통)\n" + "\n\n".join(f"```python\n{c}\n```" for c in shown))
    return "\n\n".join(out)


def _chapters(script: Script) -> str:
    return "\n".join(f'{n}. "{c.name}" — {c.say} — {c.change}' for n, c in enumerate(script.chapters(), 1))


def _plan(script: Script) -> str:
    return f"""# 장 (이 차례와 이름 그대로: 이름 — 자막 — 그림의 변화)
{_chapters(script)}

# 대본
{json.dumps(script.to_json(), ensure_ascii=False)}"""


def write(script: Script, ctx: dict) -> str:
    """대본대로 쓴 장면 코드. 쓸 수 없는 답이 두 번이면 RuntimeError."""
    examples = "\n\n".join(f"```python\n{c}\n```" for c in library.examples(script.tools))
    prompt = f"""아래 대본대로 Manim Community 장면 코드를 씁니다. 음성 없이 자막만 있는 영상입니다: 어두운 무대에서 그림 하나를 끝까지 변형해 이유가 눈에 보이게 합니다. 화면에 나오는 글자는 모두 {ctx.get("lang") or "한국어"}로 씁니다.

{_plan(script)}

{_manual(script.manim)}

{library.guide()}

# 본보기(짜임과 손맛을 본받고 내용은 베끼지 않습니다)
{examples}

{CODE_RULES}"""
    code = _code(ctx["ask"](prompt)) or _code(ctx["ask"](prompt + "\n\n앞의 답은 쓸 수 없었습니다. `class Lesson(Film)` 이 들어 있는 코드만, 180줄 안쪽으로 답합니다."))
    if not code:
        raise RuntimeError(tr("画图的内容不对，没法用"))
    return code


def mend(code: str, error: str, ctx: dict) -> str | None:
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


def review(code: str, script: Script, issues: list[Issue], sheet: Path | None, ctx: dict) -> str | None:
    """장의 경계 화면(sheet)과 찾은 문제를 보고 고친 코드. 고칠 것이 없으면 None."""
    look = ctx["see"](sheet) if sheet and ctx.get("see") else None
    if not look and not issues:
        return None
    view = (f"{look[0]}\n그림은 영상의 장마다 끝 화면을 모은 것입니다." if look
            else "화면 그림은 볼 수 없습니다. 아래 찾은 문제와 코드로 판단합니다.")
    return apply(code, ctx["ask"](f"""설명 영상의 시운전 화면을 살핍니다. 음성 없이 자막만 있는 영상이고, 사람이 보고 이해가 되는지를 봅니다.
{view}

차례로 봅니다.
① 대본의 question 에 대한 이유가 그림만으로 보이는가. 결과만 뜨는 장은 앞 그림에서 이어지게 고칩니다.
② 수식이 깨져 보이지 않는가.
③ 대본의 change 와 다른 장, 화살표 방향이나 부호가 틀린 것.
④ 무엇의 이름인지 알 수 없는 글자, 너무 작은 그림.
⑤ 아래 "찾은 문제"는 모두 고칩니다.
취향만 다른 것은 고치지 않습니다. 고칠 것이 없으면 `OK` 만 답합니다.

{library.guide()}

{CODE_RULES}

{_plan(script)}

# 찾은 문제(beat 는 1부터 센 장 번호, at 과 dur 는 초)
{json.dumps([i.to_json() for i in issues], ensure_ascii=False)}

# 코드
{numbered(code)}

# 답하는 법
{EDITS}""", look[1] if look else []))
