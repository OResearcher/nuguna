/* 책 쪽 그림에서 문제 상자만 잘라 낸다. 훑기·꺼내기·다시 읽은 결과는 html 을, 보드의 photo 칸은 image 를 쓴다.
   문제가 단이나 쪽을 넘어가면 조각을 위에서 아래로 이어 붙인다（AI 가 보는 그림도 같은 모양이다: study/pictures.py cut）. */
(function (root) {
  "use strict";
  const GAP = 8;  // 조각 사이의 흰 띠（pt）. pictures.py 의 GAP 과 같다
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /* 책 글자가 가장자리에 붙지 않게 조금 넓힌다. 아래는 바로 밑의 풀이 표시가 보이지 않게 조금만 */
  const PAD = [0.012, 0.01, 0.012, 0.004];
  const widen = (b) => [Math.max(0, b[0] - PAD[0]), Math.max(0, b[1] - PAD[1]), Math.min(1, b[2] + PAD[2]), Math.min(1, b[3] + PAD[3])];

  /* pic: {src, w, h（쪽 크기）, boxes: [[x0,y0,x1,y1] 0~1…], more: [{src, w, h, boxes}…]（이어지는 쪽）} → 조각들 */
  const parts = (pic) => !pic ? [] : [pic, ...(pic.more || [])].flatMap((p) => (p && p.src ? (p.boxes || []).map((b) => ({ src: p.src, w: p.w, h: p.h, box: widen(b) })) : []));
  const cut = (cls, p) => {
    const b = p.box, bw = Math.max(b[2] - b[0], 1e-3), bh = Math.max(b[3] - b[1], 1e-3), r = (p.w * bw) / (p.h * bh);
    return { r, html: '<div class="' + cls + '" style="aspect-ratio:' + r.toFixed(4) + '"><img alt="" src="' + esc(p.src) + '" style="width:' + (100 / bw).toFixed(3) + "%;height:" + (100 / bh).toFixed(3) + "%;left:" + (-(b[0] / bw) * 100).toFixed(3) + "%;top:" + (-(b[1] / bh) * 100).toFixed(3) + '%"></div>' };
  };
  function html(pic) {
    const cuts = parts(pic).map((p) => cut("st-cut", p));
    return cuts.length ? '<div class="st-clip" style="--r:' + (1 / cuts.reduce((n, c) => n + 1 / c.r, 0)).toFixed(4) + '">' + cuts.map((c) => c.html).join("") + "</div>" : "";
  }
  /* 이어 붙인 그림 안의 상자（0~1000） → 그 상자에 걸친 조각들. 좌표는 이어 붙인 그림 전체가 기준이다 */
  function inside(all, box) {
    const size = all.map((p) => [(p.box[2] - p.box[0]) * p.w, (p.box[3] - p.box[1]) * p.h]);
    const W = Math.max(...size.map((s) => s[0])), H = size.reduce((n, s) => n + s[1], GAP * (all.length - 1));
    const want = [box[0] / 1000 * W, box[1] / 1000 * H, box[2] / 1000 * W, box[3] / 1000 * H], out = [];
    let top = 0;
    all.forEach((p, i) => {
      const [w, h] = size[i], l = Math.max(0, want[0]), t = Math.max(top, want[1]), r = Math.min(w, want[2]), b = Math.min(top + h, want[3]);
      if (r - l > 1 && b - t > 1) out.push({ ...p, box: [p.box[0] + l / p.w, p.box[1] + (t - top) / p.h, p.box[0] + r / p.w, p.box[1] + (b - top) / p.h] });
      top += h + GAP;
    });
    return out;
  }
  /* 보드 칸용: 문제 그림 전체, 또는 그 안의 상자（0~1000）만 */
  function image(pic, box) {
    const all = parts(pic);
    if (!all.length) return null;
    const el = document.createElement("div");
    el.className = "bd-clip";
    el.innerHTML = (box ? inside(all, box) : all).map((p) => cut("bd-cut", p).html).join("");
    return el;
  }
  root.StudyClip = { html, image, parts, inside };
})(typeof self !== "undefined" ? self : this);
