"""세 개의 서로 다른 일차 인수를 갖는 역라플라스 문제를 유리수로 푼다."""
from __future__ import annotations

import re
from fractions import Fraction

from . import narrative, write

_FORM = re.compile(
    r"(?:F\(s\)=)?\\(?:d|t)?frac\{\(s\+([1-9]\d?)\)\(s\+([1-9]\d?)\)\}"
    r"\{s\(s\+([1-9]\d?)\)\(s\+([1-9]\d?)\)\}(?:의)?역라플라스변환(?:은|을구하시오)?[?.]?"
)
_NUM = r"\d{1,6}(?:\.\d{1,6})?"
_TERM = rf"([+-])({_NUM})?e\^\{{-([1-9]\d?)t\}}"
_CHOICE = re.compile(rf"([+-]?{_NUM})" + _TERM * 2)


def _clean(s):
    return re.sub(r"\s+|\\(?:left|right|,)|\$", "", write._str(s)).replace("−", "-")


def _parse(s):
    m = _CHOICE.fullmatch(_clean(s))
    if not m:
        return None
    a, sign, b, p, other, c, q = m.groups()
    if p == q:
        return None
    return {0: Fraction(a), int(p): Fraction(sign + (b or "1")), int(q): Fraction(other + (c or "1"))}


def _solve(problem):
    match = _FORM.fullmatch(_clean(problem.get("text")))
    choices = problem.get("choices")
    if not match or not isinstance(choices, list) or not 2 <= len(choices) <= 6:
        return None
    u, v, p, q = map(int, match.groups())
    if p == q or {p, q} & {u, v}:
        return None
    rates = (0, p, q)
    rows = []
    for r in rates:
        x, y = (k - r for k in rates if k != r)
        num, den = (u - r) * (v - r), x * y
        rows.append((x, y, num, den, Fraction(num, den)))
    answer = dict(zip(rates, (row[-1] for row in rows)))
    parsed = [_parse(s) for s in choices]
    if None in parsed or parsed.count(answer) != 1:
        return None
    no = parsed.index(answer) + 1
    book = narrative._book_answer(problem)
    if book and ((book["no"] and book["no"] != no) or (book["text"] and _parse(book["text"]) != answer)):
        return None
    return u, v, p, q, rows, parsed, {"no": no, "text": choices[no - 1]}


def _value(f):
    # 보기와 정확히 일치한 유한 소수만 들어온다.
    return f"{float(f):.6f}".rstrip("0").rstrip(".")


def build(problem):
    """정확히 한 보기가 계산과 일치할 때만 공통 해설 형식으로 돌려준다."""
    solved = _solve(problem)
    if not solved:
        return None
    u, v, p, q, rows, choices, mine = solved
    no = mine["no"]
    formula = "$" + _clean(mine["text"]) + "$"
    a, b, c = [_value(r[-1]) for r in rows]
    pieces = rf"\frac{{A}}{{s}}+\frac{{B}}{{s+{p}}}+\frac{{C}}{{s+{q}}}"
    identity = f"(s+{u})(s+{v})=A(s+{p})(s+{q})+Bs(s+{q})+Cs(s+{p})"
    scenes, steps, recall, figures = [], {}, [], {}

    def add(sid, title, question, body, reason, conclusion, eq="", fig=None, ask=""):
        scenes.append({"n": len(scenes) + 1, "id": sid, "title": title, "idea": title, "body": body, "eq": eq})
        steps[sid] = {"question": question, "reason": reason, "conclusion": conclusion, "more": ""}
        if fig:
            figures[sid] = fig
        if ask:
            recall.append({"n": len(scenes), "name": title, "plan": question, "ask": ask, "answer": reason})

    add("answer", "시간의 식", "어떤 값을 되찾는 문제일까요?", [
        f"정답은 {no}번이에요. {formula}",
        "시간을 하나 고를 때마다 값이 하나씩 정해지는 규칙을 함수라고 해요. 시간을 $t$라고 쓰면 그때의 값은 $f(t)$예요. $f(2)$는 시간 자리에 2를 넣어 얻은 값이에요.",
        "이 규칙을 계산하기 편하게 바꿔 적는 방법이 라플라스 변환이에요. 바꾼 쪽의 입력은 $s$, 결과는 $F(s)$라고 써요. 두 함수 이름 뒤의 괄호는 입력을 알려 줘요. 곱하기로 읽으면 안 돼요.",
    ], "‘역’은 그 변환을 거꾸로 따라간다는 뜻이에요.", "주어진 $F(s)$를 보고 원래 시간에 따른 값 $f(t)$를 찾아요.")
    add("pairs", "변환표 읽기", "복잡한 분수에서 어떤 모양을 찾으면 될까요?", [
        "시간이 지나도 1인 값은 바꾸면 $1/s$가 돼요. 반면 1에서 시작해 매초 같은 비율로 줄어드는 값은 분수 아래쪽인 분모에 숫자가 더 붙어요.",
        "0보다 작은 수를 음수라고 해요. $-2$는 0에서 왼쪽으로 두 칸 간 수예요. 여기에 2를 더하면 0으로 돌아와요.",
        "예를 들어 $1/(s+2)$의 짝은 $e^{-2t}$예요. $e$는 약 2.718인 수예요. 오른쪽 위 작은 수가 2이면 두 번 곱하고, 0이면 1이에요. 마이너스가 붙으면 곱한 값으로 1을 나눠요.",
        r"$t=1$이면 $e^{-2}=1/(e\times e)$라서 약 0.135가 남아요. 이 문제에서는 시간이 0일 때부터의 변환표를 써요.",
    ], "분모에 더한 수가 클수록 같은 시간이 지난 뒤에 더 작은 비율이 남아요.",
        f"$s$, $s+{p}$, $s+{q}$가 각각 분모인 세 조각을 만들면 표에서 읽을 수 있어요.",
        fig={"kind": "table", "head": ["주어진 모양", "시간에 따른 값"], "rows": [
            ["$1/s$", "$1$"], *[[f"$1/(s+{r})$", f"$e^{{-{r}t}}$"] for r in (p, q)]]},
        ask="분모의 숫자는 시간이 지날 때 어떤 차이를 만들까요?")
    add("split", "세 분수로 나누기", "표의 세 줄을 어떻게 한 식으로 묶을까요?", [
        "수 뒤에 묶음을 붙이면 여기서는 곱해요. 예를 들어 $2(s+1)$에 $s=3$을 넣으면 $2$ 곱하기 $4$예요. 아래 식의 $A$, $B$, $C$도 각각 수 하나를 가리켜요.",
        "변환은 각 조각에 곱한 수와 조각끼리의 덧셈을 그대로 유지해요. 그래서 각 줄에 얼마씩 곱하면 원래 분수가 되는지 찾으면 돼요. 이렇게 작은 분수들의 합으로 나누는 걸 부분분수 분해라고 해요.",
    ], "세 분수의 분모를 맞춰 더했을 때 처음 분수와 같아지면 시간 쪽도 같은 비율로 더할 수 있어요.",
        "이제 세 수를 하나씩 가려낼 방법이 필요해요.", "F(s)=" + pieces)
    add("clear", "분모 없애기", "왜 분모부터 없애야 할까요?", [
        f"양쪽에 $s(s+{p})(s+{q})$를 곱해요. $A/s$에서는 $s$가 약분되고 나머지 두 묶음만 남아요. 다른 두 분수도 자기 분모만 지워져요.",
        "원래 분수에서 0으로 나눌 수는 없어요. 이제 양쪽은 더하기와 곱하기만 남은 식이에요. 두 값은 끊김 없이 변하고 바로 옆에서 늘 같으니 원래 분모가 0이 되는 자리에서도 같아요. 그래서 이 새 식에만 그 수를 넣어요.",
        "오른쪽에서 더하는 세 덩어리를 각각 항이라고 해요. 두 항에 공통으로 곱해진 묶음을 0으로 만들면 어떤 일이 생길까요? 그 두 항이 사라지고 하나만 남아요.",
    ], "오른쪽에서 더하는 세 덩어리를 항이라고 해요. 두 항에 공통으로 곱해진 묶음이 0이 되도록 입력을 골라요.",
        f"분모를 없앤 식에 $0$, $-{p}$, $-{q}$를 차례로 넣어 한 수씩 남겨요.", identity,
        ask="두 항을 한꺼번에 없애려면 어떤 수를 넣을까요?")
    for i, (name, r, row) in enumerate(zip("ABC", (0, p, q), rows)):
        left, right, num, den, value = row
        factor = f"s+{r}" if r else "s"
        sign = ""
        if num < 0 and den < 0:
            sign = "두 음수를 나누면 양수예요. 나눈 답에 음수인 나누는 수를 다시 곱해야 처음의 음수가 되기 때문이에요."
        elif den * num < 0:
            sign = "두 수 중 하나에만 마이너스가 있으니 나눈 답도 음수예요."
        add(f"part-{name.lower()}", f"{name} 구하기", f"$s={-r}$일 때 왜 ${name}$만 남을까요?", [
            f"${factor}=0$이에요. 오른쪽에서 이 묶음이 없는 항은 ${name}$이 들어간 항 하나예요.",
            rf"왼쪽은 $({u-r})\times({v-r})={num}$이에요. 오른쪽에서 ${name}$에 곱해진 수는 $({left})\times({right})={den}$이에요.",
            f"${name}$ 앞에 곱해진 수가 ${den}$이므로 양쪽을 이 수로 나눠요. {sign}".strip(),
        ], f"${factor}$ 때문에 다른 두 항은 0이 되고 $({den})\\times {name}={num}$만 남아요.",
            f"${name}={_value(value)}$예요.", rf"{name}=\frac{{{num}}}{{{den}}}={_value(value)}",
            ask=f"$s={-r}$일 때 어떻게 ${name}$만 구할 수 있나요?" if i == 1 else "")
    duration = 5 / min(p, q)
    exprs = [a, f"({b})*exp(-{p}*x)", f"({c})*exp(-{q}*x)"]
    items = [{"type": "curve", "expr": expr, "from": 0, "to": duration, "role": role, "label": label}
             for expr, role, label in zip([*exprs, "+".join(exprs)], "abct", ["A항", "B항", "C항", "합"])]
    add("measure", "세 값 더하기", "세 조각이 시간에 따라 어떻게 합쳐질까요?", [
        f"표의 세 줄에 앞에서 구한 수를 곱해요. A항은 ${a}$로 일정해요. B항은 $({b})e^{{-{p}t}}$, C항은 $({c})e^{{-{q}t}}$예요.",
        f"처음에는 줄어드는 두 모양도 각각 1이라서 $({a})+({b})+({c})=1$이에요. 시간이 충분히 지나면 두 조각이 0에 가까워져 ${a}$만 남아요.",
    ], "각각 변환표의 짝을 읽고 앞에 곱해진 수를 유지한 채 더해요.", f"세 값을 더한 식이 {no}번 {formula}예요.",
        fig={"kind": "graph", "alt": f"세 항의 합은 1에서 시작해 {a}에 가까워져요.",
             "x": {"label": "시간 t", "max": duration, "ticks": [round(duration * i / 4, 3) for i in range(1, 5)]},
             "y": {"label": "값", "max": max(1, float(a)), "ticks": [1]}, "items": items},
        ask="분수 앞의 세 수를 시간 쪽에서 어떻게 쓰나요?")
    why = []
    for i, other in enumerate(choices, 1):
        if i != no:
            rate = next(k for k in sorted(choices[no - 1]) if other.get(k) != choices[no - 1][k])
            target = f"$e^{{-{rate}t}}$에 곱한 수" if rate else "시간이 지나도 남는 수"
            why.append(f"{i}번은 {target}가 ${_value(other.get(rate, 0))}$예요. 계산한 값은 ${_value(choices[no - 1][rate])}$예요.")
    add("check", "보기 대조", "다른 보기는 어디서 달라지나요?", why,
        "시작값이 같아도 각 조각의 크기가 다르면 중간 값이 달라질 수 있어요.",
        f"세 조각의 값과 부호가 모두 맞는 보기는 {no}번 하나예요.")
    raw = {"mine": mine, "scenes": scenes, "steps": recall, "end": len(scenes),
           "why": {"q": steps["measure"]["question"], "n": len(scenes) - 1}}
    return write.scenes(raw), write.outline(raw, len(scenes)), {
        "version": 1, "rule": "laplace.simple@1", "steps": steps, "figures": figures,
    }
