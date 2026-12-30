"use strict";
const { createHash, randomUUID } = require("node:crypto");
const { validatePolicy, metadata } = require("./store.cjs");
const { validateCases, verifyCases } = require("./verify.cjs");
const { recommendTools } = require("./recommend.cjs");
const { createFlows } = require("./flow.cjs");
const { createArtifacts } = require("./artifact.cjs");
const { infer, normalize, matches } = require("../../easyread/web/js/common/tool-schema.js");
const { split } = require("../../easyread/web/js/study/board-picture.js");

const limit = 64 * 1024;
const languages = ["python", "javascript"];
const listFields = ["query", "offset", "limit"];
const languageNames = { python: "Python", javascript: "Node.js" };
// Previews include those waiting for a window. An open experiment counts until it is closed.
const capacity = { program: 2, preview: 8, experiment: 4 };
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

// The AI has to know what a tool takes before it can use it. The backend cuts
// long replies, so a form that does not fit is left out whole.
function withInputs(tools, forms) {
  let room = 18000 - JSON.stringify(tools).length;
  return tools.map(tool => {
    const inputs = forms.get(tool.id), size = inputs ? JSON.stringify(inputs).length + 10 : 0;
    if (!size || size > room) return tool;
    room -= size;
    return { ...tool, inputs };
  });
}

// A lesson keeps a picture as it is, so a broken one becomes the reason for the AI to fix.
function checkedPicture(text) {
  if (!text.includes('"picture"')) return text;
  let value;
  try { value = JSON.parse(text); } catch { return text; }
  try { split(value); return text; }
  catch (error) { return JSON.stringify({ ...value, picture: { problem: error.message.slice(0, 400) } }); }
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
function createEngine({ store, workspace, host, experiments, confirm, installed = async () => true, enabled = () => true }) {
  // A proof holds how many examples passed and the form they share, never the examples.
  // Zero checks means a successful ordinary run. Only verify can grant a positive count.
  const active = new Map(), proofs = new Map(), busySources = new Set();
  let changing = false, revision = 0;
  function begin(version = revision, kind = "program") {
    const controller = new AbortController(), ids = new Set();
    const job = { controller, ids, version, kind, finish: () => active.delete(controller) };
    check(job);
    if ([...active.values()].filter(other => other.kind === kind).length >= capacity[kind])
      throw new Error("Program capacity reached. Try again later.");
    active.set(controller, job);
    return job;
  }
  function check(job) {
    if (changing || job.version !== revision || !enabled() || job.controller.signal.aborted)
      throw new Error("Program cancelled");
  }
  function abort(id) {
    for (const job of active.values()) if (job.ids.has(id)) job.controller.abort();
  }
  // Full access needs the language on this computer. Without it, run where every
  // saved tool was checked: the offline workspace can do less, never more.
  async function place(policy, language) {
    if (policy.mode !== "full" || await installed(language)) return policy;
    return { ...policy, mode: "workspace", missing: language };
  }
  async function run(policy, code, input, signal) {
    const adapter = policy.mode === "workspace" ? workspace : host;
    const text = await adapter({ ...code, input, signal, timeoutMs: 20000 });
    if (typeof text !== "string" || Buffer.byteLength(text) > limit) throw new Error("Invalid or oversized program output");
    return text;
  }
  async function record(language, mode, status) {
    await store.record({ time: Date.now(), language, mode, status })
      .catch(() => console.warn("Could not save program history"));
  }
  const flows = createFlows({ store, begin, check, abort, checked, confirm, place, run, record });
  const artifacts = createArtifacts({ store, begin, check, confirm, record, windows: experiments });
  function stop() {
    revision++;
    proofs.clear();
    for (const job of active.keys()) job.abort();
  }
  // Runs a saved tool only: whatever source the request carries is never read.
  async function tryTool({ id, input, expectedMode, live }) {
    if (typeof id !== "string" || !id) throw new Error("Missing tool id");
    return perform({ action: "run", toolId: id, input, expectedMode, live }, new AbortController().signal);
  }
  // The renderer may pause between verification and saving. Keep only a
  // short-lived digest of the exact draft in the existing bounded proof cache.
  function draftKey({ name, baseId, cases, inputSchema }) {
    return createHash("sha256").update(JSON.stringify([name, baseId, cases, inputSchema])).digest("hex");
  }
  async function verifyDraft(request) {
    const { language, source, name, cases, baseId, inputSchema } = request;
    const version = revision, signal = new AbortController().signal;
    const code = { session: "settings:" + randomUUID(), language, source };
    let schema = null;
    try {
      if (inputSchema != null) {
        schema = normalize(inputSchema);
        const misfit = validateCases(cases).findIndex(({ input }) => !matches(schema, input));
        if (misfit >= 0) throw new Error(`Example ${misfit + 1} does not fit the input form`);
      }
      // Refuse a save that cannot succeed before asking to run anything.
      await store.checkSave({ language, source, name, baseId, checks: 1 });
    } catch (error) {
      return { ok: false, text: String(error.message || error).slice(0, 4096) };
    }
    if (version !== revision) return { ok: false, text: "Program cancelled" };
    const verified = await perform({ ...code, action: "verify", cases }, signal, undefined, request.action === "verifyDraft");
    if (!verified.ok) return verified;
    if (JSON.parse(verified.text).failedCase) return { ok: false, text: verified.text };
    if (version !== revision) return { ok: false, text: "Program cancelled" };
    const proof = proofs.get(key(code, code));
    if (!proof) return { ok: false, text: "Verification expired" };
    if (schema) proof.inputSchema = schema;
    proof.draft = draftKey(request);
    proof.expires = Date.now() + 10 * 60 * 1000;
    return { ...verified, ticket: code.session };
  }
  async function saveDraft(request) {
    const { language, source, name, baseId, ticket } = request;
    const code = { language, source, session: ticket };
    const digest = key(code, code), proof = proofs.get(digest);
    if (!proof?.draft || proof.expires <= Date.now() || proof.draft !== draftKey(request))
      return { ok: false, text: "Verification expired" };
    // Claim before the first await. A concurrent duplicate must not remove
    // the proof while the accepted save is waiting for the store.
    delete proof.draft;
    try {
      return await perform({ ...code, action: "save", name, baseId, requireVerified: true }, new AbortController().signal);
    } finally { proofs.delete(digest); }
  }
  async function settings(request = {}) {
    const { action = "get", policy, id } = request;
    if (action === "flowCatalog") return store.snapshot({ contracts: true });
    if (action === "planCandidates") {
      const { task } = request;
      if (typeof task !== "string" || !task.trim() || [...task].length > 1200) throw new Error("Invalid task");
      const snapshot = await store.snapshot({ contracts: true });
      const allowed = languages.filter(lang => snapshot.mode !== "off" && snapshot[lang]);
      const tools = snapshot.tools.filter(tool => !tool.disabled && allowed.includes(tool.language))
        .map(tool => ({ ...metadata(tool), ...(tool.inputs && { inputs: tool.inputs }), ...(tool.outputs && { outputs: tool.outputs }) }));
      const ids = new Set(recommendTools(tools, task, 10).map(tool => tool.id));
      const byId = new Map(tools.map(tool => [tool.id, tool]));
      return { languages: allowed, matches: ids.size,
        tools: [...ids].map(id => byId.get(id)).concat(tools.filter(tool => !ids.has(tool.id))) };
    }
    if (["listFlows", "flowDetail", "verifyAndSaveFlow", "verifyPlanTool", "tryFlow", "removeFlow"].includes(action))
      return flows.settings(request);
    if (action === "openArtifact") return artifacts.open(request.artifact);
    if (action === "tryTool") return tryTool(request);
    if (action === "verifyDraft") return verifyDraft(request);
    if (action === "saveDraft") return saveDraft(request);
    if (action === "verifyAndSave") {
      const result = await verifyDraft(request);
      return result.ok ? saveDraft({ ...request, ticket: result.ticket }) : result;
    }
    if (action === "detail") {
      const tool = await store.get(id);
      if (!tool) throw new Error("Tool not found");
      return tool;
    }
    if (action === "setInputSchema") return store.setInputSchema(id, request.inputSchema);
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
      abort(id);
      await store.remove(id);
    } else if (action === "undoRemove") {
      await store.undoRemove();
    } else if (action === "organize") {
      const { favorite, category, disabled, units } = request;
      await store.organize(id, { favorite, category, disabled, units });
      // Any later run reads the disabled tool, so only runs already started need stopping.
      if (disabled) abort(id);
    } else if (action !== "get") throw new Error("Unknown settings operation");
    return { ...await store.snapshot(), running: active.size };
  }

  // Requests from a workbook. Only the settings page may run without one.
  async function execute(work, external, pending) {
    if (!work.session || !work.paper) return { ok: false, text: "Program unavailable" };
    if (work.kind === "artifact") return artifacts.preview(work, external, pending);
    return perform(work, external, pending);
  }

  async function perform(work, external, pending = async () => true, reportFailedCase = false) {
    const version = revision;
    const verifying = work.action === "verify";
    let status = "denied", policy, code, controller, reserved, form, blocked = false, crashed = false, misfit = false;
    try {
      if (!enabled() || changing || external.aborted) throw new Error("Program unavailable");
      if (!verifying && work.cases !== undefined) throw new Error("Only verify accepts cases");
      if (work.action !== "save" && (work.baseId !== undefined || work.requireVerified !== undefined))
        throw new Error("Only save accepts revision options");
      const suggest = work.action === "suggest";
      if (!suggest && work.task !== undefined) throw new Error("Only suggest accepts task");
      if (work.action === "list" || suggest) {
        if (suggest && (typeof work.task !== "string" || !work.task.trim() || [...work.task.trim()].length > 160 ||
            [...listFields, "language", "toolId", "source", "input", "name", "output"].some(k => work[k] !== undefined)))
          throw new Error("suggest requires only task, 1 to 160 characters");
        const options = listOptions(work);
        const { tools, mode, approval, python, javascript } = await store.snapshot({ forms: true });
        if (version !== revision || changing || external.aborted || !enabled()) throw new Error("Program cancelled");
        const current = { mode, approval, python, javascript };
        const usable = mode === "off" ? [] : tools.filter(t => !t.disabled && current[t.language]);
        const allowed = usable.map(metadata), forms = new Map(usable.map(t => [t.id, t.inputs]));
        const page = suggest ? { tools: recommendTools(allowed, work.task.trim(), 5) } : listTools(allowed, options);
        return { ok: true, text: JSON.stringify({ ...current, ...page, tools: withInputs(page.tools, forms) }) };
      }
      const extra = listFields.filter(field => work[field] !== undefined);
      if (extra.length) throw new Error(`${extra.join(", ")} can only be used with action "list"`);
      policy = await store.getPolicy();
      // A second tab may have switched to full access since the button was drawn.
      if ((work.expectedMode !== undefined && work.expectedMode !== policy.mode) ||
          (work.live && (policy.mode !== "workspace" || policy.approval !== "auto")))
        throw new Error("Execution mode changed");
      if (policy.mode === "off") {
        blocked = true;
        throw new Error("Programs disabled. Use built-in board tools.");
      }
      if (!["run", "save", "verify"].includes(work.action)) throw new Error("Invalid action");
      if (work.toolId !== undefined && (!work.toolId || work.source !== undefined || work.language !== undefined || work.action === "save"))
        throw new Error("Ambiguous tool request");
      if (verifying) {
        policy = { ...policy, mode: "workspace" };
        if (work.input !== undefined || work.output !== undefined || work.name !== undefined)
          throw new Error("Only cases are allowed for verification");
      }
      if (work.action !== "save") {
        const job = begin(version);
        controller = job.controller;
        if (work.toolId) job.ids.add(work.toolId);
      }
      const program = work.toolId ? await store.get(work.toolId) : work;
      if (!program) throw new Error("Tool not found");
      // Not a refusal of permission: other tools and programs remain available.
      if (work.toolId && program.disabled) throw new Error("This tool is disabled in settings");
      if (languages.includes(program?.language) && !policy[program.language]) blocked = true;
      code = checked(program, policy);
      // Only an AI needs the reminder. People see the form itself.
      form = work.session && work.toolId ? program.inputSchema : undefined;
      const check = () => {
        if (changing || version !== revision || !enabled() || external.aborted || controller?.signal.aborted)
          throw new Error("Program cancelled");
      };
      check();
      const digest = key(work, code);
      if (busySources.has(digest)) throw new Error("Verification or save in progress for this source");
      if (verifying || work.action === "save") {
        reserved = digest;
        busySources.add(digest);
      }
      if (work.action === "save") {
        if (work.requireVerified !== undefined && typeof work.requireVerified !== "boolean")
          throw new Error("requireVerified must be a boolean");
        if (!await pending()) throw new Error("Request expired");
        check();
        const { checks, inputSchema, outputSchema } = proofs.get(digest) ?? {};
        if ((work.requireVerified || work.baseId !== undefined) && !checks)
          throw new Error("Verify this source successfully in this session before saving");
        if (checks === undefined) throw new Error("Run this source successfully in this session before saving");
        const meta = await store.save({ ...code, name: work.name,
          ...(checks ? { checks, baseId: work.baseId, inputSchema, outputSchema } : {}) });
        proofs.delete(digest);
        return { ok: true, text: JSON.stringify(meta) };
      }
      // Approval and both adapters consume the same snapshot of the JSON request.
      const cases = verifying ? validateCases(work.cases) : null;
      const json = JSON.stringify(cases ? cases.map(c => c.input) : work.input ?? null);
      if (Buffer.byteLength(json) > limit) throw new Error("Input too large");
      const input = JSON.parse(json);
      if (verifying) proofs.delete(digest);
      // The room owns the request deadline. Adapter time starts after approval.
      const signal = AbortSignal.any([external, controller.signal]);
      if (policy.approval === "always" && !await confirm({ policy, ...code, paper: work.paper, input, caseCount: cases?.length, signal })) {
        blocked = true;
        throw new Error("Permission declined");
      }
      policy = await place(policy, code.language);
      check();
      let attempted = 0;
      const executeInput = async value => {
        check();
        if (!await pending()) throw new Error("Request expired");
        check();
        status = "failed";
        attempted++;
        let text;
        try {
          text = await run(policy, code, value, signal);
        } catch (error) {
          check();
          crashed = error.message !== "Program timed out";
          misfit = crashed && !!form && !matches(form, value);
          // A program can throw its input. Never write its exception to the verification trace.
          if (verifying) {
            const reason = error.message === "Program timed out" ? "Verification timed out" : "Program failed while checking an example";
            if (reportFailedCase) throw new Error(JSON.stringify({ failedCase: attempted, reason }));
            throw new Error(reason);
          }
          throw error;
        }
        check();
        return text;
      };
      const report = cases && await verifyCases(cases, executeInput);
      const output = report ? JSON.stringify(report) : await executeInput(input);
      const text = !report && work.session ? checkedPicture(output) : output;
      check();
      if (report?.failedCase) {
        status = "mismatch";
        return { ok: true, text, language: code.language };
      }
      if (!work.toolId && (verifying || (!busySources.has(digest) && !proofs.has(digest)))) {
        // No form (null) when the examples share no simple shape: the input stays plain JSON.
        proofs.set(digest, { checks: report?.passed ?? 0, inputSchema: verifying ? infer(input) : null,
          outputSchema: verifying ? infer(cases.map(c => c.expected)) : null });
        if (proofs.size > 128) proofs.delete(proofs.keys().next().value);
      }
      status = verifying ? "verified" : "success";
      return { ok: true, text, ...(policy.missing ? { offline: policy.missing } : {}) };
    } catch (error) {
      if (controller?.signal.aborted || external.aborted) status = "cancelled";
      const cancelled = status === "cancelled";
      const text = String(error.message || error).slice(0, 4096) +
        (policy?.missing && !cancelled ? `\n${languageNames[policy.missing]} was not found on this computer, so this ran in the offline workspace.` : "") +
        (misfit && !cancelled ? `\nThe input does not fit this tool. It takes: ${JSON.stringify(form.fields)}` : "");
      return { ok: false, text, ...(blocked ? { blocked: true } : {}), ...(verifying && crashed && !cancelled ? { crashed: true } : {}) };
    } finally {
      if (reserved) busySources.delete(reserved);
      if (controller) active.delete(controller);
      if (policy && (work.action === "run" || verifying) && languages.includes(code?.language || work.language)) {
        await record(code?.language || work.language, policy.mode, status);
      }
    }
  }
  return { settings, execute, stop };
}
module.exports = { createEngine };
