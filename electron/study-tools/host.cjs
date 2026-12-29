// Full-access host execution adapter for study tools.
// Callers must require explicit, trusted-user full host access before using
// this module; workspace execution must use a restricted adapter instead.
const { spawn, execFile } = require("child_process");
const path = require("path");

const MAX_OUTPUT_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 30000;

const PYTHON_BOOTSTRAP = [
  "import json, sys",
  "payload = json.loads(sys.stdin.buffer.read().decode('utf-8'))",
  "inputData = payload.get('input')",
  "scope = {'__name__': '__main__', '__builtins__': __builtins__, 'inputData': inputData}",
  "exec(compile(payload.get('source', ''), 'study-tool.py', 'exec'), scope)",
].join("\n");

// Let Node resolve imports from the private run directory. Source travels
// over stdin, never over the command line. The parent removes the directory.
const JS_BOOTSTRAP = [
  "(async () => {",
  "  const fs = require('node:fs/promises');",
  "  const path = require('node:path');",
  "  const { pathToFileURL } = require('node:url');",
  "  let raw = '';",
  "  process.stdin.setEncoding('utf8');",
  "  for await (const chunk of process.stdin) raw += chunk;",
  "  const { source, input } = JSON.parse(raw);",
  "  globalThis.inputData = input;",
  "  const file = path.resolve(require('node:crypto').randomUUID() + '.mjs');",
  "  globalThis.require = require('node:module').createRequire(file);",
  "  globalThis.__dirname = process.cwd();",
  "  globalThis.__filename = file;",
  "  await fs.writeFile(file, source, { flag: 'wx', mode: 0o600 });",
  "  try { await import(pathToFileURL(file).href); } finally { await fs.unlink(file); }",
  "})().catch(error => { console.error(error); process.exitCode = 1; });",
].join("\n");

// Allow only non-secret system variables needed to launch and run Python/Node.
// In particular, never forward backend tokens, API keys, NODE_OPTIONS,
// ELECTRON_* variables, proxy credentials, or the rest of the host environment.
const SAFE_ENV_KEYS = new Set([
  "path", "home", "userprofile",
  "temp", "tmp", "tmpdir",
  "systemroot", "windir", "comspec", "pathext",
  "lang", "lc_all", "lc_ctype",
]);

function hostEnvironment(source = process.env) {
  const env = {};
  const seen = new Set();
  for (const key of Object.keys(source)) {
    const lower = key.toLowerCase();
    if (!SAFE_ENV_KEYS.has(lower) || seen.has(lower)) continue;
    seen.add(lower);
    env[key] = source[key];
  }
  env.PYTHONIOENCODING = "utf-8";
  env.PYTHONUTF8 = "1";
  env.PYTHONDONTWRITEBYTECODE = "1";
  return env;
}

function commandFor(language, platform = process.platform) {
  const name = typeof language === "string" ? language.trim().toLowerCase() : "";
  if (name === "python" || name === "python3" || name === "py") {
    return {
      command: platform === "win32" ? "python" : "python3",
      args: ["-u", "-c", PYTHON_BOOTSTRAP],
    };
  }
  if (name === "javascript" || name === "js" || name === "node") {
    return { command: "node", args: ["-e", JS_BOOTSTRAP] };
  }
  throw new Error(`Unsupported language: ${String(language)}`);
}

function launchEnvironment(runtimePath) {
  return { ...hostEnvironment(), ...(runtimePath ? { PATH: runtimePath } : {}) };
}

// Windows answers "python" with a Microsoft Store shortcut when Python is not
// installed, so the command has to run something. Only success is remembered:
// the user may install the language while the app is open.
const working = new Set();
function hostReady(language, runtimePath) {
  const { command } = commandFor(language);
  const env = launchEnvironment(runtimePath);
  const key = JSON.stringify([command, runtimePath || ""]);
  if (working.has(key)) return Promise.resolve(true);
  const args = command === "node" ? ["-p", "1"] : ["-I", "-c", "print(1)"];
  return new Promise(resolve => {
    execFile(command, args, { env, timeout: 10000, windowsHide: true }, (error, stdout) => {
      const ready = !error && stdout.trim() === "1";
      if (ready) working.add(key);
      resolve(ready);
    });
  });
}

function abortError() {
  const error = new Error("Execution aborted");
  error.name = "AbortError";
  return error;
}

function timeoutError(timeoutMs) {
  const error = new Error(`Execution timed out after ${timeoutMs}ms`);
  error.name = "TimeoutError";
  return error;
}

function destroyStreams(child) {
  for (const stream of [child.stdin, child.stdout, child.stderr]) {
    try { stream?.destroy(); } catch { /* already closed */ }
  }
}

function waitForClose(child, timeoutMs) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.removeListener("close", finish);
      child.removeListener("exit", finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    child.once("close", finish);
    child.once("exit", finish);
  });
}

function supervisedCommand(language, jobBackend) {
  const launch = commandFor(language);
  if (process.platform !== "win32") return launch;
  const supervisor = jobBackend
    ? { command: jobBackend, args: ["--study-job"] }
    : { command: "python", args: ["-I", path.resolve(__dirname, "../../easyread/study/board/windows_job.py")] };
  return { command: supervisor.command, args: [...supervisor.args, launch.command, ...launch.args] };
}

function stopGroup(child) {
  if (process.platform !== "win32" && child.pid) {
    try { process.kill(-child.pid, "SIGKILL"); return; }
    catch { /* The group may already have exited. */ }
  }
  if (child.exitCode === null && child.signalCode === null) {
    try { child.kill("SIGKILL"); } catch { /* already gone */ }
  }
}

async function killProcessTree(child) {
  if (!child) return;
  stopGroup(child);
  await waitForClose(child, 1500);
  destroyStreams(child);
}

async function runHost({ language, source, input, cwd, signal, timeoutMs, jobBackend, runtimePath } = {}) {
  if (typeof source !== "string") throw new Error("source must be a string");
  if (typeof cwd !== "string" || !cwd) throw new Error("cwd must be a non-empty string");
  if (signal != null && (typeof signal.aborted !== "boolean" ||
      typeof signal.addEventListener !== "function" || typeof signal.removeEventListener !== "function")) {
    throw new Error("signal must be an AbortSignal");
  }
  const limit = timeoutMs == null ? DEFAULT_TIMEOUT_MS : timeoutMs;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) {
    throw new Error("timeoutMs must be a positive number");
  }
  if (signal?.aborted) throw abortError();

  const launch = supervisedCommand(language, jobBackend);
  let stdin = "";
  try {
    stdin = JSON.stringify({
      source,
      input: input === undefined ? null : input,
    });
  } catch (error) {
    throw new Error(`input must be JSON-serializable: ${error.message}`);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let terminating = false;
    let outputBytes = 0;
    let timer = null;
    const stdout = [];
    const stderr = [];

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve(value);
    };

    let child;
    const terminate = error => {
      if (settled || terminating) return;
      terminating = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (signal) signal.removeEventListener("abort", onAbort);
      try { child?.stdin?.destroy(); } catch { /* already closed */ }
      killProcessTree(child).then(() => finish(error), () => finish(error));
    };

    const onAbort = () => terminate(abortError());
    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    try {
      child = spawn(launch.command, launch.args, {
        cwd: path.resolve(cwd),
        env: launchEnvironment(runtimePath),
        shell: false,
        windowsHide: true,
        detached: process.platform !== "win32",
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      finish(new Error(`Failed to start ${launch.command}: ${error.message}`));
      return;
    }

    child.on("error", error => {
      if (settled) return;
      if (terminating) return;
      finish(new Error(`Failed to start ${launch.command}: ${error.message}`));
    });

    child.stdin.on("error", () => {});
    child.stdout.on("error", () => {});
    child.stderr.on("error", () => {});

    const collect = chunks => chunk => {
      if (settled || terminating) return;
      outputBytes += chunk.length;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        terminate(new Error(`Output limit exceeded (${MAX_OUTPUT_BYTES} bytes)`));
        return;
      }
      chunks.push(chunk);
    };
    child.stdout.on("data", collect(stdout));
    child.stderr.on("data", collect(stderr));

    // Children may keep stdio open after the interpreter exits. Reap the
    // group on exit, before waiting for the last pipe to close.
    if (process.platform !== "win32") child.once("exit", () => stopGroup(child));
    child.once("close", (code, exitSignal) => {
      if (settled || terminating) return;
      if (code === 0 && !exitSignal) {
        finish(null, Buffer.concat(stdout).toString("utf8"));
        return;
      }
      const stderrText = Buffer.concat(stderr).toString("utf8").trim();
      const stdoutText = Buffer.concat(stdout).toString("utf8").trim();
      const detail = [stderrText, stdoutText].filter(Boolean).join("\n").slice(-4000);
      const status = `Process exited with code ${code}${exitSignal ? ` (signal ${exitSignal})` : ""}`;
      finish(new Error(detail ? `${status}: ${detail}` : status));
    });

    timer = setTimeout(() => terminate(timeoutError(limit)), limit);
    child.stdin.end(stdin, "utf8");
  });
}

module.exports = { runHost, hostReady };
