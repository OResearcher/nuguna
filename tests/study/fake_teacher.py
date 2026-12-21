"""해설 엔진(study/teach)의 가짜 모델. 프롬프트가 어느 단계인지 알아보고 준비한 답을 준다. 답은 직접 지은 작은 해설이다."""
from __future__ import annotations

import copy
import json
import threading

STAGES = {  # 단계 → 그 단계의 프롬프트에만 있는 말
    "write": "완전히 처음인 사람에게", "facts": "**틀린 말**만", "outline": "**길잡이**만", "repair": "짚인 곳만 바르게",
    "stage": "**부품**으로 한 번씩만", "scene": "장면 하나의 그림을", "fix": "문제만 고친 그림 전체를", "look": "서로 다르거나 그림이 틀린 곳",
}
SVG = {"kind": "svg", "alt": "물통", "svg": '<svg viewBox="0 0 940 420">{{물통}}{{arrow@100,200>300,200 a}}<text x="400" y="100">$I$</text></svg>'}
TEXT = {
    "mine": {"no": 2, "text": "4"}, "same": True, "note": "", "world": "물통 하나", "colors": {"a": "물", "b": "", "c": "", "t": "답"},
    "scenes": [
        {"title": "물통이 있어요", "body": ["물통에 [[a|물]]을 담아요."], "eq": "", "as": "picture", "picture": "물통 하나와 화살표"},
        {"title": "천천히 차요", "body": ["물은 천천히 차요.", "처음에 가장 빨라요."], "eq": "", "as": "graph", "picture": "차오르는 곡선"},
        {"title": "나눠 봐요", "body": ["$0.2 \\div 50 = 0.004$ 예요."], "eq": "\\tau = 0.004", "as": "lines", "picture": "나누기 한 줄"},
        {"title": "답은 2번", "body": ["그래서 [[t|2번]]이에요."], "eq": "", "as": "none", "picture": ""}]}
OUTLINE = {
    "steps": [{"n": 2, "name": "차는 모양 보기", "plan": "얼마나 빨리 차는지 봐요", "need": "물통", "full": "", "ask": "왜 처음이 빠른가?", "answer": "비어 있어서"},
              {"n": 3, "name": "나누기", "plan": "나눠요", "need": "$L$, $R$", "full": "0.2 / 50", "ask": "무엇을 나누나?", "answer": "물을"}],
    "end": 4,
    "terms": [{"key": "a", "sym": "I", "name": "전류", "note": "흐르는 양", "n": 1}, {"key": "a", "sym": "", "name": "물통", "note": "담는 것", "n": 1}],
    "spots": [{"key": "a", "box": [100, 100, 300, 200], "n": 2}, {"key": "c", "box": [0, 0, 10, 10], "n": 1}],
    "scenes": [{"n": 1, "id": "open", "idea": "물통"}, {"n": 2, "id": "open", "idea": "차기"}, {"n": 3, "id": "road", "idea": "나누기"}, {"n": 4, "id": "답!", "idea": "정리"}],
    "why": {"q": "왜 처음에 빨리 차나?", "n": 2}}
STAGE = {"parts": [{"id": "tank", "what": "물통", "w": 120, "h": 100, "ports": {"top": [60, 0]}, "svg": '<g><rect class="ln pa" x="0" y="0" width="120" height="100"/></g>'}],
         "objects": [{"name": "물통", "part": "tank", "set": "", "at": [300, 160]}], "scenes": [{"n": 1, "show": ["물통"], "change": {}}]}
GRAPH = {"kind": "graph", "alt": "차오름", "x": {"max": 3, "label": "시간"}, "y": {"max": 1, "label": "물"}, "items": [{"type": "curve", "role": "a", "expr": "1 - exp(-x)", "from": 0, "to": 3}]}
LINES = {"kind": "lines", "lines": [{"tex": "0.2 / 50 = 0.004", "note": "나눠요"}]}


class Teacher:
    """engines.run 대역이자 ask 대역. answers 로 단계의 답을 바꾼다（값 또는 프롬프트를 받는 함수）."""

    def __init__(self, **answers):
        self.answers, self.calls, self.lock = answers, [], threading.Lock()

    def stages(self) -> list[str]:
        return [s for s, _, _ in self.calls]

    def _figure(self, prompt: str):
        return copy.deepcopy(GRAPH if "# 출력: 그래프" in prompt else LINES if "# 출력: 계산" in prompt else SVG)

    def answer(self, prompt: str, extra=None):
        stage = next((k for k, mark in STAGES.items() if mark in prompt), "?")
        with self.lock:
            self.calls.append((stage, prompt, extra))
        plain = {"write": TEXT, "facts": {"errors": []}, "outline": OUTLINE, "repair": {"change": []}, "stage": STAGE, "scene": self._figure, "fix": self._figure, "look": {"bad": []}}
        got = self.answers.get(stage, plain.get(stage))
        got = got(prompt) if callable(got) else got
        if isinstance(got, Exception):
            raise got
        return copy.deepcopy(got)

    def ask(self, prompt: str, with_page: bool):
        return self.answer(prompt, with_page)

    def __call__(self, ecfg, prompt, cwd, images=None, cancel=None, meter=None):
        got = self.answer(prompt, images or [])
        return got if isinstance(got, str) else json.dumps(got, ensure_ascii=False)
