/* 그려진 그림 확인: 새 해설의 그림을 보이지 않는 판에 그려 재고 찍어 서버로 보낸다. 서버의 AI 가 글과 견줘 틀린 그림만 고친다（study/teach/look.py）.
   배우는 사람이 보는 것과 같은 엔진·글꼴·테마로 그려야 하므로 화면이 찍는다. lesson.look 이 있는 해설만, 한 번에 하나씩. */
(function (PR) {
  "use strict";
  const S = () => PR.study;
  const WIDTH = 940;  // 판의 폭. 넓은 화면에서 보이는 크기

  /* ---------- 재기 ----------
     글자가 판 밖으로 나갔나, 글자끼리 겹치나, 선이 글자를 지나가나. 좌표는 viewBox 단위 */
  function measure(el) {
    const svg = el.querySelector("svg"), bad = [];
    if (!svg || !svg.getScreenCTM()) return bad;
    const vb = svg.viewBox.baseVal, back = svg.getScreenCTM().inverse();
    const boxOf = (n) => {
      const r = n.getBoundingClientRect(), p = new DOMPoint(r.left, r.top).matrixTransform(back), q = new DOMPoint(r.right, r.bottom).matrixTransform(back);
      return [p.x, p.y, q.x, q.y];
    };
    const labels = [...svg.querySelectorAll("text, .st-mtext > span")].filter((n) => n.textContent.trim())
      .map((n) => ({ t: S().plain((n.querySelector("annotation") || n).textContent).trim().slice(0, 24), b: boxOf(n), n }));
    labels.forEach((a) => {
      if (a.b[0] < vb.x - 2 || a.b[1] < vb.y - 2 || a.b[2] > vb.x + vb.width + 2 || a.b[3] > vb.y + vb.height + 4) bad.push('글자 "' + a.t + '"가 판 밖으로 나감 (' + a.b.map(Math.round).join(", ") + ")"); // i18n-ok: AI 에게 주는 글
    });
    labels.forEach((a, i) => labels.slice(i + 1).forEach((c) => {
      const w = Math.min(a.b[2], c.b[2]) - Math.max(a.b[0], c.b[0]), h = Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]);
      if (w > 3 && h > 6) bad.push('글자 "' + a.t + '"와 "' + c.t + '"가 겹침'); // i18n-ok
    }));
    svg.querySelectorAll("path, line, polyline, rect, circle, ellipse, polygon").forEach((s) => {
      const cs = getComputedStyle(s);
      if (cs.stroke === "none" || !s.getTotalLength) return;
      let len; try { len = s.getTotalLength(); } catch (e) { return; }
      const to = back.multiply(s.getScreenCTM()), step = Math.max(6, len / 400), hits = labels.map(() => 0);
      for (let d = 0; d <= len; d += step) {
        const p = s.getPointAtLength(d).matrixTransform(to);
        labels.forEach((a, i) => { if (p.x > a.b[0] + 3 && p.x < a.b[2] - 3 && p.y > a.b[1] + 5 && p.y < a.b[3] - 5) hits[i]++; });
      }
      hits.forEach((n, i) => { if (n > 1) bad.push('선이 글자 "' + labels[i].t + '"를 지나감'); }); // i18n-ok
    });
    return [...new Set(bad)].slice(0, 8);
  }

  /* ---------- 찍기 ---------- */
  function board() {
    const host = document.createElement("div");
    host.className = "st-shoot"; host.setAttribute("aria-hidden", "true"); host.inert = true;
    host.innerHTML = '<div class="st-fig" style="width:' + WIDTH + 'px"></div>';
    (document.getElementById("stLesson") || document.body).parentNode.appendChild(host);
    return host;
  }
  async function shoot(lesson, ids) {
    const host = board(), out = [];
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      for (const id of ids) {
        const sc = lesson.scenes.find((x) => x.id === id), el = sc && PR.studyFigures.place(host.firstChild, sc.fig, { steps: lesson.steps, goal: "", problem: lesson.id, scene: id });
        if (!el) continue;
        await new Promise((ok) => setTimeout(ok, 30));  // 처음 쓰는 글꼴이 읽힐 틈
        const image = await PR.studyFigText.capture(el, getComputedStyle(host).backgroundColor).catch(() => "");
        out.push({ scene: id, image, bad: measure(el) });
      }
    } finally { host.remove(); }
    return out;
  }

  /* ---------- 언제: 자료나 해설이 새로 왔을 때 지금 보는 문제, 그다음 방금 만든 문제 ---------- */
  let busy = false;
  const sent = new Set();  // 같은 그림을 두 번 보내지 않는다
  const working = (id) => S().jobFor("lesson", id) || S().jobFor("look", id);
  async function check(id) {
    if (!id || document.hidden || working(id)) return;
    if (busy) return void setTimeout(() => check(id), 1500);
    const got = S().lessons[id], lesson = got && got.lesson, look = lesson && lesson.look;
    if (!look || !(look.scenes || []).length) return;
    const key = id + "|" + lesson.at + "|" + look.round;
    if (sent.has(key)) return;
    sent.add(key); busy = true;
    try {
      const shots = await shoot(lesson, look.scenes);
      await S().run("figures", { problem: id, at: lesson.at, shots });
    } catch (e) { /* 그림은 이미 볼 수 있다. 다음에 열 때 다시 해 본다 */ }
    busy = false;
  }
  const soon = (id) => setTimeout(() => check(id), 400);
  PR.on("study-lesson", (d) => soon(d.problem));
  PR.on("study-scene", () => soon(S().now.problem));
  if (document.addEventListener) document.addEventListener("visibilitychange", () => { if (!document.hidden && S().now) soon(S().now.problem); });

  PR.studyFigCheck = { measure, shoot, check };
})(window.PR);
