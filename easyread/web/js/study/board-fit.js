/* 그림（svg 칸）의 글자가 서로 겹치거나 그림 밖으로 잘렸는지 잰다. 그려 보는 방（board-room.js）과 도구 미리보기（tool-preview.js）가 쓴다.
   무엇을 그릴지는 따지지 않는다: AI 에게 알려 주기만 하고, 일부러 그렇게 그렸으면 그대로 둘 수 있다.
   크기는 모두 원고의 좌표（svg 600 300）로 바꿔서 잰다. */
(function (root) {
  "use strict";
  const FAINT = 0.15;  // 이보다 옅은 글자는 숨겨 둔 것으로 본다（값에 따라 나타났다 사라지는 글자）
  const TRIM = 0.12;  // 글자 상자의 위아래에는 빈 자리가 있다
  const short = (s) => (s.length > 40 ? s.slice(0, 39) + "…" : s);

  function shown(el, svg) {
    const own = getComputedStyle(el);
    if (own.visibility === "hidden" || (el.nodeName !== "foreignObject" && own.fill === "none" && own.stroke === "none")) return false;
    let k = el.nodeName === "foreignObject" || own.fill === "none" ? 1 : parseFloat(own.fillOpacity);
    for (let e = el; e && e !== svg; e = e.parentNode) k *= parseFloat(getComputedStyle(e).opacity);
    return k > FAINT;
  }
  function around(rects) {
    const all = [...rects].filter((r) => r.width > 0 && r.height > 0);
    return all.length ? { l: Math.min(...all.map((r) => r.left)), t: Math.min(...all.map((r) => r.top)), r: Math.max(...all.map((r) => r.right)), b: Math.max(...all.map((r) => r.bottom)) } : null;
  }
  /* 그림 하나의 글자들 {text, line, l, t, r, b, tilted} */
  function words(svg, size) {
    const at = svg.getBoundingClientRect(), k = size.width / at.width, out = [];
    const add = (el, text, box, tilted) => {
      if (!box || !text || !shown(el, svg)) return;
      const trim = tilted ? 0 : (box.b - box.t) * TRIM;
      out.push({ text, tilted, line: +el.closest("[data-line]").dataset.line,
        l: (box.l - at.left) * k, r: (box.r - at.left) * k, t: (box.t + trim - at.top) * k, b: (box.b - trim - at.top) * k });
    };
    svg.querySelectorAll("text").forEach((label) => {
      const m = label.getScreenCTM(), tilted = !!m && Math.abs(m.b) > 0.02 * Math.abs(m.a), walk = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const part = walk.currentNode, range = document.createRange();
        range.selectNodeContents(part);
        add(part.parentNode, part.nodeValue.trim(), around(range.getClientRects()), tilted);
      }
    });
    svg.querySelectorAll("foreignObject").forEach((f) => add(f, "$" + f.dataset.text + "$", around([...f.querySelectorAll(".katex-html .base")].map((b) => b.getBoundingClientRect())), false));
    return out;
  }
  function look(svg) {
    const size = svg.viewBox.baseVal, found = [];
    if (!svg.getBoundingClientRect().width) return found;
    const all = words(svg, size);
    all.forEach((a, i) => {
      const over = [["left", -a.l], ["right", a.r - size.width], ["top", -a.t], ["bottom", a.b - size.height]].filter(([, n]) => n > 1);
      if (over.length) found.push({ line: a.line, message: `the text "${short(a.text)}" is cut off at the ${over.map(([side, n]) => side + " edge (" + Math.ceil(n) + " too far)").join(" and the ")}` });
      if (a.tilted) return;  // 기운 글자는 네모로 재면 틀린다
      for (const b of all.slice(0, i)) {
        const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (b.tilted || w <= 2 || h <= 1.5) continue;
        if (a.text === b.text && Math.abs(a.l - b.l) < 3 && Math.abs(a.t - b.t) < 3) continue;  // 테두리를 주려고 겹쳐 쓴 같은 글자
        found.push({ line: a.line, message: `the text "${short(a.text)}" overlaps "${short(b.text)}"` + (b.line === a.line ? "" : ` (line ${b.line})`) });
      }
    });
    return found;
  }
  root.StudyBoardFit = { of: (host) => [...host.querySelectorAll("svg.bd-svg")].flatMap(look) };
})(window);
