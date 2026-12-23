/* PDF 창의 쪽 위에서 범위를 잡는다: 끌면 새 네모, 네모를 끌면 옮기기, 가장자리를 끌면 크기 바꾸기. 여러 쪽에 걸쳐 여러 개를 둘 수 있다.
   끄는 일은 region-drag.js 가 한다. 부르는 쪽은 PR.pageRegions(o) 하나만 쓴다. */
(function (PR) {
  "use strict";
  const EDGES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"], STEP = .005;
  const css = (b) => "left:" + b[0] * 100 + "%;top:" + b[1] * 100 + "%;width:" + (b[2] - b[0]) * 100 + "%;height:" + (b[3] - b[1]) * 100 + "%";

  /* o: rows [{page, box}], max, onChange(rows, 다 끌었나), onFull()（max 를 넘겨 그리려 할 때）
     → {rows(), undo(), add(page), stop()} */
  PR.pageRegions = function (o) {
    const scroller = PR.$(".pv-scroll"), t = PR.t;
    let rows = (o.rows || []).map((r) => ({ page: r.page, box: r.box.slice() })), drawing = -1, touched = new Set();
    scroller.classList.add("pv-drawing");
    const pageOf = (stage) => Number(stage.dataset.n);
    function draw() {
      const by = new Map();
      rows.forEach((r, i) => by.set(r.page, (by.get(r.page) || "") +
        '<div class="pv-region-box" role="group" tabindex="0" data-region="' + i + '" style="' + css(r.box) + '" aria-label="' + PR.esc(t("范围 {n}（方向键移动，Shift+方向键改大小，Delete 删除）", { n: i + 1 })) + '">' +
        (rows.length > 1 ? '<b aria-hidden="true">' + (i + 1) + "</b>" : "") + EDGES.map((e) => '<i data-edge="' + e + '"></i>').join("") + "</div>"));
      new Set([...touched, ...by.keys()]).forEach((n) => PR.pageview.put(n, "pv-regions", by.get(n) || ""));
      touched = new Set(by.keys());
    }
    const focus = (i) => { const el = scroller.querySelector('[data-region="' + i + '"]'); if (el) el.focus({ preventScroll: true }); };
    function set(next, done) { rows = next; draw(); o.onChange(rows, done); }

    const stopDrag = PR.regionDrag(scroller, {
      stage: (e) => e.target.closest(".pv-page"),
      held(e) {
        const el = e.target.closest("[data-region]");
        return el ? { id: +el.dataset.region, box: rows[+el.dataset.region].box, edges: e.target.dataset.edge || "" } : null;
      },
      change(box, { stage, id, done }) {
        let i = id;
        if (i === undefined) {
          if (drawing < 0) {
            if (rows.length >= o.max) { if (done) o.onFull(); return; }
            drawing = rows.length;
          }
          i = drawing;
        }
        const next = rows.slice();
        next[i] = { page: pageOf(stage), box };
        if (done) drawing = -1;
        set(done && !PR.regionUtil.big(box, .01) ? next.filter((_, k) => k !== i) : next, done);  // 그냥 누른 것은 네모가 아니다
        if (done) focus(i);
      },
    });
    function key(e) {
      const el = e.target.closest("[data-region]");
      if (!el) return;
      const i = +el.dataset.region, d = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
      if (!d && e.key !== "Delete" && e.key !== "Backspace") return;
      e.preventDefault(); e.stopPropagation();
      if (!d) { set(rows.filter((_, k) => k !== i), true); return focus(Math.min(i, rows.length - 1)); }
      set(rows.map((r, k) => (k === i ? { page: r.page, box: PR.regionUtil.moved(r.box, e.shiftKey ? "se" : "", d[0], d[1]) } : r)), true);
      focus(i);
    }
    scroller.addEventListener("keydown", key, true);
    draw();
    return {
      rows: () => rows,
      undo: () => set(rows.slice(0, -1), true),
      /* 자판으로 시작할 때: 그 쪽 가운데에 네모 하나를 놓는다 */
      add(page) { if (rows.length >= o.max) return o.onFull(); set([...rows, { page, box: [.1, .4, .9, .6] }], true); focus(rows.length - 1); },
      stop() { stopDrag(); scroller.removeEventListener("keydown", key, true); scroller.classList.remove("pv-drawing"); rows = []; draw(); },
    };
  };
})(window.PR);
