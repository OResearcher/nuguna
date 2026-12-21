const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "easyread/web/js/study/manage.js"), "utf8");

/* document 가 없는 곳에서 읽으면 순수 함수만 PR.studyManage 에 놓인다 */
function boot() {
  const PR = { lang: "ko", t: (zh, v) => String(zh).replace(/\{(\w+)\}/g, (_, k) => (v && k in v ? v[k] : "{" + k + "}")), on() {}, esc: String };
  const ctx = vm.createContext({ PR, Date });
  ctx.window = ctx;
  vm.runInContext(src, ctx);
  /* vm 안의 배열은 다른 prototype 이라 deepEqual 이 거부한다: 결과를 JSON 으로 옮겨 받는다 */
  const raw = PR.studyManage;
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "function" ? (...a) => { const r = v(...a); return r && typeof r === "object" ? JSON.parse(JSON.stringify(r)) : r; } : v]));
}
const M = boot();

test("크기는 KB/MB/GB 를 소수 한 자리로", () => {
  assert.equal(M.fmtSize(0), "0 B");
  assert.equal(M.fmtSize(1023), "1023 B");
  assert.equal(M.fmtSize(1024), "1.0 KB");
  assert.equal(M.fmtSize(1536), "1.5 KB");
  assert.equal(M.fmtSize(5 * 1024 * 1024 + 300000), "5.3 MB");
  assert.equal(M.fmtSize(3 * 1024 ** 3), "3.0 GB");
  assert.equal(M.fmtSize(-5), "0 B");
  assert.equal(M.fmtSize("x"), "0 B");
});

const rows = [
  { problem: "p003-01", page: 3, no: "1", text: "저항 50 Ω과 코일", concept_name: "시정수" },
  { problem: "p003-02", page: 3, no: "2", text: "전압의 범위로 옳은 것은?", concept_name: "" },
  { problem: "p013-01", page: 13, no: "1", text: "RL 직렬 회로", concept_name: "시정수" },
];
const ids = (list) => list.map((r) => r.problem);

test("거르기: 문제 글, 'N쪽', 번호", () => {
  assert.deepEqual(ids(M.filterLessons(rows, "")), ["p003-01", "p003-02", "p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "  ")), ["p003-01", "p003-02", "p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "3쪽")), ["p003-01", "p003-02"]);  // 13쪽은 끼지 않는다
  assert.deepEqual(ids(M.filterLessons(rows, "13 쪽")), ["p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "2")), ["p003-02"]);
  assert.deepEqual(ids(M.filterLessons(rows, "1번")), ["p003-01", "p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "회로")), ["p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "시정수")), ["p003-01", "p013-01"]);
  assert.deepEqual(ids(M.filterLessons(rows, "없는말")), []);
});

test("쪽 머리말로 묶는다", () => {
  const g = M.byPage(rows);
  assert.deepEqual(g.map((x) => [x.page, x.rows.length]), [[3, 2], [13, 1]]);
});

test("한 번에 5개씩 나눈다", () => {
  const ten = Array.from({ length: 12 }, (_, i) => "p" + i);
  assert.deepEqual(M.chunk(ten).map((c) => c.length), [5, 5, 2]);
  assert.deepEqual(M.chunk([]), []);
  assert.deepEqual(M.chunk(["a"]), [["a"]]);
  assert.equal(M.MAX, 5);
});

test("기록 출처: turn: 이면 AI 질문, 아니면 직접", () => {
  assert.equal(M.sourceLabel("turn:abc123:b0"), "AI 提问");
  assert.equal(M.sourceLabel("turn:abc123:m2"), "AI 提问");
  assert.equal(M.sourceLabel("m1:0"), "手动");
  assert.equal(M.sourceLabel(""), "手动");
  assert.equal(M.sourceLabel(undefined), "手动");
});

test("지난 시각과 긴 경로 줄이기", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  assert.equal(M.ago("2026-12-21T11:59:40Z", now), "刚刚");
  assert.equal(M.ago("2026-12-21T11:30:00Z", now), "30 分钟前");
  assert.equal(M.ago("2026-12-21T09:00:00Z", now), "3 小时前");
  assert.equal(M.ago("2026-12-18T12:00:00Z", now), "3 天前");
  assert.equal(M.ago("", now), "");
  const long = "C:/" + "a".repeat(100) + "/study";
  const cut = M.middle(long);
  assert.ok(cut.length < long.length && cut.includes("…") && cut.startsWith("C:/") && cut.endsWith("/study"));
  assert.equal(M.middle("short/path"), "short/path");
});
