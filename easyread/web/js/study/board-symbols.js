/* 수식 속 글자（R, X_L, \omega_n）와 그 뜻. 원고의 symbols 칸이 뜻을 적고, 여기서 식에 든 글자를 찾아
   식 아래에 뜻을 붙이고（legend）, 글자를 누르거나 가리키면 뜻을 띄운다（tips）.
   글자 찾기는 화면 없이도 돈다: 숨은 창이 뜻 없는 글자를 AI 에게 알려 준다（missing）. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyBoardSymbols = make();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const GREEK = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega".split(" ");
  const LETTERS = new Set([...GREEK, "varepsilon", "vartheta", "varphi", "varrho", "varsigma", "ell", "hbar"]);
  /* 말과 단위, 모양을 정하는 명령: 바로 뒤의 묶음은 글자가 아니다 */
  const SKIP = new Set("text textrm textbf textit textsf mathrm rm operatorname begin end color textcolor hspace vspace tag label".split(" "));
  const LIVE = /\{\{[^{}]+\}\}/g;

  /* 이름 a_1, tau, V_out → TeX */
  const nameTex = (name) => {
    const [head, ...sub] = name.split("_"), m = /^([A-Za-z]+?)(\d*)$/.exec(head) || [0, head, ""];
    const base = GREEK.includes(m[1]) ? "\\" + m[1] : m[1].length > 1 ? "\\mathrm{" + m[1] + "}" : m[1];
    const low = [m[2], ...sub].filter(Boolean).join(",");
    return base + (low ? "_{" + low + "}" : "");
  };

  /* TeX 에서 글자가 있는 자리들: [{key, base, start, end, color}]. key 는 X_L 처럼 묶음 표시를 뺀 이름이다.
     색은 \htmlClass{… bd-c-orange}{…} 에서 읽는다（board-doc.js 의 texRefs 가 @{…} 를 그렇게 바꿔 둔다） */
  function letters(tex) {
    const src = String(tex || "").replace(LIVE, (m) => " ".repeat(m.length)), out = [], taken = new Map();
    const blank = (i) => { while (src[i] === " ") i++; return i; };
    /* i 에서 시작하는 묶음 하나의 끝 */
    const past = (i) => {
      i = blank(i);
      if (src[i] === "\\") { const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i)); i += m ? m[0].length : 1; return m && SKIP.has(m[1]) ? past(i) : i; }
      if (src[i] !== "{") return i + 1;
      let deep = 0;
      for (; i < src.length; i++) {
        if (src[i] === "\\") { i++; continue; }
        if (src[i] === "{") deep++;
        else if (src[i] === "}" && !--deep) return i + 1;
      }
      return src.length;
    };
    const plain = (s) => s.replace(/\\(?:mathrm|text|textrm|rm|operatorname)(?![A-Za-z])/g, "").replace(/\\[,;:! ]/g, "").replace(/[{}\s]/g, "");
    function letter(base, start, end, color) {
      if (/[\^_]\s*$/.test(src.slice(0, start))) { out.push({ key: base, base, start, mid: end, end, color }); return end; }  // x^\omega_n 의 _n 은 x 의 것이다
      const mid = end;
      while (src[end] === "'") end++;
      let sub = "";
      const at = blank(end);
      if (src[at] === "_") { end = past(at + 1); sub = plain(src.slice(at + 1, end)); }
      else if (src[at] === "^") {  // x^2_n 도 x_n 이다
        const low = blank(past(at + 1));
        if (src[low] === "_") { const to = past(low + 1); sub = plain(src.slice(low + 1, to)); taken.set(low, to); }
      }
      const rest = src.slice(end);
      if (base === "d" && !sub && (/^\s*[A-Za-z]/.test(rest) || /^\s*\}\s*\{\s*d/.test(rest) || (/^\s*\\([A-Za-z]+)/.test(rest) && LETTERS.has(/^\s*\\([A-Za-z]+)/.exec(rest)[1])))) return end;  // 미분의 d
      if (base === "\\mu" && !sub && /^\s*\\(?:mathrm|text)/.test(rest)) return end;  // 마이크로
      out.push({ key: base + (sub ? "_" + sub : ""), base, start, mid, end, color });
      return end;
    }
    function walk(i, stop, color) {
      while (i < stop) {
        const ch = src[i];
        if (taken.has(i)) i = taken.get(i);
        else if (ch === "\\") {
          const m = /^\\([A-Za-z]+|[\s\S])/.exec(src.slice(i)) || ["\\", ""], name = m[1], start = i;
          i += m[0].length;
          if (LETTERS.has(name)) i = letter("\\" + name, start, i, color);
          else if (name === "htmlClass") {
            const body = past(i), end = past(body), c = /bd-c-([a-z]+)/.exec(src.slice(i, body));
            walk(blank(body) + 1, end - 1, c ? c[1] : color); i = end;
          } else if (SKIP.has(name)) {
            i = past(i);
            if (name === "begin") while (src[blank(i)] === "{" || src[blank(i)] === "[") i = src[blank(i)] === "{" ? past(i) : src.indexOf("]", i) + 1 || stop;
          } else if (name === "\\" && src[i] === "[") i = src.indexOf("]", i) + 1 || stop;
        } else if (/[A-Za-z]/.test(ch)) i = letter(ch, i, i + 1, color);
        else i++;
      }
    }
    walk(0, src.length, "");
    return out;
  }

  /* 글자의 뜻 찾기. x_1, x_{n+1} 은 x 의 뜻으로도 된다 */
  const find = (known, one) => known.get(one.key) || (/_.*[\d+\-]/.test(one.key) ? known.get(one.base) : undefined);

  /* symbols 칸의 줄: 글자 | 뜻 | 단위. rows: [{n, cells}] */
  function read(rows, into, fail) {
    const here = new Set();
    for (const { n, cells } of rows) {
      const tex = (cells[0] || "").replace(/^\$|\$$/g, "").trim(), one = letters(tex)[0];
      if (!one) { fail(n, "Start with one letter as it stands in the equations, e.g. X_L | what it is | unit"); continue; }
      if (here.has(one.key)) fail(n, `${one.key} is explained twice`);
      if (!cells[1]) fail(n, `Say what ${one.key} is: ${tex} | what it is, in plain words | unit`);
      here.add(one.key);
      into.set(one.key, { key: one.key, tex, meaning: cells[1] || "", unit: cells[2] || "", n });
    }
    return into;
  }

  /* 단계의 수식마다 아래에 붙일 글자들. 한 단계에서 같은 글자는 처음 나온 식에만 붙인다.
     eqs: [{rows: [{n, tex}]}], tex 는 texRefs 를 거친 것. 뜻이 없는 글자는 missing 에 모은다 */
  function assign(eqs, known) {
    const told = new Set(), missing = [];
    for (const cell of eqs) {
      cell.legend = [];
      for (const row of cell.rows) for (const one of letters(row.tex)) {
        const s = find(known, one);
        if (!s) { if (one.key !== "\\Omega" && !missing.some((m) => m.n === row.n && m.key === one.key)) missing.push({ n: row.n, key: one.key }); continue; }
        const had = cell.legend.find((x) => x.key === s.key);
        if (had) { if (!had.color) had.color = one.color; continue; }
        if (told.has(s.key)) continue;
        told.add(s.key); cell.legend.push(Object.assign({}, s, { color: one.color || s.color || "" }));
      }
    }
    return missing;
  }

  /* 뜻이 있는 글자를 누를 수 있게 감싼다 */
  const idOf = (key) => "bd-y-" + Array.from(key, (c) => (/[A-Za-z0-9]/.test(c) ? c : c.charCodeAt(0).toString(16) + "-")).join("");
  function mark(tex, known) {
    let out = tex;
    for (const one of letters(tex).reverse()) {
      const s = find(known, one);
      if (!s) continue;
      const end = /^\s*\^/.test(tex.slice(one.end)) ? one.mid : one.end;  // X_L^2 를 통째로 감싸면 제곱이 옆으로 밀린다
      out = out.slice(0, one.start) + "{\\htmlClass{bd-sym " + idOf(s.key) + "}{" + out.slice(one.start, end) + "}}" + out.slice(end);
    }
    return out;
  }

  /* ---------- 화면 ---------- */
  /* pen（board.js）: write(el, text) 는 글을, tex(el, tex) 는 수식을 그리고, unit(단위) 는 "단위 Ω" 라고 말한다 */
  function say(el, s, pen) {
    const words = document.createElement("span");
    el.append(words); pen.write(words, s.meaning);
    if (!s.unit) return;
    const unit = document.createElement("span");
    unit.className = "bd-unit"; el.append(" ", unit); pen.write(unit, "· " + pen.unit(s.unit));
  }
  function legend(list, label, pen) {
    const box = document.createElement("dl");
    box.className = "bd-legend" + (list.length > 4 ? " is-many" : ""); box.setAttribute("aria-label", label); box.setAttribute("data-st-text", "");
    for (const s of list) {
      const row = document.createElement("div"), name = document.createElement("dt"), told = document.createElement("dd");
      row.className = "bd-legend-row"; if (s.color) name.className = "bd-ref bd-c-" + s.color;
      pen.tex(name, s.tex); say(told, s, pen);
      row.append(name, told); box.append(row);
    }
    return box;
  }
  /* 글자를 가리키면（손가락이면 누르면）뜻이 뜨고, 같은 글자가 모두 밝아진다 */
  function tips(el, known, pen) {
    let tip = null;
    const classOf = (x) => x && (/bd-y-\S+/.exec(x.getAttribute("class") || "") || [])[0];
    const byClass = new Map([...known.values()].map((s) => [idOf(s.key), s]));
    const hide = () => { if (tip) tip.remove(); tip = null; el.querySelectorAll(".bd-sym.is-lit").forEach((x) => x.classList.remove("is-lit")); };
    const show = (target) => {
      const id = classOf(target), s = byClass.get(id);
      hide();
      if (!s) return;
      el.querySelectorAll("." + id).forEach((x) => x.classList.add("is-lit"));
      if (target.closest(".bd-legend")) return;  // 뜻이 바로 옆에 있다
      tip = document.createElement("div"); tip.className = "bd-tip"; tip.setAttribute("role", "tooltip");
      say(tip, s, pen);
      el.append(tip);
      const a = target.getBoundingClientRect(), b = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(0, Math.min(b.width - w, a.left - b.left + a.width / 2 - w / 2)) + "px";
      tip.style.top = (a.top - b.top - h - 8 > 0 ? a.top - b.top - h - 8 : a.bottom - b.top + 8) + "px";
    };
    const over = (e) => { if (e.pointerType !== "touch") { const x = e.target.closest(".bd-sym"); if (x) show(x); else hide(); } };
    const tap = (e) => { const x = e.target.closest(".bd-sym"); if (x) show(x); else hide(); };
    el.addEventListener("pointerover", over); el.addEventListener("pointerleave", hide); el.addEventListener("click", tap);
    return hide;
  }

  return { GREEK, nameTex, letters, find, read, assign, mark, legend, tips, idOf };
});
