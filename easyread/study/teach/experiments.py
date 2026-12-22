"""검토된 그림의 관찰값. 웹과 영상에서 같은 시점과 눈금을 쓴다."""
from __future__ import annotations

import math
import re

from .parts import field_right


def number(value: float) -> str:
    """아주 작은 값도 0으로 표시하지 않는다."""
    return f"{value:.5g}"


def rise(values: dict) -> dict:
    """직류를 연결한 직렬 RL 회로. 가로 3τ, 세로는 10 V일 때의 끝값으로 고정한다."""
    r, l = values["R"], values["L"]
    tau = l / r * 1000
    if not (math.isfinite(tau) and 0 < tau and r > 0 and l > 0):
        raise ValueError("Invalid RL values")

    def frame(v, resistance):
        limit = 1000 * v / resistance
        time = 1000 * l / resistance
        actual = limit * -math.expm1(-1)
        points = [[i / 120, -math.expm1(-3 * i * tau / (120 * time)) * limit / top] for i in range(121)]
        return {
            "volts": v, "ohms": number(resistance), "time": number(time), "height": number(limit),
            "rate": number(limit / time), "actual": number(actual),
            "x": time / (3 * tau), "y": limit / top, "at": actual / top, "curve": points,
            "vr": number(v * actual / limit), "vl": number(v * (1 - actual / limit)),
        }

    top = 10000 / r
    return {"kind": "rl", "top": number(top), "duration": number(3 * tau),
            "frames": [frame(5, r), frame(10, r), frame(5, 2 * r)]}


def _trace(scene):
    """같은 가로 눈금으로 계산된 곡선만 한 번에 읽는다. 중간 누락을 보간하지 않는다."""
    fig = scene.get("fig") or {}
    if fig.get("kind") != "graph":
        return None
    curves = fig["items"]
    if not 1 <= len(curves) <= 4 or any(it["type"] != "curve" or it.get("step") for it in curves):
        return None
    xs = [x for x, _ in curves[0]["points"]]
    if len(xs) < 3 or any(a >= b for a, b in zip(xs, xs[1:])):
        return None
    if any([x for x, _ in c["points"]] != xs for c in curves):
        return None
    frames = [[x, *(c["points"][i][1] for c in curves)] for i, x in enumerate(xs)]
    if not all(math.isfinite(v) and abs(v) < 1e12 for row in frames for v in row):
        return None
    labels = [c["label"] or f"곡선 {i}" for i, c in enumerate(curves, 1)]
    return {"kind": "trace", "scene": scene["id"], "roles": [c["role"] for c in curves],
            "x": fig["x"]["label"] or "x",
            "y": fig["y"]["label"] or "y", "labels": labels, "frames": frames}


def attach(problem: dict, explanation: dict, lang: str, scenes=()) -> None:
    """원문과 별개인 시연값만 조작한다. 코일 실험은 수치 풀이의 근거로 쓰지 않는다."""
    if explanation["rule"] == "rl.series.tau@1":
        explanation["experiment"] = rise(explanation["values"])
        return
    stem = problem.get("text") or ""
    if ("한국어" in lang and re.search("코일|솔레노이드", stem)
            and re.search("자기장|자계|자속", stem) and "방향" in stem and "전류" in stem):
        explanation["rule"] = "coil.direction@1"
        explanation["experiment"] = {
            "kind": "coil",
            "frames": [{"side": side, "right": field_right("A", side)} for side in ("left", "right")],
        }
    elif "한국어" in lang:
        for scene in scenes:
            trace = _trace(scene)
            if trace:
                explanation["experiment"] = trace
                return
