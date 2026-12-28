"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { recommendTools } = require("../../electron/study-tools/recommend.cjs");

function tool(id, name, language = "python", extra = {}) {
  return { id, name, language, ...extra };
}

test("empty input and unusable queries return an empty list", () => {
  const tools = [tool("p1", "Prime checker")];
  assert.deepEqual(recommendTools([], "prime"), []);
  assert.deepEqual(recommendTools(tools, ""), []);
  assert.deepEqual(recommendTools(tools, "   "), []);
  assert.deepEqual(recommendTools(tools, "---"), []);
  assert.deepEqual(recommendTools(tools, null), []);
  assert.deepEqual(recommendTools(tools, "prime", 0), []);
  assert.deepEqual(recommendTools(tools, "prime", -3), []);
  assert.deepEqual(recommendTools(null, "prime"), []);
  assert.deepEqual(recommendTools("tools", "prime"), []);
});

test("applies the default limit, caps at ten, and honors smaller limits", () => {
  const tools = Array.from({ length: 12 }, (_, index) =>
    tool(`matrix-${index}`, `Matrix operator ${index}`));
  assert.deepEqual(recommendTools(tools, "matrix").map(item => item.id),
    ["matrix-0", "matrix-1", "matrix-2", "matrix-3", "matrix-4"]);
  assert.equal(recommendTools(tools, "matrix", undefined).length, 5);
  assert.deepEqual(recommendTools(tools, "matrix", 3).map(item => item.id),
    ["matrix-0", "matrix-1", "matrix-2"]);
  assert.equal(recommendTools(tools, "matrix", 100).length, 10);
  assert.equal(recommendTools(tools, "matrix", 2.9).length, 2);
  assert.deepEqual(recommendTools(tools, "matrix", 0), []);
});

test("normalizes NFKC, case, and separators for Korean and English descriptions", () => {
  const tools = [
    tool("ko-prime", "소수 판별"),
    tool("ko-compound", "소수판별기"),
    tool("ko-gcd", "최대공약수 계산"),
    tool("en-prime", "Prime-Checker_v2", "javascript"),
    tool("en-matrix", "Matrix inverse")
  ];
  assert.deepEqual(recommendTools(tools, "ㅅㅗㅅㅜ 판별").map(item => item.id),
    ["ko-prime", "ko-compound"]);
  assert.deepEqual(recommendTools(tools, "ＰＲＩＭＥ　ＣＨＥＣＫＥＲ").map(item => item.id),
    ["en-prime"]);
  assert.deepEqual(recommendTools(tools, "prime_checker").map(item => item.id),
    ["en-prime"]);
  assert.deepEqual(recommendTools(tools, "최대 공약수 구하기").map(item => item.id),
    ["ko-gcd"]);
  assert.deepEqual(recommendTools(tools, "v2").map(item => item.id), ["en-prime"]);
  assert.deepEqual(recommendTools(tools, "gcd"), []);
});

test("matches meaningful multiword tokens and excludes unrelated or fragment-only tools", () => {
  const tools = [
    tool("full", "Prime number checker"),
    tool("sieve", "Prime sieve"),
    tool("matrix", "Matrix inverse"),
    tool("sort", "Bubble sort"),
    tool("alpha", "Alpha beta", "javascript")
  ];
  assert.deepEqual(recommendTools(tools, "check prime numbers").map(item => item.id),
    ["full", "sieve"]);
  assert.deepEqual(recommendTools(tools, "prime checker").map(item => item.id),
    ["full", "sieve"]);
  assert.deepEqual(recommendTools(tools, "prime").map(item => item.id), ["full", "sieve"]);

  const fragments = [
    tool("alpha", "Alpha beta", "javascript"),
    tool("start", "Start matrix"),
    tool("numbered", "Sort 2 items"),
    tool("twelve", "Hashing 12 items")
  ];
  assert.deepEqual(recommendTools(fragments, "a"), []);
  assert.deepEqual(recommendTools(fragments, "2"), []);
  assert.deepEqual(recommendTools(fragments, "12"), []);
  assert.deepEqual(recommendTools(fragments, "art"), []);
  assert.deepEqual(recommendTools(fragments, "sort").map(item => item.id), ["numbered"]);
  assert.deepEqual(recommendTools(fragments, "hash").map(item => item.id), ["twelve"]);
});

test("matches math task descriptions while ignoring bare numeric tokens", () => {
  const tools = [
    tool("quadratic", "2차 방정식 풀이"),
    tool("linear", "일차 방정식"),
    tool("gcd", "최대공약수 구하기"),
    tool("matrix", "행렬 곱셈")
  ];
  assert.deepEqual(recommendTools(tools, "2차 방정식").map(item => item.id),
    ["quadratic", "linear"]);
  assert.deepEqual(recommendTools(tools, "최대공약수 구하기").map(item => item.id), ["gcd"]);
  assert.deepEqual(recommendTools(tools, "2"), []);
  assert.deepEqual(recommendTools(tools, "12"), []);
});

test("ranks exact id and exact or prefix names above token-only matches", () => {
  const nameTools = [
    tool("token", "Checker prime", "python", { checks: 5, revision: 9 }),
    tool("prefix", "Prime checker pro"),
    tool("exact", "prime_checker")
  ];
  assert.deepEqual(recommendTools(nameTools, "prime checker").map(item => item.id),
    ["exact", "prefix", "token"]);

  const idTools = [
    tool("abc123", "Zebra"),
    tool("zzz", "abc helper"),
    tool("yyy", "Helper abc"),
    tool("www", "Matrix", "python", { checks: 5 })
  ];
  assert.deepEqual(recommendTools(idTools, "abc").map(item => item.id),
    ["abc123", "zzz", "yyy"]);

  const exactTools = [
    tool("z1", "abcdef helper", "python", { checks: 5 }),
    tool("abcdef", "Totally unrelated")
  ];
  assert.deepEqual(recommendTools(exactTools, "abcdef", 1).map(item => item.id), ["abcdef"]);
  assert.deepEqual(recommendTools(exactTools, "abcdef").map(item => item.id),
    ["abcdef", "z1"]);

  const conflictTools = [
    tool("name-match", "same"),
    tool("same", "Other label")
  ];
  assert.deepEqual(recommendTools(conflictTools, "same").map(item => item.id),
    ["same", "name-match"]);
});

test("handles ambiguous matches with checked tools and newer family revisions first", () => {
  const checkedTools = [
    tool("plain", "Prime checker"),
    tool("checked", "Prime checker", "python", { checks: 2, revision: 1 })
  ];
  assert.deepEqual(recommendTools(checkedTools, "prime checker").map(item => item.id),
    ["checked", "plain"]);

  const family = [
    tool("root", "Prime checker", "python", { checks: 2, revision: 1 }),
    tool("rev2", "Prime checker", "python", { checks: 2, revision: 2, baseId: "root" }),
    tool("rev3", "Prime checker", "python", { checks: 2, revision: 3, baseId: "rev2" })
  ];
  assert.deepEqual(recommendTools(family, "prime checker").map(item => item.id),
    ["rev3", "rev2", "root"]);
  assert.equal(recommendTools(family, "prime checker", 2).length, 2);

  const unrelatedFamilies = [
    tool("family-a", "Prime checker", "python", { checks: 1, revision: 1 }),
    tool("family-b", "Prime checker", "python", { checks: 1, revision: 9 })
  ];
  assert.deepEqual(recommendTools(unrelatedFamilies, "prime checker").map(item => item.id),
    ["family-a", "family-b"]);
});

test("interleaved families have stable order with the latest revision first", () => {
  const entries = [
    tool("root", "Area", "python", { checks: 1, revision: 1 }),
    tool("other", "Area", "python", { checks: 2, revision: 1 }),
    tool("child", "Area", "python", { checks: 1, revision: 2, baseId: "root" }),
  ];
  assert.deepEqual(recommendTools(entries, "Area").map(t => t.id), ["child", "root", "other"]);
});

test("keeps input order for exact ties without mutating the input", () => {
  const tools = [
    tool("z", "Matrix inverse", "python", { checks: 1, revision: 1 }),
    tool("a", "Matrix determinant", "python", { checks: 1, revision: 1 }),
    tool("m", "Matrix transpose", "python", { checks: 1, revision: 1 })
  ];
  assert.deepEqual(recommendTools(tools, "matrix").map(item => item.id), ["z", "a", "m"]);
  assert.deepEqual(tools.map(item => item.id), ["z", "a", "m"]);
});

test("returns only public metadata copies and never exposes source or scores", () => {
  const tools = [
    {
      id: "id-prime",
      name: "Prime checker",
      language: "python",
      source: "print('secret')",
      score: 999,
      raw: { query: "hidden" },
      checks: 3,
      revision: 2,
      baseId: "id-base"
    }
  ];
  const before = JSON.parse(JSON.stringify(tools));
  const result = recommendTools(tools, "prime checker", 5);
  assert.deepEqual(result, [{
    id: "id-prime",
    name: "Prime checker",
    language: "python",
    checks: 3,
    revision: 2,
    baseId: "id-base"
  }]);
  assert.deepEqual(Object.keys(result[0]).sort(),
    ["baseId", "checks", "id", "language", "name", "revision"]);
  assert.equal(JSON.stringify(result).includes("secret"), false);
  assert.equal(JSON.stringify(result).includes("hidden"), false);
  assert.equal(JSON.stringify(result).includes("score"), false);
  assert.deepEqual(tools, before);
  assert.notEqual(result[0], tools[0]);
  const again = recommendTools(tools, "prime checker", 5);
  assert.deepEqual(again, result);
  assert.notEqual(again[0], result[0]);
});

test("projects optional metadata only when valid and skips malformed tools", () => {
  const tools = [
    null,
    "not a tool",
    { id: "", name: "Prime", language: "python" },
    { id: "bad-language", name: "Prime", language: 7 },
    {
      id: "clean",
      name: "Prime checker",
      language: "javascript",
      source: "x",
      checks: 0,
      revision: -1,
      baseId: "",
      score: 50
    },
    tool("valid", "Prime sieve", "python",
      { checks: 1, revision: 2, baseId: "clean", extra: true })
  ];
  assert.deepEqual(recommendTools(tools, "prime"), [
    { id: "valid", name: "Prime sieve", language: "python", checks: 1, revision: 2, baseId: "clean" },
    { id: "clean", name: "Prime checker", language: "javascript" }
  ]);
});
