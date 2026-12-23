const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const src = ["reader/pick.js", "study/manage.js"].map((f) => fs.readFileSync(path.join(root, "easyread/web/js", f), "utf8")).join("\n");

let R;  // 안 바꾼 그대로의 함수들
/* document 가 없는 곳에서 읽으면 순수 함수만 PR.studyManage 에 놓인다 */
function boot() {
  const PR = { lang: "ko", t: (zh, v) => String(zh).replace(/\{(\w+)\}/g, (_, k) => (v && k in v ? v[k] : "{" + k + "}")), on() {}, esc: String };
  const ctx = vm.createContext({ PR, Date });
  ctx.window = ctx;
  vm.runInContext(src, ctx);
  /* vm 안의 배열은 다른 prototype 이라 deepEqual 이 거부한다: 결과를 JSON 으로 옮겨 받는다 */
  const P = PR.pick, raw = R = { ...PR.studyManage, ...P, filterLessons: P.filter, pick: P.toggle };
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
  { problem: "p003-01", page: 3, no: "1", text: "저항 50 Ω과 코일", title: "시정수는 머뭇거리는 시간" },
  { problem: "p003-02", page: 3, no: "2", text: "전압의 범위로 옳은 것은?", title: "" },
  { problem: "p013-01", page: 13, no: "1", text: "RL 직렬 회로", title: "시정수는 머뭇거리는 시간" },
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

test("한 번에 보내는 수만큼 나눈다", () => {
  const many = Array.from({ length: M.MAX * 2 + 2 }, (_, i) => "p" + i);
  assert.deepEqual(M.chunk(many).map((c) => c.length), [M.MAX, M.MAX, 2]);
  assert.deepEqual(M.chunk([]), []);
  assert.deepEqual(M.chunk(["a"]), [["a"]]);
  assert.equal(M.MAX, +/"lesson": (\d+)\}/.exec(fs.readFileSync(path.join(root, "easyread/study/jobs.py"), "utf8"))[1], "서버의 MAX_KEYS 와 같다");
});

test("고르기: 하나씩, Shift 로 사이 모두, 푸는 것도 사이 모두", () => {
  const all = ["a", "b", "c", "d", "e"], got = (set) => [...set].sort().join("");
  let picked = R.pick(new Set(), all, "b", true, "");
  assert.equal(got(picked), "b");
  picked = R.pick(picked, all, "d", true, "b");
  assert.equal(got(picked), "bcd");
  picked = R.pick(picked, all, "a", true, "c");  // 위로도
  assert.equal(got(picked), "abcd");
  picked = R.pick(picked, all, "c", false, "b");
  assert.equal(got(picked), "ad");
  assert.equal(got(R.pick(picked, all, "e", true, "없는 줄")), "ade", "기준 줄이 걸러져 사라졌으면 하나만");
  assert.equal(R.coverage(new Set(), all), "none");
  assert.equal(R.coverage(new Set(["a", "x"]), all), "some");
  assert.equal(R.coverage(new Set(all), all), "all");
  assert.equal(R.coverage(new Set(["a"]), []), "none");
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
