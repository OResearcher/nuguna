"use strict";
// Local, trusted-device storage for study tools. Only metadata and user-authored
// tool source are persisted; execution input/output and secrets never belong here.
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");

const STATE_FILE = "study-tools.json";
const STATE_VERSION = 1;
const MAX_SOURCE_BYTES = 64 * 1024;
const MAX_NAME_CHARS = 80;
const MAX_TOOLS = 200;
const MAX_HISTORY = 50;
const MAX_STATE_BYTES = 64 * 1024 * 1024;
const LANGUAGES = new Set(["python", "javascript"]);
const MODES = new Set(["off", "workspace", "full"]);
const APPROVALS = new Set(["always", "auto"]);
const POLICY_KEYS = ["mode", "python", "javascript", "approval"];
const TOOL_KEYS = ["id", "name", "language", "source"];
const HISTORY_KEYS = ["time", "language", "mode", "status"];
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const ID_PATTERN = /^[a-f0-9]{64}$/;
const STATUS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/;

function defaultPolicy() {
  return { mode: "off", python: true, javascript: true, approval: "always" };
}

function defaultState() {
  return { version: STATE_VERSION, policy: defaultPolicy(), tools: [], history: [] };
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function stateError(reason) {
  return new Error(`Invalid persisted study tools state: ${reason}`);
}

function validatePolicy(value, label = "policy") {
  if (!isPlainObject(value) || !hasExactKeys(value, POLICY_KEYS)) throw new Error(`Invalid ${label}`);
  if (typeof value.mode !== "string" || !MODES.has(value.mode)) throw new Error(`Invalid ${label}`);
  if (typeof value.python !== "boolean" || typeof value.javascript !== "boolean") throw new Error(`Invalid ${label}`);
  if (typeof value.approval !== "string" || !APPROVALS.has(value.approval)) throw new Error(`Invalid ${label}`);
  return { mode: value.mode, python: value.python, javascript: value.javascript, approval: value.approval };
}

function validateLanguage(value) {
  if (typeof value !== "string" || !LANGUAGES.has(value)) throw new Error("Invalid tool language");
  return value;
}

function validateName(value) {
  if (typeof value !== "string" || CONTROL_CHARS.test(value)) throw new Error("Invalid tool name");
  const name = value.trim();
  if (!name || name.length > MAX_NAME_CHARS) throw new Error("Invalid tool name");
  return name;
}

function validateSource(value) {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid tool source");
  if (Buffer.byteLength(value, "utf8") > MAX_SOURCE_BYTES) throw new Error("Tool source exceeds 64 KiB");
  return value;
}

function toolId(language, source) {
  return createHash("sha256").update(JSON.stringify([language, source]), "utf8").digest("hex");
}

function validateMode(value) {
  if (typeof value !== "string" || !MODES.has(value)) throw new Error("Invalid history mode");
  return value;
}

function validateTime(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) throw new Error("Invalid history time");
    return value;
  }
  if (typeof value === "string") {
    if (!value || value.length > 64 || CONTROL_CHARS.test(value) || !Number.isFinite(Date.parse(value))) {
      throw new Error("Invalid history time");
    }
    return value;
  }
  throw new Error("Invalid history time");
}

function validateStatus(value) {
  if (typeof value !== "string" || !STATUS_PATTERN.test(value)) throw new Error("Invalid history status");
  return value;
}

function validateTool(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, TOOL_KEYS)) throw stateError("tool");
  if (typeof value.id !== "string" || !ID_PATTERN.test(value.id)) throw stateError("tool id");
  const name = validateName(value.name);
  const language = validateLanguage(value.language);
  const source = validateSource(value.source);
  if (value.id !== toolId(language, source)) throw stateError("tool id mismatch");
  return { id: value.id, name, language, source };
}

function validateHistoryEntry(value, persisted = false) {
  if (persisted && (!isPlainObject(value) || !hasExactKeys(value, HISTORY_KEYS))) throw stateError("history");
  if (!isPlainObject(value)) throw new Error("Invalid history record");
  return {
    time: validateTime(value.time),
    language: validateLanguage(value.language),
    mode: validateMode(value.mode),
    status: validateStatus(value.status),
  };
}

function timeValue(entry) {
  return typeof entry.time === "number" ? entry.time : Date.parse(entry.time);
}

function newestFirst(entries) {
  return entries.slice().sort((left, right) => timeValue(right) - timeValue(left));
}

function validateState(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, ["version", "policy", "tools", "history"])) {
    throw stateError("schema");
  }
  if (value.version !== STATE_VERSION) throw stateError("version");
  let policy;
  try {
    policy = validatePolicy(value.policy, "persisted policy");
  } catch {
    throw stateError("policy");
  }
  if (!Array.isArray(value.tools) || value.tools.length > MAX_TOOLS) throw stateError("tools");
  const tools = [];
  const ids = new Set();
  for (const item of value.tools) {
    let tool;
    try {
      tool = validateTool(item);
    } catch {
      throw stateError("tool");
    }
    if (ids.has(tool.id)) throw stateError("duplicate tool id");
    ids.add(tool.id);
    tools.push(tool);
  }
  if (!Array.isArray(value.history) || value.history.length > MAX_HISTORY) throw stateError("history");
  const history = [];
  for (const item of value.history) {
    try {
      history.push(validateHistoryEntry(item, true));
    } catch {
      throw stateError("history");
    }
  }
  return { version: STATE_VERSION, policy, tools, history: newestFirst(history) };
}

function metadata(tool) {
  return { id: tool.id, name: tool.name, language: tool.language };
}

function createStore(dir) {
  if (typeof dir !== "string" || !dir.trim()) throw new TypeError("Store directory must be a non-empty path");
  const root = path.resolve(dir);
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(root, STATE_FILE);
  let queue = Promise.resolve();

  // All operations run one at a time so read-modify-write updates never race.
  function enqueue(task) {
    const result = queue.then(task);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  async function readState() {
    let stat;
    try {
      stat = await fs.promises.stat(file);
    } catch (error) {
      if (error && error.code === "ENOENT") return defaultState();
      throw error;
    }
    if (!stat.isFile()) throw stateError("not a file");
    if (stat.size > MAX_STATE_BYTES) throw stateError("too large");
    let raw;
    try {
      raw = await fs.promises.readFile(file, "utf8");
    } catch (error) {
      if (error && error.code === "ENOENT") return defaultState();
      throw error;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw stateError("not valid JSON");
    }
    return validateState(parsed);
  }

  async function writeState(state) {
    const data = `${JSON.stringify(state)}\n`;
    if (Buffer.byteLength(data, "utf8") > MAX_STATE_BYTES) throw new Error("Study tools state exceeds size limit");
    await fs.promises.mkdir(root, { recursive: true });
    const temp = path.join(root, `.${STATE_FILE}.${process.pid}.${randomUUID()}.tmp`);
    let handle = null;
    try {
      handle = await fs.promises.open(temp, "wx", 0o600);
      await handle.writeFile(data, "utf8");
      await handle.sync();
      await handle.close();
      handle = null;
      for (let attempt = 0; ; attempt += 1) {
        try {
          await fs.promises.rename(temp, file);
          break;
        } catch (error) {
          if (attempt >= 9 || !error || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
          await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
        }
      }
    } catch (error) {
      if (handle) {
        try {
          await handle.close();
        } catch {
          // Keep the original error.
        }
      }
      try {
        await fs.promises.unlink(temp);
      } catch {
        // The temporary file may not have been created or was already renamed.
      }
      throw error;
    }
  }

  return {
    async snapshot() {
      return enqueue(async () => {
        const { policy, tools, history } = await readState();
        return { ...policy, tools: tools.map(metadata), history };
      });
    },

    async getPolicy() {
      return enqueue(async () => {
        const state = await readState();
        return { ...state.policy };
      });
    },

    async setPolicy(policy) {
      return enqueue(async () => {
        const next = validatePolicy(policy);
        const state = await readState();
        state.policy = next;
        await writeState(state);
        return { ...next };
      });
    },

    async list() {
      return enqueue(async () => {
        const state = await readState();
        return state.tools.map(metadata);
      });
    },

    async get(id) {
      return enqueue(async () => {
        const state = await readState();
        if (typeof id !== "string") return null;
        const tool = state.tools.find((item) => item.id === id);
        return tool ? { ...tool } : null;
      });
    },

    async save(input) {
      return enqueue(async () => {
        if (!isPlainObject(input)) throw new Error("Invalid tool");
        const name = validateName(input.name);
        const language = validateLanguage(input.language);
        const source = validateSource(input.source);
        const id = toolId(language, source);
        const state = await readState();
        const existing = state.tools.find((item) => item.id === id);
        if (existing) return metadata(existing);
        if (state.tools.length >= MAX_TOOLS) throw new Error("Too many study tools");
        const tool = { id, name, language, source };
        state.tools.push(tool);
        await writeState(state);
        return metadata(tool);
      });
    },

    async remove(id) {
      return enqueue(async () => {
        const state = await readState();
        if (typeof id !== "string") return false;
        const index = state.tools.findIndex((item) => item.id === id);
        if (index < 0) return false;
        state.tools.splice(index, 1);
        await writeState(state);
        return true;
      });
    },

    async record(input) {
      return enqueue(async () => {
        const entry = validateHistoryEntry(input);
        const state = await readState();
        state.history = newestFirst([entry, ...state.history]).slice(0, MAX_HISTORY);
        await writeState(state);
        return { ...entry };
      });
    },

    async history() {
      return enqueue(async () => {
        const state = await readState();
        return state.history.map((entry) => ({ ...entry }));
      });
    },
  };
}

module.exports = { createStore, validatePolicy };
