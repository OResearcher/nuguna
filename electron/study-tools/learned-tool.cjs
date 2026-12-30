"use strict";
// Rules for tools the AI keeps on its own. A learned tool is an ordinary checked
// tool with a skill attached. The skill is the only thing that sets it apart.

const SKILL_KEYS = ["purpose", "method", "caution"];
const MAX_SKILL_CHARS = 160;
const MIN_CHECKS = 2;
// Control characters, plus the invisible ones that reorder the text around them.
const HIDDEN_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;
const MEANINGFUL = /[\p{L}\p{N}]/u;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Exact keys, so that nothing about a case, a paper or a chat can travel along.
function validateSkill(value) {
  if (!isPlainObject(value) || Object.keys(value).length !== SKILL_KEYS.length) throw new Error("Invalid tool skill");
  return Object.fromEntries(SKILL_KEYS.map((key) => {
    const raw = Object.hasOwn(value, key) ? value[key] : undefined;
    if (typeof raw !== "string" || HIDDEN_CHARS.test(raw)) throw new Error(`Invalid tool skill: ${key}`);
    const text = raw.trim();
    if (text.length > MAX_SKILL_CHARS || !MEANINGFUL.test(text)) throw new Error(`Invalid tool skill: ${key}`);
    return [key, text];
  }));
}

// A damaged skill is refused, not dropped. Without it the tool would pass for one
// the user saved, and the AI could reach it even with learning turned off.
function readSkill(tool) {
  const skill = validateSkill(tool.skill);
  if (!(tool.checks >= MIN_CHECKS) || SKILL_KEYS.some((key) => skill[key] !== tool.skill[key]))
    throw new Error("Invalid tool skill");
  return skill;
}

// Adds a learned tool to the state. Nothing already in the library changes, and
// whatever the user turned off or took out stays that way.
function learnTool(state, input, { identify, place, removedId }) {
  if (state.learning !== true) throw new Error("Tool learning is turned off in settings");
  if (!isPlainObject(input)) throw new Error("Invalid tool");
  if (state.policy.mode === "off") throw new Error("Programs disabled");
  const id = identify(input);
  if (!state.policy[input.language]) throw new Error("Language disabled");
  if (!(input.checks >= MIN_CHECKS)) throw new Error(`Learning requires at least ${MIN_CHECKS} verified examples`);
  const skill = validateSkill(input.skill);
  const find = (wanted) => state.tools.find((tool) => tool.id === wanted);
  const existing = find(id);
  const base = input.baseId === undefined ? undefined : find(input.baseId);
  if (input.baseId !== undefined && !base) throw new Error("Invalid tool baseId: base tool not found");
  if (existing?.disabled || base?.disabled) throw new Error("This tool is disabled in settings");
  if (existing) return { tool: existing, changed: false };
  // Learning it again would also take away the user's undo.
  if (id === removedId) throw new Error("This tool was removed from the library");
  const { tool } = place(state, input);
  tool.skill = skill;
  return { tool, changed: true };
}

module.exports = { validateSkill, readSkill, learnTool };
