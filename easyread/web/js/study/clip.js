/* 책 쪽 그림에서 문제 상자만 잘라 낸다. 훑기·꺼내기는 html 을, 보드의 photo 칸은 image 를 쓴다. */
(function (root) {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /* 책 글자가 가장자리에 붙지 않게 조금 넓힌다. 아래는 바로 밑의 풀이 표시가 보이지 않게 조금만 */
  const PAD = [0.012, 0.01, 0.012, 0.004];
  const widen = (b) => [Math.max(0, b[0] - PAD[0]), Math.max(0, b[1] - PAD[1]), Math.min(1, b[2] + PAD[2]), Math.min(1, b[3] + PAD[3])];

  /* pic: {src, w, h（쪽 크기）, boxes: [[x0,y0,x1,y1] 0~1…]} */
  function html(pic) {
    if (!pic || !pic.src) return "";
    let inv = 0;
    const cuts = (pic.boxes || []).map(widen).map((b) => {
      const bw = Math.max(b[2] - b[0], 1e-3), bh = Math.max(b[3] - b[1], 1e-3), r = (pic.w * bw) / (pic.h * bh);
      inv += 1 / r;
      return '<div class="st-cut" style="aspect-ratio:' + r.toFixed(4) + '"><img alt="" src="' + esc(pic.src) + '" style="width:' + (100 / bw).toFixed(3) + "%;height:" + (100 / bh).toFixed(3) + "%;left:" + (-(b[0] / bw) * 100).toFixed(3) + "%;top:" + (-(b[1] / bh) * 100).toFixed(3) + '%"></div>';
    }).join("");
    return cuts ? '<div class="st-clip" style="--r:' + (1 / inv).toFixed(4) + '">' + cuts + "</div>" : "";
  }
  /* 보드 칸용: 문제 그림 전체, 또는 그 안의 상자（0~1000）만 */
  function image(pic, box) {
    const first = pic && pic.boxes && pic.boxes[0];
    if (!pic || !pic.src || !first) return null;
    const whole = widen(first), w = whole[2] - whole[0], h = whole[3] - whole[1];
    const part = box ? [whole[0] + w * box[0] / 1000, whole[1] + h * box[1] / 1000, whole[0] + w * box[2] / 1000, whole[1] + h * box[3] / 1000] : null;
    const el = document.createElement("div");
    el.className = "bd-clip";
    const cuts = part ? [part] : pic.boxes.map(widen);
    el.innerHTML = cuts.map((b) => {
      const bw = b[2] - b[0], bh = b[3] - b[1], r = (pic.w * bw) / (pic.h * bh);
      return '<div class="bd-cut" style="aspect-ratio:' + r.toFixed(4) + '"><img alt="" src="' + esc(pic.src) + '" style="width:' + (100 / bw).toFixed(3) + "%;height:" + (100 / bh).toFixed(3) + "%;left:" + (-(b[0] / bw) * 100).toFixed(3) + "%;top:" + (-(b[1] / bh) * 100).toFixed(3) + '%"></div>';
    }).join("");
    return el;
  }
  root.StudyClip = { html, image };
})(typeof self !== "undefined" ? self : this);
