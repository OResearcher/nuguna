/* 문제집 모드의 공통부: 자료 받기, 기록 보내기, 화면 이동, 글과 수식 그리기.
   화면 파일(lesson, skim, recall, finder, book, engine)은 서로 부르지 않고 PR.study와 이벤트로만 만난다.
   이벤트: study-data（자료가 바뀜） study-now（모드·문제·장면·쪽이 바뀜） study-spots（책에서 짚을 곳）
           study-pick（책에서 짚은 곳을 누름） study-jobs（작업 목록이 바뀜） */
(function (PR) {
  "use strict";
  const pid = decodeURIComponent((location.pathname.match(/^\/study\/([^/]+)/) || [])[1] || "");
  const base = "/api/p/" + encodeURIComponent(pid) + "/study";
  const MODES = ["find", "skim", "learn", "recall"];
  const S = PR.study = {
    pid, base, data: null, lessons: {}, now: { mode: "find", problem: "", scene: "", page: 1 },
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
  S.paras = (list) => [].concat(list || []).filter(Boolean).map((p) => "<p>" + S.rich(p) + "</p>").join("");

  /* ---------- 자료 ---------- */
  S.api = (path, body) => PR.api(base + (path ? "/" + path : ""), body === undefined ? undefined : { method: "POST", body });
  S.problem = (id) => ((S.data && S.data.problems) || []).find((p) => p.id === id) || null;
  S.load = async function () {
    const d = await S.api("");
    if (d.token) PR.token = d.token;
    S.data = d;
    applyPending();
    PR.emit("study-data", d);
    PR.emit("study-jobs", d.jobs || []);
    watchJobs();
    return d;
  };
  /* 설명은 한 번 받으면 기억한다. again이면 새로 받는다. 같은 것을 받는 중이면 그 요청을 같이 쓴다. → {lesson, concept} */
  const inflight = new Map();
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

  /* 다음 문제의 이미 만든 설명을 쉬는 시간에 미리 받는다. list는 공부하는 차례대로 */
  S.nextIds = (list, currentId, k) => {
    const i = list.findIndex((p) => p.id === currentId);
    return i < 0 ? [] : list.slice(i + 1, i + 1 + k).filter((p) => p.lesson).map((p) => p.id);
  };
  const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn) : setTimeout(fn, 300));
  let aheadOf = "";
  PR.on("study-now", (now) => {
    if (!["skim", "learn", "recall"].includes(now.mode) || !now.problem || now.problem === aheadOf) return;
    aheadOf = now.problem;
    idle(() => {
      if (!S.data || !PR.studySchedule) return; // schedule.js는 이 파일 뒤에 실린다
      const list = PR.studySchedule.order(S.data.problems || [], S.setting("order", "concept"));
      S.nextIds(list, S.now.problem, 2).forEach((id) => {
        if (!S.lessons[id] && !inflight.has(id)) S.lesson(id).catch(() => {});
      });
    });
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
    } else if (op.op === "seen") {
      st.seen = st.seen || {}; st.seen[op.problem] = Math.max(st.seen[op.problem] || 0, op.n);
    } else if (op.op === "why") {
      (st.whys = st.whys || {})[op.id] = { problem: op.problem, scene: op.scene, title: op.title, text: op.text, at };
    } else if (op.op === "why_del") {
      if (st.whys && st.whys[op.id]) st.whys[op.id] = Object.assign({}, st.whys[op.id], { deleted: true, at });
    } else if (op.op === "fix") {
      st.fixes = st.fixes || {}; st.fixes[op.problem] = Object.assign({}, st.fixes[op.problem], op.set, { at });
    }
  }
  function applyPending() { pending.forEach(local); }
  S.op = function (op, quiet) {
    op = Object.assign({ at: PR.nowIso() }, op);
    pending.push(op); PR.ls.set(KEY, pending);
    local(op);
    if (!quiet && op.op !== "at") PR.emit("study-data", S.data);
    clearTimeout(timer); timer = setTimeout(() => S.flush(), 500);
    return op;
  };
  S.flush = async function (leaving) {
    clearTimeout(timer);
    if (!pending.length || !PR.token) return true;
    const ops = pending.slice();
    try {
      if (leaving) {
        fetch(base + "/state", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "X-Token": PR.token }, body: JSON.stringify({ ops, client: "study" }) }).catch(() => {});
        return true;
      }
      const r = await S.api("state", { ops, client: "study" });
      pending = pending.slice(ops.length); PR.ls.set(KEY, pending);
      if (S.data && r.state) { S.data.state = r.state; applyPending(); }
      return true;
    } catch (e) {
      clearTimeout(timer); timer = setTimeout(() => S.flush(), 5000);
      return false;
    }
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
    S.op({ op: "at", mode: next.mode, problem: next.problem, scene: next.scene, page: next.page }, true);
    PR.emit("study-now", S.now);
  };
  S.spots = (detail) => PR.emit("study-spots", detail);
  S.pick = (detail) => PR.emit("study-pick", detail);

  /* ---------- 작업 ---------- */
  const busy = (jobs) => (jobs || []).some((j) => j.state === "queued" || j.state === "running");
  S.jobsSig = (jobs) => (jobs || []).map((j) => j.id + ":" + j.state).join(",");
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
        const changed = S.jobsSig(jobs) !== S.jobsSig(S.data.jobs);
        S.data.jobs = jobs;
        if (changed) PR.emit("study-jobs", jobs);
        const done = jobs.filter((j) => before.get(j.id) !== j.state && j.state === "done");
        done.forEach((j) => { if (j.kind === "lesson") { delete S.lessons[j.key]; inflight.delete(j.key); } });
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
    }).catch((e) => {
      document.body.innerHTML = '<p class="st-fatal">' + PR.esc(e.message) + "</p>";
    });
  };
  /* kind: scan | lesson | why. body는 계약서 4절. 모델과 추론 강도는 이 문서의 역할별 설정을 쓴다 */
  S.run = async function (kind, body) {
    const r = await S.api(kind, Object.assign(S.roleSetting(kind === "scan" ? "scan" : "lesson"), body));
    const seen = new Set(r.jobs.map((j) => j.id));
    S.data.jobs = r.jobs.concat((S.data.jobs || []).filter((j) => !seen.has(j.id)));
    PR.emit("study-jobs", S.data.jobs);
    watchJobs();
    return r.jobs;
  };
  S.cancel = (job) => S.api("cancel", { job }).then((r) => { S.data.jobs = r.jobs; PR.emit("study-jobs", r.jobs); });
  S.jobFor = (kind, key) => ((S.data && S.data.jobs) || []).find((j) => j.kind === kind && j.key === String(key) && (j.state === "queued" || j.state === "running")) || null;

  /* 모드 버튼과 책 이름 버튼은 공통부가 맡는다 */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-st-mode]");
    if (b) S.go({ mode: b.dataset.stMode });
  });
  PR.on("study-now", (now) => {
    document.querySelectorAll("#stModes [data-st-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.stMode === now.mode)));
    const find = now.mode === "find";
    document.getElementById("stFind").hidden = !find;
    document.getElementById("stLesson").hidden = find;
  });
  /* 위 막대의 책 제목과 그 아래 한 줄: 문제 모드는 문제 수, 다른 모드는 지금 문제의 자리 */
  function head() {
    const d = S.data, t = document.getElementById("stTitle"), sub = document.getElementById("stSub");
    if (!d) return;
    const list = d.problems || [], i = S.now.mode === "find" ? -1 : list.findIndex((p) => p.id === S.now.problem);
    if (t) t.textContent = d.title || "";
    if (sub) sub.textContent = i < 0 ? PR.t("{n} 道题", { n: list.length }) : PR.t("第 {page} 页 {no} 题 · {i} / {n}", { page: list[i].page, no: list[i].no, i: i + 1, n: list.length });
  }
  PR.on("study-data", head);
  PR.on("study-now", head);
})(window.PR);
