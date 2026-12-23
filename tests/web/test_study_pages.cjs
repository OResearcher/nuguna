const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

/* 문제집 모드가 아니면 화면 부분은 건너뛰고 판단 함수만 남는다 */
const context = { window: { PR: {} } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/study/pages.js"), "utf8"), context);
const U = context.window.PR.studyPagesUtil;
const t = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s);
const plain = (x) => JSON.parse(JSON.stringify(x));

const problem = { id: "p1", page: 12, boxes: [[0.1, 0.1, 0.9, 0.3]], answer: { box: [0.1, 0.8, 0.4, 0.85] } };
const spots = [{ key: "a", box: [0.2, 0.15, 0.5, 0.18], scene: "s2" }, { key: "stem", scene: "s1" }];
const terms = [{ key: "a", name: "속력" }];

test("문제 상자와 설명이 짚는 곳을 키별로, 지금 장면의 것은 on", () => {
  const out = plain(U.marks(problem, { keys: ["a"], spots, terms }, [problem], t));
  assert.deepEqual(out.map((m) => [m.key, m.cls, m.scene, m.label]), [
    ["stem", "k-stem stem", "s1", "题目"],
    ["a", "k-a on", "s2", "속력"],
  ]);
});

test("책의 답은 지금 장면이 짚을 때만", () => {
  const keys = (k) => U.marks(problem, { keys: k, spots: [] }, [problem], t).map((m) => m.key);
  assert.deepEqual(plain(keys([])), ["stem"]);
  assert.deepEqual(plain(keys(["answer"])), ["stem", "answer"]);
});

test("꺼내기는 그 쪽의 답 자리만 덮고 다른 짚기는 없다", () => {
  const all = [problem, { id: "p2", page: 12, answer: { box: [0.5, 0.5, 0.6, 0.6] } }, { id: "p3", page: 13, answer: { box: [0, 0, 1, 1] } }, { id: "p4", page: 12 }];
  const out = U.marks(problem, { cover: true, keys: ["stem"], spots }, all, t);
  assert.equal(out.length, 2);
  assert.ok(out.every((m) => m.cover));
  assert.ok(out[0].box[0] < 0.1 && out[0].box[2] > 0.4);
});

test("따라갈 상자는 짚은 곳, 없으면 문제", () => {
  assert.deepEqual(plain(U.frame(problem, { problem: "p1", keys: ["a"], spots })), [spots[0].box]);
  assert.deepEqual(plain(U.frame(problem, { problem: "p1", keys: ["answer"], spots })), [problem.answer.box]);
  assert.deepEqual(plain(U.frame(problem, { problem: "p9", keys: ["a"], spots })), problem.boxes);
  assert.deepEqual(plain(U.frame(problem, null)), problem.boxes);
});

test("쪽 꼬리표 글", () => {
  assert.equal(U.tagText(12, null, { count: 3 }, t), "第 12 页 · 3 道题");
  assert.equal(U.tagText(12, { state: "running" }, { count: 3 }, t), "第 12 页 · 正在找题");
  assert.equal(U.tagText(4, null, undefined, t), "第 4 页");
});

test("문제 찾기의 상자: 쪽마다, 다음 쪽으로 이어진 문제도, 번호는 첫 상자에만", () => {
  const list = [{ id: "p1", no: "1", page: 3, boxes: [[0, 0, 1, 0.1], [0, 0.1, 1, 0.2]], more: [{ page: 4, boxes: [[0, 0, 1, 0.3]] }] }, { id: "p2", no: "", page: 4, boxes: [[0, 0.5, 1, 0.6]] }];
  const got = plain([...U.found(list, new Map([["p2", ["answer"]]]), "p1")]);
  assert.deepEqual(got.map(([n, rows]) => [n, rows.map((r) => [r.id, r.no, r.cls])]), [
    [3, [["p1", "1", "found spot"], ["p1", "", "found spot"]]],
    [4, [["p1", "", "found spot"], ["p2", "?", "found warn"]]],
  ]);
});
