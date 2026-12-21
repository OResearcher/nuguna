"""채팅 한 번(turn)에 AI 가 고친 해설을 그 채팅 스트림으로 바로 알린다. 담당: W2.

- chat_handler 는 문제집 맥락이 있는 채팅마다 start() 로 Turn 을 만든다. Turn.id 는 MCP 서버에도 넘긴다.
- 고치기의 source 는 "turn:<turn id>:<k>" 다. k 는 그 turn 안의 차례로, 답 글의 블록은 b0, b1…, MCP 도구는 m0, m1… 이다.
- MCP 서버가 POST study/edit 로 고치면 study_api 가 publish() 를 부르고, 그 Turn 이 이벤트를 쌓는다.
- 도구가 없는 엔진은 답 글의 ```nuguna-edit 블록이 닫히는 순간 Turn.feed() 가 바로 적용한다.
- chat_handler 는 조각을 보낼 때마다 feed() 와 drain() 의 이벤트를 그대로 보낸다.
"""
from __future__ import annotations


def start(app, ws, thread: str, study: dict):
    """문제집 채팅 한 번의 Turn. W2 가 채운다."""
    raise NotImplementedError


def publish(ws_id: str, source: str, problem: str, result: dict, undo: bool = False) -> None:
    """study_api 가 고치기·되돌리기 뒤에 부른다. source 가 열린 Turn 의 것이면 그 Turn 에 이벤트를 쌓는다. W2 가 채운다."""
    return None
