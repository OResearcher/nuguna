"use strict";
// Decides whether an experiment may run: for the AI that is checking its work,
// or for the reader who opens it from a lesson. Both follow the program settings.
const { checkedProject, checkedArtifact } = require("./artifact-contract.cjs");

const timeoutMs = 20000;
const refusal = text => Object.assign(new Error(text), { blocked: true });

// Lets `size` tasks go on at once. The rest wait in order and leave when cancelled.
function createTurns(size) {
  const line = new Set();
  let free = size;
  const leave = () => {
    const [next] = line;
    if (next) next();
    else free++;
  };
  return async signal => {
    signal.throwIfAborted();
    if (free > 0) free--;
    else await new Promise((resolve, reject) => {
      const enter = () => { line.delete(enter); signal.removeEventListener("abort", quit); resolve(); };
      const quit = () => { line.delete(enter); reject(signal.reason); };
      line.add(enter);
      signal.addEventListener("abort", quit, { once: true });
    });
    return leave;
  };
}

// Starts an experiment for `check`, which throws once its job may not go on.
function createLauncher({ store, check, confirm, record }) {
  // The settings are read and the reader is asked for every start.
  async function permit(job, request) {
    const policy = await store.getPolicy();
    check(job);
    if (policy.mode === "off") throw refusal("Programs disabled");
    if (!policy.javascript) throw refusal("Language disabled");
    if (policy.approval !== "always") return;
    // Full access is for programs only. An experiment stays offline, and the question says so.
    const allowed = await confirm({ policy: { ...policy, mode: "workspace" }, ...request, signal: job.controller.signal });
    // Cancelling also closes the question, which is no refusal by the reader.
    check(job);
    if (!allowed) throw refusal("Permission declined");
  }

  // Leaves one line in the history, without any of the content.
  async function launch(job, request, start) {
    let status = "denied";
    try {
      await permit(job, request);
      status = "failed";
      const result = await start({ signal: job.controller.signal, timeoutMs });
      status = "success";
      return result;
    } catch (error) {
      if (job.controller.signal.aborted) status = "cancelled";
      throw error;
    } finally {
      await record("javascript", "workspace", status);
    }
  }
  return launch;
}

function failure(error, job) {
  if (job?.controller.signal.aborted) return { ok: false, text: "Program cancelled" };
  return { ok: false, text: String(error.message).slice(0, 2000), ...(error.blocked && { blocked: true }) };
}

function createArtifacts({ store, begin, check, confirm, record, windows }) {
  const takeTurn = createTurns(2);
  const launch = createLauncher({ store, check, confirm, record });

  async function preview(work, external, pending = async () => true) {
    let job, leave;
    const cancel = () => job.controller.abort();
    try {
      const project = checkedProject(work);
      job = begin(undefined, "preview");
      external.addEventListener("abort", cancel, { once: true });
      if (external.aborted) cancel();
      leave = await takeTurn(job.controller.signal);
      const result = await launch(job, { experiment: project, paper: work.paper }, async options => {
        if (!await pending()) throw new Error("Request expired");
        check(job);
        return windows.preview({ ...options, project });
      });
      return { ok: true, ...result };
    } catch (error) {
      return failure(error, job);
    } finally {
      external.removeEventListener("abort", cancel);
      leave?.();
      job?.finish();
    }
  }

  async function open(item) {
    let job;
    try {
      const project = checkedArtifact(item);
      job = begin(undefined, "experiment");
      const { closed } = await launch(job, { experiment: project }, options =>
        windows.show({ ...options, project, title: project.title }));
      // Its place stays taken until the window is closed, so stopping programs also closes it.
      closed.then(job.finish);
      return { ok: true };
    } catch (error) {
      job?.finish();
      return failure(error, job);
    }
  }
  return { preview, open };
}
module.exports = { createArtifacts, createLauncher, failure };
