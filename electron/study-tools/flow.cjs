"use strict";
const { validateFlow } = require("./store.cjs");
const { validateCases, compareOutput, flowValue } = require("./verify.cjs");
const { connect, apply } = require("../../easyread/web/js/common/tool-contract.js");
const { split } = require("../../easyread/web/js/study/board-picture.js");

// Only the desktop library can compose tools. No renderer-supplied source,
// proofs, check counts, or intermediate values are accepted.
function createFlows({ store, begin, check, abort, checked, confirm, place, run, record }) {
  async function find(id) {
    const flow = (await store.listFlows()).find(item => item.id === id);
    if (!flow) throw new Error("Flow not found");
    return flow;
  }

  async function settings(request) {
    const { action, id } = request;
    if (action === "listFlows") return store.listFlows();
    if (action === "removeFlow") {
      abort(id);
      return store.removeFlow(id);
    }
    if (action === "flowDetail") {
      const flow = await find(id);
      return { ...flow, tools: await store.getSteps(flow.steps) };
    }
    const single = action === "verifyPlanTool";
    const verifying = single || action === "verifyAndSaveFlow";
    let job, step, failedCase;
    const fail = text => ({ ok: false, text, step, failedCase });
    try {
      job = begin();
      const cases = verifying ? validateCases(request.cases) : null;
      let inputs;
      try { inputs = cases ? cases.map(c => c.input) : [flowValue(request.input)]; }
      catch { return fail("Invalid flow input"); }
      if (!verifying) job.ids.add(id);
      const flow = single ? { steps: [id] } : verifying ?
        validateFlow({ name: request.name, steps: request.steps, links: request.links, checks: cases.length }) : await find(id);
      for (const key of flow.steps) job.ids.add(key);
      const policy = await store.getPolicy();
      check(job);
      if (policy.mode === "off") return fail("Programs disabled");
      if (!verifying && request.expectedMode !== policy.mode) return fail("Execution mode changed");
      if (verifying) policy.mode = "workspace";
      const tools = await store.getSteps(flow.steps);
      check(job);
      // Resolve the entire plan before running even one side-effecting step.
      const codes = tools.map((tool, i) => {
        step = i + 1;
        if (!tool || tool.disabled) throw new Error("Flow tool unavailable");
        return checked(tool, policy);
      });
      // Recompute on the desktop before requesting approval. A stale UI
      // cannot change what gets sent. Legacy whole-value flows keep their
      // original semantics even if a form has subsequently been added.
      if (verifying || flow.links) {
        for (let i = 1; i < tools.length; i++) {
          const link = flow.links?.[i - 1] ?? null;
          if (!verifying && !link) continue;
          step = i + 1;
          const connection = connect(tools[i - 1].outputSchema, tools[i].inputSchema);
          if (connection.status === "ambiguous") return fail("Ambiguous tool link");
          if (connection.status === "incompatible") return fail("Incompatible tool link");
          if (JSON.stringify(connection.link ?? null) !== JSON.stringify(link)) return fail("Tool link changed");
        }
      }
      const signal = job.controller.signal;
      const outputs = [];
      for (const [index, code] of codes.entries()) {
        step = index + 1;
        failedCase = undefined;
        check(job);
        let status = "denied", at = policy;
        try {
          if (policy.approval === "always") {
            const accepted = await confirm({ policy, ...code, signal,
              input: cases ? inputs : inputs[0], caseCount: cases?.length, step, total: codes.length });
            check(job);
            if (!accepted) return fail("Permission declined");
          }
          at = await place(policy, code.language);
          check(job);
          status = "failed";
          // Advance a whole example batch together. Each example has a
          // fresh workspace. Expected answers stay in the main process.
          const next = [];
          for (const [i, input] of inputs.entries()) {
            if (cases) failedCase = i + 1;
            check(job);
            let text;
            try { text = await run(at, code, input, signal); }
            catch (error) {
              check(job);
              return fail(error.message === "Program timed out" ? error.message : "Flow step failed");
            }
            check(job);
            let output;
            // The next tool gets the numbers. The picture stays with the step that drew it.
            try { output = flowValue(split(JSON.parse(text)).value); }
            catch { return fail("Invalid flow output"); }
            const link = flow.links?.[index];
            try { next.push(link ? flowValue(apply(link, output)) : output); }
            catch { return fail("Tool output does not fit the link"); }
            if (!cases) outputs.push(text);
            else if (step === codes.length && !compareOutput(text, cases[i].expected).ok) {
              status = "mismatch";
              return fail("Flow mismatch");
            }
          }
          inputs = next;
          status = cases && step === codes.length ? "verified" : "success";
        } finally {
          await record(code.language, at.mode, signal.aborted ? "cancelled" : status);
        }
      }
      step = failedCase = undefined;
      check(job);
      if (single) return { ok: true, passed: cases.length };
      if (cases) return { ok: true, flow: await store.saveFlow(flow) };
      return { ok: true, outputs };
    } catch (error) {
      return fail(job?.controller.signal.aborted ? "Program cancelled" : error.message);
    } finally { job?.finish(); }
  }
  return { settings };
}
module.exports = { createFlows };
