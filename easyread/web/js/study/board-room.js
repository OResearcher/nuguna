/* 숨은 창（electron/board-room.cjs）에서 도는 쪽: AI 가 쓴 보드를 배우기 화면과 똑같이 그려 보고,
   안 되는 줄과 사진 찍을 크기를 알려 준다. */
(function () {
  "use strict";
  const room = document.getElementById("room"), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
  let now = null;
  const clear = () => { if (now) now.destroy(); now = null; room.textContent = ""; };

  async function mount(step, shot, work) {
    clear();
    document.documentElement.dataset.theme = shot.theme === "dark" ? "dark" : "";
    const title = document.createElement("h2"), host = document.createElement("div");
    title.textContent = window.StudyBoard.plainTitle(step.title);
    room.append(title, host);
    now = window.StudyBoard.mount(host, step, { quiet: true, values: shot.values, open: shot.parts || 99,
      photo: (box) => work.photo && window.StudyClip.image(work.photo, box) });
    await Promise.all([document.fonts.ready, ...[...room.querySelectorAll("img")].map(i => i.decode().catch(() => {}))]);
    await frame();
    return now;
  }

  /* 그림의 글자가 겹치거나 잘린 곳. 처음 값에서 먼저 보고, 슬라이더를 하나씩 양 끝과 가운데로 옮겨 본다. 같은 곳은 처음 걸린 값으로 한 번만 */
  function crowded(board, step, first) {
    const found = new Map(), take = (when) => window.StudyBoardFit.of(room).forEach((p) => {
      const key = p.line + p.message.replace(/ \(\d+ too far\)|\d+(\.\d+)?/g, "");
      if (!found.has(key)) found.set(key, { line: p.line, message: p.message + when });
    });
    if (!room.querySelector(".bd-svg")) return [];
    board.set(first, false); take("");
    for (const name of step.uses) {
      const p = step.env.params.find((q) => q.name === name);
      for (const v of [p.min, (p.min + p.max) / 2, p.max]) { board.set(Object.assign({}, first, { [name]: v }), false); take(" when " + name + " = " + +v.toFixed(3)); }
    }
    return [...found.values()];
  }

  /* 원고 전체를 읽고, only（없으면 모두）단계를 실제로 그려 본다 */
  async function check(work) {
    const doc = window.StudyBoard.parse(work.source, work.results), problems = doc.errors.slice(), tight = [];
    for (const step of doc.steps) {
      if (work.only && !work.only.includes(step.id)) continue;
      try {
        const board = await mount(step, {}, work);
        const found = await board.problems(), first = board.values();
        problems.push(...found.filter((p) => !p.empty));
        /* 처음 값에서 비었어도 슬라이더를 움직이면 나오는 줄은 괜찮다. 어떤 값에서도 안 나오는 줄만 알린다 */
        let empty = found.filter((p) => p.empty);
        for (const p of step.uses.map((n) => step.env.params.find((q) => q.name === n))) for (const v of [(p.min + p.max) / 2, p.max]) {
          if (!empty.length) break;
          board.set(Object.assign({}, first, { [p.name]: v }), false);
          const still = await board.problems();
          empty = empty.filter((x) => still.some((y) => y.empty && y.line === x.line));
        }
        problems.push(...empty.map((p) => ({ line: p.line, message: p.message + " for any slider value; check its range and the view" })));
        const wide = [...room.querySelectorAll(".bd-cell")].find((c) => c.scrollWidth > c.clientWidth + 6 && !c.classList.contains("bd-plot") && !c.classList.contains("bd-row"));
        if (wide) problems.push({ line: +wide.dataset.line, message: "This cell is wider than its place and gets cut; shorten it or give it its own line" });
        tight.push(...crowded(board, step, first));
        /* 원고 첫머리의 운동은 모든 단계가 함께 쓴다: 같은 말을 단계마다 되풀이하지 않는다 */
        if (!doc.errors.length) doc.unclear.push(...window.StudyBoardAudit.audit(step).filter((p) => !doc.unclear.some((x) => x.line === p.line && x.message === p.message)));
      } catch (e) { problems.push({ line: step.line, message: "This step could not be drawn: " + (e.message || e) }); }
    }
    clear();
    const seen = new Set();
    return {
      title: doc.title,
      unclear: doc.unclear,
      crowded: tight.slice(0, 20),
      problems: problems.filter((p) => { const k = p.line + p.message; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.line - b.line).slice(0, 40),
      steps: doc.steps.map((s) => ({ id: s.id, title: window.StudyBoard.plainTitle(s.title), line: s.line, end: s.end, parts: s.parts.length, symbols: s.symbols, kinds: window.StudyBoardDoc.cellsOf(s).map((c) => c.kind),
        resultIds: s.resultIds,
        sliders: s.uses.map((n) => { const p = s.env.params.find((q) => q.name === n); return { name: n, min: p.min, max: p.max, value: p.value }; }) })),
    };
  }
  /* 한 장면을 그려 놓고 창이 맞출 높이를 돌려준다. 창 크기가 바뀐 뒤 settle 을 부르고 찍는다 */
  async function show(work, shot) {
    const doc = window.StudyBoard.parse(work.source, work.results), step = doc.steps.find((s) => s.id === shot.step) || doc.steps[0];
    if (!step) return null;
    await mount(step, shot, work);
    const empty = (await now.problems()).filter((p) => p.empty).map((p) => p.line);
    const values = now.values();
    const visual = window.StudyBoardAudit.auditAt(step, values, now.open()).slice(0, 12);
    return { step: step.id, height: Math.ceil(room.getBoundingClientRect().height), values, empty, visual,
      crowded: window.StudyBoardFit.of(room).slice(0, 12) };
  }
  async function settle() {
    if (!now) return;
    await frame(); now.resize(); await now.problems(); now.flush(); await frame(); now.flush(); await frame();
  }
  window.BoardRoom = { check, show, settle, clear };
})();
