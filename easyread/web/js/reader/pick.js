/* 목록에서 거르고 고르는 셈. 문제 찾기（study/finder-list.js）, 해설 관리（study/manage.js）, 대화 목록（chat-list.js）이 같이 쓴다. 화면을 건드리지 않는다. */
(function (PR) {
  "use strict";
  const MAX = 40;  // 한 번에 보내는 수（서버 MAX_KEYS 의 lesson·read）
  /* "3쪽"·"3页" 은 쪽, "2번" 은 번호, 숫자만이면 번호, 그 밖에는 문제 글·해설 제목·개념에서 찾는다 */
  function filter(list, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list.slice();
    const page = q.match(/^(\d+)\s*(?:쪽|페이지|页|頁|p|page)$/), no = q.match(/^(\d+)\s*(?:번|题|題|no)?$/);
    return list.filter((r) => {
      if (page) return String(r.page) === String(Number(page[1]));
      if (no) return String(Number(r.no)) === String(Number(no[1])) || String(r.no) === no[1];
      return [r.text, r.problem, r.title, r.topic].join(" ").toLowerCase().includes(q);
    });
  }
  function chunk(list, n) {
    const out = [];
    for (let i = 0; i < list.length; i += n || MAX) out.push(list.slice(i, i + (n || MAX)));
    return out;
  }
  /* 쪽 머리말로 묶는다（쪽 순서를 지킨다） */
  function byPage(list) {
    const out = [];
    list.forEach((r) => {
      let g = out[out.length - 1];
      if (!g || g.page !== r.page) out.push(g = { page: r.page, rows: [] });
      g.rows.push(r);
    });
    return out;
  }
  /* 고르기: shift 면 마지막에 누른 줄부터 이 줄까지를 이 줄의 새 상태로 */
  function toggle(picked, ids, id, on, from) {
    const next = new Set(picked), a = ids.indexOf(from), b = ids.indexOf(id);
    (from && a >= 0 && b >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id]).forEach((x) => (on ? next.add(x) : next.delete(x)));
    return next;
  }
  /* 보이는 줄 가운데 몇이나 골랐나: "none" · "some" · "all" */
  const coverage = (picked, ids) => { const n = ids.filter((id) => picked.has(id)).length; return !n ? "none" : n === ids.length ? "all" : "some"; };
  PR.pick = { MAX, filter, chunk, byPage, toggle, coverage };
})(window.PR);
