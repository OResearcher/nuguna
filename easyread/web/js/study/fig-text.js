/* 그림 판（svg·graph）속 글자를 읽기 좋게 한다. 그림을 화면에 붙인 바로 뒤에 한 번 부른다（figures.js 의 place）.
   1) 수식: $…$ 나 [[a|색 글자]] 가 든 글자를 KaTeX 로 다시 쓴다. svg 의 <text> 는 수식을 못 그려 같은 자리에 foreignObject 를 놓는다.
      모델의 글은 PR.study.rich 만 지나므로 HTML 이 들어오지 않는다.
   2) 바탕: 진하게 칠한 면 위에 글자가 놓이면 그 면에 .st-under 를 붙인다. 옅은 바탕과 색 테두리로 바뀌어
      밝은 테마와 어두운 테마 어디서나 글자가 읽힌다. 색은 CSS 만 정한다. */
(function (PR) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const RICH = /\$[^$\n]+\$|\[\[[abct]\|[^\]\n]+\]\]|\*\*[^*\n]+\*\*/;
  const TEX = /\\[a-zA-Z]{2,}|[_^]\{/;
  const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
  const SPAN = 1200, RISE = 120;  // foreignObject 의 폭, 글줄 위의 자리（viewBox 단위）
  const FILLED = "path,rect,circle,ellipse,polygon,polyline";

  /* 수식으로 그릴 글이면 PR.study.rich 에 넘길 글, 아니면 "". $ 를 빠뜨린 LaTeX 도 한글이 없으면 통째로 수식으로 본다 */
  function source(text) {
    const s = String(text || "").trim();
    return RICH.test(s) ? s : TEX.test(s) && !HANGUL.test(s) && !s.includes("$") ? "$" + s + "$" : "";
  }
  /* <text> 하나 → 줄마다 {x, y, text, cls}. 자리를 새로 잡는 tspan 이 새 줄이다 */
  function linesOf(node) {
    const num = (el, k) => { const v = parseFloat(el.getAttribute(k)); return isFinite(v) ? v : null; };
    let x = num(node, "x") || 0, y = (num(node, "y") || 0) + (num(node, "dy") || 0);
    const out = [{ x, y, text: "", cls: "" }];
    node.childNodes.forEach((c) => {
      if (c.nodeType === 1) {
        const cx = num(c, "x"), cy = num(c, "y"), dy = num(c, "dy");
        if (cx !== null || cy !== null || dy) {
          x = cx === null ? x : cx; y = (cy === null ? y : cy) + (dy || 0);
          if (out[out.length - 1].text.trim()) out.push({ x, y, text: "", cls: "" }); else Object.assign(out[out.length - 1], { x, y });
        }
        out[out.length - 1].cls = c.getAttribute("class") || out[out.length - 1].cls;
      }
      out[out.length - 1].text += c.textContent;
    });
    return out.filter((l) => l.text.trim());
  }
  const LEFT = { start: 0, middle: SPAN / 2, end: SPAN }, SIDE = { start: "left", middle: "center", end: "right" };
  function typeset(svg) {
    svg.querySelectorAll("text").forEach((node) => {
      if (!source(node.textContent)) return;
      const cs = getComputedStyle(node), size = parseFloat(cs.fontSize) || 19, anchor = SIDE[cs.textAnchor] ? cs.textAnchor : "start";
      const base = /middle|central/.test(cs.dominantBaseline) ? size * 0.35 : /hanging|before/.test(cs.dominantBaseline) ? size * 0.85 : 0;
      const g = document.createElementNS(NS, "g");
      ["transform", "data-step", "opacity"].forEach((k) => { if (node.hasAttribute(k)) g.setAttribute(k, node.getAttribute(k)); });
      linesOf(node).forEach((l) => {
        const box = document.createElementNS(NS, "foreignObject");
        Object.entries({ x: l.x - LEFT[anchor], y: l.y + base - RISE, width: SPAN, height: RISE + 60 }).forEach(([k, v]) => box.setAttribute(k, String(v)));
        const div = document.createElement("div");
        div.className = ("st-mtext " + (node.getAttribute("class") || "") + " " + l.cls).trim();
        div.style.textAlign = SIDE[anchor];
        /* 빈 기둥의 바닥이 첫 줄의 글줄이 되어, 글자 크기와 상관없이 <text> 의 y 와 같은 높이에 선다 */
        div.innerHTML = '<i style="height:' + RISE + 'px"></i><span>' + PR.study.rich(source(l.text) || l.text) + "</span>";
        box.appendChild(div); g.appendChild(box);
      });
      node.replaceWith(g);
    });
  }

  /* 점（화면 좌표）을 덮는 면 중 맨 위의 것 */
  function topShape(shapes, label, x, y) {
    let hit = null;
    shapes.forEach((s) => {
      if (!(s.el.compareDocumentPosition(label) & 4)) return;  // 글자보다 나중에 그린 면은 바탕이 아니다
      if (s.el.isPointInFill(new DOMPoint(x, y).matrixTransform(s.inv))) hit = s;
    });
    return hit;
  }
  function ground(svg) {
    const shapes = [];
    svg.querySelectorAll(FILLED).forEach((el) => {
      const m = el.getScreenCTM && el.getScreenCTM();
      if (!m || !el.closest(".pa,.pb,.pc,.pt,.pi") || getComputedStyle(el).fill === "none") return;
      shapes.push({ el, inv: m.inverse(), faint: +getComputedStyle(el).opacity < 0.5 });
    });
    if (!shapes.length) return;
    svg.querySelectorAll("text, .st-mtext > span").forEach((label) => {
      const r = label.getBoundingClientRect(), y = r.top + r.height / 2;
      if (r.width < 1) return;
      [r.left + 2, r.left + r.width / 2, r.right - 2].forEach((x) => {
        const s = topShape(shapes, label, x, y);
        if (s && !s.faint) s.el.classList.add("st-under");
      });
    });
  }

  /* 화면에 붙은 그림에 한 번. 아직 자리가 없으면（감춘 화면）다음 그리기 때 바탕을 다시 본다 */
  function settle(el, tries) {
    const svg = el && el.querySelector && el.querySelector("svg");
    if (!svg || !svg.getBoundingClientRect || !/^(svg|graph)$/.test(el.dataset.kind || "")) return;
    if (tries === undefined) typeset(svg);
    if (svg.getBoundingClientRect().width > 0) ground(svg);
    else if ((tries || 0) < 5) requestAnimationFrame(() => settle(el, (tries || 0) + 1));
  }

  /* ---------- 사진 ----------
     화면에 보이는 그대로 PNG 로 찍는다. AI 가 배우는 사람과 같은 그림을 본다. class 로 정한 색과 굵기는 계산된 값으로 옮겨 적고,
     걸음마다 나타나는 조각（data-step）은 모두 보이게 한다. svg 를 그림으로 읽을 때는 바깥 파일을 못 읽어 수식 글꼴을 함께 담는다. */
  const PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "stroke-opacity",
    "opacity", "font-size", "font-weight", "font-family", "font-style", "text-anchor", "dominant-baseline", "visibility", "display"];
  const HTML_PROPS = ["color", "font-size", "font-weight", "font-family", "text-align", "line-height", "white-space"];
  let mathCss = null;
  function dataUrl(blob) {
    return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  }
  /* katex.min.css 를 글꼴까지 한 덩어리로. 한 번 만들어 둔다 */
  function katexCss() {
    if (mathCss) return mathCss;
    const link = document.querySelector('link[rel="stylesheet"][href*="katex"]');
    mathCss = !link ? Promise.resolve("") : (async () => {
      const css = await (await fetch(link.href)).text(), urls = [...new Set([...css.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => m[1]))];
      const files = await Promise.all(urls.map(async (u) => [u, await dataUrl(await (await fetch(new URL(u.replace(/["']/g, ""), link.href))).blob())]));
      const map = new Map(files);
      return css.replace(/src:([^;}]+)/g, (m, list) => { const u = /url\(([^)]+\.woff2)\)/.exec(list); return u ? 'src:url("' + map.get(u[1]) + '") format("woff2")' : m; });
    })().catch(() => "");
    return mathCss;
  }
  async function capture(el, paper) {
    const svg = el && (el.matches("svg") ? el : el.querySelector("svg")), box = svg && svg.getBoundingClientRect();
    if (!box || box.width < 8 || box.height < 8) return "";
    const copy = svg.cloneNode(true), from = [svg, ...svg.querySelectorAll("*")], to = [copy, ...copy.querySelectorAll("*")];
    const math = !!svg.querySelector("foreignObject");
    from.forEach((node, i) => {
      const cs = getComputedStyle(node), later = node.closest("[data-step]"), html = node.namespaceURI !== NS;
      if (html && node.closest(".katex") && !/\bst-c[abct]\b/.test(node.getAttribute("class") || "")) return;  // 수식 속은 katex 의 CSS 가 그린다
      if (html && node.tagName === "I") return;
      const props = html ? (node.closest(".katex") ? ["color"] : HTML_PROPS) : PROPS.filter((k) => !(later && k === "display"));
      to[i].setAttribute("style", props.map((k) => k + ":" + cs.getPropertyValue(k)).join(";"));
      if (!html) to[i].removeAttribute("class");
    });
    const w = Math.round(box.width), h = Math.round(box.height), scale = Math.min(2, 1600 / w);
    copy.setAttribute("xmlns", NS); copy.setAttribute("width", w); copy.setAttribute("height", h);
    if (math) {
      const style = document.createElementNS(NS, "style");
      style.textContent = (await katexCss()) + ".st-mtext i{display:inline-block;width:0}.katex-mathml{display:none}.katex{font-size:1.08em}";
      copy.insertBefore(style, copy.firstChild);
    }
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy)); });
    if (math) await new Promise((ok) => setTimeout(ok, 60));  // 담아 넣은 글꼴이 읽힐 틈
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const g = canvas.getContext("2d");
    g.fillStyle = !paper || paper === "transparent" || paper === "rgba(0, 0, 0, 0)" ? "#fff" : paper;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }

  PR.studyFigText = { settle, capture, source, linesOf, mathCss: katexCss };
})(window.PR);
