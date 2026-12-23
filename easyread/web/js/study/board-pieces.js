/* 수식을 뜻이 있는 덩어리로 나눠 읽는다: max - min 은 "가능한 범위". eq 칸 안의 pieces 가 덩어리와 이름과 풀이를 적고,
   여기서 식 속의 자리를 찾아 밑괄호와 이름을 붙인다（wrap）. 덩어리를 가리키면 그 풀이가 밝아지고,
   그림에서는 같은 색만 남는다（focus）. 자리 찾기는 화면 없이도 돈다（board-doc.js）. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyBoardPieces = make();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MAX = 5, NAME = 14;

  /* 지수나 아래첨자 안인가: 거기에 단 이름은 너무 작다 */
  const small = (tex, at) => {
    const open = [];
    for (let i = 0; i < at; i++) {
      if (tex[i] === "\\") { i++; continue; }
      if (tex[i] === "{") open.push(/[\^_]\s*$/.test(tex.slice(0, i))); else if (tex[i] === "}") open.pop();
    }
    return open.includes(true);
  };
  /* 식（tex）속에서 조각（part）이 있는 자리 [시작, 끝]. 띄어쓰기는 무시하고, 글자나 명령의 가운데는 자리가 아니다. big 이면 작은 글씨 자리는 뺀다 */
  function find(tex, part, big) {
    const at = [], squeeze = (s, keep) => Array.from({ length: s.length }, (_, i) => i).filter((i) => !/\s/.test(s[i])).map((i) => { if (keep) at.push(i); return s[i]; }).join("");
    const text = squeeze(tex, true), want = squeeze(part);
    if (!want) return null;
    for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + 1)) {
      const start = at[i], end = at[i + want.length - 1] + 1, before = tex.slice(0, start), after = tex.slice(end);
      if (/^[A-Za-z]/.test(want) && /\\[A-Za-z]*$/.test(before)) continue;
      if (/\\[A-Za-z]+$/.test(want) && /^[A-Za-z]/.test(after)) continue;
      if (/[A-Za-z]$/.test(want) && /^\s*_/.test(after)) continue;
      if (big && small(tex, start)) continue;
      return [start, end];
    }
    return null;
  }
  /* 밑괄호를 두를 수 있는 조각인가. 안 되면 까닭 */
  function whole(part) {
    let deep = 0;
    const src = part.replace(/\\[{}]/g, "  ");
    for (const ch of src) { if (ch === "{") deep++; else if (ch === "}" && --deep < 0) break; }
    if (deep) return "has a { without its }";
    const count = (re) => (src.match(re) || []).length;
    if (count(/\\left(?![A-Za-z])/g) !== count(/\\right(?![A-Za-z])/g)) return "has \\left without its \\right";
    if (/&|\\\\/.test(src)) return "crosses a column or a line of the equation";
    return "";
  }

  /* pieces 의 줄: 식의 조각 | 짧은 이름 | 풀이, 그리고 whole | 전체를 읽는 한 문장.
     lines: [{n, cells}], rows: 식의 줄 [{n, tex}], refs: @{…} 를 색 묶음으로 바꾸는 함수 */
  function read(lines, rows, refs, fail) {
    const list = [];
    let sentence = null;
    for (const { n, cells } of lines) {
      if (cells[0] === "whole") {
        if (cells.length !== 2 || !cells[1]) fail(n, "Write whole | the equation read as one plain sentence"); else sentence = { n, text: cells[1] };
        continue;
      }
      const raw = cells[0].replace(/^\$|\$$/g, "").trim(), colour = /^@\{\s*([a-z]+)\s*\|([^{}]*)\}$/.exec(cells[1] || ""), name = (colour ? colour[2] : cells[1] || "").trim();
      if (cells.length !== 3 || !raw || !name || !cells[2]) { fail(n, "A piece has three parts: a part of the equation | its short name | what it is, e.g. X_L - X_C | @{red|what is left} | the coil and the capacitor cancel"); continue; }
      if (name.length > NAME) fail(n, `"${name}" stands under a brace; keep it within ${NAME} characters and say the rest in the third part`);
      const tex = refs(raw), bad = whole(tex);
      if (bad) { fail(n, `This piece ${bad}`); continue; }
      const seek = (big) => rows.findIndex((r) => find(refs(r.tex), tex, big)), large = seek(true), row = large < 0 ? seek(false) : large;
      if (row < 0) { fail(n, "This piece is not in the equation above; copy it exactly as it is written there, colours included"); continue; }
      const [start, end] = find(refs(rows[row].tex), tex, large >= 0), piece = { n, row, start, end, name, color: colour ? colour[1] : "", meaning: cells[2] };
      const other = list.find((p) => p.row === row && ((p.start === start && p.end === end) || (p.start < start && start < p.end && p.end < end) || (start < p.start && p.start < end && end < p.end)));
      if (other) { fail(n, `This piece and "${other.name}" overlap; one must hold the other, or they must stand apart`); continue; }
      piece.id = list.length; list.push(piece);
    }
    if (list.length > MAX) fail(list[MAX].n, `At most ${MAX} pieces in one equation; name only those that mean something`);
    if (!list.length && !sentence) fail(lines.length ? lines[0].n : rows[0].n, "pieces is empty");
    return { list, sentence };
  }

  /* 식（@{…} 를 바꾼 뒤）에 밑괄호와 이름을 붙인다. 덩어리 안의 식은 제 색을 지킨다. 보이지 않는 \rule 은 이름이 분수 선에 붙지 않게 한다 */
  function wrap(tex, pieces) {
    const cuts = [];
    pieces.forEach((p) => {
      cuts.push({ at: p.start, open: true, size: p.end - p.start, text: "{\\htmlClass{bd-chunk bd-k-" + p.id + (p.color ? " bd-c-" + p.color : "") + "}{\\underbrace{\\htmlClass{bd-plain}{" });
      cuts.push({ at: p.end, open: false, size: p.end - p.start, text: "}}_{\\text{" + p.name + "}\\rule[-.32em]{0em}{.1em}}}}" });
    });
    /* 같은 자리면 닫는 것이 먼저, 큰 덩어리가 바깥 */
    cuts.sort((a, b) => a.at - b.at || a.open - b.open || (a.open ? b.size - a.size : a.size - b.size));
    let out = "", from = 0;
    for (const c of cuts) { out += tex.slice(from, c.at) + c.text; from = c.at; }
    return out + tex.slice(from);
  }

  /* ---------- 화면 ---------- */
  const el = (tag, cls) => { const x = document.createElement(tag); if (cls) x.className = cls; return x; };
  /* 식 아래 상자의 위쪽: 덩어리마다 이름과 풀이, 그리고 전체를 읽는 문장 */
  function list(pieces, sentence, write) {
    const out = [];
    if (pieces.length) {
      const box = el("dl", "bd-pieces");
      for (const p of pieces) {
        const row = el("div", "bd-piece bd-k-" + p.id), name = el("dt", p.color ? "bd-ref bd-c-" + p.color : ""), told = el("dd");
        row.tabIndex = 0; name.textContent = p.name; write(told, p.meaning);
        row.append(name, told); box.append(row);
      }
      out.push(box);
    }
    if (sentence) { const p = el("p", "bd-whole"); write(p, sentence.text); out.push(p); }
    return out;
  }
  /* 덩어리나 그 풀이를 가리키면 둘이 함께 밝아지고, spotlight(색) 이 그림에서 그 색만 남긴다 */
  function focus(host, spotlight) {
    let now = null;
    const pick = (target) => {
      const hit = target && target.closest && target.closest(".bd-chunk, .bd-piece"), eq = hit && hit.closest(".bd-eq");
      if (hit === now) return;
      now = hit;
      host.querySelectorAll(".bd-chunk.is-lit, .bd-piece.is-lit").forEach((x) => x.classList.remove("is-lit"));
      if (eq) eq.querySelectorAll("." + /bd-k-\d+/.exec(hit.getAttribute("class"))[0]).forEach((x) => x.classList.add("is-lit"));
      const row = eq && eq.querySelector(".bd-piece.is-lit dt"), color = row && /bd-c-([a-z]+)/.exec(row.className);
      spotlight(color ? color[1] : "");
    };
    host.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") pick(e.target); });
    host.addEventListener("pointerleave", () => pick(null));
    host.addEventListener("click", (e) => pick(e.target));
    host.addEventListener("focusin", (e) => pick(e.target));
  }

  return { find, read, wrap, list, focus, MAX };
});
