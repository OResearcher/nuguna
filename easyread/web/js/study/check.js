/* 문제 인식의 "확인 필요": AI 를 부르지 않고, 앞뒤가 맞지 않는 곳만 셈으로 찾는다. 다 찾아 주지는 않는다.
   책마다 생김새가 다르므로 그 책의 대다수와 견준다（보기가 거의 다 4개인 책에서 3개인 문제, 답이 거의 다 있는 책에서 답이 없는 문제）.
   사람이 맞다고 한 문제（fix.ok）는 다시 묻지 않는다. 노드 시험에서도 쓰도록 화면을 건드리지 않는다. */
(function (root) {
  "use strict";
  const MANY = 5;  // 이보다 적으면 "대다수"를 말하지 않는다
  const num = (p) => (/^\s*\d+\s*[.)번]?\s*$/.test(p.no || "") ? parseInt(p.no, 10) : NaN);

  /* 책의 버릇: 보기 수의 대다수（80 % 이상일 때만）, 답이 대개 있나 */
  function habits(problems) {
    const counts = new Map(), n = problems.length;
    problems.forEach((p) => { const k = (p.choices || []).length; counts.set(k, (counts.get(k) || 0) + 1); });
    const [size, most] = [...counts].sort((a, b) => b[1] - a[1])[0] || [0, 0];
    return { choices: n >= MANY && size > 1 && most / n >= .8 ? size : 0, answers: n >= MANY && problems.filter((p) => p.answer && p.answer.from).length / n >= .7 };
  }

  /* problems: 책 순서의 보이는 문제들 → {needs: Map(id → [까닭…]), gaps: Map(쪽 → 빠진 번호들)}
     까닭: "choices"（보기 수가 다르다） "answer"（답이 없다） "range"（답 번호가 보기보다 크다） "short"（글이 너무 짧다） "same"（같은 쪽에 같은 번호） */
  function check(problems) {
    const list = problems || [], usual = habits(list), needs = new Map(), gaps = new Map(), pages = new Map();
    const add = (p, why) => { if (!p.ok) needs.set(p.id, [...(needs.get(p.id) || []), why]); };
    list.forEach((p) => {
      const k = (p.choices || []).length, a = p.answer || {};
      if (k === 1 || (usual.choices && k !== usual.choices)) add(p, "choices");
      if (usual.answers && !a.from) add(p, "answer");
      if (k > 1 && a.no > k) add(p, "range");
      if (String(p.text || "").replace(/\s/g, "").length < 6) add(p, "short");
      if (!pages.has(p.page)) pages.set(p.page, []);
      pages.get(p.page).push(p);
    });
    pages.forEach((rows, page) => {
      const seen = new Map();
      rows.forEach((p) => { const n = num(p); if (!isNaN(n)) seen.set(n, [...(seen.get(n) || []), p]); });
      seen.forEach((same) => { if (same.length > 1) same.forEach((p) => add(p, "same")); });
      /* 쪽 안에서 한두 개만 건너뛰었으면 빠진 문제로 본다. 크게 뛰면 다른 단원의 번호일 때가 많다 */
      const lost = [];
      for (let i = 1; i < rows.length; i++) {
        const a = num(rows[i - 1]), b = num(rows[i]);
        if (b - a === 2 || b - a === 3) for (let n = a + 1; n < b; n++) if (!seen.has(n)) lost.push(n);
      }
      if (lost.length) gaps.set(page, lost);
    });
    return { needs, gaps };
  }
  const api = { check, habits };
  if (root.PR) root.PR.studyCheck = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
