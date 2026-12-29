"use strict";

// Pure validation and comparison helpers for desktop study-tool checks.
// These functions never evaluate code and never echo raw output or expected
// values in comparison diagnostics.

const { split } = require("../../easyread/web/js/study/board-picture.js");

const MAX_CASES = 5;
const MAX_DEPTH = 16;
const MAX_CASE_BYTES = 24000;
const MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_SAFE_NUMBER = 2 ** 53 - 1;
const MAX_DIAGNOSTIC_CHARS = 200;
const MAX_PATH_CHARS = 96;
const COMPARE_EXPECTED_MAX_DEPTH = 256;
const SAFE_KEY = /^[A-Za-z_$][A-Za-z0-9_$]{0,31}$/;

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const VALIDATE_OPTIONS = Object.freeze({ maxDepth: MAX_DEPTH, safeNumbers: true });
const EXPECTED_OPTIONS = Object.freeze({ maxDepth: COMPARE_EXPECTED_MAX_DEPTH, safeNumbers: false });

function fail(location, message) {
  throw new Error(`${location}: ${message}`);
}

function keySegment(key) {
  if (SAFE_KEY.test(key)) return `.${key}`;
  const quoted = JSON.stringify(key);
  if (key.length <= 24 && quoted.length <= 34) return `[${quoted}]`;
  return "[?]";
}

function appendPath(path, segment) {
  const next = path + segment;
  return next.length <= MAX_PATH_CHARS ? next : `${next.slice(0, MAX_PATH_CHARS - 3)}...`;
}

function appendKey(path, key) {
  return appendPath(path, keySegment(key));
}

function appendIndex(path, index) {
  return appendPath(path, `[${index}]`);
}

function isPlainArray(value) {
  try {
    return Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype;
  } catch {
    return false;
  }
}

function isPlainObject(value) {
  try {
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
}

function isArrayIndexKey(key, length) {
  if (key === "") return false;
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < length && String(index) === key;
}

function cloneJson(value, location, depth, active, options) {
  if (depth > options.maxDepth) fail(location, `nesting depth exceeds ${options.maxDepth}`);
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number") {
    if (!Number.isFinite(value)) fail(location, "numbers must be finite");
    if (options.safeNumbers && Math.abs(value) > MAX_SAFE_NUMBER)
      fail(location, "numbers must be within the safe range (absolute value <= 2**53 - 1)");
    return value;
  }
  if (type !== "object") fail(location, "value is not JSON");
  if (active.has(value)) fail(location, "circular reference");

  active.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype)
        fail(location, "arrays must be plain arrays");
      const length = value.length;
      const keys = Reflect.ownKeys(value);
      if (keys.length !== length + 1)
        fail(location, "arrays must be dense and have no extra properties");
      for (const key of keys) {
        if (key === "length") continue;
        if (typeof key !== "string" || !isArrayIndexKey(key, length))
          fail(location, "arrays must be dense and have no extra properties");
      }
      const copy = new Array(length);
      for (let index = 0; index < length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor) fail(location, "arrays must not contain holes");
        if (descriptor.get || descriptor.set || !("value" in descriptor) || !descriptor.enumerable)
          fail(location, "array elements must be enumerable JSON values");
        copy[index] = cloneJson(descriptor.value, appendIndex(location, index), depth + 1, active, options);
      }
      return copy;
    }

    if (!isPlainObject(value)) fail(location, "objects must be plain JSON objects");
    const prototype = Object.getPrototypeOf(value);
    const copy = prototype === null ? Object.create(null) : {};
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") fail(location, "symbol properties are not JSON");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || descriptor.get || descriptor.set || !("value" in descriptor) || !descriptor.enumerable)
        fail(appendKey(location, key), "properties must be enumerable data properties");
      const child = cloneJson(descriptor.value, appendKey(location, key), depth + 1, active, options);
      Object.defineProperty(copy, key, {
        value: child,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return copy;
  } finally {
    active.delete(value);
  }
}

function validateCases(cases) {
  if (!isPlainArray(cases)) fail("cases", "must be a plain array");
  if (cases.length < 1 || cases.length > MAX_CASES)
    fail("cases", `must contain 1 to ${MAX_CASES} entries`);
  if (Reflect.ownKeys(cases).length !== cases.length + 1)
    fail("cases", "must be a dense array with no extra properties");

  const active = new Set();
  const result = [];
  for (let index = 0; index < cases.length; index += 1) {
    const base = `cases[${index}]`;
    const entryDescriptor = Object.getOwnPropertyDescriptor(cases, String(index));
    if (!entryDescriptor || entryDescriptor.get || entryDescriptor.set ||
        !("value" in entryDescriptor) || !entryDescriptor.enumerable)
      fail(base, "must be an enumerable JSON value");
    const entry = entryDescriptor.value;
    if (!isPlainObject(entry))
      fail(base, "must be a plain object with exactly input and expected");

    const fields = new Map();
    for (const key of Reflect.ownKeys(entry)) {
      if (typeof key !== "string")
        fail(base, "must have exactly input and expected fields");
      const descriptor = Object.getOwnPropertyDescriptor(entry, key);
      if (!descriptor || descriptor.get || descriptor.set || !("value" in descriptor) || !descriptor.enumerable)
        fail(appendKey(base, key), "fields must be enumerable data properties");
      if (key !== "input" && key !== "expected")
        fail(appendKey(base, key), "is an unexpected field; use exactly input and expected");
      fields.set(key, descriptor.value);
    }
    if (!fields.has("input"))
      fail(appendKey(base, "input"), "is missing; use exactly input and expected");
    if (!fields.has("expected"))
      fail(appendKey(base, "expected"), "is missing; use exactly input and expected");

    const input = cloneJson(fields.get("input"), appendKey(base, "input"), 0, active, VALIDATE_OPTIONS);
    const expected = cloneJson(fields.get("expected"), appendKey(base, "expected"), 0, active, VALIDATE_OPTIONS);
    const copy = Object.getPrototypeOf(entry) === null ? Object.create(null) : {};
    Object.defineProperty(copy, "input", {
      value: input,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(copy, "expected", {
      value: expected,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    result.push(copy);
  }

  let serialized;
  try {
    serialized = JSON.stringify(result);
  } catch {
    fail("cases", "could not be serialized as JSON");
  }
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > MAX_CASE_BYTES)
    fail("cases", `compact JSON must be at most ${MAX_CASE_BYTES} UTF-8 bytes (got ${bytes})`);
  return result;
}

function jsonType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function mismatch(path, detail) {
  return `Mismatch at ${path}: ${detail}`;
}

function compareValues(actual, expected, path) {
  const actualType = jsonType(actual);
  const expectedType = jsonType(expected);
  if (actualType !== expectedType)
    return mismatch(path, `type mismatch (expected ${expectedType}, got ${actualType})`);
  if (expectedType === "null") return null;
  if (expectedType === "string" || expectedType === "boolean" || expectedType === "number")
    return actual === expected ? null : mismatch(path, `value mismatch (${expectedType})`);

  if (expectedType === "array") {
    const common = Math.min(actual.length, expected.length);
    for (let index = 0; index < common; index += 1) {
      const result = compareValues(actual[index], expected[index], appendIndex(path, index));
      if (result) return result;
    }
    if (actual.length !== expected.length)
      return mismatch(appendIndex(path, common),
        `array length mismatch (expected ${expected.length}, got ${actual.length})`);
    return null;
  }

  for (const key of Object.keys(expected)) {
    const keyPath = appendKey(path, key);
    if (!hasOwn(actual, key)) return mismatch(keyPath, "missing property");
    const actualValue = Object.getOwnPropertyDescriptor(actual, key).value;
    const expectedValue = Object.getOwnPropertyDescriptor(expected, key).value;
    const result = compareValues(actualValue, expectedValue, keyPath);
    if (result) return result;
  }
  for (const key of Object.keys(actual)) {
    // An unexpected key can itself contain arbitrary program output.
    if (!hasOwn(expected, key)) return mismatch(path, "unexpected extra property");
  }
  return null;
}

function failure(reason) {
  const text = typeof reason === "string" && reason ? reason : "Output does not match";
  if (text.length <= MAX_DIAGNOSTIC_CHARS) return { ok: false, reason: text };
  return { ok: false, reason: `${text.slice(0, MAX_DIAGNOSTIC_CHARS - 3)}...` };
}

function compareOutput(text, expected) {
  if (typeof text !== "string") return failure("Output must be text");
  if (Buffer.byteLength(text, "utf8") > MAX_OUTPUT_BYTES)
    return failure(`Output exceeds 64 KiB (${MAX_OUTPUT_BYTES} UTF-8 bytes)`);
  if (!text.trim()) return failure("Output is empty; expected one JSON value");

  let actual;
  try {
    actual = JSON.parse(text);
  } catch {
    return failure("Output is not a single valid JSON value");
  }

  let expectedCopy;
  try {
    expectedCopy = cloneJson(expected, "expected", 0, new Set(), EXPECTED_OPTIONS);
  } catch {
    return failure("Expected value is not valid JSON");
  }

  // A picture is checked for how it is written, never for what it shows, and
  // stays out of the comparison unless the example itself expects one.
  if (!(isPlainObject(expectedCopy) && hasOwn(expectedCopy, "picture"))) {
    try { actual = split(actual).value; } catch (error) { return failure(error.message); }
  }

  const result = compareValues(actual, expectedCopy, "$");
  return result ? failure(result) : { ok: true };
}

// Keep the expected values in the main process. Each call gets a fresh workspace.
async function verifyCases(cases, execute) {
  const total = cases.length;
  for (const [index, { input, expected }] of cases.entries()) {
    const result = compareOutput(await execute(input), expected);
    if (!result.ok) return { passed: index, total, failedCase: index + 1, reason: result.reason };
  }
  return { passed: total, total, failedCase: null, reason: "" };
}

// Validate the entire value before forwarding it to another interpreter.
function flowValue(value) {
  const copy = cloneJson(value, "input", 0, new Set(), VALIDATE_OPTIONS);
  if (Buffer.byteLength(JSON.stringify(copy)) > MAX_OUTPUT_BYTES) throw new Error("Input too large");
  return copy;
}

module.exports = { validateCases, compareOutput, verifyCases, flowValue };
