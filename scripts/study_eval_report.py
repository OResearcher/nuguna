"""What study_eval.py measured, kept apart from what the model said. No I/O with the app here."""
from __future__ import annotations

import math
import re

from study_eval_cases import READOUT, Case

RELATIVE, ABSOLUTE = 0.01, 0.0015  # 1 %, or the rounding of three decimals
MEASURED = ("passed", "failed", "timeout")
UNMEASURED = ("error", "cancelled", "not_run")
_NUMBER = re.compile(READOUT + r"\s*[:：=≈]?\s*([-−+]?\d[\d,]*(?:\.\d+)?(?:[eE][-+]?\d+)?)")


def readout(text: str) -> float:
    """The one number the experiment shows after the agreed word."""
    found = {float(x.replace(",", "").replace("−", "-")) for x in _NUMBER.findall(text)}
    if len(found) != 1:
        raise ValueError(f"no \"{READOUT}\" number on screen" if not found else f"{len(found)} different \"{READOUT}\" numbers on screen")
    return found.pop()


def close(shown: float, expected: float) -> bool:
    return math.isclose(shown, expected, rel_tol=RELATIVE, abs_tol=ABSOLUTE)


def compare(expected: float, text: str) -> dict:
    try:
        shown = readout(text)
    except ValueError as error:
        return {"expected": expected, "shown": None, "ok": False, "error": str(error)}
    return {"expected": expected, "shown": shown, "ok": close(shown, expected)}


def work(rows: list[dict]) -> dict:
    """Read the app's own work log: which tools ran, what failed and what was put right."""
    tools: dict[str, int] = {}
    cards, failures, open_failures = [], 0, {}
    previews = {"default": 0, "with_actions": 0, "failed": 0}
    repaired, checks, checked_first, published = 0, 0, False, 0
    for row in rows:
        do, action = row.get("do"), row.get("action")
        if do == "said":
            continue
        name = f"{do}.{action}" if action else do
        tools[name] = tools.get(name, 0) + 1
        bad = any(f.get("kind") in ("error", "problem") for f in row.get("found") or [])
        if bad:
            failures += 1
            open_failures[name] = open_failures.get(name, 0) + 1
        else:
            repaired += open_failures.pop(name, 0)
        if do == "help" and row.get("card"):
            cards.append(row["card"])
        if name == "workspace.preview":
            previews["failed" if bad else "with_actions" if row.get("n") else "default"] += 1
        if not bad and (do == "calc" or name in ("program.run", "program.verify", "program.repair")):
            checks += 1
        if not bad and name == "workspace.publish":
            checked_first = checked_first or (published == 0 and checks > 0)
            published += 1
    return {"tools": tools, "cards": cards, "previews": previews, "published": published,
            "self_check": {"calculations": checks, "before_publish": checked_first if published else None},
            "failures": failures, "repaired": repaired, "unrepaired": sum(open_failures.values()),
            "sent_back": sum(bool(r.get("back")) for r in rows)}


def judge(case: Case, answer: dict | None, experiments: int, replays: list[dict]) -> dict:
    """Independent checks of a finished lesson. The tool choice is reported on its own and does not decide the result."""
    no = (answer or {}).get("no") or None
    reasons = []
    if no is None:
        reasons.append("no_answer")
    elif no != case.answer:
        reasons.append("wrong_answer")
    if case.surface == "experiment":
        if not experiments:
            reasons.append("no_experiment")
        elif not replays or not all(r["ok"] for r in replays):
            reasons.append("replay_mismatch")
    used = "experiment" if experiments else "board"
    return {"status": "failed" if reasons else "passed", "reasons": reasons,
            "answer": {"given": no, "expected": case.answer, "ok": no == case.answer},
            "tool_choice": {"asked": case.surface, "used": used, "ok": used == case.surface}, "replays": replays}


def usage(snapshot: dict) -> dict | None:
    """Only what the CLI reported. A run that ended early reported nothing, which is not zero."""
    if not snapshot.get("calls"):
        return None
    return {k: snapshot[k] for k in ("input", "cached", "output")}


def summary(results: list[dict], source: str) -> dict:
    counts = {s: sum(r["status"] == s for r in results) for s in (*MEASURED, *UNMEASURED)}
    known = [r["usage"] for r in results if r.get("usage")]
    return {"source": source, "counts_as_model_result": source == "model", **counts,
            "measured": sum(counts[s] for s in MEASURED), "unmeasured": sum(counts[s] for s in UNMEASURED),
            "tool_choice_ok": sum(bool((r.get("tool_choice") or {}).get("ok")) for r in results),
            "usage_reported": len(known), "usage": {k: sum(u[k] for u in known) for k in ("input", "cached", "output")} if known else None}


def exit_code(total: dict) -> int:
    """0 all passed, 1 something measured did not pass, 2 something was not measured."""
    return 2 if total["unmeasured"] else 1 if total["failed"] or total["timeout"] else 0


def markdown(report: dict) -> str:
    total = report["summary"]
    model = report["source"] == "model"
    head = ("실제 모델이 앱의 도구로 만든 결과입니다." if model
            else "**정해진 순서대로 도구를 부르는 대역의 결과입니다. 모델 성능이 아닙니다.**")
    lines = [f"# 학습 해설 제작 평가 — {'실제 모델' if model else '대역'}", "", head, "",
             f"- 요청한 모델: {report['requested_model'] or '-'} · 응답한 모델: {', '.join(report['models']) or '-'}",
             f"- 통과 {total['passed']} · 실패 {total['failed']} · 시간 초과 {total['timeout']} · 미측정 {total['unmeasured']}", "",
             "| 과목 | 결과 | 답 | 도구 선택 | 재실행 수치 | 모델의 검산 | 실패/수정 | 시간(초) | 보고된 토큰(입력/출력) |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for r in report["results"]:
        did, used = r.get("work") or {}, r.get("usage")
        answer, choice, replays = r.get("answer"), r.get("tool_choice"), r.get("replays") or []
        lines.append("| " + " | ".join([
            r["subject"], r["status"] + (f" ({', '.join(r['reasons'])})" if r.get("reasons") else ""),
            f"{answer['given'] or '없음'} (정답 {answer['expected']})" if answer else "-",
            f"{choice['used']} (요청 {choice['asked']})" if choice else "-",
            f"{sum(x['ok'] for x in replays)}/{len(replays)}" if replays else "-",
            str(did["self_check"]["calculations"]) if did else "-",
            f"{did['failures']}/{did['repaired']}" if did else "-",
            f"{r['seconds']:g}" if r.get("seconds") is not None else "-",
            f"{used['input']}/{used['output']}" if used else "보고 없음"]) + " |")
    return "\n".join(lines) + "\n"
