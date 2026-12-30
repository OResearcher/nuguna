"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { checkedProject, checkedArtifact } = require("../../electron/study-tools/artifact-contract.cjs");
const { packages, createLibraries } = require("../../electron/study-tools/artifact-libraries.cjs");

const root = path.join(__dirname, "..", "..");
const files = { "main.js": "1" };
const click = id => ({ type: "click", id });
const input = (id, value) => ({ type: "input", id, value });

test("only flat file names of the agreed kinds are accepted", () => {
  const longest = "a".repeat(48) + ".js";
  const { files: kept } = checkedProject({ files: { ...files, "Main.js": "2", "a-b_1.css": "", "index.html": "<p>", [longest]: "" } });
  assert.deepEqual([...kept.keys()], ["Main.js", "a-b_1.css", longest, "index.html", "main.js"]);
  for (const name of ["../main.js", "a/b.js", "a\\b.js", "C:a.js", ".js", "1.js", "a.b.js", "a.mjs", "a.JS", "a.js\n", " a.js",
    "é.js", "a".repeat(49) + ".js", "a.json", "a.js?x", "__proto__", "constructor"])
    assert.throws(() => checkedProject({ files: { ...files, [name]: "" } }), /file name/, name);
  assert.throws(() => checkedProject({ files: JSON.parse('{"main.js":"","__proto__":"x"}') }), /file name/);
});

test("the number and total size of files are bounded in UTF-8 bytes", () => {
  const many = count => Object.fromEntries([["main.js", ""], ...Array.from({ length: count - 1 }, (_, i) => ["f" + i + ".js", ""])]);
  assert.equal(checkedProject({ files: many(12) }).files.size, 12);
  assert.throws(() => checkedProject({ files: many(13) }), /at most 12/);
  const half = "가".repeat(10922); // 32766 bytes
  assert.ok(checkedProject({ files: { "main.js": half, "a.js": half + "1234" } }));
  assert.throws(() => checkedProject({ files: { "main.js": half, "a.js": half + "12345" } }), /65536/);
  for (const text of ["a\0b", 5, null, ["x"], {}]) assert.throws(() => checkedProject({ files: { "main.js": text } }), /must be text/);
  for (const bad of [undefined, null, [], "main.js", { "index.html": "" }, { "Main.js": "" }])
    assert.throws(() => checkedProject({ files: bad }), /missing|needs main/);
});

test("libraries and actions follow the agreed list", () => {
  assert.deepEqual(checkedProject({ files }).libraries, []);
  assert.deepEqual(checkedProject({ files, libraries: ["three"] }).libraries, ["three"]);
  for (const libraries of [["three", "three"], ["lodash"], ["three@0.188.0"], ["__proto__"], ["../three"], [["three"]], [,], "three", { 0: "three" }, null])
    assert.throws(() => checkedProject({ files, libraries }), /libraries/);
  const actions = [click("swap"), input("frequency", "30"), input("a", ""), input("b", "😀".repeat(128))];
  assert.deepEqual(checkedProject({ files, actions }).actions, actions);
  assert.deepEqual(checkedProject({ files, actions: [{ ...click("a"), value: "1", code: "x" }] }).actions, [click("a")]);
  for (const bad of [Array(7).fill(click("a")), [{ type: "eval", id: "a" }], [click("1a")], [click('a"]')], [click("a".repeat(49))], [{ type: "click" }],
    [input("a", 30)], [input("a", undefined)], [input("a", "x".repeat(129))], [null], [,], "click", null])
    assert.throws(() => checkedProject({ files, actions: bad }), /action/);
});

test("a saved experiment is checked again and only what is needed is kept", () => {
  const item = { id: "0".repeat(64), kind: "artifact", version: 1, title: "회전 자기장", description: "d", files, libraries: ["three"], image: "x" };
  const kept = checkedArtifact(item);
  assert.deepEqual(Object.keys(kept), ["title", "files", "libraries", "actions"]);
  assert.equal(kept.title, "회전 자기장");
  assert.deepEqual(kept.actions, []);
  assert.equal(checkedArtifact({ ...item, title: "a\u202egpj.exe\u0007\nb" }).title, "a gpj.exe b");
  assert.equal(checkedArtifact({ ...item, title: "😀".repeat(80) }).title.length, 160);
  for (const patch of [{ kind: "program" }, { version: 2 }, { version: "1" }, { title: "" }, { title: "\u200f \n" }, { title: "x".repeat(81) },
    { title: 5 }, { files: {} }, { libraries: ["react"] }, { libraries: null }])
    assert.throws(() => checkedArtifact({ ...item, ...patch }), undefined, JSON.stringify(patch));
  for (const bad of [undefined, null, [], "artifact"]) assert.throws(() => checkedArtifact(bad), /Unsupported/);
});

function library(version = packages.three.version) {
  const reads = [];
  const readFile = async file => {
    reads.push(path.basename(file));
    return file.endsWith("package.json") ? JSON.stringify({ name: "three", version }) : "// " + path.basename(file);
  };
  return { reads, resolve: () => path.join("x", "three", "build", "three.cjs"), readFile };
}

test("experiments share one load of a library, and a failed load is tried again", async () => {
  const source = library(), libraries = createLibraries(source);
  const [a, b] = await Promise.all([libraries.load("three"), libraries.load("three")]);
  assert.equal(a, b);
  assert.equal(await libraries.load("three"), a);
  assert.deepEqual(source.reads.sort(), ["package.json", "three.core.js", "three.module.js"]);
  assert.deepEqual([...a.files.keys()], ["three-global.js", "three.module.js", "three.core.js"]);
  assert.match(a.files.get(a.entry), /globalThis\.THREE = /);

  let broken = true;
  const retried = createLibraries({ ...source, readFile: async file => {
    if (broken) throw new Error("EBUSY C:\\Users\\someone\\three");
    return source.readFile(file);
  } });
  const failed = await Promise.allSettled([retried.load("three"), retried.load("three")]);
  for (const { reason } of failed) {
    assert.match(reason.message, /three@0\.188\.0 could not be loaded/);
    assert.doesNotMatch(reason.message, /Users/);
  }
  broken = false;
  assert.ok(await retried.load("three"));
});

test("a library of any other version is refused", async () => {
  await assert.rejects(createLibraries(library("0.189.0")).load("three"), /could not be loaded/);
});

test("the installed library is the pinned one and needs no other file", async t => {
  try { require.resolve("three"); } catch { return t.skip("three is not installed here"); }
  const { files: texts, entry } = await createLibraries().load("three");
  for (const [name, text] of texts) {
    const imports = [...text.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1] ?? m[2]);
    for (const target of imports) assert.ok(texts.has(target.replace("./", "")), `${name} imports ${target}`);
  }
  assert.ok(texts.has(entry));
});

test("the app ships exactly the pinned library, without the parts it never loads", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8")).packages;
  for (const [name, { version, files: used }] of Object.entries(packages)) {
    assert.equal(manifest.dependencies[name], version);
    assert.equal(manifest.devDependencies[name], undefined);
    assert.equal(lock[""].dependencies[name], version);
    assert.equal(lock[""].devDependencies[name], undefined);
    assert.equal(lock["node_modules/" + name].version, version);
    assert.equal(lock["node_modules/" + name].dev, undefined);
    const left = manifest.build.files.filter(rule => rule.startsWith("!node_modules/" + name + "/")).join(" ");
    assert.match(left, /build\/three\.\{nodes,tsl,webgpu\}\.js/);
    for (const file of [...used, "three.cjs"]) assert.ok(!left.includes(file), file);
  }
});
