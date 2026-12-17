"""문제집 모드의 작업 줄: 문제 찾기(scan)·해설 만들기(lesson)·"왜?" 답(why). 문서마다 최근 30개를 메모리에만 둔다.
기존 server/jobs.py의 작은 작업 줄(_small_loop, cancels)과 같은 방식이고, 모델을 부르는 일은 generate.py가 한다."""
from __future__ import annotations

import queue
import threading

from ..app import config
from ..app.i18n import tr
from ..app.log import log
from ..chat import chat_models, chat_options
from ..engines import engines
from ..library.store import now_iso
from . import files

KINDS = ("scan", "lesson", "why")
MAX_KEYS = {"scan": 5, "lesson": 5, "why": 1}
KEEP = 30
ACTIVE = ("queued", "running")


class StudyJobs:
    def __init__(self, lib):
        self.lib = lib
        self.queue: queue.Queue = queue.Queue()
        self.lock = threading.Lock()
        self.jobs: dict[str, list[dict]] = {}  # 문서 id → 작업(오래된 것부터)
        self.cancels: dict[str, threading.Event] = {}  # 작업 id → 멈춤 신호
        self.seq = 0
        for _ in range(2):
            threading.Thread(target=self._loop, daemon=True).start()

    # ---------- 접수 ----------
    def _engine(self, model: str, effort: str) -> tuple[dict, dict]:
        cfg = config.load()
        if not model:
            model = chat_models.find(cfg, None).get("id") or ""
        elif not any(m.get("id") == model for m in chat_models.models(cfg)):
            raise ValueError(tr("没有这个模型"))
        ecfg, m = chat_models.engine_cfg(cfg, model)
        chat_options.apply(ecfg, {"reasoning_effort": effort})
        ecfg = engines.for_translation(ecfg)
        return ecfg, {"model": chat_models.label(m), "engine": ecfg["engine"], "effort": effort}

    def _check(self, ws, kind: str, key: str) -> None:
        if kind == "scan":
            pages = len(((ws.load("paper") or {}).get("meta") or {}).get("pages") or [])
            if not key.isdigit() or not 1 <= int(key) <= pages:
                raise ValueError(tr("页码不对：{page}", page=key[:20]))
        elif kind == "lesson":
            if not files.problem(ws, key):
                raise ValueError(tr("没有这道题：{id}", id=key[:40]))
        else:
            why = (files.load_state(ws).get("whys") or {}).get(key)
            if not why or why.get("deleted"):
                raise ValueError(tr("没有这条提问：{id}", id=key[:40]))

    def submit(self, ws, kind: str, keys: list, model: str = "", effort: str = "") -> list[dict]:
        if kind not in KINDS:
            raise ValueError(tr("不认识的任务：{kind}", kind=str(kind)[:20]))
        if not isinstance(keys, list) or not keys or len(keys) > MAX_KEYS[kind]:
            raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
        keys = [str(k) for k in dict.fromkeys(keys)]
        model, effort = str(model or ""), str(effort or "")
        for key in keys:
            self._check(ws, kind, key)
        ecfg, by = self._engine(model, effort)
        label = by["model"] + (" · " + effort if effort else "")
        out = []
        with self.lock:
            rows = self.jobs.setdefault(ws.id, [])
            for key in keys:
                same = next((j for j in rows if j["kind"] == kind and j["key"] == key and j["state"] in ACTIVE), None)
                if same:
                    out.append(dict(same))
                    continue
                self.seq += 1
                job = {"id": f"j{self.seq}", "kind": kind, "key": key, "state": "queued", "error": "", "model": label,
                       "at": now_iso(), "done_at": ""}
                rows.append(job)
                cancel = self.cancels[job["id"]] = threading.Event()
                self.queue.put((ws.id, job, ecfg, by, cancel))
                out.append(dict(job))
            self._trim(rows)
        return out

    def _trim(self, rows: list[dict]) -> None:
        for job in [j for j in rows if j["state"] not in ACTIVE][:max(0, len(rows) - KEEP)]:
            rows.remove(job)

    # ---------- 조회, 취소 ----------
    def list(self, pid: str) -> list[dict]:
        with self.lock:
            return [dict(j) for j in self.jobs.get(pid, [])]

    def cancel(self, pid: str, job_id: str) -> list[dict]:
        with self.lock:
            job = next((j for j in self.jobs.get(pid, []) if j["id"] == job_id), None)
            if not job or job["state"] not in ACTIVE:
                return [dict(j) for j in self.jobs.get(pid, [])]
            ev = self.cancels.get(job_id)
            if ev:
                ev.set()
            if job["state"] == "queued":  # 대기 중이면 바로 멈춘 것으로 친다. 큐에서 꺼낼 때 건너뛴다
                self._finish(job, "cancelled")
            return [dict(j) for j in self.jobs.get(pid, [])]

    def busy(self) -> bool:
        with self.lock:
            return any(j["state"] in ACTIVE for rows in self.jobs.values() for j in rows)

    # ---------- 실행 ----------
    def _finish(self, job: dict, state: str, error: str = "") -> None:
        job["state"], job["error"], job["done_at"] = state, error, now_iso()
        self.cancels.pop(job["id"], None)

    def _loop(self) -> None:
        while True:
            pid, job, ecfg, by, cancel = self.queue.get()
            with self.lock:
                if job["state"] != "queued":
                    continue
                job["state"] = "running"
            try:
                ws = self.lib.ws(pid)
                if not ws:
                    raise ValueError(tr("没有这篇论文"))
                from . import generate  # 실행할 때 불러 온다(모델 쪽 코드는 W2)
                if job["kind"] == "scan":
                    generate.scan_page(ws, int(job["key"]), ecfg, by, cancel)
                elif job["kind"] == "lesson":
                    generate.make_lesson(ws, job["key"], ecfg, by, cancel)
                else:
                    generate.answer_why(ws, job["key"], ecfg, by, cancel)
                state, error = "done", ""
            except engines.Cancelled:
                state, error = "cancelled", ""
            except Exception as e:  # noqa: BLE001
                state, error = "error", str(e)[:500]
                log.exception("문제집 작업 오류 %s %s", job["kind"], job["key"])
            with self.lock:
                self._finish(job, state, error)
