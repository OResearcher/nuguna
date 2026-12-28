// Full-access host execution adapter for study tools.
// Callers must require explicit, trusted-user full host access before using
// this module; workspace execution must use a restricted adapter instead.
const { spawn } = require("child_process");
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

// Rewrite relative ESM specifiers to file URLs so that data: URL modules can
// still import sibling files from the private cwd. require() already resolves
// relative to cwd via createRequire.
function rewriteRelativeEsmSpecifiers(source, cwd, pathModule, toFileUrl) {
  const resolve = specifier => toFileUrl(pathModule.resolve(cwd, specifier)).href;
  const identStart = /[A-Za-z_$]/;
  const identPart = /[A-Za-z0-9_$]/;
  const keywords = new Set(["return", "throw", "case", "delete", "void", "typeof", "in", "of", "new", "else", "do", "yield", "await"]);
  const regexBefore = new Set(["", "(", "[", "{", ",", ";", ":", "=", "!", "?", "&", "|", "+", "-", "*", "%", "^", "~", "<", ">"]);
  let out = "";
  let i = 0;
  let expectSpecifier = false;
  let lastSignificant = "";
  let lastWord = "";
  const skipComment = start => {
    if (source[start + 1] === "/") {
      const end = source.indexOf("\n", start + 2);
      return end === -1 ? source.length : end + 1;
    }
    const end = source.indexOf("*/", start + 2);
    return end === -1 ? source.length : end + 2;
  };
  const skipQuoted = (start, quote) => {
    let j = start + 1;
    while (j < source.length) {
      if (source[j] === "\\") { j += 2; continue; }
      if (source[j] === quote) return j + 1;
      j++;
    }
    return source.length;
  };
  const skipRegex = start => {
    let j = start + 1;
    let inClass = false;
    while (j < source.length) {
      const c = source[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) {
        j++;
        while (j < source.length && /[A-Za-z]/.test(source[j])) j++;
        return j;
      } else if (c === "\n" || c === "\r") return start + 1;
      j++;
    }
    return source.length;
  };
  while (i < source.length) {
    const ch = source[i];
    if (expectSpecifier) {
      if (/\s/.test(ch)) { out += ch; i++; continue; }
      if (ch === "/" && (source[i + 1] === "/" || source[i + 1] === "*")) {
        const end = skipComment(i);
        out += source.slice(i, end);
        i = end;
        continue;
      }
      if (ch === "(") { out += ch; i++; continue; }
      if (ch === "'" || ch === '"') {
        const end = skipQuoted(i, ch);
        const literal = source.slice(i, end);
        const closed = literal.length >= 2 && literal.endsWith(ch);
        const content = closed ? literal.slice(1, -1) : literal.slice(1);
        if (content.startsWith("./") || content.startsWith("../")) out += JSON.stringify(resolve(content));
        else out += literal;
        i = end;
        expectSpecifier = false;
        lastSignificant = '"';
        lastWord = "";
        continue;
      }
      expectSpecifier = false;
    }
    if (/\s/.test(ch)) { out += ch; i++; continue; }
    if (ch === "/" && (source[i + 1] === "/" || source[i + 1] === "*")) {
      const end = skipComment(i);
      out += source.slice(i, end);
      i = end;
      continue;
    }
    if (ch === "/" && (regexBefore.has(lastSignificant) || keywords.has(lastWord))) {
      const end = skipRegex(i);
      out += source.slice(i, end);
      i = end;
      lastSignificant = "a";
      lastWord = "";
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = skipQuoted(i, ch);
      out += source.slice(i, end);
      i = end;
      lastSignificant = '"';
      lastWord = "";
      continue;
    }
    if (ch === "`") {
      let j = i + 1;
      let depth = 0;
      while (j < source.length) {
        const c = source[j];
        if (c === "\\") { j += 2; continue; }
        if (c === "`" && depth === 0) { j++; break; }
        if (c === "$" && source[j + 1] === "{") { depth++; j += 2; continue; }
        if (c === "}" && depth > 0) { depth--; j++; continue; }
        j++;
      }
      out += source.slice(i, j);
      i = j;
      lastSignificant = "`";
      lastWord = "";
      continue;
    }
    if (identStart.test(ch)) {
      let j = i + 1;
      while (j < source.length && identPart.test(source[j])) j++;
      const word = source.slice(i, j);
      out += word;
      i = j;
      if ((word === "import" || word === "from") && lastSignificant !== ".") expectSpecifier = true;
      lastSignificant = "a";
      lastWord = word;
      continue;
    }
    out += ch;
    i++;
    lastSignificant = ch;
    lastWord = "";
  }
  return out;
}

const JS_BOOTSTRAP = [
  "(async () => {",
  "  const { createRequire } = require('node:module');",
  "  const path = require('node:path');",
  "  const { pathToFileURL } = require('node:url');",
  "  const rewriteRelativeEsmSpecifiers = " + rewriteRelativeEsmSpecifiers.toString() + ";",
  "  let raw = '';",
  "  process.stdin.setEncoding('utf8');",
  "  for await (const chunk of process.stdin) raw += chunk;",
  "  const payload = JSON.parse(raw);",
  "  const original = typeof payload.source === 'string' ? payload.source : '';",
  "  globalThis.inputData = Object.prototype.hasOwnProperty.call(payload, 'input') ? payload.input : null;",
  "  const cwd = process.cwd();",
  "  globalThis.require = createRequire(path.join(cwd, 'study-tool.cjs'));",
  "  globalThis.__dirname = cwd;",
  "  globalThis.__filename = path.join(cwd, 'study-tool.cjs');",
  "  globalThis.module = { exports: {} };",
  "  globalThis.exports = globalThis.module.exports;",
  "  const source = rewriteRelativeEsmSpecifiers(original, cwd, path, pathToFileURL);",
  "  const url = 'data:text/javascript;base64,' + Buffer.from(source + '\\n//# sourceURL=study-tool.js\\n', 'utf8').toString('base64');",
  "  await import(url);",
  "})().catch(error => {",
  "  const text = String(error && error.stack ? error.stack : error);",
  "  console.error(text.replace(/data:text\\/javascript;base64,[A-Za-z0-9+/=]+/g, 'study-tool.js'));",
  "  process.exitCode = 1;",
  "});",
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

function runTaskkill(pid) {
  const root = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  const executable = path.join(root, "System32", "taskkill.exe");
  return new Promise(resolve => {
    let taskkill;
    try {
      taskkill = spawn(executable, ["/pid", String(pid), "/T", "/F"], {
        shell: false,
        windowsHide: true,
        stdio: "ignore",
        env: hostEnvironment(),
      });
    } catch {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      try { taskkill.kill("SIGKILL"); } catch { /* already gone */ }
      finish();
    }, 2000);
    taskkill.once("error", finish);
    taskkill.once("close", finish);
  });
}

async function killProcessTree(child) {
  if (!child) return;
  if (child.exitCode !== null || child.signalCode !== null) {
    destroyStreams(child);
    return;
  }
  if (process.platform === "win32" && child.pid) {
    await runTaskkill(child.pid);
    if (child.exitCode === null && child.signalCode === null) {
      try { child.kill("SIGKILL"); } catch { /* already gone */ }
      await waitForClose(child, 1500);
    }
    destroyStreams(child);
    return;
  }
  if (child.pid) {
    try { process.kill(-child.pid, "SIGKILL"); }
    catch {
      try { child.kill("SIGKILL"); } catch { /* already gone */ }
    }
  } else {
    try { child.kill("SIGKILL"); } catch { /* already gone */ }
  }
  await waitForClose(child, 1500);
  destroyStreams(child);
}

async function runHost({ language, source, input, cwd, signal, timeoutMs } = {}) {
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

  const launch = commandFor(language);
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
        env: hostEnvironment(),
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

module.exports = { runHost };
