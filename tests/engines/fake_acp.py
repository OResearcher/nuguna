"""시험용 ACP 에이전트. 진짜처럼 한 줄에 JSON 하나씩 주고받는다. 첫 인수가 기록 파일, FAKE_ACP 환경 변수가 행동."""
import json
import os
import sys
import time

LOG, MODE = open(sys.argv[1], "a", encoding="utf-8"), os.environ.get("FAKE_ACP", "")
LEVELS = {"a/one": ["default", "low", "high"], "b/two": []}
SHORT = MODE == "short" and os.path.getsize(sys.argv[1]) == 0  # 처음 켜졌을 때만 목록을 덜 준다
state = {"model": "a/one", "level": "default"}


def send(**m):
    print(json.dumps({"jsonrpc": "2.0", **m}), flush=True)


def options():
    out = [{"id": "m", "category": "model", "currentValue": state["model"], "options": [
        {"group": "g", "name": "Group", "options": [{"value": "a/one", "name": "One"}, *([] if SHORT else [{"value": "b/two", "name": "Two"}])]}]}]
    if LEVELS[state["model"]]:
        out.append({"id": "t", "category": "thought_level", "currentValue": state["level"],
                    "options": [{"value": v, "name": v} for v in LEVELS[state["model"]]]})
    return out


def say(text, kind="agent_message_chunk"):
    send(method="session/update", params={"update": {"sessionUpdate": kind, "content": {"type": "text", "text": text}}})


def ask(n, title, kind, path=None):
    call = {"title": title, "kind": kind, "locations": [{"path": path}] if path else []}
    send(id=n, method="session/request_permission", params={"toolCall": call, "options": [
        {"optionId": "always", "kind": "allow_always"}, {"optionId": "yes", "kind": "allow_once"}, {"optionId": "no", "kind": "reject_once"}]})
    return json.loads(sys.stdin.readline())["result"]["outcome"].get("optionId")


print("welcome banner, not json", flush=True)
for line in sys.stdin:
    m = json.loads(line)
    LOG.write(json.dumps({**m, "cwd": os.getcwd()}) + "\n")
    LOG.flush()
    method, n = m.get("method"), m.get("id")
    if method == "initialize":
        send(id=n, result={"agentCapabilities": {"promptCapabilities": {"image": MODE != "noimage"}, "sessionCapabilities": {"delete": {}}}})
    elif method == "session/new":
        if MODE == "login":
            send(id=n, error={"code": -32000, "message": "Authentication required"})
        else:
            send(id=n, result={"sessionId": "s1", "configOptions": options()})
    elif method == "session/set_config_option":
        state["model" if m["params"]["configId"] == "m" else "level"] = m["params"]["value"]
        send(id=n, result={"configOptions": options()})
    elif method == "session/delete":
        send(id=n, result={})
    elif method == "session/prompt":
        if MODE == "hang":
            say("start")
            time.sleep(30)
        if MODE == "crash":
            print("boom reason", file=sys.stderr, flush=True)
            sys.exit(3)
        if MODE == "denied" and "처음 질문" not in m["params"]["prompt"][0]["text"]:
            ask(910, "MCP Tool look", "execute")
            send(id=n, result={"stopReason": "end_turn"})
            continue
        if MODE != "empty":
            say("hidden", "agent_thought_chunk")
            say("first")
            if MODE == "ask":
                got = [ask(900, "write_file", "edit"), ask(901, "Read paper.json", "read", "paper.json"),
                       ask(902, "Read secrets", "read", os.path.expanduser("~/.ssh/id_rsa")), ask(903, "nuguna_look", "other"),
                       ask(904, "nuguna_look; rm", "execute"), ask(905, "Search the web", "fetch")]
                send(method="session/update", params={"update": {"sessionUpdate": "tool_call", "title": "x"}})
                say(" ".join(map(str, got)))
            else:
                say(" second")
        send(id=n, result={"stopReason": {"long": "max_tokens", "no": "refusal"}.get(MODE, "end_turn"),
                           "usage": {"inputTokens": 10, "outputTokens": 4, "cachedReadTokens": 90, "thoughtTokens": 1, "totalTokens": 105}})
