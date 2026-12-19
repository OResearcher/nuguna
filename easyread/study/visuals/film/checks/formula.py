"""식이 글자 그대로 찍히거나 그리기에서 터지는 것을 잡는다. 대본의 식(at="script")과 실행 중에 만든 식(at="seen")."""
from __future__ import annotations

import re
from functools import lru_cache

from ..model import Issue
from . import Subject, add

_CONTROL = {"\t": "t", "\f": "f", "\b": "b", "\r": "r", "\v": "v", "\a": "a"}
# 안이 글자(수식이 아닌 것)인 명령
_WORDS = re.compile(r"\\(?:text\w*|mathrm|operatorname\*?|mbox|begin|end|color|textcolor|hspace|vspace)\s*\{[^{}]*\}")
_LABEL = re.compile(r"_\s*(?:\{[^{}]*\}|\\[A-Za-z]+|.)")  # 아래첨자는 이름표라 V_{in} 처럼 쓴다
# 명령 이름이지만 변수를 나란히 쓴 것일 수도 있어 말하지 않는다
_AMBIGUOUS = set("in to le ge ne pm mp ll gg Re Im Pr top mid rm bf it sf tt lt gt wr wp ni DD dd ast div mod deg det dim gcd inf ker sup lg".split())


@lru_cache(maxsize=512)
def _is_command(word: str) -> bool:
    from latex2mathml.converter import convert
    try:
        return "\\" + word not in convert("\\" + word + "{x}{x}")
    except Exception:  # noqa: BLE001  인자가 맞지 않아 터져도 아는 명령이다
        return True


def flaws(tex: str) -> list[str]:
    """식 하나에서 틀린 점들. 문장마다 무엇이 틀렸고 어떻게 고치는지."""
    control = next((c for c in tex if c in _CONTROL), None)
    if control:
        return [f"‘{tex!r}’ 에 제어 문자가 섞였습니다. 파이썬 문자열을 r\"…\" 로 써서 \\{_CONTROL[control]} 로 시작하는 명령이 살아 있게 하세요"]
    if not tex.strip():
        return ["빈 식이 있습니다. 식을 쓰거나 빼세요"]
    if re.search(r"[가-힣ㄱ-ㆎ]", tex):
        return [f"‘{tex}’ 식 안에 한글이 있습니다. 한글은 식에서 빼고 T 나 Tag 로 쓰세요"]
    found = []
    if re.search(r"(?<!\\)\$", tex):
        found.append(f"‘{tex}’ 의 $ 는 글자로 찍힙니다. $ 를 지우세요")
    bare = re.sub(r"\\[A-Za-z]+|\\.", " ", _LABEL.sub(" ", _WORDS.sub(" ", tex)))
    from latex2mathml import commands
    for word in dict.fromkeys(re.findall(r"[A-Za-z]{2,}", bare)):
        if word not in _AMBIGUOUS and "\\" + word not in commands.FUNCTIONS and _is_command(word):
            found.append(f"‘{tex}’ 의 ‘{word}’ 는 역슬래시가 빠져 글자로 찍힙니다. \\{word} 로 쓰세요")
    try:
        import ziamath
        from latex2mathml.converter import convert
        unknown = dict.fromkeys(re.findall(r"\\[A-Za-z]+", convert(tex)))
        for name in unknown:
            if name == "\\ct":
                found.append(f"‘{tex}’ 의 \\ct 는 그릴 수 없습니다. 색은 Formula 의 colors 로 줍니다")
            else:
                found.append(f"‘{tex}’ 의 {name} 는 모르는 명령이라 글자로 찍힙니다. 있는 LaTeX 수식 명령으로 바꾸세요")
        ziamath.Latex(tex, size=48).svg()
    except Exception as error:  # noqa: BLE001
        found.append(f"‘{tex}’ 는 그릴 수 없는 식입니다({type(error).__name__}). 괄호·인자·환경을 짝 맞게 닫으세요")
    return found


@add("formula", at="script")
def formula(s: Subject):
    if not s.script:
        return
    law = s.script.law
    rows = [(line.tex, line.node) for line in s.script.formulas]
    rows += [(t, "") for t in [law.get("tex"), *(p[0] for p in law.get("parts", []))] if t]
    for tex, node in dict(rows).items():
        for what in flaws(tex):
            yield Issue("formula", what, node=node)


@add("formula_seen", at="seen")
def formula_seen(s: Subject):
    for tex, line in dict(getattr(s.seen, "formulas", None) or []).items():
        for what in flaws(tex):
            yield Issue("formula", f"lesson.py {line}번째 줄: {what}")
