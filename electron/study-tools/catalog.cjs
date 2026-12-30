"use strict";
const { metadata } = require("./store.cjs");
const { recommendTools } = require("./recommend.cjs");

// What an AI may see of the library: the tools it can use now, never their source.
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

// Learned tools are there for an AI only while learning is on.
function usable({ tools, mode, learning, ...policy }) {
  return mode === "off" ? [] : tools.filter(tool => !tool.disabled && policy[tool.language] && (learning || !tool.skill));
}

// Only suggest tells the skill. Everywhere else a learned tool looks like any other.
function row(tool) {
  const { skill, ...rest } = metadata(tool);
  return rest;
}

// Checks a list or suggest request, then answers it from a snapshot of the library.
function listing(work) {
  const suggest = work.action === "suggest";
  if (suggest && (typeof work.task !== "string" || !work.task.trim() || [...work.task.trim()].length > 160 ||
      [...listFields, "language", "toolId", "source", "input", "name", "output"].some(k => work[k] !== undefined)))
    throw new Error("suggest requires only task, 1 to 160 characters");
  const options = listOptions(work);
  return snapshot => {
    const { mode, approval, python, javascript, learning } = snapshot;
    const tools = usable(snapshot), forms = new Map(tools.map(t => [t.id, t.inputs]));
    const page = suggest ? { tools: recommendTools(tools, work.task.trim(), 5) } : listTools(tools.map(row), options);
    return JSON.stringify({ mode, approval, python, javascript,
      ...(suggest && learning && mode !== "off" ? { learning: true } : {}), ...page, tools: withInputs(page.tools, forms) });
  };
}

// The tools a plan may use, the likely ones first. The plan goes to an AI.
function planCandidates(task, snapshot) {
  const found = usable(snapshot);
  const tools = found.map(tool => ({ ...row(tool), ...(tool.inputs && { inputs: tool.inputs }), ...(tool.outputs && { outputs: tool.outputs }) }));
  const ids = new Set(recommendTools(found, task, 10).map(tool => tool.id));
  const byId = new Map(tools.map(tool => [tool.id, tool]));
  return { languages: languages.filter(lang => snapshot.mode !== "off" && snapshot[lang]), matches: ids.size,
    tools: [...ids].map(id => byId.get(id)).concat(tools.filter(tool => !ids.has(tool.id))) };
}

module.exports = { languages, listFields, listing, planCandidates };
