const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

/* 책 원본 창: #stBook 이 없으면 화면 부분은 건너뛰고 판단 함수만 남는다 */
function load() {
  const context = { PR: {}, document: { getElementById: () => null } };
  context.window = context;
  vm.createContext(context);
  const file = path.join(__dirname, "..", "..", "easyread", "web", "js", "study", "book.js");
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: "book.js" });
  return context.PR.studyBookUtil;
}
const U = load();
const near = (...a) => Array.from(U.neighbors(...a));

test("앞뒤 k 쪽을 가까운 순으로, 범위 안에서", () => {
  assert.deepEqual(near(5, 13, 2), [6, 4, 7, 3]);
  assert.deepEqual(near(1, 13, 2), [2, 3]);
  assert.deepEqual(near(13, 13, 2), [12, 11]);
  assert.deepEqual(near(1, 1, 2), []);
  assert.deepEqual(near(5, 13, 4, 3), [8, 2, 9, 1]);
  assert.deepEqual(near(2, 13, 4, 3), [5, 6]);
});

test("가장 최신 차례만 끼운다", () => {
  assert.equal(U.isLatest(3, 3), true);
  assert.equal(U.isLatest(2, 3), false);
});

test("보이는 폭에 맞는 그림 주소", () => {
  assert.equal(U.srcOf("/p/a/1.png", 320), "/p/a/1.png?w=1000");
  assert.equal(U.srcOf("/p/a/1.png", 1000), "/p/a/1.png?w=1000");
  assert.equal(U.srcOf("/p/a/1.png", 1001), "/p/a/1.png?w=1600");
  assert.equal(U.srcOf("/p/a/1.png", 1601), "/p/a/1.png");
});
