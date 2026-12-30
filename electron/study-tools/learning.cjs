"use strict";
const { validateSkill } = require("./learned-tool.cjs");
const { toolId } = require("./store.cjs");

// Learning keeps a checked tool together with a short skill saying when to use it.
// It is off until the user turns it on, and apart from saving, which the user asks for.
// Nothing here runs a tool, asks for a permission, or sees an example's values.

const minInputs = 2;

// For showing: a damaged skill is left out, never passed on.
function readSkill(value) {
  try { return validateSkill(value); } catch { return null; }
}

// The order of an object's keys does not make another input.
function countInputs(inputs) {
  const sorted = (_, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)) : value;
  return new Set(inputs.map(input => JSON.stringify(input, sorted))).size;
}

// A skill travels only with learn, and learn carries nothing that belongs to a run.
function checkFields(work) {
  if (work.action !== "learn") {
    if (work.skill !== undefined) throw new Error("Only learn accepts skill");
    return;
  }
  const extra = ["toolId", "input", "output"].filter(key => work[key] !== undefined);
  if (extra.length) throw new Error(`learn does not accept ${extra.join(", ")}`);
}

function createLearning({ store, stopLearned }) {
  let changes = 0;

  // Only the settings page gets here.
  async function set(enabled) {
    if (typeof enabled !== "boolean") throw new Error("enabled must be a boolean");
    changes++;
    await store.setLearning(enabled);
    if (!enabled) stopLearned();
  }

  // The user can run a learned tool from the library at any time, the AI only while learning is on.
  async function checkReuse(tool, job) {
    if (!tool.skill) return;
    // Marked before reading the setting, so turning it off meanwhile still stops this job.
    job.learned = true;
    if (!(await store.snapshot()).learning) throw new Error("Learned tools are off in settings");
  }

  async function learn({ name, skill, baseId }, code, proof, check) {
    const before = changes;
    const { tools, learning } = await store.snapshot();
    check();
    // From here to store.learn nothing waits, so a change in settings comes wholly before or after.
    if (!learning || before !== changes) throw new Error("Learning is off in settings");
    if (!(proof?.inputs >= minInputs))
      throw new Error(`Verify this source successfully in this session with at least ${minInputs} different inputs before learning`);
    if (!/\binputData\b/.test(code.source)) throw new Error("Only source that takes its values from inputData can be learned");
    const checkedSkill = validateSkill(skill), id = toolId(code.language, code.source);
    if (tools.some(tool => tool.disabled && (tool.id === id || tool.id === baseId)))
      throw new Error("This tool is disabled in settings");
    const { checks, inputSchema, outputSchema } = proof;
    return store.learn({ ...code, name, checks, inputSchema, outputSchema, skill: checkedSkill,
      ...(baseId !== undefined ? { baseId } : {}) });
  }

  return { set, checkReuse, learn };
}

module.exports = { createLearning, checkFields, countInputs, readSkill };
