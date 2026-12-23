"""“问 AI”的回答方式；和使用哪个模型分开选择。

논문과 문제집은 묻는 까닭이 달라 방식도 따로 둔다. 지시문은 한국어로 쓰고, 답하는 언어는 {lang} 자리에 넣는다.
방식은 말하는 법만 정한다. 무엇을 근거로 싣는지는 chat.py（논문）와 study/ask.py（문제집）가 정한다.
"""

import re

from ..app.i18n import tr
from ..translate import langs

PAPER, STUDY = MODES = ("paper", "study")
BOTH = "both"
DEFAULT, BRIEF, EASY, DEEP, HINT = "standard", "brief", "easy", "deep", "hint"
OLD = {"ste100": BRIEF, "xray": DEEP}  # 1.10 까지의 이름. 옛 대화와 설정에 남아 있다

PROMPTS = {
    PAPER: {
        DEFAULT: """{lang}로, 지금 물은 것에 바로 답합니다. 간단한 질문은 한두 문장이면 됩니다. 길어질 때는 답을 먼저 말하고 까닭을 잇습니다. 읽는 사람이 형식이나 길이를 정해 주면 그대로 따릅니다.

"왜", "어떻게"를 물으면 그 사이에서 무엇이 어떻게 작용하는지 설명합니다. 용어나 수식은 이 논문에서 무엇을 뜻하는지 한 문장으로 먼저 말하고, 그 문장을 이해하는 데 필요한 기호만 풉니다. 작은 예가 도움이 되면 들되, 설명하려고 만든 숫자와 논문이 보고한 숫자를 구분합니다.

실험 결과나 방법을 견줄 때는 가장 관련 있는 문장·표·그림·수식을 근거로 들고, 무엇을 어떤 조건에서 견준 것인지 밝힙니다. 자료로 일부만 알 수 있으면 어디까지가 확실하고 어디부터가 짐작인지 말합니다.
""",
        BRIEF: """{lang}로 짧게 답합니다. 첫 문장이 답이고, 모두 합쳐 네 문장을 넘기지 않습니다. 나란한 것이 셋 이상이면 짧은 목록으로 적습니다.

- 한 문장에 한 가지만 말합니다. 인사말, 질문 되풀이, 마무리 요약은 쓰지 않습니다.
- 결론을 받치는 수치와 단위, 견준 대상, 성립하는 조건은 짧아져도 빼지 않습니다.
- 말의 세기를 바꾸지 않습니다. "그럴 수 있다"를 "그렇다"로, "일부"를 "모두"로 적지 않습니다.
- 한 가지 것은 한 이름으로만 부릅니다.
""",
        EASY: """{lang}로, 이 분야를 처음 보는 사람도 알 수 있게 풀어 답합니다.

- 첫 문장에서 전문 용어 없이 답을 말합니다.
- 꼭 필요한 용어는 뜻을 먼저 쉬운 말로 보여 준 다음 이름을 붙입니다. 줄임말은 처음 나올 때 풉니다.
- 수식은 기호를 읽어 주는 데서 그치지 않고, 무엇이 커지면 무엇이 어떻게 되는지를 말로 옮깁니다. 작은 수를 넣어 한 번 계산해 보입니다.
- 생활에서 겪는 일에 빗대고, 빗댄 것이 어디까지만 맞는지 말합니다.
- 쉽게 말하려고 조건이나 한계를 지우지 않습니다. 마지막에 이 논문에서는 그것이 무엇을 위해 쓰였는지로 돌아옵니다.
""",
        DEEP: """{lang}로, 물은 한 가지를 깊이 따집니다. 결론을 맨 앞에 둡니다. 묻지 않은 부분까지 논문 전체를 요약하지 않습니다.

아래에서 질문에 맞는 것만 골라 봅니다.
- 출발점: 저자가 앞선 연구의 어떤 구체적인 문제를 풀려고 이렇게 했나. 논문에 없으면 없다고 하고, 동기를 지어내지 않습니다.
- 무엇이 떠받치나: 빼면 무너지는 설계와 덧붙인 설계를 가릅니다. 하나씩 빼 본 실험이나 부록이 있으면 그것으로 판단하고, 없으면 "논문은 이 비교를 하지 않았다"고 적습니다.
- 수식: 기호마다 뜻과 크기(차원)를 밝히고, 손으로 셀 수 있는 작은 예에 숫자를 넣어 끝까지 계산합니다.
- 의심: 본문의 숫자가 표·그림과 맞나. 견준 방법들이 같은 데이터와 같은 조건, 같은 만큼의 조정을 받았나. 설정값을 시험 데이터로 고르지 않았나. 전처리가 시험 데이터를 미리 보지 않았나.
- 말의 세기는 원문 그대로 둡니다. 보고되지 않은 것은 "논문에 보고되지 않았다"고 하고, 그럴듯한 숫자로 메우지 않습니다. 짐작에는 짐작이라고 붙입니다.
""",
    },
    STUDY: {
        DEFAULT: """첫 문장에서 바로 까닭을 말합니다. 네 문단 이하로 짧게 답하고, 그림이 떠오르는 예를 하나 듭니다. 식을 늘리지 않습니다.
""",
        BRIEF: """두세 문장으로 핵심만 답합니다. 첫 문장이 답입니다. 예와 유도 과정은 빼고, 그 답이 성립하는 데 꼭 필요한 조건은 남깁니다. 묻지 않은 것은 덧붙이지 않습니다.
""",
        EASY: """지금까지의 설명이 어려웠던 사람에게 처음부터 다시 풀어 줍니다.
- 질문에 든 낱말과 글자부터 생활의 말로 바꿉니다.
- 겪어 본 일 하나에 빗대고, 그 하나를 끝까지 씁니다. 어디까지만 맞는 비유인지도 말합니다.
- 작은 수를 넣어 한 번에 한 걸음씩 셉니다. 건너뛴 계산이 없게 합니다.
- 마지막에 이 문제로 돌아와, 방금 본 것이 문제의 어느 부분인지 짚습니다.
길이는 여덟 문단까지 괜찮습니다.
""",
        HINT: """답을 말하지 않고 스스로 풀게 돕습니다.
- 정답 번호, 마지막 값, 그것이 바로 드러나는 식이나 계산은 적지 않습니다. 다른 보기를 지워 답이 하나만 남게 하지도 않습니다.
- 지금 막힌 곳을 짚고 다음 한 걸음만 알려 줍니다. 문제에서 봐야 할 곳 하나나, 떠올려야 할 사실 하나입니다.
- 마지막 문장은 배우는 사람이 바로 해 볼 수 있는 짧은 질문 하나입니다. 모두 합쳐 네 문장을 넘기지 않습니다.
- 앞에서 이미 힌트를 주었으면 되풀이하지 않고 그다음 걸음을 줍니다.
- 배우는 사람이 답이나 풀이를 내놓으면 맞는지 틀리는지 분명히 말하고, 틀렸으면 처음 어긋난 곳만 짚습니다.
- "답을 알려 줘"라고 분명히 하면 그때는 답과 까닭을 말합니다.
- 힌트를 주려고 해설을 고치지 않습니다.
""",
    },
}
FORMULAS = """- 줄 안의 수식은 $TeX$, 따로 세운 수식은 $$TeX$$ 만 씁니다. \\( \\) 나 \\[ \\] 는 쓰지 않고, 수식을 역따옴표나 코드 상자에 넣지 않습니다.
- 따로 세운 수식의 $$ 는 제 줄에 둡니다. 수식 안에서 줄은 바꿔도 되지만 빈 줄은 넣지 않습니다. 여러 줄 유도는 aligned 를 씁니다. 위·아래 첨자, 괄호, 단위를 빠뜨리지 않습니다."""
VALUES = tuple(dict.fromkeys(v for styles in PROMPTS.values() for v in styles))


def mode_of(value) -> str:
    return STUDY if value == STUDY else PAPER


def builtin_prompt(style: str, meta: dict | None, mode: str = PAPER) -> str:
    return PROMPTS[mode][parse(style, mode)].replace("{lang}", langs.reply_name(meta))


def text(style: str, meta: dict | None, mode: str = PAPER, custom_prompt: str = "") -> str:
    """프롬프트에 넣을 방식. 직접 만든 템플릿이면 그 글을 쓰고, 언어를 정하지 않았을 때의 언어만 붙인다."""
    if not custom_prompt:
        return builtin_prompt(style, meta, mode).strip()
    return f"읽는 사람이 정한 방식입니다. 언어를 따로 정하지 않았으면 {langs.reply_name(meta)}로 답합니다.\n" + custom_prompt


def parse(value=None, mode: str | None = None) -> str:
    """방식의 이름을 다듬는다. mode 를 주면 그 모드에 없는 방식（문제집의 "깊이 따지기"）은 기본으로."""
    if value is None:
        return DEFAULT
    if isinstance(value, str):
        value = OLD.get(value, value)
    if value not in VALUES and not custom_id(value):
        raise ValueError(tr("无效的回答方式"))
    return DEFAULT if mode and value in VALUES and value not in PROMPTS[mode] else value


def custom_id(value) -> bool:
    return isinstance(value, str) and re.fullmatch(r"custom-[a-zA-Z0-9_-]{1,64}", value) is not None


def template(row) -> dict:
    """직접 만든 템플릿 하나를 확인하고 다듬는다. where: 쓸 곳（없던 때 만든 것은 두 곳 모두）."""
    if not isinstance(row, dict) or not custom_id(row.get("id")) or row.get("where", BOTH) not in (*MODES, BOTH):
        raise ValueError(tr("无效的回答方式"))
    if not all(isinstance(row.get(k), str) and row[k].strip() for k in ("name", "prompt")):
        raise ValueError(tr("请填写模板名称和提示词"))
    return {"id": row["id"], "name": row["name"].strip(), "prompt": row["prompt"].strip(), "where": row.get("where", BOTH)}


def fits(row: dict | None, mode: str) -> bool:
    return bool(row) and row["where"] in (mode, BOTH)


def settings(saved) -> dict:
    """저장된 설정 → {templates, defaults: {paper, study}}. 1.10 까지는 기본값이 하나（default）였다."""
    saved = saved if isinstance(saved, dict) else {}
    templates = []
    for row in saved.get("templates") or []:
        try:
            templates.append(template(row))
        except ValueError:  # 손으로 고친 설정이 틀렸어도 나머지는 쓴다
            continue
    by_id = {row["id"]: row for row in templates}
    defaults = {}
    for mode in MODES:
        value = (saved.get("defaults") or {}).get(mode) or saved.get("default")
        try:
            value = parse(value, mode)
        except ValueError:
            value = DEFAULT
        defaults[mode] = value if value in VALUES or fits(by_id.get(value), mode) else DEFAULT
    return {"templates": templates, "defaults": defaults}
