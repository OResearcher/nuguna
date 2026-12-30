"use strict";
// Shared experiment contract v1, see docs/study-workspace-design.md. Files come
// from an AI or a saved lesson, so each field is checked again here and copied.
// Anything else a request carries is left behind.
const { packages } = require("./artifact-libraries.cjs");

const libraryNames = Object.keys(packages);
const limits = { files: 12, bytes: 64 * 1024, actions: 6, value: 128, title: 80 };
const fileName = /^[A-Za-z][A-Za-z0-9_-]{0,47}[.](?:html|css|js)$/;
const elementId = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;
// Control and direction characters could disguise a title in a dialog.
const hidden = /[\p{Cc}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]+/gu;

const isMap = value => !!value && typeof value === "object" && !Array.isArray(value);
// Characters are counted as Python counts them, so both sides agree on a limit.
const tooLong = (text, max) => text.length > max * 2 || [...text].length > max;

function checkedFiles(files) {
  if (!isMap(files)) throw new Error("Experiment files are missing");
  const names = Object.keys(files).sort();
  if (names.length > limits.files) throw new Error(`An experiment can have at most ${limits.files} files`);
  let bytes = 0;
  for (const name of names) {
    if (!fileName.test(name)) throw new Error("Invalid experiment file name");
    if (typeof files[name] !== "string" || files[name].includes("\0")) throw new Error(`${name} must be text without NUL`);
    bytes += Buffer.byteLength(files[name]);
  }
  if (bytes > limits.bytes) throw new Error(`Experiment files are larger than ${limits.bytes} bytes`);
  if (!names.includes("main.js")) throw new Error("An experiment needs main.js");
  return new Map(names.map(name => [name, files[name]]));
}

function checkedLibraries(libraries) {
  const names = Array.isArray(libraries) && libraries.length <= libraryNames.length ? [...libraries] : [null];
  if (new Set(names).size !== names.length || !names.every(name => libraryNames.includes(name)))
    throw new Error(`Experiment libraries can only be: ${libraryNames.join(", ")}`);
  return names;
}

function checkedActions(actions) {
  if (!Array.isArray(actions) || actions.length > limits.actions)
    throw new Error(`An experiment check can have at most ${limits.actions} actions`);
  return Array.from(actions, action => {
    const { type, id, value } = action ?? {};
    if (typeof id !== "string" || !elementId.test(id)) throw new Error("Invalid experiment action id");
    if (type === "click") return { type, id };
    if (type !== "input") throw new Error("An experiment action must be click or input");
    if (typeof value !== "string" || tooLong(value, limits.value)) throw new Error("Invalid experiment action value");
    return { type, id, value };
  });
}

function checkedProject({ files, libraries = [], actions = [] }) {
  return { files: checkedFiles(files), libraries: checkedLibraries(libraries), actions: checkedActions(actions) };
}

// An experiment kept in a lesson. Its picture and description stay on the board.
function checkedArtifact(item) {
  if (!isMap(item) || item.kind !== "artifact" || item.version !== 1) throw new Error("Unsupported experiment");
  if (typeof item.title !== "string" || tooLong(item.title, limits.title)) throw new Error("Invalid experiment title");
  const title = item.title.replace(hidden, " ").trim();
  if (!title) throw new Error("Invalid experiment title");
  return { title, ...checkedProject({ files: item.files, libraries: item.libraries }) };
}
module.exports = { checkedProject, checkedArtifact };
