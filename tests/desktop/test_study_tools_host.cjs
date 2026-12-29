const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsPromises = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { runHost, hostReady } = require("../../electron/study-tools/host.cjs");

async function privateDir(t) {
  const dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), "nuguna-host-"));
  t.after(() => fsPromises.rm(dir, { recursive: true, force: true }));
  return dir;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForFile(file, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(file)) {
      const text = await fsPromises.readFile(file, "utf8");
      if (text.trim()) return text;
    }
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${file}`);
}

async function waitForProcessExit(pid, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch (error) {
      if (error.code === "ESRCH") alive = false;
      else if (error.code !== "EPERM") throw error;
    }
    if (!alive) return;
    await sleep(25);
  }
  assert.fail(`process ${pid} is still running`);
}

test("runs Python with inputData, cwd, common imports, and UTF-8 output", async t => {
  const dir = await privateDir(t);
  await fsPromises.writeFile(path.join(dir, "note.txt"), "local note", "utf8");
  const source = [
    "import json",
    "from pathlib import Path",
    "result = {",
    "    'name': inputData['name'],",
    "    'note': Path('note.txt').read_text(encoding='utf-8'),",
    "    'text': '한글',",
    "}",
    "print(json.dumps(result, ensure_ascii=False))",
  ].join("\n");
  const stdout = await runHost({
    language: "python",
    source,
    input: { name: "Ada" },
    cwd: dir,
    timeoutMs: 10000,
  });
  assert.equal(typeof stdout, "string");
  assert.deepEqual(JSON.parse(stdout), { name: "Ada", note: "local note", text: "한글" });
});

test("runs JavaScript with require, top-level await, console.log, and UTF-8 output", async t => {
  const dir = await privateDir(t);
  await fsPromises.writeFile(path.join(dir, "note.txt"), "local note", "utf8");
  const source = [
    "const fs = require('node:fs');",
    "const note = await Promise.resolve(fs.readFileSync('note.txt', 'utf8'));",
    "console.log(JSON.stringify({ name: inputData.name, note, text: '한글' }));",
  ].join("\n");
  const stdout = await runHost({
    language: "javascript",
    source,
    input: { name: "Ada" },
    cwd: dir,
    timeoutMs: 10000,
  });
  assert.equal(typeof stdout, "string");
  assert.deepEqual(JSON.parse(stdout), { name: "Ada", note: "local note", text: "한글" });
});

test("supports ESM imports in JavaScript", async t => {
  const dir = await privateDir(t);
  await fsPromises.writeFile(path.join(dir, "note.txt"), "esm note", "utf8");
  await fsPromises.writeFile(path.join(dir, "helper.mjs"), "export const extra = 'from helper';\n", "utf8");
  const source = [
    "import { readFileSync } from 'node:fs';",
    "import { extra } from './helper.mjs';",
    "const note = await Promise.resolve(readFileSync('note.txt', 'utf8'));",
    "console.log(JSON.stringify({ note, extra }));",
  ].join("\n");
  const stdout = await runHost({
    language: "javascript",
    source,
    input: {},
    cwd: dir,
    timeoutMs: 10000,
  });
  assert.deepEqual(JSON.parse(stdout), { note: "esm note", extra: "from helper" });
});

test("throws a useful error when Python fails", async t => {
  const dir = await privateDir(t);
  await assert.rejects(
    runHost({
      language: "python",
      source: "raise RuntimeError('python boom')",
      input: {},
      cwd: dir,
      timeoutMs: 10000,
    }),
    error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /python boom/);
      return true;
    }
  );
});

test("throws a useful error when JavaScript fails", async t => {
  const dir = await privateDir(t);
  await assert.rejects(
    runHost({
      language: "javascript",
      source: "throw new Error('javascript boom');",
      input: {},
      cwd: dir,
      timeoutMs: 10000,
    }),
    error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /javascript boom/);
      return true;
    }
  );
});

test("an already aborted signal does not run the program", async t => {
  const dir = await privateDir(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    runHost({
      language: "python",
      source: "from pathlib import Path\nPath('ran.txt').write_text('yes')",
      input: {},
      cwd: dir,
      signal: controller.signal,
      timeoutMs: 10000,
    }),
    /abort/i
  );
  assert.equal(fs.existsSync(path.join(dir, "ran.txt")), false);
});

test("aborting kills the running process tree", async t => {
  const dir = await privateDir(t);
  const source = [
    "import subprocess, sys, time",
    "from pathlib import Path",
    "child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])",
    "Path('child.pid').write_text(str(child.pid), encoding='utf-8')",
    "print('ready', flush=True)",
    "time.sleep(60)",
  ].join("\n");
  const controller = new AbortController();
  const outcome = runHost({
    language: "python",
    source,
    input: {},
    cwd: dir,
    signal: controller.signal,
    timeoutMs: 10000,
  }).then(
    value => ({ ok: true, value }),
    error => ({ ok: false, error })
  );
  const childPid = Number(await waitForFile(path.join(dir, "child.pid")));
  assert.ok(Number.isInteger(childPid) && childPid > 0);
  controller.abort();
  const result = await outcome;
  assert.equal(result.ok, false);
  assert.match(result.error.message, /abort/i);
  await waitForProcessExit(childPid);
});

test("a completed interpreter cannot leave children holding the output pipe", async t => {
  const dir = await privateDir(t);
  const source = [
    "import subprocess, sys",
    "p = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(20)'])",
    "print(p.pid, flush=True)",
  ].join("\n");
  const pid = Number(await runHost({ language: "python", source, cwd: dir, timeoutMs: 5000 }));
  assert.ok(Number.isInteger(pid) && pid > 0);
  await waitForProcessExit(pid);
});

test("timeout stops a long running program and kills it", async t => {
  const dir = await privateDir(t);
  const source = [
    "const fs = require('node:fs');",
    "fs.writeFileSync('pid.txt', String(process.pid));",
    "await new Promise(resolve => setTimeout(resolve, 60000));",
  ].join("\n");
  await assert.rejects(
    runHost({
      language: "javascript",
      source,
      input: {},
      cwd: dir,
      timeoutMs: 2000,
    }),
    /timeout|timed out/i
  );
  const pid = Number(await waitForFile(path.join(dir, "pid.txt")));
  assert.ok(Number.isInteger(pid) && pid > 0);
  await waitForProcessExit(pid);
});

test("combined stdout and stderr output is limited to 64 KiB", async t => {
  const dir = await privateDir(t);
  await assert.rejects(
    runHost({
      language: "python",
      source: "print('x' * (64 * 1024 + 1))",
      input: {},
      cwd: dir,
      timeoutMs: 10000,
    }),
    /output.*limit|limit.*output/i
  );
  await assert.rejects(
    runHost({
      language: "javascript",
      source: "console.log('a'.repeat(40000)); console.error('b'.repeat(30000));",
      input: {},
      cwd: dir,
      timeoutMs: 10000,
    }),
    /output.*limit|limit.*output/i
  );
});

test("does not leak secrets or source/input through argv or environment", async t => {
  const dir = await privateDir(t);
  const secrets = {
    EASYREAD_BACKEND_TOKEN: "secret-backend-token",
    NUGUNA_BACKEND_TOKEN: "secret-nuguna-token",
    OPENAI_API_KEY: "sk-secret-key",
    ANTHROPIC_API_KEY: "sk-ant-secret-key",
  };
  const previous = {};
  for (const [key, value] of Object.entries(secrets)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  t.after(() => {
    for (const key of Object.keys(secrets)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });

  const inputSecret = "input-secret-value";
  const source = "console.log(JSON.stringify({ argv: process.argv, env: process.env }));";
  const output = JSON.parse(await runHost({
    language: "javascript",
    source,
    input: { secret: inputSecret },
    cwd: dir,
    timeoutMs: 10000,
  }));
  const serialized = JSON.stringify(output);
  assert.equal(serialized.includes(inputSecret), false);
  assert.equal(serialized.includes("console.log"), false);
  for (const key of Object.keys(secrets)) {
    assert.equal(output.env[key], undefined);
  }
  assert.equal(
    Object.values(output.env).some(value => typeof value === "string" && value.includes("secret")),
    false
  );
});

test("hostReady needs a command that really runs and forgets failures", async t => {
  const empty = await privateDir(t);
  for (const language of ["python", "javascript"]) {
    assert.equal(await hostReady(language, empty), false);
    assert.equal(await hostReady(language, process.env.PATH), true);
  }
});

test("hostReady rejects the Microsoft Store shortcut", { skip: process.platform !== "win32" }, async t => {
  // where.exe stands in for the shortcut: it starts, prints no result and fails, like the redirector does.
  const dir = await privateDir(t);
  await fsPromises.copyFile(path.join(process.env.SystemRoot, "System32", "where.exe"), path.join(dir, "python.exe"));
  assert.equal(await hostReady("python", dir), false);
});
