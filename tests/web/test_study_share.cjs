const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const buttons = [], requests = [], notices = [], saved = { shared: [] };
  const PR = {
    study: { lessons: { p: saved }, async api(route, body) {
      requests.push({ route, ...body });
      return { problem: body.problem, shared: body.on ? [body.result] : [] };
    } },
    t: key => key, esc: text => text, confirm: async () => true, toast: text => notices.push(text)
  };
  const document = {
    createElement: () => ({
      dataset: {}, isConnected: true,
      addEventListener(event, fn) { this[event] = fn; },
      setAttribute(name, value) { this[name] = value; }
    }),
    querySelectorAll: () => buttons.filter(b => b.isConnected)
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/study/share.js"), "utf8"),
    { window: { PR }, document });
  const item = { id: "a".repeat(64), title: "회전" };
  const mount = () => PR.studyShare.controls("p", saved)({ append: b => buttons.push(b) }, item);
  mount();
  return { PR, saved, buttons, requests, notices, mount, item };
}

test("복사 허용은 저장된 실험에만 표시하고 확인 후 한 번만 요청한다", async () => {
  const { PR, saved, buttons, requests, mount, item } = setup();
  assert.equal(PR.studyShare.controls("p", {}), null);
  assert.equal(buttons[0]["aria-checked"], "false");
  PR.confirm = async () => false;
  await buttons[0].click();
  assert.deepEqual(requests, []);
  PR.confirm = async () => true;
  mount();
  await Promise.all(buttons.map(b => b.click()));
  assert.deepEqual(requests, [{ route: "share", problem: "p", result: item.id, on: true }]);
  assert.deepEqual(saved.shared, [item.id]);
  assert.ok(buttons.every(b => b["aria-checked"] === "true"));
  PR.confirm = async () => false;
  await buttons[1].click();
  assert.equal(requests[1].on, false);
  assert.ok(buttons.every(b => b["aria-checked"] === "false"));
});

test("취소된 화면이나 저장 오류는 허용 상태를 바꾸지 않는다", async () => {
  const { PR, buttons: [button], requests, notices } = setup();
  const request = button.click();
  button.isConnected = false;
  await request;
  assert.deepEqual(requests, []);
  button.isConnected = true;
  PR.study.api = async () => { throw new Error("failed"); };
  await button.click();
  assert.equal(button["aria-checked"], "false");
  assert.equal(button["aria-disabled"], "false");
  assert.equal(notices.length, 1);
});
