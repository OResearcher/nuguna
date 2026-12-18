const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader/surfaces.js"), "utf8");

function load(mode) {
  const PR = { mode, t: (s) => s };
  const location = { href: "/" + mode };
  vm.runInNewContext(source, { window: { PR }, location });
  return { PR, location };
}
const study = (went) => ({
  id: "study", mode: "study",
  owns: (a) => a.startsWith("study/"),
  go: (a, o) => { went.push([a, o.note]); },
  link: (a, n) => "/study/x#a=" + encodeURIComponent(a) + (n ? "&n=" + n : ""),
  where: () => ({ order: 3, section: "12쪽 1번", page: 12 }),
});

test("paper 는 늘 맨 뒤의 기본값이고, 앵커는 owns 로 표면을 찾는다", () => {
  const { PR } = load("study");
  PR.surfaces.add({ id: "paper", where: () => ({ order: 7, section: "", page: 1 }) });
  PR.surfaces.add(study([]));
  assert.deepEqual(PR.surfaces.list().map((s) => s.id), ["study", "paper"]);
  assert.equal(PR.surfaces.of("study/p1/s1").id, "study");
  assert.equal(PR.surfaces.of("b12").id, "paper");
  assert.equal(PR.surfaces.of("").id, "paper");
  // 같은 id 를 다시 넣으면 바꾼다
  PR.surfaces.add({ id: "paper" });
  assert.deepEqual(PR.surfaces.list().map((s) => s.id), ["study", "paper"]);
});

test("읽기는 앞의 표면부터 묻고 surface 를 붙인다", () => {
  const { PR } = load("paper");
  PR.surfaces.add({ id: "paper", read: () => ({ anchor: "b1", quote: "x" }) });
  PR.surfaces.add({ id: "study", owns: () => false, read: () => null });
  assert.equal(PR.surfaces.read({}).surface, "paper");
  PR.surfaces.add({ id: "study", owns: () => false, read: () => ({ anchor: "study/p/s", quote: "y" }) });
  assert.deepEqual([PR.surfaces.read({}).surface, PR.surfaces.read({}).anchor], ["study", "study/p/s"]);
});

test("같은 모드면 표면이 가고, 다른 모드면 그 모드의 주소를 연다", () => {
  const went = [];
  const a = load("study");
  a.PR.surfaces.add({ id: "paper", link: (x) => "/read/x#b-" + x });
  a.PR.surfaces.add(study(went));
  assert.equal(a.PR.surfaces.go("study/p1/s1", { note: "n1" }), true);
  assert.deepEqual(went, [["study/p1/s1", "n1"]]);
  assert.equal(a.PR.surfaces.go("b3"), true);
  assert.equal(a.location.href, "/read/x#b-b3");

  const b = load("paper");
  b.PR.surfaces.add({ id: "paper" });
  b.PR.surfaces.add(study([]));
  assert.equal(b.PR.surfaces.canGo("study/p1/s1"), true);
  b.PR.surfaces.go("study/p1/s1", { note: "n9" });
  assert.equal(b.location.href, "/study/x#a=study%2Fp1%2Fs1&n=n9");
});

test("노트 순서는 지금 모드의 표면이 먼저", () => {
  const { PR } = load("paper");
  PR.surfaces.add({ id: "paper", where: () => ({ order: 50, section: "", page: 1 }) });
  PR.surfaces.add(study([]));
  assert.deepEqual(PR.surfaces.sortKey("b1"), [0, 50]);
  assert.deepEqual(PR.surfaces.sortKey("study/p1/s1"), [1, 3]);
  assert.equal(PR.docNoteName(), "论文笔记");
});
