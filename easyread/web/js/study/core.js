/* 문제집 모드의 공통부: 자료 받기, 기록 보내기, 화면 이동, 글과 수식 그리기.
   화면 파일(lesson, skim, recall, finder, pages, engine)은 서로 부르지 않고 PR.study와 이벤트로만 만난다.
   이벤트: study-data（자료가 바뀜） study-now（모드·문제·장면·쪽이 바뀜） study-spots（책에서 짚을 곳）
           study-pick（책에서 짚은 곳을 누름） study-jobs（작업 목록이 바뀜） study-open（처음 열고 지난번 자리로 간 뒤） study-scene（배우기 단계를 새로 그림）
           study-lesson（저장된 해설이 바뀜） study-edited（채팅에서 AI 가 해설을 고침） */
(function (PR) {
  "use strict";
  const pid = decodeURIComponent((location.pathname.match(/^\/study\/([^/]+)/) || [])[1] || "");
  const base = "/api/p/" + encodeURIComponent(pid) + "/study";
  const MODES = ["find", "skim", "learn", "recall"];
  const S = PR.study = {
    pid, base, data: null, lessons: {}, now: { mode: "find", problem: "", scene: "", page: 1 },
  };

  const answerKey = "easyread-study-show-answers:" + pid;
  S.showAnswers = PR.ls.get(answerKey, false) === true;
  S.toggleAnswers = () => {
    S.showAnswers = !S.showAnswers;
    PR.ls.set(answerKey, S.showAnswers);
    PR.emit("study-answers", S.showAnswers);
  };
  // Keep the last lesson independent of visits to the finder and review queue.
  const bookmark = "easyread-study-lesson:" + pid;
  S.resume = () => {
    const at = S.data?.state?.at;
    const saved = at?.mode === "learn" ? at : PR.ls.get(bookmark, null);
    return saved?.problem && S.problem(saved.problem) ? saved : null;
  };

  /* ---------- 글과 수식 ---------- */
  const macros = {
    "\\ca": "\\htmlClass{st-ca}{#1}", "\\cb": "\\htmlClass{st-cb}{#1}",
    "\\cc": "\\htmlClass{st-cc}{#1}", "\\ct": "\\htmlClass{st-ct}{#1}",
  };
  const trust = (ctx) => ctx.command === "\\htmlClass" && /^st-c[abct]$/.test(ctx.class);
  const texCache = new Map();
  S.tex = function (tex, display) {
    const key = (display ? "D" : "I") + tex;
    if (texCache.has(key)) return texCache.get(key);
    let html;
    try {
      html = katex.renderToString(String(tex || ""), { displayMode: !!display, throwOnError: false, strict: "ignore", trust, macros: Object.assign({}, macros) });
    } catch (e) {
      html = "<code>" + PR.esc(tex) + "</code>";
    }
    texCache.set(key, html);
    return html;
  };
  /* **굵게**, $수식$, [[a|색 글자]], 줄바꿈. HTML은 모두 글자로 바뀐다. */
  S.rich = function (text) {
    const parts = String(text == null ? "" : text).split(/(\$[^$\n]+\$)/g);
    return parts.map((p, i) => {
      if (i % 2) return S.tex(p.slice(1, -1), false);
      return PR.esc(p)
        .replace(/\[\[([abct])\|([^\]\n]+)\]\]/g, '<b class="st-c$1">$2</b>')
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/\n/g, "<br>");
    }).join("");
  };
  /* 화면 낭독기와 title 에 넣을 글: 수식 표시를 벗긴다 */
  S.plain = (text) => String(text == null ? "" : text)
    .replace(/\\(?:c[abct]|text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, "$1").replace(/\\(?:left|right|d?quad)(?![a-zA-Z])|\\[,;:! ]/g, " ")
    .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\\times/g, "×").replace(/\\div/g, "÷").replace(/\\cdot(?![a-z])/g, "·").replace(/\\Omega/g, "Ω").replace(/\\tau/g, "τ").replace(/\\([a-zA-Z]+)/g, "$1").replace(/\[\[[abct]\|([^\]\n]+)\]\]/g, "$1").replace(/\*\*|[${}\\]/g, "");
  S.paras = (list) => [].concat(list || []).filter(Boolean).map((p) => "<p>" + S.rich(p) + "</p>").join("");

  /* ---------- 자료 ---------- */
  S.api = (path, body) => PR.api(base + (path ? "/" + path : ""), body === undefined ? undefined : { method: "POST", body });
  S.problem = (id) => ((S.data && S.data.problems) || []).find((p) => p.id === id) || null;
  /* 정답 한 줄: "② 4 ms" */
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  S.answerText = (p) => { const a = (p && p.answer) || {}; return (a.no > 0 && !/^[\u2460-\u2473]/.test(a.text || "") ? (CIRC[a.no - 1] || a.no) + "\u00a0" : "") + (a.text || ""); };
  /* 책에서 잘라 낸 문제 그림（다음 쪽으로 이어지면 more 까지）. 상자나 쪽 그림이 없으면 "" */
  S.clip = function (p) {
    const pic = (n, boxes) => {
      const page = ((S.data && S.data.pages) || [])[n - 1];
      return page && page.img ? { src: "/p/" + encodeURIComponent(pid) + "/" + page.img + "?w=1400", w: page.w, h: page.h, boxes } : null;
    };
    const first = p && (p.boxes || []).length ? pic(p.page, p.boxes) : null;
    return first ? window.StudyClip.html({ ...first, more: (p.more || []).map((m) => pic(m.page, m.boxes)) }) : "";
  };
  /* 문제가 놓인 자리 전부: [{page, box}…] */
  S.places = (p) => [...((p && p.boxes) || []).map((box) => ({ page: p.page, box })), ...((p && p.more) || []).flatMap((m) => m.boxes.map((box) => ({ page: m.page, box })))];
  /* 공부하는 차례. 처음에는 책 순서이고 "같은 개념끼리"는 고른 사람만 */
  S.order = () => S.setting("order", "book");
  S.ordered = () => PR.studySchedule.order((S.data && S.data.problems) || [], S.order());
  let loadVersion = 0, savedVersion = 0;
  S.load = async function () {
    const version = ++loadVersion, saved = savedVersion;
    const d = await S.api("");
    if (version !== loadVersion && S.data) return S.data;
    // A slower index response must not erase marks acknowledged during its flight.
    if (saved !== savedVersion && S.data?.state) d.state = S.data.state;
    if (d.token) PR.token = d.token;
    S.data = d;
    applyPending();
    PR.emit("study-data", d);
    PR.emit("study-jobs", d.jobs || []);
    watchJobs();
    return d;
  };
  /* 설명은 한 번 받으면 기억한다. again이면 새로 받는다. 같은 것을 받는 중이면 그 요청을 같이 쓴다. → {lesson, draft, photo} */
  const inflight = new Map(), refreshing = new Map();
  S.lesson = function (id, again) {
    if (!again && S.lessons[id]) return Promise.resolve(S.lessons[id]);
    if (inflight.has(id)) return inflight.get(id);
    const p = S.api("lesson/" + encodeURIComponent(id)).then((d) => {
      if (inflight.get(id) === p && d.lesson) S.lessons[id] = d; // 그사이 새로 만들어졌으면 옛 답은 기억하지 않는다
      return d;
    }).finally(() => { if (inflight.get(id) === p) inflight.delete(id); });
    inflight.set(id, p);
    return p;
  };

  S.forget = (id) => { delete S.lessons[id]; inflight.delete(id); refreshing.delete(id); };
  /* 저장된 해설이 바뀌었을 때（새로 만듦, 고침, 되돌림）: 다시 받아 study-lesson 으로 알린다 */
  S.refresh = async function (id, invalidated = false) {
    if (!invalidated) S.forget(id);
    const request = S.lesson(id, true);
    refreshing.set(id, request);
    let d;
    try {
      d = await request;
      if (refreshing.get(id) !== request) return d;
    } finally {
      if (refreshing.get(id) === request) refreshing.delete(id);
    }
    const p = S.problem(id);
    if (p) p.lesson = !!d.lesson;
    PR.emit("study-lesson", { problem: id, lesson: d.lesson });
    return d;
  };

  /* 다음 문제의 이미 만든 설명을 쉬는 시간에 미리 받는다. list는 공부하는 차례대로 */
  S.nextIds = (list, currentId, k) => {
    const i = list.findIndex((p) => p.id === currentId);
    return i < 0 ? [] : list.slice(i + 1, i + 1 + k).filter((p) => p.lesson).map((p) => p.id);
  };
  const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn) : setTimeout(fn, 300));
  // At most two speculative requests. Replace stale plans on navigation.
  let plan = [], scheduled = false, running = 0;
  function pump() {
    scheduled = false;
    while (running < 2 && plan.length) {
      const id = plan.shift();
      if (S.lessons[id] || inflight.has(id)) continue;
      running++;
      S.lesson(id).catch(() => {}).finally(() => { running--; pump(); });
    }
  }
  S.prefetch = ids => {
    plan = [...new Set(ids)].slice(0, 2);
    if (!scheduled && plan.length) { scheduled = true; idle(pump); }
  };
  PR.on("study-now", now => {
    if (now.mode === "recall") { plan = []; return; } // recall supplies its own mixed order
    S.prefetch(now.mode === "learn" && now.problem && S.data ? S.nextIds(S.ordered(), now.problem, 2) : []);
  });

  /* ---------- 기록（ops）: 화면에 바로 반영하고, 모아서 보낸다. 실패하면 브라우저에 남겨 두고 다시 보낸다 ---------- */
  const KEY = "easyread-study-ops:" + pid;
  let pending = PR.ls.get(KEY, []), timer = null;
  function local(op) {
    const st = S.data && S.data.state;
    if (!st) return;
    const at = op.at;
    if (op.op === "settings") {
      st.settings = st.settings || {}; st.settings_at = st.settings_at || {};
      Object.entries(op.set || {}).forEach(([k, v]) => {
        if ((st.settings_at[k] || "") <= at) { st.settings[k] = v; st.settings_at[k] = at; }
      });
    } else if (op.op === "at") {
      if ((st.at && st.at.at || "") <= at) st.at = { mode: op.mode, problem: op.problem, scene: op.scene, page: op.page, at };
    } else if (op.op === "mark") {
      const list = (st.marks = st.marks || {})[op.problem] = (st.marks[op.problem] || []).filter((m) => m.at !== at);
      list.push({ mark: op.mark, at }); list.sort((x, y) => (x.at < y.at ? -1 : 1));
    } else if (op.op === "mark_del") {
      if (st.marks && st.marks[op.problem]) st.marks[op.problem] = st.marks[op.problem].filter((m) => m.at !== at);
    } else if (op.op === "simulation") {
      const saved = st.simulations || (st.simulations = {});
      const key = simulationKey(op);
      if (!saved[key] || saved[key].at <= at) saved[key] = { at, rows: op.rows };
      const keys = Object.keys(saved).sort();
      if (keys.length > 30) delete saved[keys.reduce((a, b) => saved[a].at <= saved[b].at ? a : b)];
    } else if (op.op === "seen") {
      st.seen = st.seen || {}; st.seen[op.problem] = Math.max(st.seen[op.problem] || 0, op.n);
    } else if (op.op === "fix") {
      st.fixes = st.fixes || {}; st.fixes[op.problem] = Object.assign({}, st.fixes[op.problem], op.set, { at });
    }
  }
  function applyPending() { pending.forEach(local); }
  function simulationKey({ problem, version, scene }) { return [problem, version, scene].join("/"); }
  S.simulation = function (problem, version, scene) {
    if (!Number.isSafeInteger(version) || version < 1) return null;
    const scope = { problem, version, scene };
    return {
      read: () => S.data?.state?.simulations?.[simulationKey(scope)]?.rows || [],
      commit(rows) {
        S.op({ op: "simulation", ...scope, rows }, true);
        S.flush().then(ok => PR.toast(ok ? PR.t("已保存") : PR.t("尚未保存成功，请保持标签打开，稍后重试")));
      },
    };
  };
  S.op = function (op, quiet) {
    op = Object.assign({ at: PR.nowIso() }, op);
    pending.push(op); PR.ls.set(KEY, pending);
    local(op);
    if (!quiet && op.op !== "at") PR.emit("study-data", S.data);
    clearTimeout(timer); timer = setTimeout(() => S.flush(), 500);
    return op;
  };
  // One writer. The immutable outgoing batch and the live tail share a durable
  // outbox until acknowledgement, including when the tab is closed mid-request.
  let saving = null;
  async function drain() {
    try {
      while (pending.length) {
        const ops = pending.slice();
        const r = await S.api("state", { ops, client: "study" });
        savedVersion++;
        pending = pending.slice(ops.length);
        PR.ls.set(KEY, pending);
        if (S.data && r.state) { S.data.state = r.state; applyPending(); }
      }
      return true;
    } catch (e) {
      clearTimeout(timer); timer = setTimeout(() => S.flush(), 5000);
      return false;
    }
  }
  S.flush = async function (leaving) {
    clearTimeout(timer);
    if (!pending.length || !PR.token) return true;
    if (leaving) {
      fetch(base + "/state", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "X-Token": PR.token }, body: JSON.stringify({ ops: pending, client: "study" }) }).catch(() => {});
      return true;
    }
    if (!saving) saving = drain().finally(() => { saving = null; });
    return saving;
  };
  /* 탭을 닫을 때 tabs.js가 부른다. 다 보냈으면 true */
  PR.flushProgress = () => S.flush();
  window.addEventListener("pagehide", () => S.flush(true));

  S.setting = (key, fallback) => {
    const v = S.data && S.data.state && S.data.state.settings && S.data.state.settings[key];
    return v === undefined ? fallback : v;
  };
  S.set = (obj) => S.op({ op: "settings", set: obj });
  /* 역할（scan·lesson）의 이 문서 값. 새 키가 없는 옛 문서는 model/effort 를 두 역할에 쓴다. ""는 "설정 따름" */
  S.roleSetting = (role) => {
    const read = (k) => { const v = S.setting(role + "_" + k); return v === undefined ? S.setting(k, "") : v; };
    return { model: read("model"), effort: read("effort") };
  };

  /* ---------- 이동 ---------- */
  S.go = function (to) {
    const next = Object.assign({}, S.now, to || {});
    if (!MODES.includes(next.mode)) next.mode = "find";
    if (to && to.problem && to.problem !== S.now.problem && !("scene" in to)) next.scene = "";
    if (to && to.problem && !("page" in to)) { const p = S.problem(to.problem); if (p) next.page = p.page; }
    S.now = next;
    document.body.dataset.mode = next.mode;
    if (next.mode === "learn" && next.problem) PR.ls.set(bookmark, { problem: next.problem, scene: next.scene });
    S.op({ op: "at", mode: next.mode, problem: next.problem, scene: next.scene, page: next.page }, true);
    PR.emit("study-now", S.now);
  };
  S.spots = (detail) => PR.emit("study-spots", detail);
  S.pick = (detail) => PR.emit("study-pick", detail);

  /* ---------- 작업 ---------- */
  const busy = (jobs) => (jobs || []).some((j) => j.state === "queued" || j.state === "running");
  const jobSig = (j) => j.state + (j.stage ? ":" + j.stage + (j.total ? ":" + j.done + "/" + j.total : "") : "");
  S.jobsSig = (jobs) => (jobs || []).map((j) => j.id + ":" + jobSig(j)).join(",");
  S.pollDelay = (elapsedMs) => (elapsedMs < 20000 ? 1500 : elapsedMs < 60000 ? 3000 : 5000);
  /* ms만큼 쉰다. 탭이 숨어 있으면 타이머 없이 기다리다가, 다시 보이면 바로 끝낸다 */
  const pause = (ms) => new Promise((resolve) => {
    let timer = null, hid = false;
    const done = () => { document.removeEventListener("visibilitychange", see); resolve(); };
    function see() {
      if (document.hidden) { hid = true; clearTimeout(timer); } else if (hid) done();
    }
    document.addEventListener("visibilitychange", see);
    if (document.hidden) hid = true; else timer = setTimeout(done, ms);
  });
  let watching = false, busySince = 0;
  async function watchJobs() {
    if (watching) return;
    if (!busy(S.data && S.data.jobs)) { busySince = 0; return; }
    watching = true;
    busySince = busySince || Date.now();
    let finished = false;
    try {
      while (!finished && busy(S.data.jobs)) {
        await pause(S.pollDelay(Date.now() - busySince));
        const before = new Map(S.data.jobs.map((j) => [j.id, j.state]));
        const { jobs } = await S.api("jobs").catch(() => ({ jobs: S.data.jobs }));
        const changed = S.jobsSig(jobs) !== S.jobsSig(S.data.jobs), done = jobs.filter((j) => before.get(j.id) !== j.state && j.state === "done");
        S.data.jobs = jobs;
        const ready = [...new Set(done.filter(j => j.kind === "lesson").map(j => j.key))];
        // Jobs can finish together. Invalidate all first, and prioritize the open page.
        ready.forEach(S.forget);
        ready.sort((a, b) => Number(b === S.now.problem) - Number(a === S.now.problem));
        const worker = async () => {
          while (ready.length) await S.refresh(ready.shift(), true).catch(() => {});
        };
        await Promise.all([worker(), worker()]);
        if (changed) PR.emit("study-jobs", jobs);
        finished = done.length > 0;
      }
    } finally { watching = false; }
    if (finished) await S.load(); // load가 남은 작업의 감시를 이어 받는다
    else busySince = 0;
  }
  /* 화면을 연다: 자료를 받고 지난번 보던 곳으로 */
  S.start = async function () {
    S.load().then((d) => {
      document.title = (d.title || "") + " · " + PR.t("习题集");
      const at = (d.state && d.state.at) || {};
      S.go({ mode: MODES.includes(at.mode) ? at.mode : "find", problem: at.problem || "", scene: at.scene || "", page: at.page || ((d.problems || [])[0] || {}).page || 1 });
      PR.emit("study-open", d);  // 주소로 온 자리（surface.js）는 지난번 보던 곳 다음에
    }).catch((e) => {
      const stage = document.getElementById("studyStage");
      if (stage) stage.innerHTML = '<p class="st-fatal" role="alert">' + PR.esc(e.message) + "</p>";
    });
  };
  /* kind: scan | read | lesson. body 는 docs/api.md. 모델과 추론 강도는 이 문서의 역할별 설정을 쓴다 */
  S.run = async function (kind, body) {
    const r = await S.api(kind, Object.assign(S.roleSetting(kind === "scan" || kind === "read" ? "scan" : "lesson"), body));
    const seen = new Set(r.jobs.map((j) => j.id));
    S.data.jobs = r.jobs.concat((S.data.jobs || []).filter((j) => !seen.has(j.id)));
    PR.emit("study-jobs", S.data.jobs);
    watchJobs();
    return r.jobs;
  };
  S.cancel = (job) => S.api("cancel", { job }).then((r) => { S.data.jobs = r.jobs; PR.emit("study-jobs", r.jobs); });
  S.jobFor = (kind, key) => ((S.data && S.data.jobs) || []).find((j) => j.kind === kind && j.key === String(key) && (j.state === "queued" || j.state === "running")) || null;
  /* 끝난 작업 지우기. job 을 주면 그 하나만（하는 중인 작업은 서버가 남긴다） */
  S.clearJobs = (job) => S.api("clear", job ? { job } : {}).then((r) => { S.data.jobs = r.jobs; PR.emit("study-jobs", r.jobs); });

  /* ---------- 걸린 시간: 오래 걸리는 작업도 움직이고 있다는 것을 숫자로 보인다 ---------- */
  S.took = (from, to, now) => {
    const a = Date.parse(from || ""), b = to ? Date.parse(to) : (now || Date.now());
    return a && b >= a ? b - a : 0;
  };
  /* round: "보통 4분쯤"처럼 어림한 값 */
  S.dur = (ms, round) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (round) return s >= 90 ? PR.t("{m} 分钟", { m: Math.round(s / 60) }) : PR.t("{s} 秒", { s: Math.max(10, Math.round(s / 10) * 10) });
    if (s < 60) return PR.t("{s} 秒", { s });
    const m = Math.floor(s / 60);
    return m < 60 ? PR.t("{m} 分 {s} 秒", { m, s: s % 60 }) : PR.t("{h} 小时 {m} 分", { h: Math.floor(m / 60), m: m % 60 });
  };
  /* 같은 종류의 끝난 작업이 걸린 시간의 가운데 값. 끝난 것이 없으면 0 */
  S.typical = (jobs, kind) => {
    const xs = (jobs || []).filter((j) => j.kind === kind && j.state === "done" && j.started && j.done_at)
      .map((j) => S.took(j.started, j.done_at)).filter(Boolean).sort((a, b) => a - b);
    return xs.length ? xs[(xs.length - 1) >> 1] : 0;
  };
  /* 서버가 꺼내는 순서（study/jobs.py: 우선순위, 들어온 차례） */
  S.jobOrder = (j) => (j.prio || 0) * 1e9 + (parseInt(String(j.id).slice(1), 10) || 0);
  /* 작업 한 줄의 상태 글. 대기면 앞에 몇 개, 하는 중이면 몇 분째와 보통 걸리는 시간, 끝났으면 걸린 시간.
     bare: 상태 낱말（대기 중·진행 중）을 빼고 시간만（배우기 화면은 이미 "만드는 중이에요"라고 쓴다） */
  S.jobStatus = (j, jobs, bare, now) => {
    const all = jobs || (S.data && S.data.jobs) || [], t = PR.t, out = [];
    if (j.state === "queued") {
      const ahead = all.filter((x) => x.state === "queued" && x.id !== j.id && S.jobOrder(x) < S.jobOrder(j)).length;
      if (!bare) out.push(t("排队中"));
      out.push(ahead ? t("前面还有 {n} 个", { n: ahead }) : t("下一个就轮到"));
    } else if (j.state === "running") {
      const spent = S.took(j.started, "", now), usual = S.typical(all, j.kind);
      if (!bare) out.push(t("进行中"));
      const doing = { read: t("读题"), calc: t("验算"), write: t("写讲解"), look: t("看着图修改"),
        "workspace-search": t("查找工具和实验"), "workspace-fork": t("复制实验到工作区"),
        "workspace-write": t("编写实验代码"), "workspace-preview": t("预览实验"), "workspace-publish": t("保存实验")
      }[j.stage];
      if (doing) out.push(doing + (j.total ? " " + j.done + "/" + j.total : ""));
      if (spent) out.push(t("已 {t}", { t: S.dur(spent) }));
      if (usual) out.push(t("通常约 {t}", { t: S.dur(usual, true) }));
    } else if (j.state === "done") {
      out.push(t("完成"));
      const spent = S.took(j.started, j.done_at);
      if (spent) out.push(t("用了 {t}", { t: S.dur(spent) }));
    } else out.push(j.state === "cancelled" ? t("已取消") : t("出错了"));
    return out.join(" · ");
  };
  /* 1초마다 [data-clock="작업 id"] 의 글만 바꾼다（다시 그리지 않으니 초점·스크롤이 그대로）. 하는 중인 작업이 없으면 멈춘다 */
  let clock = 0;
  S.tick = function () {
    const jobs = (S.data && S.data.jobs) || [];
    document.querySelectorAll("[data-clock]").forEach((el) => {
      const j = jobs.find((x) => x.id === el.dataset.clock);
      if (j) el.textContent = S.jobStatus(j, jobs, el.hasAttribute("data-bare"));
    });
    if (!busy(jobs)) { clearInterval(clock); clock = 0; }
  };
  PR.on("study-jobs", (jobs) => { if (busy(jobs) && !clock && typeof setInterval === "function") clock = setInterval(S.tick, 1000); });

  /* 모드 버튼과 책 이름 버튼은 공통부가 맡는다 */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-st-mode]");
    if (b) {
      // In the single-pane layout the dock covers the destination of a tab tap.
      if (PR.side && matchMedia("(max-width: 760px)").matches) PR.openSide(null);
      S.go({ mode: b.dataset.stMode });
    } else if (e.target.closest("[data-st-answers]")) S.toggleAnswers();
  });
  PR.on("study-now", (now) => {
    const find = now.mode === "find", f = document.getElementById("stFind"), l = document.getElementById("stLesson");
    if (f) f.hidden = !find;
    if (l) l.hidden = find;
  });
  /* 위 막대（모드 버튼의 눌림, 제목 옆 한 줄）는 mode.js 가 맡는다 */
})(window.PR);
