const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const file = "../../easyread/web/js/common/tool-contract.js";
const { describe, connect, normalizeLink, apply } = require(file);

const field = (text) => {  // "speed:number:m/s"
  const [key, type, unit] = text.split(":");
  return { key, type, ...(unit ? { unit } : {}) };
};
const form = (...fields) => ({ kind: "object", fields: fields.map(field) });
const one = (type, unit) => ({ kind: "scalar", fields: [{ key: "", type, ...(unit ? { unit } : {}) }] });
const status = (output, input) => {
  const result = connect(output, input);
  assert.equal(Object.hasOwn(result, "link"), result.status === "ready");
  return result.status;
};
const pairs = (output, input) => {
  const { status: got, link } = connect(output, input);
  assert.equal(got, "ready");
  assert.deepEqual(normalizeLink(link), link);
  return link.fields.map(f => f.source + ">" + f.target).join(" ");
};

test("describe keeps only key, type and unit", () => {
  assert.deepEqual(describe({ kind: "object", fields: [{ key: "v", type: "number", label: "속력", unit: "m/s", min: 0, max: 9, step: 1 },
    { key: "s", type: "string", options: ["a"] }] }), [{ key: "v", type: "number", unit: "m/s" }, { key: "s", type: "string" }]);
  for (const none of [null, undefined, {}, "x", { kind: "object", fields: [] }]) assert.deepEqual(describe(none), []);
});

test("a missing or damaged form leaves the connection unknown", () => {
  const good = one("number");
  for (const none of [null, undefined, {}, { kind: "list", fields: [] }]) {
    assert.deepEqual(connect(none, good), { status: "unknown" });
    assert.deepEqual(connect(good, none), { status: "unknown" });
  }
});

test("equal keys connect first, whatever the order, and extra outputs are left out", () => {
  assert.deepEqual(connect(form("a:number:m", "note:string", "b:number"), form("b:number:s", "a:number")), { status: "ready",
    link: { from: "object", to: "object", fields: [{ source: "b", target: "b", type: "number", unit: "s" },
      { source: "a", target: "a", type: "number", unit: "m" }] } });
  // Another field of the right type never replaces a wrong field of the same name.
  assert.equal(status(form("a:string", "b:number"), form("a:number")), "incompatible");
  assert.equal(status(form("a:number:cm", "b:number:m"), form("a:number:m")), "incompatible");
  // A named source is not available for renaming.
  assert.equal(pairs(form("a:number", "b:number"), form("a:number", "x:number")), "a>a b>x");
  assert.equal(status(form("a:number"), form("a:number", "x:number")), "incompatible");
});

test("other names connect only when a single choice remains", () => {
  assert.equal(pairs(form("speed:number:m/s", "time:number:s", "ok:boolean"), form("t:number:s", "v:number:m/s")), "time>t speed>v");
  assert.equal(status(form("a:number", "b:number"), form("x:number")), "ambiguous");
  assert.equal(status(form("a:number:m", "b:number"), form("x:number:m")), "ambiguous", "an unknown unit is still a candidate");
  assert.equal(status(form("a:number:m", "b:number"), form("x:number:m", "y:number:s")), "ambiguous");
  assert.equal(status(form("a:number:cm"), form("x:number:m")), "incompatible");
  assert.equal(status(form("a:number:m"), form("x:number:M")), "incompatible");
  assert.equal(status(form("a:string"), form("x:number")), "incompatible");
  // Not enough sources is a wrong connection, not a choice to make.
  assert.equal(status(form("a:number"), form("x:number", "y:number")), "incompatible");
  assert.equal(status(form("a:number", "b:number"), form("x:number", "y:number", "z:number")), "incompatible");
  assert.equal(status(form("a:number:m", "b:number:s", "c:number:s"), form("x:number:m", "y:number:m", "z:number")), "incompatible");
});

test("scalars wrap, unwrap and pass through", () => {
  assert.deepEqual(connect(one("number"), form("x:number:cm")).link,
    { from: "scalar", to: "object", fields: [{ source: "", target: "x", type: "number", unit: "cm" }] });
  assert.deepEqual(connect(form("ok:boolean", "x:number:cm"), one("number")).link,
    { from: "object", to: "scalar", fields: [{ source: "x", target: "", type: "number", unit: "cm" }] });
  assert.deepEqual(connect(one("string"), one("string")).link, { from: "scalar", to: "scalar", fields: [{ source: "", target: "", type: "string" }] });
  assert.equal(status(one("number", "m"), one("number", "cm")), "incompatible");
  assert.equal(status(one("number"), one("string")), "incompatible");
  assert.equal(status(form("a:number", "b:number"), one("number")), "ambiguous");
  assert.equal(status(one("number"), form("a:number", "b:number")), "incompatible");
});

test("the largest forms are decided at once and inputs are not changed", () => {
  const names = (prefix, type) => Array.from({ length: 24 }, (_, i) => prefix + i + ":" + type);
  const wide = form(...names("a", "number")), other = form(...names("b", "number"));
  const before = JSON.stringify([wide, other]);
  assert.equal(status(wide, other), "ambiguous");
  assert.equal(status(form(...names("a", "number").slice(1)), other), "incompatible");
  assert.equal(connect(wide, wide).link.fields.length, 24);
  assert.equal(JSON.stringify([wide, other]), before);
});

test("a link is copied and checked exactly", () => {
  const good = { from: "object", to: "object", fields: [{ source: "a", target: "x", type: "number", unit: "m" }, { source: "b", target: "y", type: "string" }] };
  const copy = normalizeLink(good);
  assert.deepEqual(copy, good);
  assert.notEqual(copy.fields[0], good.fields[0]);
  assert.deepEqual(Object.keys(normalizeLink({ fields: good.fields, to: "object", from: "object" })), ["from", "to", "fields"]);
  const [a, b] = good.fields, holes = [a];
  holes.length = 2;
  const bad = [null, [], "x", {}, { ...good, extra: 1 }, { ...good, from: "list" }, { ...good, to: undefined }, { ...good, fields: null },
    ...[[], holes, [null], [{ ...a, extra: 1 }], [{ source: "a", target: "x" }], [{ ...a, type: "list" }], [{ ...a, unit: "" }], [{ ...a, unit: undefined }],
      [{ ...b, unit: "m" }], [{ ...a, unit: "m".repeat(21) }], [a, { ...b, source: "a" }], [a, { ...b, target: "x" }], [{ ...a, source: "" }],
      [{ ...a, target: "__proto__" }], [{ ...a, source: "constructor" }], [{ ...a, target: "a\nb" }], [{ ...a, source: 1 }],
      Array.from({ length: 25 }, (_, i) => ({ source: "s" + i, target: "t" + i, type: "number" }))].map(fields => ({ ...good, fields })),
    { from: "scalar", to: "object", fields: [a] }, { from: "scalar", to: "object", fields: [{ ...a, source: "" }, { ...b, source: "" }] },
    { from: "object", to: "scalar", fields: [{ ...a, target: "" }, { ...b, target: "" }] }];
  for (const link of bad) {
    assert.throws(() => normalizeLink(link), { message: "Invalid tool link" }, JSON.stringify(link));
    assert.throws(() => apply(link, { a: 1, b: "s" }), { message: "Invalid tool link" });
  }
});

test("apply projects real values without converting them", () => {
  const link = connect(form("v:number:m/s", "name:string", "extra:number"), form("name:string", "speed:number:m/s", "extra:number")).link;
  const value = JSON.parse('{"v":2.5,"name":"a\\r\\nb","extra":0,"more":[1],"__proto__":{"speed":9}}');
  const before = JSON.stringify(value);
  assert.deepEqual(apply(link, value), { name: "a\r\nb", speed: 2.5, extra: 0 });
  assert.equal(JSON.stringify(value), before);
  assert.deepEqual(apply(connect(one("number"), form("x:number")).link, 3), { x: 3 });
  assert.equal(apply(connect(form("x:boolean"), one("boolean")).link, { x: false, y: 1 }), false);
  assert.equal(apply(connect(one("string"), one("string")).link, ""), "");
});

test("apply refuses values that do not match and never repeats them", () => {
  const object = connect(form("a:number", "b:string"), form("a:number", "b:string")).link;
  const scalar = connect(one("number"), one("number")).link;
  const secret = "SECRET-1";
  for (const value of [null, undefined, secret, 5, [], [1, secret], {}, { a: 1 }, { a: secret, b: secret }, { a: "1", b: secret }, { a: null, b: secret },
    { a: NaN, b: secret }, { a: 2 ** 60, b: secret }, { a: 1, b: [secret] }, Object.create({ a: 1, b: secret })])
    assert.throws(() => apply(object, value), { message: "Tool output does not fit the link" });
  for (const value of [null, undefined, secret, "5", true, Infinity, [5], { "": 5 }])
    assert.throws(() => apply(scalar, value), { message: "Tool output does not fit the link" });
});

test("the same module works in the page after tool-schema", () => {
  const context = vm.createContext({ TextEncoder });
  context.window = { PR: {} };
  for (const name of ["tool-schema.js", "tool-contract.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname, path.dirname(file), name), "utf8"), context);
  const { toolContract } = context.window.PR;
  assert.equal(toolContract.connect(one("number"), one("number")).status, "ready");
  assert.ok(Object.isFrozen(toolContract));
});
