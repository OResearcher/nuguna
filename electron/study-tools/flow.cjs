"use strict";
const { validateFlow } = require("./store.cjs");
const { validateCases, compareOutput, flowValue } = require("./verify.cjs");

// Only the desktop library can compose tools. No renderer-supplied source,
// proofs, check counts, or intermediate values are accepted.
function createFlows({ store, begin, check, abort, checked, confirm, run, record }) {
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
        validateFlow({ name: request.name, steps: request.steps, checks: cases.length }) : await find(id);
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
      const signal = job.controller.signal;
      const outputs = [];
      for (const [index, code] of codes.entries()) {
        step = index + 1;
        failedCase = undefined;
        check(job);
        let status = "denied";
        try {
          if (policy.approval === "always") {
            const accepted = await confirm({ policy, ...code, signal,
              input: cases ? inputs : inputs[0], caseCount: cases?.length, step, total: codes.length });
            check(job);
            if (!accepted) return fail("Permission declined");
          }
          status = "failed";
          // Advance a whole example batch together. Each example has a
          // fresh workspace. Expected answers stay in the main process.
          const next = [];
          for (const [i, input] of inputs.entries()) {
            if (cases) failedCase = i + 1;
            check(job);
            let text;
            try { text = await run(policy, code, input, signal); }
            catch (error) {
              check(job);
              return fail(error.message === "Program timed out" ? error.message : "Flow step failed");
            }
            check(job);
            try { next.push(flowValue(JSON.parse(text))); }
            catch { return fail("Invalid flow output"); }
            if (!cases) outputs.push(text);
            else if (step === codes.length && !compareOutput(text, cases[i].expected).ok) {
              status = "mismatch";
              return fail("Flow mismatch");
            }
          }
          inputs = next;
          status = cases && step === codes.length ? "verified" : "success";
        } finally {
          await record(code.language, policy.mode, signal.aborted ? "cancelled" : status);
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
