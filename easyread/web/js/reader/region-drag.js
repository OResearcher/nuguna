/* 쪽 그림 위에서 네모를 끌어 잡는 공통 부품. 논문 모드의 그림 자르기（figure-crop.js）와 쪽 위의 범위 잡기（page-regions.js）가 같이 쓴다.
   상자는 언제나 쪽에 대한 비율 [x0, y0, x1, y1]（0~1）이다. */
(function (PR) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const util = {
    /* 두 점이 만드는 네모 */
    span: (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
    /* 이미 있는 네모를 옮기거나（edges 없음） 가장자리를 끈다（"n" "s" "e" "w" 의 묶음）. 쪽을 벗어나지 않고 min 보다 작아지지 않는다 */
    moved(box, edges, dx, dy, min) {
      const m = min || .01;
      if (!edges) {
        const x = clamp(dx, -box[0], 1 - box[2]), y = clamp(dy, -box[1], 1 - box[3]);
        return [box[0] + x, box[1] + y, box[2] + x, box[3] + y];
      }
      const out = box.slice();
      if (edges.includes("w")) out[0] = clamp(box[0] + dx, 0, box[2] - m);
      if (edges.includes("e")) out[2] = clamp(box[2] + dx, box[0] + m, 1);
      if (edges.includes("n")) out[1] = clamp(box[1] + dy, 0, box[3] - m);
      if (edges.includes("s")) out[3] = clamp(box[3] + dy, box[1] + m, 1);
      return out;
    },
    big: (box, min) => !!box && box[2] - box[0] >= min && box[3] - box[1] >= min,
  };
  PR.regionUtil = util;

  /* root: 눌림을 듣는 요소. o:
       stage(e) → 비율의 기준이 되는 쪽 요소（없으면 무시）, ready() → 지금 끌 수 있나
       held(e) → 이미 있는 네모를 잡았으면 {box, edges, id}（안 주면 늘 새로 그린다）
       change(box, {stage, id, done}) → 끄는 동안과 놓을 때
     → 그만 듣는 함수 */
  PR.regionDrag = function (root, o) {
    let now = null;
    const at = (e, stage) => { const r = stage.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
    function down(e) {
      const stage = o.stage ? o.stage(e) : root;
      if (!stage || e.button !== 0 || (o.ready && !o.ready())) return;
      e.preventDefault();
      const from = at(e, stage), held = o.held ? o.held(e) : null;
      now = { stage, from, held, box: held ? held.box : [...from, ...from], pointer: e.pointerId };
      stage.setPointerCapture(e.pointerId);
      tell(false);
    }
    function move(e) {
      if (!now || e.pointerId !== now.pointer) return;
      const to = at(e, now.stage);
      now.box = now.held ? util.moved(now.held.box, now.held.edges, to[0] - now.from[0], to[1] - now.from[1]) : util.span(now.from, to);
      tell(false);
    }
    function up(e) {
      if (!now || e.pointerId !== now.pointer) return;
      tell(true);
      now = null;
    }
    const tell = (done) => o.change(now.box, { stage: now.stage, id: now.held ? now.held.id : undefined, done });
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    return () => {
      now = null;
      root.removeEventListener("pointerdown", down); root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up); root.removeEventListener("pointercancel", up);
    };
  };
})(window.PR);
