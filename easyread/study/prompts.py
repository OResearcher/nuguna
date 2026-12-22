"""문제집 모드의 프롬프트: 쪽에서 문제 찾기, 채팅에 붙이는 문제 맥락과 해설 고치기. 해설 만들기는 teach/, 글과 그림의 규칙은 teach/rules.py.

배우는 사람은 그 분야가 처음이고, 책에는 해설이 없다고 본다. 답을 먼저 알고 이유를 배운다.
모델이 돌려주는 좌표는 0~1000 정수다. 저장 형식(비율 0~1)으로는 generate.py가 바꾼다.
"""
from __future__ import annotations

import json

from .teach.floor import LEARNER
from .teach.rules import DATA_ONLY, FIGURES, MARKUP, WRITING, colors_text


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


FIG_CHARS = 8000


def fig_text(fig) -> str:
    """장면 그림의 원본（svg 글, graph·table·lines 자료, 동영상·다이어그램의 계획）. 화면에 그린 결과를 AI 가 읽을 수 있게."""
    if not isinstance(fig, dict):
        return "없음"
    keep = {k: v for k, v in fig.items() if k not in ("render", "spots", "rise") and not k.startswith("_")}
    text = _json(keep)
    return text if len(text) <= FIG_CHARS else text[:FIG_CHARS] + "…（길어서 줄임）"


def chat_context(problem: dict, scene: dict, concept: dict, lang: str, at: str = "", step: str = "", shot: str = "") -> str:
    """"AI에게 질문" 프롬프트 뒤에 붙이는 지금 보는 문제. 채팅 화면은 색 표시를 그리지 못하므로 MARKUP 대신 따로 적는다.
    shot: 지금 장면 그림의 사진을 어떻게 볼 수 있는지（"attached" 첨부, "tool" view 도구, "" 없음）."""
    seen = (f"보던 장면: {_json({k: scene.get(k) for k in ('title', 'body', 'eq')})}\n보던 장면의 그림 원본: {fig_text(scene.get('fig'))}"
            if scene else "특정 장면이 아니라 문제 전체를 보고 있습니다.")
    seen += {"attached": "\n첨부한 사진은 배우는 사람이 지금 화면에서 보는 이 장면의 그림입니다. 그림에 대해 말하기 전에 사진을 봅니다.",
             "tool": "\n`view` 도구는 배우는 사람이 지금 화면에서 보는 이 장면의 그림 사진도 돌려줍니다. 그림에 대해 말하기 전에 사진을 봅니다."}.get(shot, "")
    idea = f"이 문제의 개념: {_json({k: concept.get(k) for k in ('name', 'one')})}\n" if concept else ""
    place = ""
    if at or step:
        title = scene.get("title") if scene else ""
        place = "지금 보는 곳: " + " ".join(x for x in (f"{at} 장면" if at else "", f"「{title}」" if title else "", f"단계 {step}" if step else "") if x) + "\n"
    return f"""

# 지금 보는 문제
배우는 사람이 문제집에서 아래 문제를 보며 질문합니다. 질문은 이 문제에 대한 것으로 읽고 {lang}로 답합니다.

문제: {_json({k: problem.get(k) for k in ("text", "choices", "answer")})}
{place}{seen}
{idea}여기서 해설·설명은 책에 인쇄된 풀이가 아니라, 앱이 배우기에서 만든 설명(위 장면들)을 가리킵니다.

{LEARNER}

{WRITING}

# 글을 적는 방식
- 굵게는 **굵게**, 수식은 $TeX$로 적습니다.
- 위 자료에 있는 [[a|…]] 같은 색 표시와 \\ca \\cb \\cc \\ct 명령은 따라 쓰지 않고 보통 글과 TeX로 바꿔 씁니다.

네 문단 이하로 짧게 답합니다. 첫 문장에서 바로 이유를 말합니다. 식을 늘리지 말고 그림이 떠오르는 예를 하나 듭니다."""


def chat_edits(pid: str, scene_id: str, scenes: list[tuple[str, str]], visual_guide: str, tools: bool = False, colors: dict | None = None, compact=False) -> str:
    """chat_context 뒤에 붙이는 '설명 고치기 제안' 규칙. 화면은 ```nuguna-edit 블록을 제안 카드로 그린다（study/edits.js）."""
    listed = "\n".join(f"- {sid}: {title}" for sid, title in scenes)
    shape = _json({"problem": pid, "ops": [
        {"op": "edit", "scene": "<장면 id>", "title": "…", "body": ["…"], "eq": "…"},
        {"op": "add", "after": "<장면 id>", "scene": {"title": "…", "body": ["…"], "eq": "", "fig": None}},
        {"op": "remove", "scene": "<장면 id>"}]})
    how = """

## 도구로 고치기
`nuguna` 도구가 있으므로 블록보다 도구를 먼저 씁니다. `view` 로 지금 보는 곳과 그림 사진을 확인하고, `read_lesson` 으로 설명을 읽은 뒤, `edit_lesson` 으로 고칩니다.
- `edit_lesson` 이 오류를 돌려주면 오류가 말하는 대로 고쳐 다시 시도합니다（두 번까지）.
- 그림을 넣거나 고쳤으면 `view` 를 다시 불러 다시 그려진 사진을 봅니다. 도형이 안 보이거나 글자가 겹치거나 뜻이 전해지지 않으면 고칩니다. 사진을 보지 않고 "그렸다"고 말하지 않습니다.
- 배우는 사람이 되돌려 달라고 하면 `undo_edit` 을 부릅니다.
- 도구로 고친 답에는 ```nuguna-edit 블록을 함께 쓰지 않습니다.""" if tools else ""
    if compact:
        return (f"\n현재 단계 {scene_id}. 질문이면 설명만 합니다. 수정 요청에만 해당 단계의 글을 고칩니다. "
                "앞 단계 결론에서 이어 왜 그런지 설명하고 수식은 $TeX$로 씁니다. 그림과 코드는 생성하지 않습니다.\n"
                f"{listed}\n{how}" + ("" if tools else f"\n수정 형식은 답 끝에 한 블록입니다.\n```nuguna-edit\n{shape}\n```"))
    extra = ("\n\n## 동영상·다이어그램（배우는 사람이 직접 달라고 할 때만）\n"
             "배우는 사람이 동영상, 영상, 애니메이션, 다이어그램을 직접 말했을 때만 아래 종류를 씁니다. "
             "\"시각적으로\", \"그림으로\", \"쉽게\"는 동영상 요청이 아닙니다. 그때는 위의 그래프, 직접 그리기, 표, 계산으로 답합니다.\n"
             f"{visual_guide}") if visual_guide else ""
    return f"""

# 설명 고치기 제안
배우는 사람이 설명을 고치거나 장면을 더하거나 빼 달라고 할 때, 또는 동영상·다이어그램으로 만들어 달라고 할 때만, 답 끝에 ```nuguna-edit 블록 하나로 고칩니다. 질문만 할 때는 고치지 않고 답만 합니다. 블록이 있을 때 답의 글은 무엇을 바꾸는지 한두 문장이면 됩니다.
- 해설에 넣는 글과 그림은 처음 해설을 만들 때와 같은 규칙을 따릅니다（아래 "글을 적는 방식"과 "그림 (fig)"）. 위의 채팅 답 규칙과 달리 해설 안에서는 색 표시를 씁니다.
- 무엇을 묻는지 먼저 답합니다. "이게 뭐냐"고 물으면 그 뜻을 첫 문장에 씁니다. 그림만 바꾸고 글을 그대로 두면 질문에 답이 되지 않습니다.
- 고치기는 바로 적용됩니다. 앱이 블록이 닫히는 순간 적용하고 배우기 화면을 다시 그립니다. 확인을 묻지 않고 [적용] 버튼도 말하지 않습니다. 고친 뒤에는 무엇이 바뀌었는지 한 문장으로 말합니다. 되돌리기는 채팅 카드에 있습니다.

블록 모양（```nuguna-edit 다음 줄부터 JSON 하나, ops 는 8개까지, 필요한 op 만）:
```nuguna-edit
{shape}
```
- edit 는 바꿀 칸만 적습니다. body 는 문단 1~3개. 그림을 빼려면 "fig": null, 손대지 않으려면 fig 를 적지 않습니다.
- add 의 after 를 빼면 끝부분에 들어갑니다. 새 장면의 id 는 적지 않습니다.
- fig 는 아래 "그림 (fig)"의 다섯 가지 가운데 하나입니다. svg 의 도형에는 반드시 class（선 ln, 면 pa pb pc pt pi）를 붙입니다. class 가 없는 도형은 화면에 보이지 않아 앱이 받지 않습니다.
- 블록 안의 글은 설명에 그대로 들어갑니다. 수식은 $TeX$, 색 표시 [[a|…]] 를 써도 됩니다. JSON 문자열이므로 TeX의 \\ 는 두 번 적습니다. 굵게(**), 제목(#), 목록 같은 마크다운은 쓰지 않습니다.
- 동영상·다이어그램은 적용되면 앱이 원본을 실행해 만들고, 실패하면 한 번 고쳐 다시 만듭니다. 미리 실행해 보지 못했다는 말은 하지 않습니다.

{MARKUP}
{colors_text(colors)}

{FIGURES}

지금 설명의 장면（id: 제목）. 지금 보는 장면: {scene_id or "없음"}
{listed}{extra}{how}"""

