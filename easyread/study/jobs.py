"""문제집 모드의 작업 줄: 문제 찾기(scan)·해설 만들기(lesson)·그림 만들기(render, visuals 엔진). 문서마다 최근 30개를 메모리에만 둔다.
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
from . import files, visuals

KINDS = ("scan", "lesson", "render")
MAX_KEYS = {"scan": 5, "lesson": 5, "render": 50}
KEEP = 30
ROLE = {"scan": "scan", "lesson": "lesson", "render": "lesson"}  # render 의 모델은 원본을 고칠 때만 쓴다  # 작업 종류 → 문제집 AI 역할
# 작을수록 먼저 꺼낸다. 미리 만드는 해설(ahead)은 지금 보는 것들 뒤에 선다
PRIO = {"lesson": 1, "scan": 2, "render": 2}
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
    def __init__(self, lib):
        self.lib = lib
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
        elif kind == "render":  # "<문제 id>/<장면 id>"
            pid, _, sid = key.partition("/")
            if not files.problem(ws, pid) or sid not in visuals.scene_ids(ws, pid):
                raise ValueError(tr("没有这道题：{id}", id=key[:40]))
        elif not files.problem(ws, key):
            raise ValueError(tr("没有这道题：{id}", id=key[:40]))

    def submit(self, ws, kind: str, keys: list, model: str = "", effort: str = "", ahead: bool = False,
               engine: tuple[dict, dict] | None = None) -> list[dict]:
        if kind not in KINDS:
            raise ValueError(tr("不认识的任务：{kind}", kind=str(kind)[:20]))
        if not isinstance(keys, list) or not keys or len(keys) > MAX_KEYS[kind]:
            raise ValueError(tr("一次最多 {n} 个", n=MAX_KEYS[kind]))
        keys = [str(k) for k in dict.fromkeys(keys)]
        model, effort = str(model or ""), str(effort or "")
        for key in keys:
            self._check(ws, kind, key)
        role = ROLE[kind]
        ecfg, by = engine or self._engine(role, model, effort)
        label = by["model"] + (" · " + by["effort"] if by["effort"] else "")
        prio = PRIO_AHEAD if ahead and kind == "lesson" else PRIO[kind]
        out = []
        with self.lock:
            rows = self.jobs.setdefault(ws.id, [])
            for key in keys:
                # 하는 중인 render 는 옛 원본일 수 있다: 대기 중인 것만 같은 작업으로 친다
                live = ("queued",) if kind == "render" else ACTIVE
                same = next((j for j in rows if j["kind"] == kind and j["key"] == key and j["state"] in live), None)
                if same:
                    if same["state"] == "queued" and prio < same["prio"]:  # 미리 만들던 해설을 지금 열었다
                        same["prio"] = prio
                        self.seq += 1
                        self.queue.put((prio, self.seq, *self.waiting[same["id"]]))  # 먼저 넣은 것은 나중에 건너뛴다
                    out.append(dict(same))
                    continue
                self.seq += 1
                job = {"id": f"j{self.seq}", "kind": kind, "role": role, "key": key, "state": "queued", "error": "", "model": label,
                       "at": now_iso(), "started": "", "done_at": "", "prio": prio}
                rows.append(job)
                cancel = self.cancels[job["id"]] = threading.Event()
                item = self.waiting[job["id"]] = (ws.id, job, ecfg, by, cancel)
                self.queue.put((prio, self.seq, *item))
                out.append(dict(job))
            self._trim(rows)
        return out

    def render_pending(self, ws, pid: str, model: str = "", effort: str = "",
                       engine: tuple[dict, dict] | None = None) -> list[dict]:
        """문제의 설명·공통 개념 그림 중 만들어야 하는 것마다 render 작업을 쌓는다."""
        busy = {j["key"].split("/", 1)[1] for j in self.list(ws.id) if j["kind"] == "render" and j["state"] in ACTIVE}
        claimed = visuals.claim(ws, pid, busy)
        out: list[dict] = []
        try:
            for i in range(0, len(claimed), MAX_KEYS["render"]):
                keys = [f"{pid}/{sid}" for sid in claimed[i:i + MAX_KEYS["render"]]]
                out += self.submit(ws, "render", keys, model, effort, engine=engine)
        except Exception as e:
            for sid in claimed:
                visuals.fail(ws, pid, sid, str(e)[:500])
            raise
        return out

    def _trim(self, rows: list[dict]) -> None:
        for job in [j for j in rows if j["state"] not in ACTIVE][:max(0, len(rows) - KEEP)]:
            rows.remove(job)

    # ---------- 조회, 취소 ----------
    def list(self, pid: str) -> list[dict]:
        with self.lock:
            return [dict(j) for j in self.jobs.get(pid, [])]

    def cancel(self, pid: str, job_id: str) -> list[dict]:
        dropped = ""
        with self.lock:
            job = next((j for j in self.jobs.get(pid, []) if j["id"] == job_id), None)
            if not job or job["state"] not in ACTIVE:
                return [dict(j) for j in self.jobs.get(pid, [])]
            ev = self.cancels.get(job_id)
            if ev:
                ev.set()
            if job["state"] == "queued":  # 대기 중이면 바로 멈춘 것으로 친다. 큐에서 꺼낼 때 건너뛴다
                self._finish(job, "cancelled")
                if job["kind"] == "render":
                    dropped = job["key"]
            rows = [dict(j) for j in self.jobs.get(pid, [])]
        ws = self.lib.ws(pid) if dropped else None
        if ws:  # 안 돌 작업이라 그림이 queued 로 남지 않게
            visuals.fail(ws, *dropped.split("/", 1), tr("已取消"))
        return rows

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
        self.cancels.pop(job["id"], None)
        self.waiting.pop(job["id"], None)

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
                from . import generate  # 실행할 때 불러 온다(모델 쪽 코드는 W2)
                if job["kind"] == "scan":
                    generate.scan_page(ws, int(job["key"]), ecfg, by, cancel)
                elif job["kind"] == "lesson":
                    generate.make_lesson(ws, job["key"], ecfg, by, cancel)
                    # 끝났다고 알리기 전에 쌓는다: 화면이 작업이 없다고 보고 그만 묻지 않게
                    try:
                        self.render_pending(ws, job["key"], engine=(ecfg, by))
                    except Exception:  # noqa: BLE001  해설은 만들어졌다
                        log.exception("동영상·다이어그램 접수 실패 %s", job["key"])
                else:
                    ask = lambda prompt: engines.run(ecfg, prompt, ws.root, [], cancel, None)  # noqa: E731
                    visuals.run(ws, *job["key"].split("/", 1), {"cancel": cancel, "ask": ask})
                state, error = "done", ""
            except engines.Cancelled:
                state, error = "cancelled", ""
            except Exception as e:  # noqa: BLE001
                state, error = "error", str(e)[:500]
                log.exception("문제집 작업 오류 %s %s", job["kind"], job["key"])
            with self.lock:
                self._finish(job, state, error)
