"""문제집 모드의 작업 줄: 문제 찾기(scan)와 해설 만들기(lesson). 문서마다 최근 것(KEEP)만 메모리에만 둔다."""
from __future__ import annotations

import queue
import threading

from ..app import config
from ..app.i18n import tr
from ..app.log import log
from ..chat import chat_models, chat_options
from ..engines import engines, usage
from ..library.store import now_iso
from . import files

KINDS = ("scan", "lesson")  # 작업 종류이자 문제집 AI 역할
MAX_KEYS = {"scan": 5, "lesson": 40}
KEEP = 80
# 작을수록 먼저 꺼낸다. 미리 만드는 해설(ahead)은 지금 보는 것들 뒤에 선다
PRIO = {"lesson": 1, "scan": 2}
PRIO_AHEAD = 3
ACTIVE = ("queued", "running")


def pick(cfg: dict, role: str, model: str = "", effort: str = "") -> tuple[str, str, str]:
    """어떤 AI를 쓰나: (model id, effort, from). from은 doc | settings | default. 화면(E.pick)과 같은 규칙.
    문서에 model이 있으면 문서 값 그대로, 없으면 설정의 역할 값, 그것도 없으면 "AI에게 질문" 기본값."""
    if model:
        return model, effort, "doc"
    row = chat_models.study_of(cfg)[role]  # 목록에서 사라진 설정 id는 여기서 ""가 된다
    mid = row["model"] or chat_models.find(cfg, None).get("id") or ""
    return mid, effort or row["effort"], "settings" if row["model"] else "default"


class StudyJobs:
    def __init__(self, lib, app=None):
        self.lib, self.app = lib, app
        self.queue: queue.PriorityQueue = queue.PriorityQueue()  # (prio, seq, 문서 id, 작업, ecfg, by, cancel)
        self.waiting: dict[str, tuple] = {}  # 작업 id → 큐에 넣은 값(우선순위를 올려 다시 넣을 때 쓴다)
        self.lock = threading.Lock()
        self.jobs: dict[str, list[dict]] = {}  # 문서 id → 작업(오래된 것부터)
        self.cancels: dict[str, threading.Event] = {}  # 작업 id → 멈춤 신호
        self.seq = 0
        for _ in range(2):
            threading.Thread(target=self._loop, daemon=True).start()

    # ---------- 접수 ----------
    def _engine(self, role: str, model: str, effort: str) -> tuple[dict, dict]:
        cfg = config.load()
        if model and not any(m.get("id") == model for m in chat_models.models(cfg)):
            raise ValueError(tr("没有这个模型"))
        asked = effort
        model, effort, _ = pick(cfg, role, model, effort)
        ecfg, m = chat_models.engine_cfg(cfg, model)
        if effort:  # ""는 모델 기본값: 카드에 정해 둔 추론 레벨을 지우지 않는다
            try:
                chat_options.apply(ecfg, {"reasoning_effort": effort})
            except ValueError:
                if asked:
                    raise
                effort = ""  # 설정에 남은 단계를 이 모델이 안 받으면 오류 대신 모델 기본값
        ecfg = engines.for_translation(ecfg)
        return ecfg, {"model": chat_models.label(m), "engine": ecfg["engine"], "effort": effort}

    def _check(self, ws, kind: str, key: str) -> None:
        if kind == "scan":
            pages = len(((ws.load("paper") or {}).get("meta") or {}).get("pages") or [])
            if not key.isdigit() or not 1 <= int(key) <= pages:
                raise ValueError(tr("页码不对：{page}", page=key[:20]))
        elif not files.problem(ws, key):
            raise ValueError(tr("没有这道题：{id}", id=key[:40]))

    def submit(self, ws, kind: str, keys: list, model: str = "", effort: str = "", ahead: bool = False, request: str = "") -> list[dict]:
        """request: 해설을 다시 만들 때 배우는 사람이 적은 부탁 한 줄."""
        if kind not in KINDS:
            raise ValueError(tr("不认识的任务：{kind}", kind=str(kind)[:20]))
        if not isinstance(keys, list) or not keys or len(keys) > MAX_KEYS[kind]:
            raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
        keys = [str(k) for k in dict.fromkeys(keys)]
        for key in keys:
            self._check(ws, kind, key)
        ecfg, by = self._engine(kind, str(model or ""), str(effort or ""))
        if kind == "lesson" and self.app is not None:
            from .board import agent
            agent.ready(self.app.board_room, ecfg["engine"])
        label = by["model"] + (" · " + by["effort"] if by["effort"] else "")
        prio = PRIO_AHEAD if ahead and kind == "lesson" else PRIO[kind]
        out = []
        with self.lock:
            rows = self.jobs.setdefault(ws.id, [])
            for key in keys:
                same = next((j for j in rows if j["kind"] == kind and j["key"] == key and j["state"] in ACTIVE), None)
                if same:
                    if same["state"] == "queued" and prio < same["prio"]:  # 미리 만들던 해설을 지금 열었다
                        same["prio"] = prio
                        self.seq += 1
                        self.queue.put((prio, self.seq, *self.waiting[same["id"]]))  # 먼저 넣은 것은 나중에 건너뛴다
                    out.append(dict(same))
                    continue
                self.seq += 1
                job = {"id": f"j{self.seq}", "kind": kind, "key": key, "state": "queued", "error": "", "model": label,
                       "at": now_iso(), "started": "", "done_at": "", "prio": prio}
                if kind == "lesson":
                    job.update(stage="", done=0, total=0, request=str(request or "").strip()[:500])
                rows.append(job)
                cancel = self.cancels[job["id"]] = threading.Event()
                item = self.waiting[job["id"]] = (ws.id, job, ecfg, by, cancel)
                self.queue.put((prio, self.seq, *item))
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

    def cancel(self, pid: str, job_id: str = "", keys: list[str] = ()) -> list[dict]:
        """작업 하나를 멈춘다. keys 를 주면 그 문제들의 해설 만들기를 모두 멈춘다."""
        with self.lock:
            for job in self.jobs.get(pid, []):
                if job["state"] not in ACTIVE or not (job["id"] == job_id or (job["kind"] == "lesson" and job["key"] in keys)):
                    continue
                ev = self.cancels.get(job["id"])
                if ev:
                    ev.set()
                if job["state"] == "queued":  # 대기 중이면 바로 멈춘 것으로 친다. 큐에서 꺼낼 때 건너뛴다
                    self._finish(job, "cancelled")
            return [dict(j) for j in self.jobs.get(pid, [])]

    def clear(self, pid: str, job_id: str = "") -> list[dict]:
        """끝난 작업을 목록에서 뺀다. job_id를 주면 그 하나（하는 중이 아니면）, 안 주면 완료·취소된 것 모두.
        오류는 다시 하거나 하나씩 빼도록 남긴다（화면에서 "끝난 작업 지우기"는 완료·취소만 세어 보인다）."""
        with self.lock:
            rows = self.jobs.get(pid, [])
            if job_id:
                rows[:] = [j for j in rows if j["id"] != job_id or j["state"] in ACTIVE]
            else:
                rows[:] = [j for j in rows if j["state"] not in ("done", "cancelled")]
            return [dict(j) for j in rows]

    def busy(self) -> bool:
        with self.lock:
            return any(j["state"] in ACTIVE for rows in self.jobs.values() for j in rows)

    # ---------- 실행 ----------
    def _finish(self, job: dict, state: str, error: str = "") -> None:
        job["state"], job["error"], job["done_at"] = state, error, now_iso()
        if "stage" in job:
            job["stage"] = ""
        self.cancels.pop(job["id"], None)
        self.waiting.pop(job["id"], None)

    def _tell(self, job: dict):
        """만드는 쪽이 부른다: 지금 하는 일(read write look calc)과 본 단계 수·모든 단계 수."""
        def tell(stage: str, done: int, total: int) -> None:
            with self.lock:
                if job["state"] == "running":
                    job["stage"], job["done"], job["total"] = stage, done, total
        return tell

    def _loop(self) -> None:
        while True:
            _, _, pid, job, ecfg, by, cancel = self.queue.get()
            with self.lock:
                if job["state"] != "queued":
                    continue
                job["state"], job["started"] = "running", now_iso()  # 화면이 "몇 분째"를 센다
            try:
                ws = self.lib.ws(pid)
                if not ws:
                    raise ValueError(tr("没有这篇论文"))
                if job["kind"] == "scan":
                    from . import generate
                    generate.scan_page(ws, int(job["key"]), ecfg, by, cancel)
                else:
                    from .board import agent
                    agent.make(self.app, ws, job["key"], ecfg, by, cancel, usage.Meter(ecfg["engine"]), self._tell(job), job["request"])
                state, error = "done", ""
            except engines.Cancelled:
                state, error = "cancelled", ""
            except Exception as e:  # noqa: BLE001
                state, error = "error", getattr(e, "user_message", str(e))[:500]
                log.exception("문제집 작업 오류 %s %s", job["kind"], job["key"])
            with self.lock:
                self._finish(job, state, error)
