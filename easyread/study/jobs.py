"""문제집 모드의 작업 줄: 문제 찾기(scan)·해설 만들기(lesson)·그려진 그림 보기(look)·그림 만들기(render, visuals 엔진). 문서마다 최근 30개를 메모리에만 둔다.
기존 server/jobs.py의 작은 작업 줄(_small_loop, cancels)과 같은 방식이고, 모델을 부르는 일은 generate.py가 한다."""
from __future__ import annotations

import queue
import threading
import time

from ..app import config
from ..app.i18n import tr
from ..app.log import log
from ..chat import chat_models, chat_options
from ..engines import engines
from ..library.store import now_iso
from . import files, visuals
from .meter import METERED, StudyMeter, save_job

KINDS = ("scan", "lesson", "look", "render")
MAX_KEYS = {"scan": 5, "lesson": 5, "look": 1, "render": 50}
KEEP = 30
ROLE = {"scan": "scan", "lesson": "lesson", "look": "lesson", "render": "lesson"}  # render 의 모델은 원본을 고칠 때만 쓴다  # 작업 종류 → 문제집 AI 역할
# 작을수록 먼저 꺼낸다. 미리 만드는 해설(ahead)은 지금 보는 것들 뒤에 선다
# render 는 영상 하나가 몇 분이라 자기 줄과 일꾼 하나를 쓴다. 그 줄에서는 다이어그램이 영상보다 먼저
PRIO = {"lesson": 1, "scan": 2, "look": 2, "render": 2}
PRIO_DIAGRAM = 1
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
        self.render_queue: queue.PriorityQueue = queue.PriorityQueue()
        self.claim_lock = threading.Lock()  # 두 작업이 같은 개념 영상을 함께 맡지 않게
        self.waiting: dict[str, tuple] = {}  # 작업 id → 큐에 넣은 값(우선순위를 올려 다시 넣을 때 쓴다)
        self.lock = threading.Lock()
        self.jobs: dict[str, list[dict]] = {}  # 문서 id → 작업(오래된 것부터)
        self.cancels: dict[str, threading.Event] = {}  # 작업 id → 멈춤 신호
        self.seq = 0
        for q in (self.queue, self.queue, self.render_queue):
            threading.Thread(target=self._loop, args=(q,), daemon=True).start()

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
        line = self.render_queue if kind == "render" else self.queue
        figs = {key: self._figure(ws, key) for key in keys} if kind == "render" else {}
        out = []
        with self.lock:
            rows = self.jobs.setdefault(ws.id, [])
            for key in keys:
                # 하는 중인 render 는 옛 원본일 수 있다: 대기 중인 것만 같은 작업으로 친다
                live = ("queued",) if kind == "render" else ACTIVE
                concept, diagram = figs.get(key, ("", False))
                sid = key.partition("/")[2]
                same = next((j for j in rows if j["kind"] == kind and j["state"] in live
                             and (j["key"] == key or concept and j.get("concept") == concept and j["key"].partition("/")[2] == sid)), None)
                if same:
                    if same["state"] == "queued" and prio < same["prio"]:  # 미리 만들던 해설을 지금 열었다
                        same["prio"] = prio
                        self.seq += 1
                        line.put((prio, self.seq, *self.waiting[same["id"]]))  # 먼저 넣은 것은 나중에 건너뛴다
                    out.append(dict(same))
                    continue
                self.seq += 1
                job = {"id": f"j{self.seq}", "kind": kind, "role": role, "key": key, "state": "queued", "error": "", "model": label,
                       "at": now_iso(), "started": "", "done_at": "", "prio": PRIO_DIAGRAM if diagram else prio}
                if kind != "scan":
                    job["stage"] = ""
                if kind in ("lesson", "look"):  # 그림을 몇 장 중 몇 장 그렸나
                    job["done"] = job["total"] = 0
                if concept:
                    job["concept"] = concept
                rows.append(job)
                cancel = self.cancels[job["id"]] = threading.Event()
                item = self.waiting[job["id"]] = (ws.id, job, ecfg, by, cancel)
                line.put((job["prio"], self.seq, *item))
                out.append(dict(job))
            self._trim(rows)
        return out

    def _figure(self, ws, key: str) -> tuple[str, bool]:
        """render 작업의 (개념 장면이면 개념 id, 다이어그램인가)."""
        pid, _, sid = key.partition("/")
        concept = (files.load_lesson(ws, pid) or {}).get("concept") or "" if sid.startswith("concept/") else ""
        return concept, visuals.kind_of(ws, pid, sid) == "archify"

    def render_pending(self, ws, pid: str, model: str = "", effort: str = "",
                       engine: tuple[dict, dict] | None = None) -> list[dict]:
        """문제의 설명·공통 개념 그림 중 만들어야 하는 것마다 render 작업을 쌓는다.
        engine 도 model 도 없으면 이 문서에서 설명용으로 고른 모델을 쓴다(단추, 채팅 고치기)."""
        if not engine and not model:
            chosen = files.load_state(ws).get("settings") or {}
            model = str(chosen.get("lesson_model", chosen.get("model")) or "")
            effort = effort or str(chosen.get("lesson_effort", chosen.get("effort")) or "")
            if model and not any(m.get("id") == model for m in chat_models.models(config.load())):
                model = effort = ""  # 목록에서 사라진 모델이면 설정을 따른다
        with self.claim_lock:
            cid = (files.load_lesson(ws, pid) or {}).get("concept")
            busy = set()
            for j in self.list(ws.id):
                if j["kind"] == "render" and j["state"] in ACTIVE:
                    owner, _, sid = j["key"].partition("/")
                    # 장면 id 는 문제끼리 겹친다: 개념 장면은 같은 개념, 나머지는 같은 문제의 것만
                    if (j.get("concept") == cid) if sid.startswith("concept/") else owner == pid:
                        busy.add(sid)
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
        queued_job = None
        with self.lock:
            job = next((j for j in self.jobs.get(pid, []) if j["id"] == job_id), None)
            if not job or job["state"] not in ACTIVE:
                return [dict(j) for j in self.jobs.get(pid, [])]
            ev = self.cancels.get(job_id)
            if ev:
                ev.set()
            if job["state"] == "queued":  # 대기 중이면 바로 멈춘 것으로 친다. 큐에서 꺼낼 때 건너뛴다
                self._finish(job, "cancelled")
                queued_job = dict(job)
                if job["kind"] == "render":
                    dropped = job["key"]
            rows = [dict(j) for j in self.jobs.get(pid, [])]
        ws = self.lib.ws(pid) if (dropped or (queued_job and queued_job["kind"] in METERED)) else None
        if ws:  # 안 돌 작업이라 그림이 queued 로 남지 않게
            if dropped:
                visuals.fail(ws, *dropped.split("/", 1), tr("已取消"))
            if queued_job and queued_job["kind"] in METERED:
                try:
                    save_job(ws, queued_job, StudyMeter(""), "cancelled", elapsed_s=0.0, doc=pid)
                except Exception:  # noqa: BLE001  계측 저장 실패가 취소를 막지 않게
                    log.exception("사용량 저장 실패 %s %s", queued_job["kind"], queued_job["key"])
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
    def _finish(self, job: dict, state: str, error: str = "", done_at: str = "") -> None:
        job["state"], job["error"], job["done_at"] = state, error, done_at or now_iso()
        if "stage" in job:
            job["stage"] = ""
        self.cancels.pop(job["id"], None)
        self.waiting.pop(job["id"], None)

    def _tell(self, job: dict):
        """만드는 쪽이 부른다: 지금 단계와 끝난 수."""
        def tell(stage: str, done: int, total: int) -> None:
            with self.lock:
                if job["state"] == "running":
                    job["stage"], job["done"], job["total"] = stage, done, total
        return tell

    def _render_ctx(self, ws, job: dict, ecfg: dict, cancel, meter=None) -> dict:
        from . import generate
        pid, sid = job["key"].split("/", 1)
        if visuals.kind_of(ws, pid, sid) == "manim":
            ecfg = generate.drawing(ecfg)

        def ask(prompt, images=()):
            if meter is not None:
                meter.attempt(job.get("stage") or "render")  # 렌더는 generate._ask를 거치지 않는다
            return engines.run(generate.vision(ecfg) if images else ecfg, prompt, ws.root, list(images), cancel, meter)

        def stage(name):
            with self.lock:
                job["stage"] = name

        return {"cancel": cancel, "ask": ask, "stage": stage, "see": lambda path: generate.see(ws, ecfg, path),
                "about": generate.about(ws, pid, sid), "lang": generate.reply_lang(ws),
                **generate.film_context(ws, pid, sid)}

    def _loop(self, line: queue.PriorityQueue | None = None) -> None:
        line = self.queue if line is None else line
        while True:
            _, _, pid, job, ecfg, by, cancel = line.get()
            with self.lock:
                if job["state"] != "queued":
                    continue
                job["state"], job["started"] = "running", now_iso()  # 화면이 "몇 분째"를 센다
            t0 = time.perf_counter()
            ws, meter = None, None
            if job["kind"] in METERED:
                meter = StudyMeter(by.get("engine") or ecfg.get("engine") or "")
            try:
                ws = self.lib.ws(pid)
                if not ws:
                    raise ValueError(tr("没有这篇论文"))
                from . import generate  # 실행할 때 불러 온다(모델 쪽 코드는 W2)
                if job["kind"] == "scan":
                    generate.scan_page(ws, int(job["key"]), ecfg, by, cancel)
                elif job["kind"] == "lesson":
                    generate.make_lesson(ws, job["key"], ecfg, by, cancel, meter=meter, tell=self._tell(job))
                    # 끝났다고 알리기 전에 쌓는다: 화면이 작업이 없다고 보고 그만 묻지 않게
                    try:
                        self.render_pending(ws, job["key"], engine=(ecfg, by))
                    except Exception:  # noqa: BLE001  해설은 만들어졌다
                        log.exception("동영상·다이어그램 접수 실패 %s", job["key"])
                elif job["kind"] == "look":
                    generate.check_figures(ws, job["key"], ecfg, cancel, meter=meter, tell=self._tell(job))
                else:
                    visuals.run(ws, *job["key"].split("/", 1), self._render_ctx(ws, job, ecfg, cancel, meter))
                state, error = "done", ""
            except engines.Cancelled:
                state, error = "cancelled", ""
            except Exception as e:  # noqa: BLE001
                state, error = "error", getattr(e, "user_message", str(e))[:500]
                log.exception("문제집 작업 오류 %s %s", job["kind"], job["key"])
            # 완료가 관찰되면 사용량 기록도 읽을 수 있어야 한다. 디스크 대기 중에는 큐 잠금을 잡지 않는다.
            done_at = now_iso()
            if meter is not None and ws is not None:
                try:
                    save_job(ws, dict(job, done_at=done_at), meter, state, elapsed_s=time.perf_counter() - t0, doc=pid, by=by)
                except Exception:  # noqa: BLE001  계측 저장 실패가 작업 결과를 덮지 않게
                    log.exception("사용량 저장 실패 %s %s", job["kind"], job["key"])
            with self.lock:
                self._finish(job, state, error, done_at)
