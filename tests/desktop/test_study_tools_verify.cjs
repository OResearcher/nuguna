"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateCases, compareOutput } = require("../../electron/study-tools/verify.cjs");

test("compareOutput checks a picture on its own and compares the values beside it", () => {
  const picture = { title: "Loop", width: 300, height: 200, svg: '<line x1="0" y1="0" x2="9" y2="9"/>' };
  const out = (value) => JSON.stringify(value);
  assert.deepEqual(compareOutput(out({ I: 2, picture }), { I: 2 }), { ok: true });
  assert.deepEqual(compareOutput(out({ I: 2, picture }), { I: 2, picture }), { ok: true });
  assert.equal(compareOutput(out({ I: 3, picture }), { I: 2 }).ok, false);
  assert.equal(compareOutput(out({ I: 2 }), { I: 2, picture }).ok, false);
  const broken = compareOutput(out({ I: 2, picture: { ...picture, svg: '<line x1="0"/>\n<b>1</b>' } }), { I: 2 });
  assert.equal(broken.ok, false);
  assert.match(broken.reason, /line 2/);
});

function nestedObjects(depth, leaf = 1) {
  let value = leaf;
  for (let index = 0; index < depth; index += 1) value = { next: value };
  return value;
}

function nestedArrays(depth, leaf = 1) {
  let value = leaf;
  for (let index = 0; index < depth; index += 1) value = [value];
  return value;
}

test("validateCases accepts 1 to 5 exact JSON pairs and returns an independent copy", () => {
  const input = {
    list: [1, { text: "café" }, true, null],
    max: Number.MAX_SAFE_INTEGER,
    min: -Number.MAX_SAFE_INTEGER,
    fraction: 0.5,
    negativeZero: -0,
  };
  const expected = { ok: false, values: ["값", 0, null] };
  const cases = [{ input, expected }];

  const result = validateCases(cases);
  assert.deepStrictEqual(result, cases);
  assert.notEqual(result, cases);
  assert.notEqual(result[0], cases[0]);
  assert.notEqual(result[0].input, input);
  assert.notEqual(result[0].input.list, input.list);
  assert.notEqual(result[0].input.list[1], input.list[1]);
  assert.notEqual(result[0].expected, expected);
  assert.notEqual(result[0].expected.values, expected.values);
  assert.ok(Object.is(result[0].input.negativeZero, -0));

  input.list[1].text = "changed";
  expected.values.push("changed");
  assert.equal(result[0].input.list[1].text, "café");
  assert.deepStrictEqual(result[0].expected.values, ["값", 0, null]);

  const five = Array.from({ length: 5 }, (_, index) => ({ input: index, expected: null }));
  assert.deepStrictEqual(validateCases(five), five);
  assert.deepStrictEqual(validateCases([{ input: null, expected: null }]), [{ input: null, expected: null }]);
});

test("validateCases shares values safely but rejects cycles and preserves special keys", () => {
  const shared = { value: 1 };
  const sharedResult = validateCases([{ input: [shared, shared], expected: null }]);
  assert.notEqual(sharedResult[0].input[0], shared);
  assert.notEqual(sharedResult[0].input[1], shared);
  assert.notEqual(sharedResult[0].input[0], sharedResult[0].input[1]);
  assert.deepEqual(sharedResult[0].input, [{ value: 1 }, { value: 1 }]);

  const protoInput = JSON.parse('{"__proto__":{"polluted":true},"ok":1}');
  const protoResult = validateCases([{ input: protoInput, expected: null }]);
  assert.equal(Object.getPrototypeOf(protoResult[0].input), Object.prototype);
  assert.equal(Object.prototype.hasOwnProperty.call(protoResult[0].input, "__proto__"), true);
  assert.deepEqual(protoResult[0].input.__proto__, { polluted: true });
  assert.equal(({}).polluted, undefined);

  const cyclicObject = {};
  cyclicObject.self = cyclicObject;
  assert.throws(() => validateCases([{ input: cyclicObject, expected: null }]), /circular/i);
  const cyclicArray = [];
  cyclicArray.push(cyclicArray);
  assert.throws(() => validateCases([{ input: cyclicArray, expected: null }]), /circular/i);

  const dictionary = Object.create(null);
  dictionary.input = null;
  dictionary.expected = "ok";
  const dictionaryResult = validateCases([dictionary]);
  assert.equal(dictionaryResult[0].input, null);
  assert.equal(dictionaryResult[0].expected, "ok");
  assert.equal(Object.getPrototypeOf(dictionaryResult[0]), null);
});

test("validateCases rejects malformed arrays, case shapes, non-JSON values and nonplain objects", () => {
  for (const cases of [null, undefined, "x", {}, []]) {
    assert.throws(() => validateCases(cases), /cases|array|entries/i);
  }
  assert.throws(() => validateCases(Array.from({ length: 6 }, () => ({ input: null, expected: null }))),
    /1 to 5|entries/i);

  assert.throws(() => validateCases([{ input: null }]), /expected|missing/i);
  assert.throws(() => validateCases([{ expected: null }]), /input|missing/i);
  assert.throws(() => validateCases([{ input: null, expected: null, extra: 1 }]), /extra|unexpected|field/i);

  const badValues = [
    undefined, () => 1, Symbol("x"), 1n, NaN, Infinity, -Infinity,
    Number.MAX_SAFE_INTEGER + 1, -(Number.MAX_SAFE_INTEGER + 1),
    new Date(), /x/, new Map(), new Set(), Promise.resolve(1),
    new Number(1), new String("x"), new Boolean(false), new Uint8Array([1]), Buffer.from("x"),
    { nested: undefined }, { nested: () => 1 }, { nested: 1n },
    [1, undefined], [1, () => 1], [1, , 2], Object.assign([1], { extra: true }),
  ];
  for (const value of badValues) {
    assert.throws(() => validateCases([{ input: value, expected: null }]), Error);
    assert.throws(() => validateCases([{ input: null, expected: value }]), Error);
  }

  class Box {
    constructor() {
      this.input = null;
      this.expected = null;
    }
  }
  assert.throws(() => validateCases([new Box()]), /plain/i);
  assert.throws(() => validateCases([Object.create({ input: null, expected: null })]), /plain/i);

  const symbolObject = { ok: 1 };
  symbolObject[Symbol("hidden")] = 2;
  assert.throws(() => validateCases([{ input: symbolObject, expected: null }]), /symbol/i);

  const hidden = {};
  Object.defineProperty(hidden, "hidden", { value: 1, enumerable: false });
  assert.throws(() => validateCases([{ input: hidden, expected: null }]), /enumerable|data/i);

  let getterCalls = 0;
  const getterObject = {};
  Object.defineProperty(getterObject, "value", {
    enumerable: true,
    get() {
      getterCalls += 1;
      return 1;
    },
  });
  assert.throws(() => validateCases([{ input: getterObject, expected: null }]), /data|property/i);
  assert.equal(getterCalls, 0);

  const getterCase = { expected: null };
  Object.defineProperty(getterCase, "input", {
    enumerable: true,
    get() {
      getterCalls += 1;
      return 1;
    },
  });
  assert.throws(() => validateCases([getterCase]), /data|field/i);
  assert.equal(getterCalls, 0);
});

test("validateCases enforces 16 nesting levels and rejects deeper values", () => {
  assert.doesNotThrow(() => validateCases([{
    input: nestedObjects(16),
    expected: nestedArrays(16),
  }]));
  assert.throws(() => validateCases([{ input: nestedObjects(17), expected: null }]), /depth|16/i);
  assert.throws(() => validateCases([{ input: null, expected: nestedArrays(17) }]), /depth|16/i);
  assert.throws(() => validateCases([{ input: { a: nestedArrays(17) }, expected: null }]), /depth|16/i);
  assert.doesNotThrow(() => validateCases([{ input: nestedObjects(16, {}), expected: nestedArrays(16, []) }]));
});

test("validateCases caps total compact JSON at 24000 UTF-8 bytes", () => {
  const base = [{ input: "", expected: null }];
  const overhead = Buffer.byteLength(JSON.stringify(base), "utf8");
  const maxString = "a".repeat(24000 - overhead);
  const atLimit = [{ input: maxString, expected: null }];
  assert.equal(Buffer.byteLength(JSON.stringify(atLimit), "utf8"), 24000);
  assert.doesNotThrow(() => validateCases(atLimit));

  const overLimit = [{ input: `${maxString}a`, expected: null }];
  assert.equal(Buffer.byteLength(JSON.stringify(overLimit), "utf8"), 24001);
  assert.throws(() => validateCases(overLimit), /24000|bytes|large/i);

  const template = [{ input: "", expected: null }, { input: "", expected: null }];
  const templateBytes = Buffer.byteLength(JSON.stringify(template), "utf8");
  const splitText = "b".repeat(24000 - templateBytes);
  const splitCases = [{ input: splitText, expected: null }, { input: "", expected: null }];
  assert.equal(Buffer.byteLength(JSON.stringify(splitCases), "utf8"), 24000);
  assert.doesNotThrow(() => validateCases(splitCases));

  const hangul = "가";
  assert.equal(Buffer.byteLength(hangul, "utf8"), 3);
  const count = Math.floor((24000 - overhead) / 3);
  const utf8Cases = [{ input: hangul.repeat(count), expected: null }];
  assert.ok(Buffer.byteLength(JSON.stringify(utf8Cases), "utf8") <= 24000);
  assert.doesNotThrow(() => validateCases(utf8Cases));
  const utf8Over = [{ input: hangul.repeat(count + 1), expected: null }];
  assert.ok(Buffer.byteLength(JSON.stringify(utf8Over), "utf8") > 24000);
  assert.throws(() => validateCases(utf8Over), /24000|bytes|large/i);
});

test("compareOutput accepts one JSON value and ignores object key order", () => {
  assert.deepEqual(compareOutput("null\n", null), { ok: true });
  assert.deepEqual(compareOutput(' { "b": [2, 1], "a": { "y": true, "x": 0.5 } } \n',
    { a: { x: 0.5, y: true }, b: [2, 1] }), { ok: true });
  assert.deepEqual(compareOutput('"café"', "café"), { ok: true });
  assert.deepEqual(compareOutput("1.0", 1), { ok: true });
  assert.deepEqual(compareOutput("[]", []), { ok: true });
  assert.deepEqual(compareOutput('{"a":1}', { a: 1 }), { ok: true });
});

test("compareOutput reports the first mismatch type, value and location without raw values", () => {
  let result = compareOutput('{"a":1}', { a: "EXPECTED_SECRET_STRING" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a/);
  assert.match(result.reason, /type mismatch/);
  assert.match(result.reason, /expected string/);
  assert.match(result.reason, /got number/);
  assert.equal(result.reason.includes("EXPECTED_SECRET_STRING"), false);

  result = compareOutput('{"a":"ACTUAL_SECRET_STRING"}', { a: "EXPECTED_SECRET_STRING" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a/);
  assert.match(result.reason, /value mismatch/);
  assert.match(result.reason, /string/);
  assert.equal(result.reason.includes("ACTUAL_SECRET_STRING"), false);
  assert.equal(result.reason.includes("EXPECTED_SECRET_STRING"), false);

  result = compareOutput('{"a":[1,2]}', { a: [2, 1] });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a\[0\]/);
  assert.match(result.reason, /value mismatch/);
  assert.match(result.reason, /number/);

  result = compareOutput('{"a":{"b":3},"extra":true}', { a: { b: 3 } });
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.reason, /\$\.extra/);
  assert.match(result.reason, /extra|unexpected/i);

  result = compareOutput('{"a":{}}', { a: { b: 1 } });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a\.b/);
  assert.match(result.reason, /missing/i);

  result = compareOutput("[1,2,3]", [1, 2]);
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\[2\]/);
  assert.match(result.reason, /array length/i);

  result = compareOutput("[1,2]", [1, 2, 3]);
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\[2\]/);
  assert.match(result.reason, /array length/i);

  result = compareOutput('{"a":9,"b":9}', { a: 1, b: 2 });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a/);
});

test("compareOutput rejects empty, invalid and multi-value output", () => {
  for (const bad of ["", "   ", "1 2", "{}{}", "not json", '{"a":1,}', "undefined", "NaN", "Infinity", "\uFEFF1"]) {
    const result = compareOutput(bad, null);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.equal(typeof result.reason, "string");
    assert.ok(result.reason.length > 0 && result.reason.length <= 200);
  }
});

test("compareOutput enforces the 64 KiB UTF-8 stdout limit", () => {
  const exactString = "a".repeat(65536 - 2);
  const exact = `"${exactString}"`;
  assert.equal(Buffer.byteLength(exact, "utf8"), 65536);
  assert.deepEqual(compareOutput(exact, exactString), { ok: true });

  const oneMore = "a".repeat(65536 - 1);
  const over = `"${oneMore}"`;
  assert.equal(Buffer.byteLength(over, "utf8"), 65537);
  const overResult = compareOutput(over, oneMore);
  assert.equal(overResult.ok, false);
  assert.match(overResult.reason, /64 KiB|65536/);

  const multi = `"${"가".repeat(21845)}"`;
  assert.equal(Buffer.byteLength(multi, "utf8"), 65537);
  const multiResult = compareOutput(multi, "가".repeat(21845));
  assert.equal(multiResult.ok, false);
  assert.match(multiResult.reason, /64 KiB|65536/);
});

test("compareOutput keeps diagnostics bounded and never echoes raw text", () => {
  const actual = `{"payload":"${"ACTUAL_SECRET ".repeat(100)}"}`;
  const expected = `EXPECTED_SECRET-${"x".repeat(500)}`;
  let result = compareOutput(actual, expected);
  assert.equal(result.ok, false);
  assert.equal(result.reason.includes("ACTUAL_SECRET"), false);
  assert.equal(result.reason.includes("EXPECTED_SECRET"), false);
  assert.ok(result.reason.length <= 200);
  assert.equal(/[\r\n]/.test(result.reason), false);

  result = compareOutput(`not json ${"RAW_SECRET ".repeat(100)}`, { x: 1 });
  assert.equal(result.ok, false);
  assert.match(result.reason, /JSON/i);
  assert.equal(result.reason.includes("RAW_SECRET"), false);
  assert.ok(result.reason.length <= 200);

  const longKey = "k".repeat(500);
  result = compareOutput(JSON.stringify({ [longKey]: 1 }), {});
  assert.equal(result.ok, false);
  assert.equal(result.reason.includes(longKey), false);
  assert.ok(result.reason.length <= 200);

  result = compareOutput("x".repeat(64 * 1024 + 5), null);
  assert.equal(result.ok, false);
  assert.match(result.reason, /64 KiB|65536/);
  assert.equal(result.reason.includes("xxxxx"), false);
  assert.ok(result.reason.length <= 200);

  result = compareOutput(null, null);
  assert.equal(result.ok, false);
  assert.equal(typeof result.reason, "string");
  assert.ok(result.reason.length <= 200);
});

test("compareOutput does not mutate or invoke expected values", () => {
  const expected = Object.freeze({ a: Object.freeze([1, 2]) });
  assert.deepEqual(compareOutput('{"a":[1,2]}', expected), { ok: true });
  let result = compareOutput('{"a":[1,3]}', expected);
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$\.a\[1\]/);
  assert.match(result.reason, /number/);

  for (const bad of [undefined, () => 1, NaN, Infinity, 1n, Symbol("x"), new Date(), new Map()]) {
    result = compareOutput("null", bad);
    assert.equal(result.ok, false);
    assert.equal(typeof result.reason, "string");
    assert.ok(result.reason.length > 0 && result.reason.length <= 200);
  }

  let getterCalls = 0;
  const getterExpected = {};
  Object.defineProperty(getterExpected, "value", {
    enumerable: true,
    get() {
      getterCalls += 1;
      return 1;
    },
  });
  result = compareOutput('{"value":1}', getterExpected);
  assert.equal(result.ok, false);
  assert.equal(getterCalls, 0);
});
