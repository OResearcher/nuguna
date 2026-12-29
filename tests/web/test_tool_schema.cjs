const assert = require("node:assert/strict");
const { test } = require("node:test");
const { infer, normalize, matches, accepts, MAX_FIELDS } = require("../../easyread/web/js/common/tool-schema.js");

test("inference retains field names and types, never sample values or guessed bounds", () => {
  const form = infer([{ distance: 101, unit: "private", valid: false }, { valid: true, distance: 0, unit: "m" }]);
  assert.deepEqual(form, { kind: "object", fields: [
    { key: "distance", type: "number" }, { key: "unit", type: "string" }, { key: "valid", type: "boolean" },
  ] });
  assert.equal(matches(form, { valid: false, distance: -200, unit: "km" }), true);
  assert.equal(matches(form, { valid: false, distance: -200, unit: "km", extra: 1 }), false);
  for (const v of [0, false, ""]) {
    const scalar = infer([v]);
    assert.deepEqual(scalar, { kind: "scalar", fields: [{ key: "", type: typeof v }] });
    assert.ok(matches(scalar, v));
  }
});

test("incompatible, nested, oversized and reserved inputs fall back to JSON", () => {
  for (const values of [[], [null], [1, "1"], [1, false], [{}], [[1]], [{ a: [1] }], [{ a: null }],
    [{ a: 0 }, { a: true }], [{ a: 0 }, { b: 0 }], [{ a: 1 }, { a: 1, b: 2 }],
    [JSON.parse('{"__proto__":1}')], [{ constructor: "bad" }], [{ "a\nb": 1 }], [Infinity],
    [Object.fromEntries(Array.from({ length: MAX_FIELDS + 1 }, (_, i) => [i, 1]))]]) {
    assert.equal(infer(values), null);
  }
});

test("numeric limits and decimal steps share one interpretation with the form", () => {
  const field = { key: "", type: "number", min: -0.3, max: 0.5, step: 0.1, unit: "m" };
  const spec = normalize({ kind: "scalar", fields: [field] });
  for (const value of [-0.3, 0, 0.3, 0.5]) assert.ok(matches(spec, value));
  for (const value of [-0.4, 0.01, "0.1", null, NaN, 0.6]) assert.equal(accepts(field, value), false);
  for (const patch of [{ min: 1 }, { step: 0 }, { step: -1 }, { options: ["a"] }, { min: NaN }, { unit: "\n" }])
    assert.throws(() => normalize({ kind: "scalar", fields: [{ ...field, ...patch }] }));
});

test("schemas are bounded, copied and cannot carry extra properties", () => {
  const field = { key: "color", type: "string", options: ["red", "blue"] };
  const shape = { kind: "object", fields: [field] };
  const normalized = normalize(shape);
  assert.equal(matches(normalized, { color: "blue" }), true);
  field.options[0] = "green";
  assert.equal(matches(normalized, { color: "green" }), false);
  for (const fields of [[field, field], [{ ...field, options: ["a", "a"] }], [{ ...field, default: "a" }],
    [{ ...field, options: [] }], [{ ...field, key: "constructor" }], [{ ...field, label: "\u202e" }],
    Array.from({ length: 10 }, (_, i) => ({ ...field, key: "f" + i, options: Array.from({ length: 20 }, (_, k) => "가".repeat(60) + k) }))])
    assert.throws(() => normalize({ kind: "object", fields }));
  assert.throws(() => normalize({ ...shape, approval: "auto" }));
});

test("desktop and renderer ship the same schema engine", () => {
  const fs = require("node:fs"), path = require("node:path");
  const file = "easyread/web/js/common/tool-schema.js";
  assert.ok(require("../../package.json").build.files.includes(file));
  assert.ok(require("../../package.json").build.files.includes("easyread/web/js/common/tool-contract.js"));
  for (const name of ["reader", "library"]) {
    const html = fs.readFileSync(path.join(__dirname, "../../easyread/web", name + ".html"), "utf8");
    const order = ["tool-schema.js", "tool-contract.js", "tool-links.js", "tool-input.js", "tool-file.js", "tool-library.js"].map(x => html.indexOf("/web/js/common/" + x));
    assert.ok(order.every((n, i) => n >= 0 && (!i || order[i - 1] < n)));
  }
});
