"""문제집 도구를 MCP(stdio)로 내놓는 작은 서버. Claude Code·Codex 채팅이 지금 보는 해설을 읽고 바로 고친다. 담당: W1.

도구: view, read_lesson, edit_lesson, undo_edit（서버 이름 nuguna → Claude 에서는 mcp__nuguna__view 처럼 보인다）.
앱 HTTP API(X-Token)를 부르는 얇은 손님이다. 고치기의 source 는 "turn:<turn id>:m<k>"（live.py 참고）.
얼린 앱에는 python 이 없으므로 실행 파일 자신을 --study-mcp 로 다시 띄운다（scripts/backend_entry.py）.
"""
from __future__ import annotations

ENGINES = ("claude", "codex")


def supported(engine: str) -> bool:
    """이 엔진의 채팅에 MCP 도구를 붙일 수 있나. W1 이 채운다（그때까지는 블록 방식만 쓴다）."""
    return False


def launch_spec(base: str, token: str, paper: str, turn: str, view: dict) -> dict:
    """채팅 엔진에 넘길 MCP 서버 실행 정보 {"command": str, "args": [...], "env": {...}}. W1 이 채운다."""
    raise NotImplementedError


def main(argv: list[str]) -> int:
    """stdio MCP 서버. W1 이 채운다."""
    raise NotImplementedError


if __name__ == "__main__":
    import sys
    sys.exit(main(sys.argv[1:]))
