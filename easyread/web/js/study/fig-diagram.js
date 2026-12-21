/* 그림 종류 archify: 다이어그램 보기. 담당: W3.
   sandbox iframe 과 메시지로만 말한다: ← {type:"nuguna-diagram", steps, height, fresh?, math?}
   → {type:"nuguna-step", n} · {type:"nuguna-theme", dark, colors} · {type:"nuguna-math", css, html}. 걸음 수는 읽힌 뒤에 오니 study-fig 로 알린다.
   math 는 다이어그램 속 수식의 원문이다. iframe 은 앱의 KaTeX 와 글꼴을 읽을 수 없어 여기서 그려 보낸다. */
(function (PR) {
  "use strict";
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const SEL = '.st-fig-in[data-kind="archify"]';
  const dark = () => document.documentElement.dataset.theme === "dark";
  /* sandbox iframe 의 출처는 "null" 이라 대상은 "*". 보내는 값은 걸음 번호와 밝기뿐이다 */
  const post = (el, msg) => { const w = el._diagram.frame.contentWindow; if (w) w.postMessage(msg, "*"); };
  /* 밝기와, 지금 테마의 해설 색: 네 가지 뜻의 색, 종이, 글자, 흐린 글자, 선 */
  const COLORS = { a: "a", b: "b", c: "c", t: "t", paper: "paper", ink: "ink", ink2: "ink2", line: "rule" };
  const sendTheme = (el) => {
    const cs = getComputedStyle(el), colors = {};
    Object.keys(COLORS).forEach((k) => { const v = cs.getPropertyValue("--st-" + COLORS[k]).trim(); if (v) colors[k] = v; });
    post(el, { type: "nuguna-theme", dark: dark(), colors });
  };
  async function sendMath(el, list) {
    const html = {};
    list.slice(0, 80).forEach((s) => { if (typeof s === "string" && s.length <= 400) html[s] = PR.study.rich(s); });
    const css = await PR.studyFigText.mathCss();
    post(el, { type: "nuguna-math", css, html });
  }
  const sendStep = (el) => { const st = el._diagram; if (st.ready && st.n != null) post(el, { type: "nuguna-step", n: Math.min(st.n, st.steps) }); };

  function reveal(el, n) {
    el._diagram.n = n;
    sendStep(el);
    return el._diagram.steps;
  }

  function onMessage(e) {
    const d = e.data;
    if (!d || d.type !== "nuguna-diagram" || !e.source) return;
    /* 화면에 있는 다이어그램 iframe 에서 온 것만 받는다 */
    const el = Array.from(document.querySelectorAll(SEL)).find((x) => x._diagram && x._diagram.frame.contentWindow === e.source);
    if (!el) return;
    const st = el._diagram, first = !st.ready, steps = Math.max(0, Math.min(200, Math.floor(+d.steps) || 0));
    const height = +d.height;
    if (height > 0) { st.frame.style.height = Math.round(Math.min(2000, Math.max(80, height))) + "px"; el.classList.add("st-sized"); }
    const changed = first || steps !== st.steps;
    st.ready = true; st.steps = steps;
    if (first || d.fresh === true) {  // 틀은 다른 자리에 옮겨 붙으면 새로 읽힌다: 색과 수식, 걸음을 다시 보낸다
      sendTheme(el);
      if (Array.isArray(d.math) && d.math.length) sendMath(el, d.math);
    }
    if (changed || d.fresh === true) sendStep(el);
    if (changed) PR.emit("study-fig", { el, steps });
  }

  function draw(fig) {
    const el = document.createElement("div");
    el.className = "st-fig-in st-diagram";
    el.dataset.kind = "archify";
    const alt = PR.study.plain(fig.alt) || t("图解"), full = t("全屏查看");
    el.innerHTML = '<div class="st-dbox"><iframe sandbox="allow-scripts" src="' + esc(PR.study.media(fig.render.file)) + '" title="' + esc(alt) + '"></iframe>' +
      '<button type="button" class="st-dfull st-glass" data-d-full aria-label="' + esc(full) + '" title="' + esc(full) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button></div>' +
      (fig.alt ? '<p class="st-cap">' + PR.study.rich(fig.alt) + "</p>" : "");
    el._diagram = { frame: el.querySelector("iframe"), steps: 0, n: null, ready: false };
    el.addEventListener("click", (e) => {
      if (!(e.target.closest && e.target.closest("[data-d-full]"))) return;
      if (document.fullscreenElement) return void document.exitFullscreen();
      const box = el.querySelector(".st-dbox");
      if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    });
    return el;
  }

  if (typeof window.addEventListener === "function") window.addEventListener("message", onMessage);
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => document.querySelectorAll(SEL).forEach((el) => {
      if (el._diagram && el._diagram.ready) sendTheme(el);
    })).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  PR.studyFigures.kinds.add("archify", {
    made: true, busy: () => t("图解制作中…"),
    draw, steps: (el) => el._diagram.steps, reveal,
  });
})(window.PR);
