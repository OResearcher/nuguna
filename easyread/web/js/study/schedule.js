/* 문제 순서와 꺼낼 차례（이윤규 기출 회독법）.
   - 배우기: 책 순서（기본） 또는 같은 개념끼리 묶은 순서.
   - 꺼내기: 언제나 섞는다. X가 많은 것부터, 그래도 전부 꺼낸다.
     계산형·사고형은 일주일에 두세 번 다른 문제와 섞어서, 암기형은 잊을 때쯤.
   노드 테스트에서도 쓰도록 window 없이도 돈다. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  /* seq: 쪽 안에서 책을 읽는 순서（서버가 준다）. 나중에 더한 문제는 id 의 번호가 순서와 다르다 */
  const byBook = (a, b) => (a.page - b.page) || ((a.seq || 0) - (b.seq || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /* order: "concept" = 처음 나온 자리를 기준으로 같은 topic끼리 붙인다, "book" = 쪽과 순서대로 */
  function order(problems, how) {
    const list = (problems || []).slice().sort(byBook);
    if (how === "book") return list;
    const first = new Map();
    list.forEach((p, i) => { const k = p.topic || "#" + p.id; if (!first.has(k)) first.set(k, i); });
    return list.map((p, i) => [first.get(p.topic || "#" + p.id), i, p]).sort((x, y) => (x[0] - y[0]) || (x[1] - y[1])).map((x) => x[2]);
  }

  /* 다음 차례까지 쉬는 날수. memory는 O가 이어질수록 길게（잊을 때쯤） */
  function gap(kind, list) {
    const last = list[list.length - 1].mark;
    if (last === "x") return 1;
    if (kind !== "memory") return last === "tri" ? 2 : 3;
    if (last === "tri") return 3;
    let run = 0;
    for (let i = list.length - 1; i >= 0 && list[i].mark === "o"; i--) run++;
    return [7, 14, 30][Math.min(run, 3) - 1];
  }
  const weight = (list) => list.reduce((n, m) => n + (m.mark === "x" ? 2 : m.mark === "tri" ? 1 : 0), 0);

  /* 같은 topic이 붙어 나오지 않게 섞는다. 앞에 올 것（무거운 것）의 순서는 되도록 지킨다 */
  function mix(list) {
    // Keep input priority. A run blocked by the previous topic can be
    // consumed FIFO as soon as a different topic is available.
    const out = [], blocked = [];
    let next = 0, head = 0;
    while (next < list.length || head < blocked.length) {
      const prev = out.at(-1)?.topic;
      if (head < blocked.length && blocked[head].topic !== prev) {
        out.push(blocked[head++]);
        continue;
      }
      while (prev && next < list.length && list[next].topic === prev) blocked.push(list[next++]);
      out.push(next < list.length ? list[next++] : blocked[head++]);
    }
    return out;
  }

  /* problems: 해설이 있는 문제（lesson: true）만 넣는다. marks: state.marks. now: Date 또는 ms
     → {due: 오늘 꺼낼 것（섞인 순서）, later: [{problem, next: Date}]（가까운 날 순）} */
  const chronological = history => [...history].sort((a,b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  function recall(problems, marks, now) {
    const t = +(now || Date.now());
    const due = [], later = [];
    (problems || []).filter((p) => p.lesson).forEach((p) => {
      const list = chronological(marks?.[p.id] || []);
      if (!list.length) return due.push({ p, w: 1, last: 0 });
      const lastAt = Date.parse(list[list.length - 1].at) || 0;
      const date = new Date(lastAt);
      const next = date.setDate(date.getDate() + gap(p.kind, list));
      const day = (x) => Math.floor((x - new Date(x).getTimezoneOffset() * 60000) / DAY);
      if (day(next) <= day(t)) due.push({ p, w: weight(list) + (list[list.length - 1].mark === "x" ? 3 : 0), last: lastAt });
      else later.push({ problem: p, next: new Date(next) });
    });
    due.sort((a, b) => (b.w - a.w) || (a.last - b.last));
    later.sort((a, b) => a.next - b.next);
    return { due: mix(due.map((x) => x.p)), later };
  }

  // Use the same calendar and mark history for previews, the queue and the summary.
  function preview(kind, history, mark) {
    return gap(kind, [...chronological(history || []), { mark }]);
  }
  function progress(problems, marks = {}, now = Date.now(), ids) {
    const queue = recall(problems, marks, now);
    const due = new Set(queue.due.map(p => p.id));
    const scope = ids && new Set(ids);
    const counts = { o: 0, tri: 0, x: 0 };
    const pending = [], weak = new Map();
    for (const p of problems) {
      if (!p.lesson || (scope && !scope.has(p.id))) continue;
      const history = marks[p.id] || [];
      const last = history.reduce((a, b) => !a || a.at < b.at ? b : a, null);
      if (due.has(p.id)) pending.push(p.id);
      else if (last) counts[last.mark]++;
      if (last && last.mark !== "o" && p.topic) {
        const topic = weak.get(p.topic) || { topic: p.topic, count: 0, id: p.id };
        topic.count++;
        weak.set(p.topic, topic);
      }
    }
    return { counts, pending, queue, topics: [...weak.values()].sort((a,b) => b.count - a.count) };
  }

  const api = { order, recall, gap, preview, progress };
  if (root.PR) root.PR.studySchedule = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
