"""문제집 모드의 프롬프트: 쪽에서 문제 찾기, 채팅에 붙이는 문제 맥락. 해설 만들기는 board/prompt.py.

모델이 돌려주는 좌표는 0~1000 정수다. 저장 형식(비율 0~1)으로는 normalize.py가 바꾼다.
"""
from __future__ import annotations

import json

from .board.prompt import DATA_ONLY, LEARNER, WRITING, chat_rules


def look(mode: str, rel: str, text: str = "") -> str:
    """그림을 어떻게 보는지. mode는 engines.image_mode()의 값."""
    if mode == "claude":
        return f"먼저 파일 읽기 도구로 현재 폴더의 `{rel}` 그림을 보세요. 다른 파일은 읽지 않습니다."
    if mode == "attached":
        return "첨부한 그림을 보세요."
    return "이 모델은 그림을 볼 수 없습니다. 책에서 뽑은 글자만 보고 하세요. 글자 인식이 틀렸을 수 있습니다.\n<<<\n" + text[:12000] + "\n>>>"


def _json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


SCAN_FORMAT = """\
{"problems":[{
  "no":"4",
  "boxes":[[x0,y0,x1,y1]],
  "text":"문제 글. 수식은 $TeX$",
  "choices":["보기 1","보기 2"],
  "answer":{"no":2,"text":"둘째 보기의 글","box":[x0,y0,x1,y1]},
  "kind":"calc",
  "topic":"시정수",
  "source":"2023년 3회",
  "figure":false
}]}"""


def scan(page: int, see: str, topics: list[str], lang: str) -> str:
    """쪽 하나에서 문제를 찾는다."""
    known = f"이 책에서 이미 쓴 개념 이름: {_json(topics[:80])}. 같은 개념이면 이 이름을 그대로 씁니다.\n" if topics else ""
    return f"""\
문제집의 {page}쪽에서 문제를 찾아 주세요.
{see}
{DATA_ONLY}

규칙
- 읽는 순서로 적습니다. 여러 단이면 왼쪽 단을 위에서 아래로 다 읽은 다음 오른쪽 단입니다.
- 좌표는 그림의 왼쪽 위가 (0,0), 오른쪽 아래가 (1000,1000)인 정수입니다.
- boxes는 문제 번호부터 보기 끝까지만 감쌉니다. 정답과 풀이는 빼고, 딸린 그림은 넣습니다. 단이 나뉘면 상자를 나눕니다.
- 앞쪽에서 이어진 조각처럼 문제 번호가 없는 것과, 이 쪽에서 글이 끊겨 보기가 없는 문제는 빼고 적습니다.
- text와 choices는 책의 말 그대로 적습니다. 풀거나 고치지 않습니다. 보기의 번호(①)는 떼고 적습니다.
- answer는 이 쪽에 적혀 있는 정답만 적습니다. 없으면 {{"no":0,"text":"","box":null}}입니다. 풀어서 채우지 않습니다.
- kind: 숫자를 계산하면 calc, 원리를 따져서 고르면 think, 정해진 사실을 알아야 하면 memory.
- topic: 이 문제를 풀 때 꼭 필요한 개념 하나의 짧은 이름. {lang}로 적습니다.
- source: 문제에 붙은 출제 회차 표시가 있으면 그대로, 없으면 "".
- figure: 문제에 그림이나 회로도가 있으면 true.
{known}
아래 모양의 JSON만 답합니다. 문제가 없으면 {{"problems":[]}}입니다.
{SCAN_FORMAT}"""


def chat_context(problem: dict, board: dict | None, where: dict, lang: str, tools: bool) -> str:
    """"AI에게 질문" 프롬프트 뒤에 붙이는 지금 보는 문제와 해설. where: {step, values, picked, quote} 가운데 있는 것."""
    seen = ""
    if board:
        steps = board.get("steps") or []
        now = next((s for s in steps if s.get("id") == where.get("step")), None)
        seen = "해설의 단계: " + _json([s.get("title") for s in steps]) + "\n"
        if now:
            seen += f"지금 보는 단계: {steps.index(now) + 1}번째 「{now.get('title')}」（id {now.get('id')}）\n"
        if where.get("values"):
            seen += f"슬라이더의 지금 값: {_json(where['values'])}\n"
        if where.get("picked"):
            seen += f"배우는 사람이 이 단계의 질문에 고른 것: {_json(where['picked'])}\n"
        if now:
            seen += "지금 보는 단계의 원고(그림과 글을 만든 글):\n<<<\n" + step_source(board.get("source") or "", now["id"]) + "\n>>>\n"
    return f"""

# 지금 보는 문제
배우는 사람이 문제집에서 아래 문제를 보며 질문합니다. 질문은 이 문제에 대한 것으로 읽고 {lang}로 답합니다.

문제: {_json({k: problem.get(k) for k in ("text", "choices", "answer")})}
{seen}여기서 해설은 책에 인쇄된 풀이가 아니라, 앱이 배우기에서 만든 움직이는 보드를 가리킵니다.

{LEARNER}

{WRITING}

네 문단 이하로 짧게 답합니다. 첫 문장에서 바로 이유를 말합니다. 식을 늘리지 말고 그림이 떠오르는 예를 하나 듭니다. 굵게는 **굵게**, 수식은 $TeX$로 적습니다. 원고의 @{{…}} 나 {{{{…}}}} 표시는 답에 쓰지 않습니다.""" + chat_rules(tools, bool(board))


def step_source(source: str, step: str) -> str:
    """원고에서 모두가 쓰는 정의와 단계 하나."""
    lines = source.split("\n")
    cuts = [i for i, x in enumerate(lines) if x.startswith("===")]
    head = lines[:cuts[0]] if cuts else lines
    for a, b in zip(cuts, [*cuts[1:], len(lines)]):
        if lines[a].lstrip("=").split()[:1] == [step]:
            return "\n".join([*head, *lines[a:b]]).strip()[:12000]
    return "\n".join(head).strip()
