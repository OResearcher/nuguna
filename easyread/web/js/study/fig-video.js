/* 그림 종류 manim: 단계별 동영상 보기. 담당: W3.
   render.sections 의 파일 하나가 걸음 하나다（없으면 render.file 하나가 걸음 하나）. "전체 이어 보기"는 render.file.
   걸음 n: 앞에서 왔으면 처음부터 재생하고 마지막 프레임에 멈춘다. 되돌아오면 그 걸음의 끝 프레임.
   0 은 첫 프레임. 자동 재생은 음소거이고, 움직임 줄이기를 켰으면 하지 않는다. */
(function (PR) {
  "use strict";
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const SPEEDS = [0.75, 1, 1.5];
  let speed = 1;  // 그림을 다시 그려도 고른 속도를 잇는다
  const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const sectionsOf = (r) => {
    const list = ((r && r.sections) || []).filter((s) => s && s.file);
    return list.length ? list : [{ file: r.file }];
  };

  const play = (v) => { v.playbackRate = speed; const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  /* 파일을 걸고 at（"start" | "end"）에 세우거나 처음부터 재생한다 */
  function show(st, file, at, run) {
    const v = st.video, seek = () => { v.currentTime = at === "end" && v.duration ? v.duration : 0; v.playbackRate = speed; };
    v.pause();
    if (st.file !== file) {
      st.file = file;
      v.onloadedmetadata = () => { seek(); if (run) play(v); };
      v.src = PR.study.media(file);
    } else {
      seek();
      if (run) play(v);
    }
  }

  function reveal(el, n) {
    const st = el._video, count = st.sections.length;
    const to = Math.max(0, Math.min(n, count)), from = st.n;
    if (to === from) return count;
    st.n = to;
    const file = st.sections[Math.max(to, 1) - 1].file;
    /* 처음 그릴 때(from < 0)는 사용자가 넘긴 것이 아니다 */
    const forward = from >= 0 && to > from && n <= count;
    show(st, file, to === 0 || forward ? "start" : "end", forward && !still());
    return count;
  }

  const ICON = {
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>', pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/>',
    again: '<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4"/>',
  };
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";

  function draw(fig) {
    const el = document.createElement("div");
    el.className = "st-fig-in st-video";
    el.dataset.kind = "manim";
    const alt = fig.alt || t("讲解视频");
    const btn = (act, label, inner, cls) => '<button type="button" class="st-vbtn' + (cls || "") + '" data-v="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + inner + "</button>";
    el.innerHTML = '<video muted playsinline preload="auto" tabindex="0" aria-label="' + esc(alt) + '"></video>' +
      '<div class="st-vbar" role="group" aria-label="' + esc(t("视频控制")) + '">' +
      btn("toggle", t("播放"), svg(ICON.play)) + btn("again", t("重看这一步"), svg(ICON.again)) +
      '<button type="button" class="st-vbtn st-vtext" data-v="speed">' + speed + "×</button>" +
      '<button type="button" class="st-vbtn st-vtext st-vall" data-v="all">' + esc(t("连续看全部")) + "</button></div>" +
      (fig.alt ? '<p class="st-cap">' + esc(fig.alt) + "</p>" : "");
    const video = el.querySelector("video"), toggle = el.querySelector('[data-v="toggle"]'), rate = el.querySelector('[data-v="speed"]');
    const st = el._video = { video, sections: sectionsOf(fig.render), full: fig.render.file, file: "", n: -1 };
    video.muted = true;
    const label = () => {
      const on = !video.paused && !video.ended, text = on ? t("暂停") : t("播放");
      toggle.innerHTML = svg(on ? ICON.pause : ICON.play);
      toggle.setAttribute("aria-label", text); toggle.setAttribute("title", text);
    };
    ["play", "pause", "ended"].forEach((name) => video.addEventListener(name, label));
    const flip = () => {
      if (!video.paused && !video.ended) return video.pause();
      if (video.ended || (video.duration && video.currentTime >= video.duration)) video.currentTime = 0;
      play(video);
    };
    const act = {
      toggle: flip,
      again: () => show(st, st.sections[Math.max(st.n, 1) - 1].file, "start", true),
      speed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; video.playbackRate = speed; rate.textContent = speed + "×"; },
      all: () => show(st, st.full, "start", true),
    };
    rate.setAttribute("aria-label", t("播放速度"));
    el.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-v]");
      if (b) act[b.dataset.v](); else if (e.target === video) flip();
    });
    /* 스페이스는 초점이 동영상이나 그 단추에 있을 때만 여기서 쓴다. 바깥으로는 넘기지 않는다 */
    el.addEventListener("keydown", (e) => {
      if (e.key !== " ") return;
      e.stopPropagation();
      if (e.target === video) { e.preventDefault(); flip(); }
    });
    reveal(el, 0);
    return el;
  }

  PR.studyFigures.kinds.add("manim", {
    made: true, busy: () => t("视频制作中…"),
    draw, steps: (el) => el._video.sections.length, reveal,
  });
})(window.PR);
