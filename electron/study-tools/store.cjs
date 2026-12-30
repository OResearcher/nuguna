"use strict";
// Local, trusted-device storage for study tools. Only metadata and user-authored
// tool source are persisted; execution input/output and secrets never belong here.
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { normalize } = require("../../easyread/web/js/common/tool-schema.js");
const { normalizeLink, summary } = require("../../easyread/web/js/common/tool-contract.js");
const { readSkill, learnTool } = require("./learned-tool.cjs");

const STATE_FILE = "study-tools.json";
const FLOW_FILE = "study-flows.json";
const STATE_VERSION = 1;
const MAX_SOURCE_BYTES = 64 * 1024;
const MAX_NAME_CHARS = 80;
const MAX_CATEGORY_CHARS = 40;
const MAX_TOOLS = 200;
const MAX_HISTORY = 50;
const MAX_STATE_BYTES = 64 * 1024 * 1024;
const MIN_STEPS = 2;
const MAX_STEPS = 8;
const MAX_FLOWS = 100;
const MAX_FLOW_BYTES = 24 * 1024 * 1024; // 100 flows × 7 links × 24 pairs of field names and units
const LANGUAGES = new Set(["python", "javascript"]);
const MODES = new Set(["off", "workspace", "full"]);
const APPROVALS = new Set(["always", "auto"]);
const POLICY_KEYS = ["mode", "python", "javascript", "approval"];
const TOOL_KEYS = ["id", "name", "language", "source"];
const CHECKED_TOOL_KEYS = ["id", "name", "language", "source", "checks", "revision"];
const CHECKED_TOOL_BASE_KEYS = [...CHECKED_TOOL_KEYS, "baseId"];
const ORGANIZE_KEYS = ["favorite", "category", "disabled"];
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

// An empty category means uncategorized.
function validateCategory(value) {
  if (typeof value !== "string" || CONTROL_CHARS.test(value)) throw new Error("Invalid tool category");
  const category = value.trim();
  if (category.length > MAX_CATEGORY_CHARS) throw new Error("Invalid tool category");
  return category;
}

// The user's own arrangement. Defaults are left out, so a tool nobody has
// arranged keeps exactly the schema it was first saved with.
function organization({ favorite, category, disabled }) {
  return { ...(favorite ? { favorite: true } : {}), ...(category ? { category } : {}),
    ...(disabled ? { disabled: true } : {}) };
}

function validateSource(value) {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid tool source");
  if (Buffer.byteLength(value, "utf8") > MAX_SOURCE_BYTES) throw new Error("Tool source exceeds 64 KiB");
  return value;
}

function validateChecks(value) {
  if (!Number.isInteger(value) || value < 1 || value > 5) throw new Error("Invalid tool checks");
  return value;
}

function validateRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Invalid tool revision");
  return value;
}

function validateBaseId(value) {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) throw new Error("Invalid tool baseId");
  return value;
}

function toolId(language, source) {
  return createHash("sha256").update(JSON.stringify([language, source]), "utf8").digest("hex");
}

// The id a tool will have, once everything that identifies it is valid.
function identify({ name, language, source, checks, baseId }) {
  validateName(name);
  validateChecks(checks);
  if (baseId !== undefined) validateBaseId(baseId);
  return toolId(validateLanguage(language), validateSource(source));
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

// A form only helps typing an input. A damaged one is left out, so it can
// never lock the user out of the tool or the library.
function readableSchema(value, key) {
  try {
    return { [key]: normalize(value[key]) };
  } catch {
    return {};
  }
}

function validateTool(value) {
  if (!isPlainObject(value)) throw stateError("tool");
  const schemas = ["inputSchema", "outputSchema"].filter(key => Object.hasOwn(value, key));
  const hasChecks = Object.prototype.hasOwnProperty.call(value, "checks");
  const hasRevision = Object.prototype.hasOwnProperty.call(value, "revision");
  const hasBaseId = Object.prototype.hasOwnProperty.call(value, "baseId");
  const learned = Object.hasOwn(value, "skill");
  const checked = hasChecks || hasRevision || hasBaseId || learned;
  const arranged = ORGANIZE_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(value, key));
  const keys = !checked ? TOOL_KEYS : hasBaseId ? CHECKED_TOOL_BASE_KEYS : CHECKED_TOOL_KEYS;
  if (!hasExactKeys(value, [...keys, ...arranged, ...schemas, ...(learned ? ["skill"] : [])])) throw stateError("tool");
  const organized = organization(value);
  if (arranged.some((key) => value[key] !== organized[key])) throw stateError("tool");
  if (organized.category !== undefined && validateCategory(organized.category) !== organized.category)
    throw stateError("tool");
  const extras = Object.assign(organized, ...schemas.map(key => readableSchema(value, key)));
  if (typeof value.id !== "string" || !ID_PATTERN.test(value.id)) throw stateError("tool id");
  const name = validateName(value.name);
  const language = validateLanguage(value.language);
  const source = validateSource(value.source);
  if (value.id !== toolId(language, source)) throw stateError("tool id mismatch");
  if (!checked) return { id: value.id, name, language, source, ...extras };
  let checks;
  let revision;
  let baseId;
  try {
    checks = validateChecks(value.checks);
    revision = validateRevision(value.revision);
    if (hasBaseId) baseId = validateBaseId(value.baseId);
  } catch {
    throw stateError("tool");
  }
  const tool = { id: value.id, name, language, source, checks, revision };
  if (hasBaseId) tool.baseId = baseId;
  return { ...tool, ...extras, ...(learned && { skill: readSkill(value) }) };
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

function flowError(reason) {
  return new Error(`Invalid persisted study flows state: ${reason}`);
}

function validateSteps(value) {
  if (!Array.isArray(value) || value.length < MIN_STEPS || value.length > MAX_STEPS) throw new Error("Invalid flow steps");
  return Array.from(value, (id) => {
    if (typeof id !== "string" || !ID_PATTERN.test(id)) throw new Error("Invalid flow steps");
    return id;
  });
}

// A flow runs saved tools in order, each on the previous output. The same tool may repeat.
function validateFlow(value) {
  if (!isPlainObject(value)) throw new Error("Invalid flow");
  const flow = { name: validateName(value.name), steps: validateSteps(value.steps), checks: validateChecks(value.checks) };
  if (value.links !== undefined) {
    if (!Array.isArray(value.links) || value.links.length !== flow.steps.length - 1) throw new Error("Invalid tool link");
    const links = Array.from(value.links, link => link === null ? null : normalizeLink(link));
    if (links.some(Boolean)) flow.links = links;
  }
  return flow;
}

function flowId({ name, steps, links }) {
  const identity = links ? [name, steps, links] : [name, steps];
  return createHash("sha256").update(JSON.stringify(identity), "utf8").digest("hex");
}

function validateFlows(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, ["version", "flows"])) throw flowError("schema");
  if (value.version !== STATE_VERSION) throw flowError("version");
  if (!Array.isArray(value.flows) || value.flows.length > MAX_FLOWS) throw flowError("flows");
  const seen = new Set();
  const flows = value.flows.map((item) => {
    if (!isPlainObject(item) || !hasExactKeys(item, ["id", "name", "steps", "checks",
      ...(Object.hasOwn(item, "links") ? ["links"] : [])])) throw flowError("flow");
    let flow;
    try {
      flow = validateFlow(item);
    } catch {
      throw flowError("flow");
    }
    if (item.name !== flow.name || item.id !== flowId(flow) || seen.has(item.id)) throw flowError("flow id");
    seen.add(item.id);
    return { id: item.id, ...flow };
  });
  return { version: STATE_VERSION, flows };
}

function newestFirst(entries) {
  return entries.slice().sort((left, right) => timeValue(right) - timeValue(left));
}

function validateState(value) {
  // Written only while learning is on, so other libraries keep their original schema.
  const learning = isPlainObject(value) && Object.hasOwn(value, "learning");
  if (!isPlainObject(value) ||
      !hasExactKeys(value, ["version", "policy", "tools", "history", ...(learning ? ["learning"] : [])])) {
    throw stateError("schema");
  }
  if (learning && value.learning !== true) throw stateError("learning");
  if (value.version !== STATE_VERSION) throw stateError("version");
  let policy;
  try {
    policy = validatePolicy(value.policy, "persisted policy");
  } catch {
    throw stateError("policy");
  }
  if (!Array.isArray(value.tools) || value.tools.length > MAX_TOOLS) throw stateError("tools");
  const tools = [];
  const toolsById = new Map();
  for (const item of value.tools) {
    let tool;
    try {
      tool = validateTool(item);
    } catch {
      throw stateError("tool");
    }
    if (toolsById.has(tool.id)) throw stateError("duplicate tool id");
    toolsById.set(tool.id, tool);
    tools.push(tool);
  }
  for (const tool of tools) {
    if (tool.checks === undefined) continue;
    // Revisions strictly increase on every live edge, ruling out cycles in one pass.
    if (tool.baseId === undefined ? tool.revision !== 1 : tool.revision < 2) throw stateError("tool revision");
    const parent = toolsById.get(tool.baseId);
    if (parent && (parent.language !== tool.language || (parent.revision ?? 1) + 1 !== tool.revision))
      throw stateError("tool lineage");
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
  return { version: STATE_VERSION, policy, tools, history: newestFirst(history), ...(learning && { learning }) };
}

// What the agent may see. The user's arrangement is added only for the settings page.
function metadata(tool) {
  if (tool.checks === undefined) return { id: tool.id, name: tool.name, language: tool.language };
  const result = { id: tool.id, name: tool.name, language: tool.language, checks: tool.checks, revision: tool.revision };
  if (tool.baseId !== undefined) result.baseId = tool.baseId;
  return result;
}

function nextRevision(base) {
  const revision = base.revision === undefined ? 1 : base.revision;
  if (!Number.isSafeInteger(revision) || revision >= Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid tool revision");
  }
  return revision + 1;
}

function hasBaseCycle(tools, id, baseId) {
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const seen = new Set();
  let current = baseId;
  while (current !== undefined) {
    if (current === id || seen.has(current)) return true;
    seen.add(current);
    const tool = byId.get(current);
    current = tool ? tool.baseId : undefined;
  }
  return false;
}

// Puts a tool into the state, or finds the one already there. It throws exactly
// when saving would, so the same rules can be asked before any code runs.
function place(state, input) {
  const placed = placeTool(state, input);
  // Re-verifying identical code must preserve user-entered units and forms.
  for (const key of ["inputSchema", "outputSchema"]) {
    if (input[key] == null || placed.tool[key]) continue;
    placed.tool[key] = normalize(input[key]);
    placed.changed = true;
  }
  return placed;
}

function placeTool(state, input) {
  if (!isPlainObject(input)) throw new Error("Invalid tool");
  const name = validateName(input.name);
  const language = validateLanguage(input.language);
  const source = validateSource(input.source);
  const hasChecks = input.checks !== undefined;
  const hasBaseId = input.baseId !== undefined;
  if (hasBaseId && !hasChecks) throw new Error("Invalid tool baseId");
  const checks = hasChecks ? validateChecks(input.checks) : undefined;
  const baseId = hasBaseId ? validateBaseId(input.baseId) : undefined;
  const id = toolId(language, source);
  const existing = state.tools.find((item) => item.id === id);
  // Re-adding a deleted parent must not corrupt its surviving descendants.
  const checkChildren = (number) => {
    if (state.tools.some(item => item.baseId === id && item.revision !== number + 1))
      throw new Error("Cannot reparent a tool with revisions");
  };
  if (!hasChecks) {
    if (existing) return { tool: existing, changed: false };
    checkChildren(1);
    if (state.tools.length >= MAX_TOOLS) throw new Error("Too many study tools");
    const tool = { id, name, language, source };
    state.tools.push(tool);
    return { tool, changed: true };
  }
  if (existing && existing.checks !== undefined && existing.baseId === baseId) {
    return { tool: existing, changed: false };
  }
  let base;
  if (baseId !== undefined) {
    base = state.tools.find((item) => item.id === baseId);
    if (!base) throw new Error("Invalid tool baseId: base tool not found");
    if (base.language !== language) throw new Error("Invalid tool baseId: base language differs");
    if (hasBaseCycle(state.tools, id, baseId)) throw new Error("Invalid tool baseId: cycle");
  }
  if (existing?.checks !== undefined) {
    if (baseId !== undefined && existing.baseId !== baseId) throw new Error("Conflicting tool baseId");
    return { tool: existing, changed: false };
  }
  if (!existing && state.tools.length >= MAX_TOOLS) throw new Error("Too many study tools");
  const revision = base ? nextRevision(base) : 1;
  checkChildren(revision);
  const tool = existing ?? { id, name, language, source };
  tool.checks = checks;
  tool.revision = revision;
  if (baseId !== undefined) tool.baseId = baseId;
  if (!existing) state.tools.push(tool);
  return { tool, changed: true };
}

// One JSON file, read through its validator and replaced as a whole or not at all.
function stateFile(root, name, { maxBytes, empty, validate, error }) {
  const file = path.join(root, name);

  async function read() {
    let stat;
    try {
      stat = await fs.promises.stat(file);
    } catch (cause) {
      if (cause && cause.code === "ENOENT") return empty();
      throw cause;
    }
    if (!stat.isFile()) throw error("not a file");
    if (stat.size > maxBytes) throw error("too large");
    let raw;
    try {
      raw = await fs.promises.readFile(file, "utf8");
    } catch (cause) {
      if (cause && cause.code === "ENOENT") return empty();
      throw cause;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw error("not valid JSON");
    }
    return validate(parsed);
  }

  async function write(state) {
    const data = `${JSON.stringify(state)}\n`;
    if (Buffer.byteLength(data, "utf8") > maxBytes) throw new Error("Study tools state exceeds size limit");
    await fs.promises.mkdir(root, { recursive: true });
    const temp = path.join(root, `.${name}.${process.pid}.${randomUUID()}.tmp`);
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
        } catch (cause) {
          if (attempt >= 9 || !cause || !["EPERM", "EACCES", "EBUSY"].includes(cause.code)) throw cause;
          await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
        }
      }
    } catch (cause) {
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
      throw cause;
    }
  }

  return { read, write };
}

function createStore(dir) {
  if (typeof dir !== "string" || !dir.trim()) throw new TypeError("Store directory must be a non-empty path");
  const root = path.resolve(dir);
  fs.mkdirSync(root, { recursive: true });
  let queue = Promise.resolve();
  // The last removed tool and its position, kept only in memory for one undo.
  let removed = null;

  // All operations run one at a time so read-modify-write updates never race.
  function enqueue(task) {
    const result = queue.then(task);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  const { read: readState, write: writeState } = stateFile(root, STATE_FILE,
    { maxBytes: MAX_STATE_BYTES, empty: defaultState, validate: validateState, error: stateError });
  // Flows live in their own file: damage or a change of format there never reaches the tools.
  const { read: readFlows, write: writeFlows } = stateFile(root, FLOW_FILE,
    { maxBytes: MAX_FLOW_BYTES, empty: () => ({ version: STATE_VERSION, flows: [] }), validate: validateFlows, error: flowError });

  return {
    async snapshot({ contracts = false, forms = false } = {}) {
      return enqueue(async () => {
        const { policy, tools, history, learning } = await readState();
        return { ...policy, ...(learning && { learning }), tools: tools.map(tool => ({ ...metadata(tool), ...organization(tool),
          ...(tool.skill && { skill: tool.skill }),
          ...(contracts && summary(tool)),
          // What the form asks for, for the AI that fills it in. Never example values.
          ...(forms && tool.inputSchema && { inputs: tool.inputSchema.fields }) })), history,
          canUndoRemove: removed !== null && !tools.some(tool => tool.id === removed.tool.id) };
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

    // Turning it off keeps what was learned. Only the user's settings may call this.
    async setLearning(enabled) {
      return enqueue(async () => {
        if (typeof enabled !== "boolean") throw new Error("Invalid learning setting");
        const state = await readState();
        if (enabled === (state.learning === true)) return enabled;
        if (enabled) state.learning = true;
        else delete state.learning;
        await writeState(state);
        return enabled;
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
        const state = await readState();
        const { tool, changed } = place(state, input);
        if (changed) await writeState(state);
        return metadata(tool);
      });
    },

    // Settings are read in the same turn as the write, so a tool never slips in
    // after the user turned learning or its language off.
    async learn(input) {
      return enqueue(async () => {
        const state = await readState();
        const { tool, changed } = learnTool(state, input, { identify, place, removedId: removed?.tool.id });
        if (changed) await writeState(state);
        return metadata(tool);
      });
    },

    // Rejects whatever save would reject, without writing.
    async checkSave(input) {
      return enqueue(async () => { place(await readState(), input); });
    },

    async remove(id) {
      return enqueue(async () => {
        const state = await readState();
        if (typeof id !== "string") return false;
        const index = state.tools.findIndex((item) => item.id === id);
        if (index < 0) return false;
        const [tool] = state.tools.splice(index, 1);
        await writeState(state);
        removed = { tool, index };
        return true;
      });
    },

    async undoRemove() {
      return enqueue(async () => {
        if (!removed) throw new Error("No removed tool to restore");
        const state = await readState();
        const { tool, index } = removed;
        if (state.tools.some((item) => item.id === tool.id)) throw new Error("The removed tool was saved again");
        if (state.tools.length >= MAX_TOOLS) throw new Error("Too many study tools");
        state.tools.splice(index, 0, tool);
        try {
          validateState(state);
        } catch {
          // Its base may have been removed and saved again with another revision.
          throw new Error("Cannot restore a tool whose base has changed");
        }
        await writeState(state);
        removed = null;
        return { ...metadata(tool), ...organization(tool) };
      });
    },

    async organize(id, input) {
      return enqueue(async () => {
        if (!isPlainObject(input) || typeof input.favorite !== "boolean" || typeof input.disabled !== "boolean")
          throw new Error("Invalid tool organization");
        const next = organization({ ...input, category: validateCategory(input.category) });
        const state = await readState();
        const tool = state.tools.find((item) => item.id === id);
        if (!tool) throw new Error("Tool not found");
        if (input.units !== undefined) {
          // Only annotate verified fields. The caller cannot replace the shape.
          const schema = tool.outputSchema;
          if (!schema || !Array.isArray(input.units) || input.units.length !== schema.fields.length)
            throw new Error("Invalid output units");
          schema.fields.forEach((field, i) => {
            delete field.unit;
            if (input.units[i] !== null) field.unit = input.units[i];
          });
          tool.outputSchema = normalize(schema);
        }
        if (input.units !== undefined || ORGANIZE_KEYS.some((key) => tool[key] !== next[key])) {
          for (const key of ORGANIZE_KEYS) delete tool[key];
          Object.assign(tool, next);
          await writeState(state);
        }
        return { ...metadata(tool), ...next };
      });
    },

    // null removes the form. Returns the same detail as get.
    async setInputSchema(id, schema) {
      return enqueue(async () => {
        if (schema === undefined) throw new Error("Missing input schema");
        const next = schema === null ? undefined : normalize(schema);
        const state = await readState();
        const tool = state.tools.find((item) => item.id === id);
        if (!tool) throw new Error("Tool not found");
        if (next) tool.inputSchema = next;
        else delete tool.inputSchema;
        await writeState(state);
        return { ...tool };
      });
    },

    // Every step's tool in order from one read, so a flow never mixes two states of the library.
    // A missing tool is null; a disabled one is returned as it is.
    async getSteps(steps) {
      return enqueue(async () => {
        if (!Array.isArray(steps) || steps.length > MAX_STEPS) throw new Error("Invalid flow steps");
        const { tools } = await readState();
        return Array.from(steps, (id) => {
          const tool = tools.find((item) => item.id === id);
          return tool ? { ...tool } : null;
        });
      });
    },

    async listFlows() {
      return enqueue(async () => (await readFlows()).flows);
    },

    async saveFlow(input) {
      return enqueue(async () => {
        const flow = validateFlow(input);
        const { tools } = await readState();
        for (const step of flow.steps) {
          const tool = tools.find((item) => item.id === step);
          if (!tool) throw new Error("Flow tool not found");
          if (tool.disabled) throw new Error("Flow tool is disabled");
        }
        const state = await readFlows();
        const saved = { id: flowId(flow), ...flow };
        const index = state.flows.findIndex((item) => item.id === saved.id);
        // Different mappings must never silently replace an existing flow.
        if (index >= 0 && state.flows[index].checks === saved.checks) return saved;
        if (index >= 0) state.flows[index] = saved;
        else {
          if (state.flows.length >= MAX_FLOWS) throw new Error("Too many study flows");
          state.flows.push(saved);
        }
        await writeFlows(state);
        return saved;
      });
    },

    async removeFlow(id) {
      return enqueue(async () => {
        const state = await readFlows();
        const flows = state.flows.filter((item) => item.id !== id);
        if (flows.length === state.flows.length) return false;
        await writeFlows({ ...state, flows });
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

module.exports = { createStore, toolId, validatePolicy, validateFlow, metadata };
