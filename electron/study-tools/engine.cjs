"use strict";
const { createHash } = require("node:crypto");
const { validatePolicy } = require("./store.cjs");

const limit = 64 * 1024;
const languages = ["python", "javascript"];
const listFields = ["query", "offset", "limit"];
const listLimits = { query: 80, defaultLimit: 20, maxLimit: 25 };

function listOptions(work) {
  let query = "";
  if (work.query !== undefined) {
    if (typeof work.query !== "string") throw new Error("query must be text");
    query = work.query.trim();
    if ([...query].length > listLimits.query) throw new Error(`query is too long; at most ${listLimits.query} characters`);
  }
  const offset = work.offset === undefined ? 0 : work.offset;
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("offset must be an integer of at least 0 within the safe range");
  const limit = work.limit === undefined ? listLimits.defaultLimit : work.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > listLimits.maxLimit)
    throw new Error(`limit must be an integer from 1 to ${listLimits.maxLimit}`);
  return { query: query.toLowerCase(), offset, limit };
}

function listTools(tools, { query, offset, limit }) {
  const found = query
    ? tools.filter(tool => tool.name.toLowerCase().startsWith(query) || tool.id.toLowerCase().startsWith(query) ||
        tool.language.toLowerCase().includes(query))
    : tools;
  const total = found.length;
  const page = found.slice(offset, offset + limit);
  const next = offset + page.length;
  return { tools: page, total, offset, nextOffset: next < total ? next : null };
}

function elevates(old, next) {
  return next.mode !== "off" && (old.mode === "off" || (next.mode === "full" && old.mode !== "full") ||
    (next.approval === "auto" && old.approval !== "auto") || languages.some(k => next[k] && !old[k]));
}

function checked(program, policy) {
  if (!program || !languages.includes(program.language) || !policy[program.language]) throw new Error("Language disabled");
  if (typeof program.source !== "string" || !program.source.trim() || program.source.includes("\0") ||
      Buffer.byteLength(program.source) > limit)
    throw new Error("Invalid program source");
  return { language: program.language, source: program.source };
}

// Only a successful run of this exact source in this session and policy
// permits saving. A saved program never carries its original permissions.
function key(work, code) {
  return createHash("sha256").update(JSON.stringify([work.paper, work.session, code.language, code.source])).digest("hex");
}
function createEngine({ store, workspace, host, confirm, enabled = () => true }) {
  const active = new Map(), verified = new Map();
  let changing = false, revision = 0;
  function stop() {
    revision++;
    verified.clear();
    for (const job of active.keys()) job.abort();
  }
  async function settings(request = {}) {
    const { action = "get", policy, id } = request;
    if (action === "stop") stop();
    else if (action === "set") {
      const next = validatePolicy(policy);
      if (changing) throw new Error("Permission change in progress");
      changing = true;
      const version = revision;
      try {
        const old = await store.getPolicy();
        if (enabled() && (!elevates(old, next) || await confirm({ policy: next })) && enabled() && version === revision) {
          stop();
          await store.setPolicy(next);
        }
      } finally { changing = false; }
    } else if (action === "remove") {
      if (typeof id !== "string" || !id) throw new Error("Missing tool id");
      for (const [job, toolId] of active) if (toolId === id) job.abort();
      await store.remove(id);
    } else if (action !== "get") throw new Error("Unknown settings operation");
    return { ...await store.snapshot(), running: active.size };
  }

  async function execute(work, external, pending = async () => true) {
    const version = revision;
    let status = "denied", policy, code, controller;
    try {
      if (!enabled() || changing || external.aborted || !work.session || !work.paper) throw new Error("Program unavailable");
      if (work.action === "list") {
        const options = listOptions(work);
        const { tools, mode, approval, python, javascript } = await store.snapshot();
        if (version !== revision || changing || external.aborted) throw new Error("Program cancelled");
        const current = { mode, approval, python, javascript };
        const allowed = mode === "off" ? [] : tools.filter(t => current[t.language]);
        return { ok: true, text: JSON.stringify({ ...current, ...listTools(allowed, options) }) };
      }
      const extra = listFields.filter(field => work[field] !== undefined);
      if (extra.length) throw new Error(`${extra.join(", ")} can only be used with action "list"`);
      policy = await store.getPolicy();
      if (policy.mode === "off") throw new Error("Programs disabled. Use built-in board tools.");
      if (!["run", "save"].includes(work.action)) throw new Error("Invalid action");
      if (work.toolId && (work.source || work.action !== "run")) throw new Error("Ambiguous tool request");
      if (work.action === "run") {
        if (active.size >= 2) throw new Error("Program capacity reached. Try again later.");
        controller = new AbortController();
        active.set(controller, work.toolId);
      }
      code = checked(work.toolId ? await store.get(work.toolId) : work, policy);
      // Approval and both adapters consume the same snapshot of the JSON request.
      const json = JSON.stringify(work.input ?? null);
      if (Buffer.byteLength(json) > limit) throw new Error("Input too large");
      const input = JSON.parse(json);
      const check = () => {
        if (changing || version !== revision || !enabled() || external.aborted || controller?.signal.aborted)
          throw new Error("Program cancelled");
      };
      check();
      const digest = key(work, code);
      if (work.action === "save") {
        if (!verified.has(digest)) throw new Error("Run this source successfully in this session before saving");
        if (!await pending()) throw new Error("Request expired");
        check();
        const meta = await store.save({ ...code, name: work.name });
        verified.delete(digest);
        return { ok: true, text: JSON.stringify(meta) };
      }
      // The room owns the request deadline. Adapter time starts after approval.
      const signal = AbortSignal.any([external, controller.signal]);
      if (policy.approval === "always" && !await confirm({ policy, ...code, paper: work.paper, input, signal }))
        throw new Error("Permission declined");
      check();
      if (signal.aborted || !await pending()) throw new Error("Request expired");
      check();
      signal.throwIfAborted();
      status = "failed";
      const run = policy.mode === "workspace" ? workspace : host;
      const text = await run({ ...code, input, signal, timeoutMs: 20000 });
      check();
      signal.throwIfAborted();
      if (typeof text !== "string" || Buffer.byteLength(text) > limit) throw new Error("Invalid or oversized program output");
      if (!work.toolId) {
        verified.set(digest, true);
        if (verified.size > 128) verified.delete(verified.keys().next().value);
      }
      status = "success";
      return { ok: true, text };
    } catch (error) {
      if (controller?.signal.aborted || external.aborted) status = "cancelled";
      return { ok: false, text: String(error.message || error).slice(0, 4096) };
    } finally {
      if (controller) active.delete(controller);
      if (policy && work.action === "run" && languages.includes(code?.language || work.language)) {
        await store.record({ time: Date.now(), language: code?.language || work.language, mode: policy.mode, status })
          .catch(() => console.warn("Could not save program history"));
      }
    }
  }
  return { settings, execute, stop };
}
module.exports = { createEngine };
