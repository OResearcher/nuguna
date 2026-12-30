"""문제집 모드의 작업 줄: 문제 찾기(scan), 문제 다시 읽기(read), 해설 만들기(lesson). 문서마다 최근 것(KEEP)만 메모리에만 둔다."""
from __future__ import annotations

import queue
import threading

from ..app import cli_models, config
from ..app.i18n import tr
from ..app.log import log
from ..chat import chat_models, chat_options
from ..engines import detect, engines, usage
from ..library.store import now_iso
from . import files
from .board.trace import Trace
from .tool_draft import Drafts

KINDS = {"scan": "scan", "read": "scan", "lesson": "lesson"}  # 작업 종류 → 그 일을 맡는 문제집 AI 역할
MAX_KEYS = {"scan": 5, "read": 40, "lesson": 40}
KEEP = 80
# 작을수록 먼저 꺼낸다. 미리 만드는 해설(ahead)은 지금 보는 것들 뒤에 선다
PRIO = {"read": 0, "lesson": 1, "scan": 2}
PRIO_AHEAD = 3
ACTIVE = ("queued", "running")
GIVE_UP = 3  # 같은 종류의 일이 잇달아 이만큼 실패하면（로그인 풀림, 사용량 한도） 줄 서 있는 나머지를 멈춘다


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
        self.traces: dict[str, Trace] = {}  # 해설 작업 id → 한 일. 다 만든 것은 그 판에 저장되고, 여기는 하는 중이거나 실패한 것을 본다
        self.seq = 0
        self.failed: dict[tuple[str, str], int] = {}  # (문서 id, 종류) → 잇달아 실패한 수
        self.drafts = Drafts(lambda: self._engine("lesson", "", ""))  # 도구 초안（tool_draft.py）. 줄을 서지 않고 바로 쓴다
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
        if not effort:  # 화면에 보인 강도로 만들고, 기록에도 그대로 남긴다（cli_models.effort_of）
            effort = self._usual(ecfg)
        ecfg = engines.for_translation(ecfg)
        return ecfg, {"model": chat_models.label(m), "engine": ecfg["engine"], "effort": effort}

    @staticmethod
    def _usual(ecfg: dict) -> str:
        """강도를 고르지 않았을 때 이 모델이 도는 강도. Claude Code 에는 그 값을 넘겨 화면과 어긋나지 않게 한다. 모르면 ""."""
        engine, c = ecfg["engine"], ecfg.get(ecfg["engine"]) or {}
        effort = c.get("reasoning_effort") or cli_models.effort_of(engine, c.get("model") or "")
        if effort and engine == "claude":
            try:
                chat_options.apply(ecfg, {"reasoning_effort": effort})
            except ValueError:  # 강도를 고를 수 없는 모델
                return ""
        return effort

    def _check(self, ws, kind: str, key: str) -> None:
        if kind == "scan":
            pages = len(((ws.load("paper") or {}).get("meta") or {}).get("pages") or [])
            if not key.isdigit() or not 1 <= int(key) <= pages:
                raise ValueError(tr("页码不对：{page}", page=key[:20]))
        elif kind == "lesson" and not files.problem(ws, key):
            raise ValueError(tr("没有这道题：{id}", id=key[:40]))

    def submit(self, ws, kind: str, keys: list, model: str = "", effort: str = "", ahead: bool = False, request: str = "",
               asks: dict[str, dict] | None = None) -> list[dict]:
        """request: 해설을 다시 만들 때 배우는 사람이 적은 부탁 한 줄. asks: 다시 읽기（read）의 자리와 귀띔（reread.asks）, keys 는 그 열쇠다."""
        if kind not in KINDS:
            raise ValueError(tr("不认识的任务：{kind}", kind=str(kind)[:20]))
        if not isinstance(keys, list) or not keys or len(keys) > MAX_KEYS[kind]:
            raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
        keys = [str(k) for k in dict.fromkeys(keys)]
        for key in keys:
            self._check(ws, kind, key)
        ecfg, by = self._engine(KINDS[kind], str(model or ""), str(effort or ""))
        if kind == "lesson" and ahead and detect.metered(ecfg):
            return []  # 쓴 만큼 내는 API 로는 시키지 않은 해설을 미리 만들지 않는다
        if kind == "lesson" and self.app is not None:
            from .board import agent
            agent.ready(self.app.board_room, ecfg)
        prio = PRIO_AHEAD if ahead and kind == "lesson" else PRIO[kind]
        out = []
        with self.lock:
            rows = self.jobs.setdefault(ws.id, [])
            if not any(j["kind"] == kind and j["state"] in ACTIVE for j in rows):
                self.failed.pop((ws.id, kind), None)  # 새로 시키면 실패도 새로 센다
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
                job = {"id": f"j{self.seq}", "kind": kind, "key": key, "state": "queued", "error": "", "model": by["model"], "effort": by.get("effort", ""),
                       "at": now_iso(), "started": "", "done_at": "", "prio": prio}
                if kind == "lesson":
                    job.update(stage="", done=0, total=0, request=str(request or "").strip()[:500])
                if kind == "read":
                    job["ask"] = asks[key]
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
            self.traces.pop(job["id"], None)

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
            before = [j["id"] for j in rows]
            if job_id:
                rows[:] = [j for j in rows if j["id"] != job_id or j["state"] in ACTIVE]
            else:
                rows[:] = [j for j in rows if j["state"] not in ("done", "cancelled")]
            for gone in set(before) - {j["id"] for j in rows}:
                self.traces.pop(gone, None)
            return [dict(j) for j in rows]

    def record(self, pid: str, key: str) -> dict | None:
        """이 문제의 해설을 만드는 중이거나 마지막에 다 만들지 못했으면 그 작업과 기록."""
        with self.lock:
            job = next((j for j in reversed(self.jobs.get(pid, [])) if j["kind"] == "lesson" and j["key"] == key), None)
            if not job or job["state"] == "done":
                return None
            trace = self.traces.get(job["id"])
            return {**job, "log": trace.rows() if trace else []}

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

    def _give_up(self, pid: str, kind: str, state: str) -> None:
        """여럿을 한꺼번에 시켰을 때 같은 까닭으로 끝까지 실패하며 시간을 쓰지 않게 한다."""
        if state == "cancelled":
            return
        n = self.failed[(pid, kind)] = self.failed.get((pid, kind), 0) + 1 if state == "error" else 0
        if n < GIVE_UP:
            return
        self.failed[(pid, kind)] = 0
        for job in self.jobs.get(pid, []):
            if job["kind"] == kind and job["state"] == "queued":
                self._finish(job, "error", tr("前面连续失败了 {n} 次，先停下了", n=GIVE_UP))

    def _tell(self, job: dict):
        """만드는 쪽이 부른다: 지금 하는 일(read write look calc, workspace-search 처럼 workspace-… 다섯 가지)과 본 단계 수·모든 단계 수."""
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
                elif job["kind"] == "read":
                    from . import generate
                    generate.read_problem(ws, job["key"], job["ask"], ecfg, by, cancel)
                else:
                    from .board import agent
                    with self.lock:
                        trace = self.traces[job["id"]] = Trace()
                    agent.make(self.app, ws, job["key"], ecfg, by, cancel, usage.Meter(ecfg["engine"]), self._tell(job), job["request"], trace)
                state, error = "done", ""
            except engines.Cancelled:
                state, error = "cancelled", ""
            except Exception as e:  # noqa: BLE001
                state, error = "error", getattr(e, "user_message", str(e))[:500]
                log.exception("문제집 작업 오류 %s %s", job["kind"], job["key"])
            with self.lock:
                self._finish(job, state, error)
                self._give_up(pid, job["kind"], state)
