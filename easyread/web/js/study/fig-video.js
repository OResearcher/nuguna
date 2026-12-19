/* 그림 종류 manim: 쭉 이어 보는 플레이어. 파일은 render.file 하나이고, 장은 시각으로 나눈다（sections 의 at·dur, 자막은 cues）.
   예전 영상（sections 가 {file, dur}, cues·poster 없음）은 at 을 dur 를 더해 구하고 자막 줄을 감춘다.
   걸음은 하나: [다음]을 처음 누르면 재생하고 한 번 더 누르면 다음 장면으로 간다. 들어올 때 저절로 재생하지 않는다.
   플레이어로 직접 재생한 뒤에는 걸음이 0 이 되어 [다음]이 바로 넘어간다. */
(function (PR) {
  "use strict";
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const rich = (s) => PR.study.rich(s), plain = (s) => PR.study.plain(s);  // AI 가 쓴 글에는 $수식$ 이 섞여 있다
  const SPEEDS = [0.75, 1, 1.5], IDLE = 2500, SEEK = 5;
  let speed = 1;  // 그림을 다시 그려도 고른 속도를 잇는다

  function chaptersOf(r) {
    const list = ((r && r.sections) || []).filter(Boolean);
    let at = 0;
    const out = list.map((s) => {
      const c = { name: s.name || "", at: s.at != null ? +s.at : at, dur: +s.dur || 0 };
      at = c.at + c.dur;
      return c;
    });
    return out.length ? out : [{ name: "", at: 0, dur: +(r && r.dur) || 0 }];
  }
  const lastAt = (list, time) => list.reduce((found, x, i) => (x.at <= time + 0.05 ? i : found), 0);
  const clock = (s) => { const n = Math.max(0, Math.floor(s || 0)); return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0"); };
  const long = (s) => { const n = Math.round(s || 0); return n < 60 ? t("{s} 秒", { s: n }) : t("{m} 分 {s} 秒", { m: Math.floor(n / 60), s: n % 60 }); };

  const ICON = {
    play: '<path class="st-fill" d="M8 5.5v13l11-6.5z"/>', pause: '<path class="st-fill" d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z"/>',
    again: '<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  };
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";

  /* 고치지 못하고 남은 자리 문제: 시각만 알린다（what 은 AI 가 읽는 글이라 보이지 않는다） */
  function spots(r) {
    const at = new Map((r.issues || []).filter((i) => i && i.check === "layout" && i.at != null).sort((a, b) => a.at - b.at).map((i) => [clock(i.at), +i.at]));
    if (!at.size) return "";
    return '<p class="st-film-spots"><span>' + esc(t("文字可能重叠或看不清的地方")) + "</span>" + Array.from(at, ([text, s]) =>
      '<button type="button" class="st-quiet" data-v="spot" data-at="' + s + '" aria-label="' + esc(t("跳到 {t}", { t: text })) + '">' + text + "</button>").join("") + "</p>";
  }

  function html(fig, chapters, cues, total, opts) {
    const r = fig.render, alt = plain(fig.alt) || t("讲解视频");
    const btn = (act, label, inner, cls) => '<button type="button" class="st-film-btn' + (cls || "") + '" data-v="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + inner + "</button>";
    const meta = (total ? long(total) + " · " : "") + t("{n} 章", { n: chapters.length });
    return '<div class="st-film">' +
      '<div class="st-film-screen"><video muted playsinline preload="metadata" tabindex="0" aria-label="' + esc(alt) + '"' +
      (r.poster ? ' poster="' + esc(PR.study.media(r.poster)) + '"' : "") + ' src="' + esc(PR.study.media(r.file)) + '"></video>' +
      '<div class="st-film-start"><button type="button" class="st-film-big" data-v="toggle" aria-label="' + esc(t("播放")) + '">' + svg(ICON.play) + "</button>" +
      '<span class="st-film-meta">' + esc(meta) + "</span></div></div>" +
      (cues.length ? '<div class="st-film-cue"><p></p></div>' : "") +
      '<div class="st-film-bar" role="group" aria-label="' + esc(t("视频控制")) + '">' +
      btn("toggle", t("播放"), svg(ICON.play), " st-film-toggle") +
      '<span class="st-film-time">0:00 / ' + clock(total) + "</span>" +
      '<span class="st-film-seek"><input type="range" min="0" max="' + (total || 1) + '" step="0.1" value="0" aria-label="' + esc(t("播放进度")) + '">' +
      '<span class="st-film-track" aria-hidden="true">' + chapters.map((c) => '<span style="flex-grow:' + (c.dur || 1) + '"><i></i></span>').join("") + "</span></span>" +
      btn("speed", t("播放速度"), speed + "×", " st-film-rate") + btn("full", t("全屏"), svg(ICON.full)) + "</div>" +
      '<div class="st-film-chapters" role="group" aria-label="' + esc(t("章节")) + '">' + chapters.map((c, i) =>
        '<button type="button" data-v="chapter" data-i="' + i + '"><b>' + (i + 1) + "</b> " + rich(c.name) + "</button>").join("") + "</div></div>" +
      spots(r) +
      (fig.alt ? '<p class="st-cap">' + rich(fig.alt) + "</p>" : "") +
      (opts && opts.problem ? '<div class="st-film-redo"><button type="button" class="st-quiet" data-v="ask">' + esc(t("做个新的")) + "</button>" +
        '<div class="st-film-sure" hidden><span>' + esc(t("现在的视频会消失，重做大约需要 5～7 分钟。")) + "</span>" +
        '<button type="button" class="st-quiet" data-st-render data-fresh data-problem="' + esc(opts.problem) + '" data-scene="' + esc(opts.scene || "") + '">' + esc(t("做个新的")) + "</button>" +
        '<button type="button" class="st-quiet" data-v="keep">' + esc(t("取消")) + "</button></div></div>" : "");
  }

  function draw(fig, opts) {
    const el = document.createElement("div");
    el.className = "st-fig-in st-video";
    el.dataset.kind = "manim";
    const chapters = chaptersOf(fig.render), cues = (fig.render.cues || []).filter((c) => c && c.text);
    const end = chapters[chapters.length - 1];
    let total = +fig.render.dur || end.at + end.dur;
    el.innerHTML = html(fig, chapters, cues, total, opts);
    const q = (sel) => el.querySelector(sel);
    const video = q("video"), card = q(".st-film"), start = q(".st-film-start"), toggle = q(".st-film-toggle"), rate = q(".st-film-rate");
    const range = q("input"), time = q(".st-film-time"), big = q(".st-film-big"), meta = q(".st-film-meta");
    const fills = Array.from(el.querySelectorAll(".st-film-track i")), marks = Array.from(el.querySelectorAll('[data-v="chapter"]'));
    const cue = cues.length ? q(".st-film-cue p") : null;
    const st = el._video = { video, n: -1, own: false, started: false };
    video.muted = true;

    let chapter = -1, said = "";
    function paint() {
      const now = video.currentTime || 0, i = lastAt(chapters, now);
      time.textContent = clock(now) + " / " + clock(total);
      range.value = String(now);
      range.setAttribute("aria-valuetext", t("第 {n} 章 {name}，{t}", { n: i + 1, name: plain(chapters[i].name), t: long(now) }));
      fills.forEach((f, k) => { const c = chapters[k]; f.style.width = 100 * Math.max(0, Math.min(1, c.dur ? (now - c.at) / c.dur : +(now > c.at))) + "%"; });
      if (i !== chapter) {
        chapter = i;
        marks.forEach((m, k) => (k === i ? m.setAttribute("aria-current", "true") : m.removeAttribute("aria-current")));
        const m = marks[i], row = m && m.parentNode;
        if (row && (m.offsetLeft < row.scrollLeft || m.offsetLeft + m.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = m.offsetLeft - 12;
      }
      if (cue) {
        const text = st.started ? (cues[lastAt(cues, now)] || {}).text || "" : "";
        if (said !== text) {
          said = text;
          cue.innerHTML = rich(text);
          cue.classList.remove("st-in"); void cue.offsetWidth; cue.classList.add("st-in");
        }
      }
    }
    function label() {
      const on = !video.paused && !video.ended, text = on ? t("暂停") : t("播放");
      toggle.innerHTML = svg(on ? ICON.pause : ICON.play);
      toggle.setAttribute("aria-label", text); toggle.setAttribute("title", text);
      start.hidden = st.started && !video.ended;
      meta.hidden = !!video.ended;
      big.innerHTML = svg(video.ended ? ICON.again : ICON.play);
      big.setAttribute("aria-label", video.ended ? t("重看") : t("播放"));
    }
    function play() {
      st.started = true;
      if (video.ended) video.currentTime = 0;
      video.playbackRate = speed;
      const p = video.play(); if (p && p.catch) p.catch(() => {});
      label(); paint();
    }
    /* 처음 상태로: load() 라야 poster 가 다시 보인다 */
    st.reset = () => { video.pause(); st.started = false; video.load(); label(); paint(); };
    st.play = play;
    /* 사용자가 플레이어로 재생했으면 [다음]은 바로 다음 장면으로 */
    function own() {
      if (st.own) return;
      st.own = true; st.n = 0;
      if (PR.emit) PR.emit("study-fig", { el, steps: 0 });
    }
    const flip = () => { if (!video.paused && !video.ended) return video.pause(); own(); play(); };
    const seek = (to) => {
      st.started = true;
      video.currentTime = Math.max(0, Math.min(to, total || to));
      label(); paint();
    };

    /* 전체 화면: 조작 줄은 가만히 있으면 사라진다 */
    let timer = 0;
    const wake = () => {
      card.classList.remove("st-idle");
      clearTimeout(timer);
      if (document.fullscreenElement === card) timer = setTimeout(() => card.classList.add("st-idle"), IDLE);
    };
    ["pointermove", "pointerdown", "keydown", "focusin"].forEach((n) => card.addEventListener(n, wake));
    card.addEventListener("fullscreenchange", () => {
      const on = document.fullscreenElement === card, b = q('[data-v="full"]'), text = on ? t("退出全屏") : t("全屏");
      b.setAttribute("aria-label", text); b.setAttribute("title", text);
      wake();
    });

    const act = {
      toggle: flip,
      speed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; video.playbackRate = speed; rate.textContent = speed + "×"; },
      full: () => {
        if (document.fullscreenElement === card) document.exitFullscreen();
        else if (card.requestFullscreen) card.requestFullscreen().catch(() => {});
      },
      chapter: (b) => { own(); seek(chapters[+b.dataset.i].at); play(); },
      spot: (b) => seek(+b.dataset.at),
      ask: (b) => { b.hidden = true; q(".st-film-sure").hidden = false; q('[data-v="keep"]').focus(); },
      keep: () => { const b = q('[data-v="ask"]'); b.hidden = false; q(".st-film-sure").hidden = true; b.focus(); },
    };
    ["play", "pause", "ended"].forEach((n) => video.addEventListener(n, label));
    ["timeupdate", "seeked", "ended"].forEach((n) => video.addEventListener(n, paint));
    video.addEventListener("loadedmetadata", () => {
      if (!total && video.duration) { total = video.duration; chapters[chapters.length - 1].dur = total - end.at; range.setAttribute("max", String(total)); }
      paint();
    });
    range.addEventListener("input", () => seek(+range.value));
    el.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-v]");
      if (b) act[b.dataset.v](b); else if (e.target === video) flip();
    });
    /* 스페이스와 막대의 ←/→ 는 여기서 쓰고 바깥（lesson.js 의 장면 넘기기）으로 넘기지 않는다 */
    card.addEventListener("keydown", (e) => {
      if (e.key === " ") { if (e.target.closest && e.target.closest("button")) return e.stopPropagation(); flip(); }  // 단추 위에서는 그 단추가 눌린다
      else if (e.target === range && (e.key === "ArrowLeft" || e.key === "ArrowRight")) seek((video.currentTime || 0) + (e.key === "ArrowLeft" ? -SEEK : SEEK));
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    paint();
    return el;
  }

  function reveal(el, n) {
    const st = el._video, to = Math.max(0, Math.min(n, 1)), from = st.n;
    if (to !== from) {
      st.n = to;
      if (from === 0 && n === 1) st.play();
      else if (from > 0 && to === 0) st.reset();
    }
    return st.own ? 0 : 1;
  }

  PR.studyFigures.kinds.add("manim", {
    made: true, busy: () => t("视频制作中…"),
    draw, steps: (el) => (el._video.own ? 0 : 1), reveal,
  });
  /* 장면이 바뀌면 DOM 에서 빠져 저절로 멈춘다. 배우기를 떠날 때는 감추기만 하므로 여기서 멈춘다 */
  if (PR.on) PR.on("study-now", (now) => {
    if (now.mode !== "learn") document.querySelectorAll(".st-film video").forEach((v) => v.pause());
  });
})(window.PR);
