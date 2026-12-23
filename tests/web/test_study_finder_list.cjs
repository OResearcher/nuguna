const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

/* 문제 찾기의 목록·다시 읽은 결과·범위 잡기·손으로 고치기: 화면 없이 셈만 돌려 본다 */
const js = path.join(__dirname, "../../easyread/web/js");
const PR = { t: String, esc: String, on() {}, emit() {} };
const context = { PR, document: { getElementById: () => null }, console };
context.window = context;
vm.createContext(context);
for (const f of ["reader/region-drag.js", "study/pick.js", "study/check.js", "study/finder-list.js", "study/reread.js", "study/problem-form.js"]) vm.runInContext(fs.readFileSync(path.join(js, f), "utf8"), context, { filename: f });
const plain = (v) => JSON.parse(JSON.stringify(v));
const ids = (list) => plain(list.map((p) => p.id));
const q = (id, o) => ({ id, page: +id.slice(1, 4), no: String(+id.slice(5)), text: "문제 글이 이만큼 있다", choices: ["가", "나", "다", "라"], answer: { no: 1, text: "가", from: "book" }, ...o });
const many = (n, page = 1) => Array.from({ length: n }, (_, i) => q("p" + String(page).padStart(3, "0") + "-" + String(i + 1).padStart(2, "0")));

test("검색: 쪽, 번호, 낱말", () => {
  const list = [q("p003-01", { text: "저항" }), q("p003-12", { text: "코일" }), q("p012-03", { text: "3상 전압", topic: "교류" })], find = (s) => ids(PR.studyPick.filter(list, s));
  assert.deepEqual(find(""), ["p003-01", "p003-12", "p012-03"]);
  for (const s of ["12쪽", "12 페이지", "12页", "12p"]) assert.deepEqual(find(s), ["p012-03"], s);
  assert.deepEqual(find("12번"), ["p003-12"]);
  assert.deepEqual(find("코일"), ["p003-12"]);
  assert.deepEqual(find("교류"), ["p012-03"]);
});

test("Shift 로 고르면 사이의 줄까지, 끄면 사이의 줄까지 풀린다", () => {
  const { toggle, coverage } = PR.studyPick, rows = ["a", "b", "c", "d"];
  const on = toggle(new Set(["a"]), rows, "c", true, "a");
  assert.deepEqual([...on].sort(), ["a", "b", "c"]);
  assert.equal(coverage(on, rows), "some");
  assert.deepEqual([...toggle(on, rows, "b", false, "c")], ["a"]);
  assert.deepEqual([...toggle(new Set(), rows, "d", true, "")], ["d"]);
});

test("한 번에 보내는 수만큼 나눈다", () => assert.deepEqual(plain(PR.studyPick.chunk([1, 2, 3, 4, 5], 2)), [[1, 2], [3, 4], [5]]));

test("확인 필요: 책의 대다수와 다른 문제만, 맞다고 한 문제는 빼고", () => {
  const list = many(12);
  list[1].choices = ["가", "나", "다"];
  list[2].answer = {};
  list[3].answer = { no: 5, from: "ai" };
  list[4].text = "글";
  list[5].choices = []; list[5].ok = true;
  const { needs } = PR.studyCheck.check(list);
  assert.deepEqual(plain([...needs]), [["p001-02", ["choices"]], ["p001-03", ["answer"]], ["p001-04", ["range"]], ["p001-05", ["short"]]]);
});

test("확인 필요: 답이 거의 없는 책에서는 답이 없다고 하지 않는다", () => {
  const list = many(8).map((p) => ({ ...p, answer: {} }));
  assert.equal(PR.studyCheck.check(list).needs.size, 0);
  assert.equal(PR.studyCheck.check([]).needs.size, 0);
});

test("빠진 번호: 쪽 안에서 한두 개 건너뛴 것만, 겹친 번호는 확인 필요", () => {
  const list = [...many(3), ...many(4, 2)];
  list[2].no = "4"; list[5].no = "40"; list[6].no = "40";
  const { needs, gaps } = PR.studyCheck.check(list);
  assert.deepEqual(plain([...gaps]), [[1, [3]]]);
  assert.deepEqual(plain([...needs.keys()]), ["p002-03", "p002-04"]);
});

test("목록에 보일 글: 한 줄로, 잘려도 수식 표시의 짝이 맞는다", () => {
  const { brief } = PR.studyListUtil;
  assert.equal(brief("가\n  나 $$x^2$$"), "가 나 $x^2$");
  assert.equal(brief("$\\dfrac{1}{2}$"), "$\\tfrac{1}{2}$");
  const cut = brief("가".repeat(130) + "$" + "x".repeat(30) + "$");
  assert.equal(cut, "가".repeat(130));
  assert.equal(brief(null), "");
});

test("거르기: 해설 없음, 확인 필요（문제가 바뀐 것도）, 숨김", () => {
  const a = q("p001-01", { lesson: true }), b = q("p001-02"), c = q("p001-03", { lesson: true, stale: true }), h = q("p001-04");
  const k = PR.studyListUtil.kinds([a, b, c], [h], new Map([["p001-02", ["answer"]]]));
  assert.deepEqual(ids(k.none), ["p001-02"]);
  assert.deepEqual(ids(k.check), ["p001-02", "p001-03"]);
  assert.deepEqual(ids(k.hidden), ["p001-04"]);
});

test("묶기: 책 순서면 쪽, 개념 순서면 개념", () => {
  const list = [q("p001-01", { topic: "교류" }), q("p001-02", { topic: "직류" }), q("p002-01", { topic: "교류" })], { groups } = PR.studyListUtil;
  assert.deepEqual(plain(groups(list, "book").map((g) => [g.key, g.rows.length])), [["1", 2], ["2", 1]]);
  assert.deepEqual(plain(groups(list, "concept").map((g) => [g.key, ids(g.rows)])), [["t:교류", ["p001-01", "p002-01"]], ["t:직류", ["p001-02"]]]);
});

test("접기: 짧으면 모두 펴고, 길면 지금 보는 쪽만, 사람이 정한 것이 먼저", () => {
  const { isOpen } = PR.studyListUtil, g = { key: "3", rows: [q("p003-01")] }, other = { key: "4", rows: [q("p004-01")] }, long = { total: 200, page: 3, narrow: false };
  assert.equal(isOpen(other, new Map(), { ...long, total: 20 }), true);
  assert.equal(isOpen(g, new Map(), long), true);
  assert.equal(isOpen(other, new Map(), long), false);
  assert.equal(isOpen(other, new Map(), { ...long, narrow: true }), true);
  assert.equal(isOpen(g, new Map([["3", false]]), long), false);
  assert.equal(isOpen(other, new Map([["4", true]]), long), true);
});

test("다시 읽은 결과: 바뀐 것과 새것만 처음부터 고르고, 안 보인 것은 고르지 않는다", () => {
  const rows = [{ row: "p1", state: "same" }, { row: "p2", state: "changed" }, { row: "n0", state: "new" }, { row: "p3", state: "gone" }];
  assert.deepEqual(plain(PR.studyRereadUtil.preset(rows)), ["p2", "n0"]);
  assert.deepEqual(plain(PR.studyRereadUtil.count(rows)), { same: 1, changed: 1, new: 1, gone: 1 });
});

test("손으로 고치기: 보기 앞의 번호를 떼고, 소수는 건드리지 않는다", () => {
  assert.deepEqual(plain(PR.studyFormUtil.lines("① 하나\n2) 둘\n(3) 셋\n4. 넷\n\n1.5 A\n$2.5$")), ["하나", "둘", "셋", "넷", "1.5 A", "$2.5$"]);
});

test("손으로 고치기: 달라진 칸만 보내고, 뜻이 바뀌었을 때만 changed", () => {
  const old = q("p001-01"), now = (o) => ({ no: "1", text: old.text, choices: old.choices.slice(), answer: { no: 1, text: "가" }, ...o }), diff = (o) => plain(PR.studyFormUtil.diff(old, now(o)));
  assert.deepEqual(diff({}), {});
  assert.deepEqual(diff({ no: "7" }), { no: "7" });
  assert.deepEqual(diff({ answer: { no: 2, text: "나" } }), { answer: { no: 2, text: "나" }, changed: true });
  assert.deepEqual(diff({ choices: ["가", "나", "다"] }), { choices: ["가", "나", "다"], changed: true });
  assert.deepEqual(plain(PR.studyFormUtil.diff({ ...old, choices: ["가\n둘째 줄", "나"] }, now({ choices: ["가 둘째 줄", "나"] }))), {}, "줄바꿈만 다른 보기는 고친 것이 아니다");
});

test("범위: 어느 쪽으로 끌어도 네모가 되고, 쪽을 벗어나거나 뒤집히지 않는다", () => {
  const { span, moved, big } = PR.regionUtil, near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, a + " != " + b));
  near(plain(span([0.8, 0.1], [0.2, 0.6])), [0.2, 0.1, 0.8, 0.6]);
  near(plain(moved([0.2, 0.2, 0.4, 0.4], "", 0.9, -0.9)), [0.8, 0, 1, 0.2]);
  near(plain(moved([0.2, 0.2, 0.4, 0.4], "se", -0.9, 0.1, 0.02)), [0.2, 0.2, 0.22, 0.5]);
  near(plain(moved([0.2, 0.2, 0.4, 0.4], "nw", -0.9, 0.9, 0.02)), [0, 0.38, 0.4, 0.4]);
  assert.equal(big([0, 0, 0.005, 0.5], 0.01), false);
  assert.equal(big([0, 0, 0.1, 0.5], 0.01), true);
});
