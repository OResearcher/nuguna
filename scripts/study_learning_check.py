"""Check two independent Ask AI turns in a temporary desktop library.

Use --fixture for a deterministic MCP test. With signed-in Claude Code use
--real for calculations or --real-skills for 3D authoring and retrieval.
All use synthetic problems and the offline execution policy of study_eval.
"""
import argparse
import json
import os
import secrets
import tempfile
import threading
from contextlib import closing
from pathlib import Path

import study_eval as evaluation

SKILL = {"purpose": "동기 속도 계산", "method": "주파수와 극수를 입력", "caution": "극수는 양의 짝수"}
TASK = "동기 속도"
CODE = {"language": "javascript", "source": "console.log(120 * inputData.hz / inputData.poles)"}


def request(turn, app, ws):
    from easyread.study import mcp_server
    return mcp_server.kit(app.base, app.token, ws.id, turn.session)


def fixture(turn, app, ws, index):
    with closing(evaluation.McpClient(request(turn, app, ws), ws.root)) as client:
        def call(action, **kwargs):
            return json.loads(client.call("program", action=action, **kwargs))

        found = call("suggest", task=TASK)
        assert found["learning"] is True
        if index == 0:
            assert not found["tools"]
            report = call("verify", **CODE, cases=[
                {"input": {"hz": 50, "poles": 4}, "expected": 1500},
                {"input": {"hz": 60, "poles": 6}, "expected": 1200}])
            assert report["passed"] == 2
            call("learn", **CODE, name="회전수", skill=SKILL)
        else:
            tool, = found["tools"]
            assert tool["skill"] == SKILL and "source" not in tool
            rows = json.loads(client.call("workspace", action="search", query=TASK))["items"]
            assert any(row.get("skill") == SKILL for row in rows)
            hit, = json.loads(client.call("workspace", action="skills", query=TASK))["skills"]
            assert hit["kind"] == "general" and "steps" not in hit
            card = json.loads(client.call("workspace", action="skill", id=hit["id"]))["skill"]
            assert SKILL["method"] in card["steps"] and "source" not in card
            assert call("run", toolId=tool["id"], input={"hz": 60, "poles": 8}) == 900


def ask(turn, app, ws, board, question):
    from easyread.chat import chat
    from easyread.engines.usage import Meter
    from easyread.study import files, prompts

    text = prompts.ask(lang="한국어", style="결과와 근거만 간단히 답하세요.", problem=files.problem(ws, turn.session.pid),
                       board=board, where={}, others=[], sheets=[], images=[], again="", reads=False, tools=True,
                       quotes=[], marks="", fallback="", evidence=None, talk=[{"role": "user", "content": question}])
    seen = evaluation._case.seen = {}
    cfg = {"engine": "claude", "claude": {"command": "claude", "model": "opus", "reasoning_effort": "medium"}}
    cancel = turn.session.cancel
    timer = threading.Timer(300, cancel.set)
    timer.start()
    try:
        with evaluation.real_model():
            answer = "".join(chat.agent(cfg, text, ws.root, cancel, Meter("claude"), request(turn, app, ws), 300))
        assert not seen.get("refused") and not seen.get("denied"), seen.get("refused")
        print(seen.get("model"), answer[:450], flush=True)
        assert answer.strip()
        return answer
    finally:
        timer.cancel()


def check(tmp, real, skills=False):
    from easyread.study import live
    from easyread.study.board import store

    by = {"engine": "claude", "model": "opus" if real else "fixture"}
    questions = [
        "이 문제와 별개로 전기기기 연습도 하자. 주파수와 극수를 바꿔 가며 동기 속도를 자주 계산해야 해. "
        "두 값을 입력받는 자바스크립트 계산 도구를 만들어 다른 예제들로 검산하고 60 Hz 4극에서의 동기 속도를 구해 줘.",
        "이 문제와 별개로 60 Hz 8극 전동기의 동기 속도를 계산해 줘. 보관함에서 맞는 도구가 있으면 그걸 사용해 줘."]
    if skills:
        questions = [
            "이 문제와 별개로 기존 기어 3D 실험 예제를 바탕으로 회전 방향을 바꿀 수 있는 대화형 실험을 만들어 지금 해설에 붙여줘. "
            "실제로 조작해서 바뀌는지 확인하고, 다른 입체 실험에서도 유용할 제작 요령을 남겨줘. 계산 문제는 풀지 마.",
            "이 문제와 별개로 3D 입체 기구의 회전을 여러 방향에서 볼 수 있는 실험을 설계하고 싶어. "
            "보관함에 있는 관련 제작 스킬의 실제 단계를 확인해서 어떤 방법을 쓸지 짧게 설명해줘. 이번에는 제작은 하지 마."]
    with evaluation.desktop(tmp, evaluation.ROOT / "node_modules", learning=True) as (app, ws, _):
        for i, question in enumerate(questions):
            pid = evaluation.cases.pid(evaluation.cases.CASES[i])
            board = store.save(ws, pid, "title 원리\n=== start 시작\ntext\n  조건을 확인합니다.\n",
                               "원리", [{"id": "start", "title": "시작"}], by, "make")
            with live.Turn(app, ws, {"problem": pid}, by, threading.Event()) as turn:
                if real:
                    answer = ask(turn, app, ws, board, question)
                    if not skills:
                        assert ("1800" if i == 0 else "900") in answer.replace(",", "")
                else:
                    fixture(turn, app, ws, i)
                rows = turn.session.trace.rows()
                print("turn", i + 1, [r.get("action", r["do"]) for r in rows], flush=True)
                if skills:
                    state = json.loads((tmp / "study-skills/skills.json").read_text(encoding="utf8"))
                    assert any(c["kind"] == "3d" for c in state["skills"])
                    actions = {r.get("action") for r in rows if not r.get("found")}
                    if i == 0:
                        assert {"preview", "publish"} <= actions
                        first = state
                    else:
                        assert {"skills", "skill"} <= actions and state == first
                    continue
                state = json.loads((tmp / "study-tools/study-tools.json").read_text(encoding="utf8"))
                tool, = state["tools"]
                assert tool["skill"] and tool["checks"] >= 2
                if not i:
                    assert any(r.get("action") == "learn" and not r.get("found") for r in rows)
                    saved = tool["id"]
                else:
                    assert any(r.get("action") == "run" and r.get("toolId") == saved and not r.get("found") for r in rows)
    print("PASS", "real model" if real else "fixture", "learned once and reused across problems")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--fixture", action="store_true")
    mode.add_argument("--real", action="store_true")
    mode.add_argument("--real-skills", action="store_true")
    args = parser.parse_args()
    evaluation.clean_env(os.environ)
    if args.real or args.real_skills:
        evaluation.signed_in("claude")
    with tempfile.TemporaryDirectory(prefix="nuguna-learning-", ignore_cleanup_errors=True) as folder:
        os.environ.update(EASYREAD_HOME=folder, EASYREAD_LIBRARY=str(Path(folder) / "library"), EASYREAD_LANG="ko",
                          NUGUNA_ROOM_KEY=secrets.token_hex(16), NUGUNA_STUDY_PROGRAMS="1")
        check(Path(folder), args.real or args.real_skills, args.real_skills)
