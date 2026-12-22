"""문제집 작업(lesson·look·render)의 사용량을 단계별로 모아 JSON으로 남기고 비교한다.

기존 engines.usage.Meter를 상속해 add는 그대로 지원하고, 모델 호출 바로 전에 부르는
attempt(stage)로 시도 횟수를 사용량 보고와 따로 센다. 공개 기록에는 본문·프롬프트·오류 글을 넣지 않는다.
"""
from __future__ import annotations

import json
import threading
import time
from pathlib import Path

from ..engines import usage as engine_usage
from ..library import store

SCHEMA = 1
METERED = ("lesson", "look", "render")
DEFAULT_STAGE = "model"
UNATTRIBUTED = "unattributed"


def _blank():
    return {"attempts": 0, "reported": 0, "unreported": 0, "reports": 0,
            "input": 0, "cached": 0, "output": 0, "cost_usd": 0.0, "cost_reported": 0, "elapsed_s": 0.0}


def _summary(stat: dict) -> dict:
    """내부 합계 → 공개 사용량. 보고가 하나도 없으면 토큰은 0이 아니라 None(미보고)이다."""
    reported = int(stat["reported"])
    out = {"attempts": int(stat["attempts"]), "reported": reported, "unreported": int(stat["unreported"]),
           "reports": int(stat["reports"])}
    if reported:
        total_in, cached, output = int(stat["input"]), int(stat["cached"]), int(stat["output"])
        out.update(input=total_in, cached=cached, uncached=total_in - cached, output=output, total=total_in + output)
    else:
        out.update(input=None, cached=None, uncached=None, output=None, total=None)
    out["cost_usd"] = round(float(stat["cost_usd"]), 4) if stat["cost_reported"] else None
    out["elapsed_s"] = round(float(stat["elapsed_s"]), 6)
    return out


def _add_stats(dst: dict, src: dict) -> None:
    for key in ("attempts", "reported", "unreported", "reports", "input", "cached", "output", "elapsed_s"):
        dst[key] += src[key]
    dst["cost_reported"] += src["cost_reported"]
    dst["cost_usd"] += src["cost_usd"]


class StudyMeter(engine_usage.Meter):
    """한 문제집 작업의 사용량 추적기. 실패·재시도·병렬 호출은 attempt(stage)로 나눠 센다."""

    def __init__(self, engine: str = ""):
        super().__init__(engine)
        self.engine = engine
        self._track_lock = threading.RLock()
        self._stages: dict[str, dict] = {}
        self._open: list[dict] = []
        self._local = threading.local()

    def _new_attempt(self, stage: str) -> dict:
        stat = self._stages.setdefault(stage, _blank())
        stat["attempts"] += 1
        return {"stage": stage, "start": time.perf_counter(), "reports": 0, "input": 0, "cached": 0,
                "output": 0, "cost": 0.0, "cost_reported": False, "end": None, "closed": False}

    def _close_locked(self, att: dict) -> None:
        if att.get("closed"):
            return
        att["closed"] = True
        end = att["end"] if att["reports"] and att.get("end") is not None else time.perf_counter()
        stat = self._stages[att["stage"]]
        stat["elapsed_s"] += max(0.0, end - att["start"])
        stat["reports"] += att["reports"]
        if att["reports"]:
            stat["reported"] += 1
            stat["input"] += att["input"]
            stat["cached"] += att["cached"]
            stat["output"] += att["output"]
            if att["cost_reported"]:
                stat["cost_usd"] += att["cost"]
                stat["cost_reported"] += 1
        else:
            stat["unreported"] += 1
        if att in self._open:
            self._open.remove(att)

    def attempt(self, stage: str = DEFAULT_STAGE) -> None:
        """모델 호출 시도를 하나 연다. 같은 스레드의 앞 시도는 여기서 닫힌다(보고가 없었으면 미보고)."""
        stage = str(stage or "").strip() or DEFAULT_STAGE
        with self._track_lock:
            prev = getattr(self._local, "open", None)
            if prev is not None and not prev.get("closed"):
                self._close_locked(prev)
            att = self._new_attempt(stage)
            self._local.open = att
            self._local.stage = stage
            self._open.append(att)

    def add(self, input: int = 0, cached: int = 0, output: int = 0, cost_usd: float | None = None,
            limits: dict | None = None, context_window: int | None = None):
        """엔진이 돌려준 사용량 한 건을 기록한다. 기존 Meter와 같은 인수·동작을 유지한다."""
        super().add(input=input, cached=cached, output=output, cost_usd=cost_usd, limits=limits,
                    context_window=context_window)
        iv, cv, ov = int(input or 0), int(cached or 0), int(output or 0)
        with self._track_lock:
            att = getattr(self._local, "open", None)
            implicit = att is None or att.get("closed")
            if implicit:  # attempt 없이 부르는 기존 호출 호환: 이 보고 하나를 독립 시도로 센다
                stage = getattr(self._local, "stage", None) or UNATTRIBUTED
                att = self._new_attempt(stage)
                self._open.append(att)
            att["reports"] += 1
            att["input"] += iv
            att["cached"] += cv
            att["output"] += ov
            if cost_usd is not None:
                att["cost"] += float(cost_usd)
                att["cost_reported"] = True
            att["end"] = time.perf_counter()
            if implicit:
                self._close_locked(att)

    def close(self) -> None:
        """열린 시도를 모두 닫는다. 보고가 없는 시도는 미보고로 남는다."""
        with self._track_lock:
            for att in list(self._open):
                self._close_locked(att)
            self._local.open = None

    def report(self) -> dict:
        self.close()
        with self._track_lock:
            total = _blank()
            for stat in self._stages.values():
                _add_stats(total, stat)
            return {"usage": _summary(total), "stages": {name: _summary(self._stages[name]) for name in sorted(self._stages)}}


# 이름이 짧은 호출부도 받아들이도록 별칭을 둔다.
JobMeter = StudyMeter


def usage_dir(ws) -> Path:
    root = Path(getattr(ws, "root", ws))
    return root / "study" / "work" / "usage"


def build_report(job: dict, meter: StudyMeter | None, state: str, *, elapsed_s: float = 0.0, doc: str = "",
                 by: dict | None = None) -> dict:
    """작업 하나의 공개 기록. 프롬프트·본문·오류 글은 넣지 않는다."""
    by = by or {}
    rep = meter.report() if meter is not None else StudyMeter().report()
    engine = by.get("engine") or getattr(meter, "engine", "") or ""
    return {
        "schema": SCHEMA,
        "id": str(job.get("id") or ""),
        "doc": str(doc or ""),
        "kind": str(job.get("kind") or ""),
        "key": str(job.get("key") or ""),
        "role": str(job.get("role") or ""),
        "model": str(job.get("model") or ""),
        "engine": str(engine),
        "effort": str(by.get("effort") or ""),
        "state": str(state),
        "started": str(job.get("started") or job.get("at") or ""),
        "done_at": str(job.get("done_at") or ""),
        "elapsed_s": round(max(0.0, float(elapsed_s or 0.0)), 6),
        "usage": rep["usage"],
        "stages": rep["stages"],
    }


def _path_for(folder: Path, job: dict) -> Path:
    stamp = "".join(c for c in str(job.get("started") or job.get("at") or "") if c.isdigit())[:17] or "0"
    safe = "".join(c if c.isalnum() or c in "-_" else "_" for c in str(job.get("id") or "job"))[:40]
    path = folder / f"{stamp}-{safe}.json"
    n = 1
    while path.exists():
        n += 1
        path = folder / f"{stamp}-{safe}-{n}.json"
    return path


def save_job(ws, job: dict, meter: StudyMeter | None, state: str, *, elapsed_s: float = 0.0, doc: str = "",
             by: dict | None = None) -> Path:
    """작업별 JSON을 study/work/usage/에 원자적으로 저장한다."""
    data = build_report(job, meter, state, elapsed_s=elapsed_s, doc=doc or getattr(ws, "id", ""), by=by)
    folder = usage_dir(ws)
    folder.mkdir(parents=True, exist_ok=True)
    path = _path_for(folder, job)
    store.write_json_atomic(path, data)
    return path


# ---------- 집계와 비교 ----------

def usage_files(path) -> list[Path]:
    """사용량 폴더, 문서 폴더(study/work/usage), JSON 파일 하나를 모두 받는다."""
    p = Path(path)
    if p.is_file():
        return [p]
    if not p.is_dir():
        return []
    nested = p / "study" / "work" / "usage"
    return sorted((nested if nested.is_dir() else p).glob("*.json"))


def load_records(path) -> list[dict]:
    records = []
    for file in usage_files(path):
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(data, dict) and isinstance(data.get("usage"), dict) and "kind" in data:
            records.append(data)
    return records


def _blank_total() -> dict:
    out = _blank()
    out.update(jobs=0, states={"done": 0, "error": 0, "cancelled": 0}, unreported_jobs=0)
    return out


def _accumulate(total: dict, rec: dict) -> None:
    usage = rec.get("usage") or {}
    total["jobs"] += 1
    state = str(rec.get("state") or "")
    total["states"][state] = total["states"].get(state, 0) + 1
    total["elapsed_s"] += float(rec.get("elapsed_s") or 0.0)
    for key in ("attempts", "reported", "unreported", "reports"):
        total[key] += int(usage.get(key) or 0)
    if usage.get("input") is not None:
        total["input"] += int(usage["input"])
    if usage.get("cached") is not None:
        total["cached"] += int(usage["cached"])
    if usage.get("output") is not None:
        total["output"] += int(usage["output"])
    if usage.get("cost_usd") is not None:
        total["cost_usd"] += float(usage["cost_usd"])
        total["cost_reported"] += 1
    if int(usage.get("unreported") or 0) > 0:
        total["unreported_jobs"] += 1


def _finish(total: dict) -> dict:
    out = _summary(total)
    out.update(jobs=total["jobs"], states=dict(total["states"]), unreported_jobs=total["unreported_jobs"])
    return out


def aggregate_paths(*paths) -> dict:
    """저장 폴더 1~2개(또는 레코드 목록)를 합산한다. 보고가 없으면 토큰 합계는 None이다."""
    if len(paths) == 1 and not isinstance(paths[0], (str, Path)):
        records = list(paths[0])
    else:
        records = []
        for path in paths:
            records.extend(load_records(path))
    total, by_kind, by_model = _blank_total(), {}, {}
    for rec in records:
        _accumulate(total, rec)
        for bucket, key in ((by_kind, str(rec.get("kind") or "")), (by_model, str(rec.get("model") or ""))):
            _accumulate(bucket.setdefault(key, _blank_total()), rec)
    return {"jobs": len(records), "total": _finish(total),
            "by_kind": {k: _finish(by_kind[k]) for k in sorted(by_kind)},
            "by_model": {k: _finish(by_model[k]) for k in sorted(by_model)}}


def aggregate_folder(path) -> dict:
    return aggregate_paths(load_records(path))


aggregate = aggregate_folder


def compare(old: dict, new: dict) -> dict:
    """두 집계를 합산 비교한다. 미보고·모델/유형 차이가 있으면 절감률은 확정하지 않는다."""
    full_old = isinstance(old, dict) and isinstance(old.get("total"), dict)
    full_new = isinstance(new, dict) and isinstance(new.get("total"), dict)
    o = old["total"] if full_old else old
    n = new["total"] if full_new else new
    issues = []
    old_models = set(old.get("by_model") or {}) if full_old else set()
    new_models = set(new.get("by_model") or {}) if full_new else set()
    old_kinds = set(old.get("by_kind") or {}) if full_old else set()
    new_kinds = set(new.get("by_kind") or {}) if full_new else set()
    if old_models and new_models and old_models != new_models:
        issues.append("models_differ")
    if old_kinds and new_kinds and old_kinds != new_kinds:
        issues.append("kinds_differ")
    if int(o.get("unreported") or 0):
        issues.append("old_unreported")
    if int(n.get("unreported") or 0):
        issues.append("new_unreported")
    if o.get("total") is None:
        issues.append("old_total_unreported")
    if n.get("total") is None:
        issues.append("new_total_unreported")
    delta = {}
    for key in ("attempts", "reported", "unreported", "input", "cached", "uncached", "output", "total", "cost_usd", "elapsed_s"):
        a, b = o.get(key), n.get(key)
        if isinstance(a, (int, float)) and isinstance(b, (int, float)):
            d = b - a
            delta[key] = round(d, 4) if isinstance(d, float) else d
        else:
            delta[key] = None
    old_total, new_total = o.get("total"), n.get("total")
    reported_savings = (round(1 - new_total / old_total, 4)
                        if old_total is not None and new_total is not None and old_total > 0 else None)
    comparable = not issues and reported_savings is not None
    return {"old": o, "new": n, "delta": delta, "savings_pct": reported_savings if comparable else None,
            "reported_savings_pct": reported_savings, "comparable": comparable, "issues": issues}
