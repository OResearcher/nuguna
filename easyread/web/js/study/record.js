/* 문제집 모드: 제작 기록 창. 해설을 어떤 AI 가 얼마나 걸려 만들었고, 그동안 무엇을 했는지 보여 준다. 만드는 중이면 그대로 따라간다.
   PR.studyRecord.open(문제 id): 배우기의 아래 막대·⋯ 메뉴, 만드는 중 띠, 작업 목록, 해설 관리에서 연다.
   서버: GET study/record/<문제>（store.records + jobs.record）. 한 줄의 모양은 study/board/trace.py. */
(function (PR) {
  "use strict";
  const t = (s, v) => PR.t(s, v);

  /* ---------- 순수 함수（시험이 직접 부른다） ---------- */
  /* 만든 AI 한 줄: 이름 · 추론 강도. 강도를 적지 않던 때의 해설은 이름만 */
  const who = (r) => [r && r.model, r && r.effort ? PR.effortLabel(r.effort) : ""].filter(Boolean).join(" · ");
  const how = (from) => ({ make: t("新生成"), chat: t("AI 修改"), back: t("恢复") })[from] || "";
  /* [1,2,3,5] → "1–3, 5" */
  function ranges(nums) {
    const out = [];
    [...new Set(nums)].sort((a, b) => a - b).forEach((n) => { const last = out[out.length - 1]; if (last && last[1] === n - 1) last[1] = n; else out.push([n, n]); });
    return out.map(([a, b]) => (a === b ? a : b === a + 1 ? a + ", " + b : a + "–" + b)).join(", ");
  }
  /* 기록을 셈한다: 도구를 쓴 시간과, 그 사이사이 AI 가 생각하고 쓴 시간（초） */
  function sum(log, seconds) {
    let end = 0, think = 0, tools = 0;
    const rows = (log || []).map((r, i) => {
      const gap = Math.max(0, r.at - end), busy = r.took === undefined && r.do !== "said" && i === log.length - 1;
      const took = busy ? Math.max(0, seconds - r.at) : r.took || 0;  // 아직 하는 중인 일은 지금까지
      think += gap; tools += took; end = Math.max(end, r.at + took);
      return Object.assign({ gap }, r);
    });
    if (seconds > end) think += seconds - end;
    return { rows, think, tools, edits: rows.filter((r) => r.do === "edit").length, backs: rows.filter((r) => r.back).length };
  }
  const FOUND = {
    visual: (n) => t("图形需要检查的地方 {n} 处", { n }),
    problem: (n) => t("要改的地方 {n} 处", { n }), crowded: (n) => t("文字重叠或被切掉 {n} 处", { n }), doubt: (n) => t("要再想想 {n} 处", { n }),
    unseen: () => t("有步骤还没看"), error: (n) => t("出错 {n} 处", { n }),
  };
  function doing(r, steps) {
    const nums = ranges((r.steps || []).map((id) => steps.findIndex((s) => s.id === id) + 1).filter((n) => n > 0)), at = nums ? t("第 {n} 步", { n: nums }) : "";
    const text = {
      program: () => {
        if (r.action === "list") return t("查看可用工具");
        if (r.action === "suggest") return t("查找适合这道题的工具");
        if (r.action === "repair") {
          if (!r.attempt) return t("检查修正后的代码");
          const title = t("第 {n} 次修正并复查", { n: r.attempt });
          return r.failedCase ? title + " · " + t("第 {n} 个样例与预期不符", { n: r.failedCase }) : title;
        }
        if (r.action === "save" || r.action === "learn") return t("保存工具");
        if (r.action === "verify") {
          if (r.failedCase) return t("第 {n} 个样例与预期不符", { n: r.failedCase });
          return t("检查工具样例（{n} 个）", { n: r.caseCount });
        }
        const language = { python: "Python", javascript: "JavaScript" }[r.language];
        return t("运行代码") + (language ? " · " + language : "");
      },
      workspace: () => ({
        search: t("查找工具和实验"), fork: t("复制实验到工作区"),
        list: t("查看工作区文件"), read: t("读取工作区文件"), write: t("编写实验代码"), remove: t("删除工作区文件"), reset: t("清空工作区"),
        load: t("载入已有实验"), packages: t("查看可用的库"), preview: t("预览实验"), publish: t("完成实验"),
      })[r.action] || t("使用工作区"),
      problem: () => t("读了题目"), help: () => t("查讲解的写法"), calc: () => (r.n ? t("验算 {n} 行", { n: r.n }) : t("验算")),
      edit: () => (r.whole ? t("写出讲解") : t("修改讲解")), look: () => t("看画出来的样子"), finish: () => (r.back ? t("想收尾，又被要求再看看") : t("做完了")), said: () => t("AI 的话"),
    }[r.do];
    return { text: text ? text() : r.do, at };
  }
  const api = { who, how, ranges, sum, doing };
  PR.studyRecord = api;
  if (typeof document === "undefined" || !document.createElement) return;

  /* ---------- 창 ---------- */
  const S = PR.study, esc = (s) => PR.esc(s), dur = (sec) => S.dur(sec * 1000);
  const EVERY = 2000, THINK = 5;  // 만드는 중에 다시 묻는 간격, 이보다 짧은 생각은 줄로 보이지 않는다（초）
  let box = null, trigger = null, id = "", data = null, err = "", timer = 0, seq = 0, shown = "";
  let openKeys = new Set();
  const live = (j) => j && (j.state === "queued" || j.state === "running");
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(PR.lang === "zh" ? "zh-CN" : PR.lang, { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const clock = (sec) => Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");
  const fold = (key, on, cls, head, body) => '<details class="' + cls + '" data-key="' + esc(key) + '"' + (on ? " open" : "") + "><summary>" + head + "</summary>" + body + "</details>";

  function foundHtml(r, key) {
    if (!r.found) return "";
    const kinds = [...new Set(r.found.map((f) => f.kind))], n = kinds.length === 1 ? r.count : 0;
    const label = kinds.map((k) => (FOUND[k] || FOUND.error)(n || r.found.filter((f) => f.kind === k).length)).join(" · ");
    return fold(key, openKeys.has(key), "sr-found", esc(label) + PR.icon("chevron", "sm"), "<ul>" + r.found.map((f) => "<li>" + esc(f.text) + "</li>").join("") + "</ul>");
  }
  function logHtml(log, steps, key, seconds) {
    if (!log) return '<p class="sr-note">' + esc(t("这个讲解是开始记录之前做的，没有工作记录。")) + "</p>";
    if (!log.length) return '<p class="sr-note">' + esc(t("还没有记录。")) + "</p>";
    const s = sum(log, seconds);
    const facts = [t("思考和书写 {t}", { t: dur(s.think) }), t("画图和验算 {t}", { t: dur(s.tools) }), s.edits ? t("写了 {n} 次", { n: s.edits }) : "", s.backs ? t("被要求再看 {n} 次", { n: s.backs }) : ""].filter(Boolean);
    return '<p class="sr-sum">' + esc(facts.join(" · ")) + '</p><ol class="sr-log">' + s.rows.map((r, i) => {
      const d = doing(r, steps), spent = r.took === undefined && r.do !== "said" ? t("进行中") : r.took >= 1 ? dur(r.took) : "";
      return (r.gap >= THINK ? '<li class="sr-think"><time></time><span>' + esc(t("思考和书写 {t}", { t: dur(r.gap) })) + "</span></li>" : "") +
        '<li class="sr-row' + (r.back ? " is-back" : "") + '"><time>' + clock(r.at) + '</time><div><span class="sr-do"><b>' + esc(d.text) + "</b>" + (d.at ? "<span>" + esc(d.at) + "</span>" : "") + (spent ? "<span>" + esc(spent) + "</span>" : "") + "</span>" +
        (r.say ? '<q class="sr-say">' + esc(r.say) + "</q>" : "") + foundHtml(r, key + "/" + i) + "</div></li>";
    }).join("") + "</ol>";
  }
  const ask = (text) => (text ? '<p class="sr-ask"><b>' + esc(t("你的要求")) + "</b>" + esc(text) + "</p>" : "");
  function jobHtml(j) {
    const head = '<span class="sr-who"><b>' + esc(who(j)) + '</b><span class="sr-tag" data-state="' + esc(j.state) + '">' + esc(live(j) ? t("正在制作") : j.state === "error" ? t("没能做完") : t("已取消")) + "</span></span>" +
      '<span class="sr-meta"' + (live(j) ? ' data-clock="' + esc(j.id) + '"' : "") + ">" + esc(live(j) ? S.jobStatus(j) : when(j.done_at)) + "</span>";
    const steps = S.now.problem === id ? PR.studyLesson.state().steps : [];
    return fold("job", !openKeys.has("-job"), "sr-one", head + PR.icon("chevron", "sm"), (j.error ? '<p class="sr-err">' + esc(j.error) + "</p>" : "") + ask(j.request) + (j.state === "queued" ? "" : logHtml(j.log, steps, "job", S.took(j.started, j.done_at) / 1000)));
  }
  function versionHtml(v, i) {
    const key = "v" + v.version, on = openKeys.has(key) || (i === 0 && !data.job && !openKeys.has("-" + key)), used = v.usage && v.usage.output;
    const head = '<span class="sr-who"><b>' + esc(who(v) || t("不知道是哪个 AI")) + "</b>" + (i === 0 ? '<span class="sr-tag">' + esc(t("现在的讲解")) + "</span>" : "") + "</span>" +
      '<span class="sr-meta">' + esc([how(v.from), v.seconds ? dur(v.seconds) : "", t("{n} 步", { n: v.steps.length }), when(v.at)].filter(Boolean).join(" · ")) + "</span>";
    return fold(key, on, "sr-one", head + PR.icon("chevron", "sm"), ask(v.request) + logHtml(v.log, v.steps, key, v.from === "make" || v.from === "back" ? v.seconds : 0) +
      (used ? '<p class="sr-note">' + esc(t("AI 写了 {n} token（包括思考）", { n: Number(used).toLocaleString() })) + "</p>" : ""));
  }
  function paint() {
    const p = S.problem(id), body = box.querySelector(".sr-body"), a = document.activeElement, on = a && body.contains(a) && a.closest("[data-key]");
    box.querySelector(".sr-at").textContent = p ? t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) : "";
    const html = err ? '<p class="sr-err" role="alert">' + esc(err) + "</p>" : !data ? '<p class="sr-note">' + esc(t("读取中…")) + "</p>"
      : (data.job ? jobHtml(data.job) : "") + data.versions.map(versionHtml).join("") || '<p class="sr-note">' + esc(t("还没有讲解")) + "</p>";
    if (html === shown) return;
    const top = body.scrollTop;
    shown = html; body.innerHTML = html; body.scrollTop = top;
    if (on) { const back = [...body.querySelectorAll("[data-key]")].find((el) => el.dataset.key === on.dataset.key); if (back) back.firstElementChild.focus({ preventScroll: true }); }
    S.tick();
  }
  async function pull() {
    const mine = ++seq;
    clearTimeout(timer);
    try { const d = await S.api("record/" + encodeURIComponent(id)); if (mine !== seq) return; data = d; err = ""; } catch (e) { if (mine !== seq) return; err = e.message; }
    if (!box.open) return;
    paint();
    if (data && live(data.job)) timer = setTimeout(pull, EVERY);
  }
  function build() {
    box = PR.el("dialog", { class: "st-record st-glass", "aria-labelledby": "srTitle" },
      '<div class="sr-head"><h2 id="srTitle">' + esc(t("制作记录")) + '</h2><span class="sr-at"></span><button type="button" class="btn icon" data-sr-close aria-label="' + esc(t("关闭")) + '">×</button></div><div class="sr-body" tabindex="-1"></div>');
    document.body.appendChild(box);
    box.addEventListener("click", (e) => { if (e.target.closest("[data-sr-close]")) close(); });
    /* 펴고 접은 것을 기억한다: 만드는 동안 다시 그려도 그대로. 처음부터 펴 둔 것은 접었을 때 "-키" 로 남긴다 */
    box.addEventListener("toggle", (e) => {
      const key = e.target.dataset && e.target.dataset.key; if (!key) return;
      if (e.target.open) { openKeys.add(key); openKeys.delete("-" + key); } else { openKeys.delete(key); openKeys.add("-" + key); }
    }, true);
    box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    box.addEventListener("keydown", (e) => e.stopPropagation());
    box.addEventListener("pointerdown", (e) => {  // 바깥을 누르면 닫는다
      const r = box.getBoundingClientRect();
      if (e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
    });
  }
  api.open = function (problem) {
    if (!box) build();
    if (box.open) return;
    trigger = document.activeElement; id = problem; data = null; err = ""; shown = ""; openKeys = new Set();
    box.showModal(); paint();
    box.querySelector("[data-sr-close]").focus();
    pull();
  };
  function close() {
    if (!box || !box.open) return;
    clearTimeout(timer); seq++;
    box.close();
    /* 그사이 화면을 다시 그려 누른 단추가 사라졌으면 같은 기록을 여는 단추로 */
    const back = trigger && trigger !== document.body && document.contains(trigger) ? trigger : document.querySelector('[data-st-record="' + id + '"]') || document.querySelector("#stLesson [data-st-more]");
    if (back) back.focus();
  }
  api.close = close;
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-st-record]");
    if (b) { e.preventDefault(); api.open(b.dataset.stRecord); }
  });
  PR.on("study-jobs", () => { if (box && box.open) pull(); });
})(window.PR);
