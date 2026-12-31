"use strict";
// What a learned skill is and how it reads as a portable SKILL.md. Nothing here
// touches the disk. The text comes from an AI, so it is data and never markup.
const { createHash } = require("node:crypto");

const KINDS = new Set(["general", "3d", "video"]);
const CARD_KEYS = ["kind", "title", "purpose", "steps", "caution", "check"];
const STORED_KEYS = ["id", ...CARD_KEYS, "uses", "disabled"];
const MAX_TITLE_CHARS = 80;
const MAX_TEXT_CHARS = 240;
const MAX_STEPS = 5;
const ID_PATTERN = /^[a-f0-9]{64}$/;
// Control characters, lone surrogates, the invisible characters that reorder text, and
// the invisible tag characters that spell out words an AI can read and a user cannot see.
const HIDDEN_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff\u{e0000}-\u{e007f}]/u;
const MEANINGFUL = /[\p{L}\p{N}]/u;

function hasExactKeys(value, keys) {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function validateId(value) {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) throw new Error("Invalid skill id");
  return value;
}

function validateLine(value, label, max = MAX_TEXT_CHARS) {
  if (typeof value !== "string" || HIDDEN_CHARS.test(value)) throw new Error(`Invalid skill ${label}`);
  const text = value.trim();
  if (text.length > max || !MEANINGFUL.test(text)) throw new Error(`Invalid skill ${label}`);
  return text;
}

// Exact keys, so that nothing about a paper, a file or a chat can travel along.
function validateCard(value) {
  if (!hasExactKeys(value, CARD_KEYS)) throw new Error("Invalid skill");
  const { kind, steps } = value;
  if (typeof kind !== "string" || !KINDS.has(kind)) throw new Error("Invalid skill kind");
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > MAX_STEPS) throw new Error("Invalid skill steps");
  return {
    kind,
    title: validateLine(value.title, "title", MAX_TITLE_CHARS),
    purpose: validateLine(value.purpose, "purpose"),
    steps: Array.from(steps, step => validateLine(step, "steps")),
    caution: validateLine(value.caution, "caution"),
    check: validateLine(value.check, "check"),
  };
}

// A technique is its kind and title. An AI words the rest differently every time, so
// hashing all of it would fill the library with copies and bring back removed skills.
function skillId({ kind, title }) {
  const name = title.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(JSON.stringify([kind, name]), "utf8").digest("hex");
}

// A card read back from disk must be exactly what was written.
function validateStored(value) {
  if (!hasExactKeys(value, STORED_KEYS)) throw new Error("Invalid skill");
  const { id, uses, disabled, ...rest } = value;
  const card = validateCard(rest);
  if (CARD_KEYS.some(key => key !== "steps" && card[key] !== rest[key]) ||
      card.steps.some((step, i) => step !== rest.steps[i])) throw new Error("Invalid skill");
  if (validateId(id) !== skillId(card)) throw new Error("Invalid skill id");
  if (!Number.isSafeInteger(uses) || uses < 1 || typeof disabled !== "boolean") throw new Error("Invalid skill");
  return { id, ...card, uses, disabled };
}

// Shows the text exactly as written: no HTML, links, images, entities, emphasis or code,
// and no line that starts a heading or a list of its own.
function plain(text) {
  return text
    .replace(/[\\`*_[\]<>~]|&(?=[#a-z])|:(?=\/\/)|(?<=\bwww)\./gi, "\\$&")
    .replace(/^[#+-]/, "\\$&")
    .replace(/^(\d+)([.)])/, "$1\\$2")
    .replace(/(^|\s)(#+)$/, "$1\\$2");
}

function slug({ id, kind }) {
  return `nuguna-${kind}-${id.slice(0, 12)}`;
}

// A JSON string is also a YAML string. Skill loaders refuse angle brackets in a description,
// and YAML refuses the two noncharacters.
function description({ title, purpose }) {
  return JSON.stringify(`${title} - ${purpose}`.replaceAll("<", "＜").replaceAll(">", "＞"))
    .replace(/[\ufffe\uffff]/g, char => `\\u${char.charCodeAt(0).toString(16)}`);
}

// The body has no labels of its own, so it is wholly in the language of the skill.
// How often it was used stays out, so a file never changes once it is written.
function renderSkill(skill) {
  return [
    "---", `name: ${slug(skill)}`, `description: ${description(skill)}`, "---", "",
    `# ${plain(skill.title)}`, "",
    plain(skill.purpose), "",
    ...skill.steps.map((step, i) => `${i + 1}. ${plain(step)}`), "",
    `> ⚠️ ${plain(skill.caution)}`, "",
    `- [ ] ${plain(skill.check)}`, "",
  ].join("\n");
}

module.exports = { hasExactKeys, validateId, validateCard, validateStored, skillId, slug, renderSkill };
