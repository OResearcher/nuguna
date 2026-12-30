"use strict";
// Turns work that succeeded into reusable instructions, and hands kept ones to the AI.
// A skill is text to read. Nothing here runs code, and no skill gives a permission.
const { createHash } = require("node:crypto");
const { checkedProject } = require("./artifact-contract.cjs");
const { checkedTechnique, isCopied, experimentTechnique, videoTechnique, toolTechnique } = require("./skill-technique.cjs");
const { searchSkills } = require("./skill-search.cjs");

const lifetimeMs = 30 * 60 * 1000, maxProofs = 64, maxLooks = 4, maxQuery = 160;
const idForm = /^[0-9a-f]{64}$/;
// The room puts its own request id in `id`, so a skill is asked for with `skillId`.
const common = ["id", "kind", "action", "paper", "session"];
const own = { search: ["query"], read: ["skillId"], capture: ["files", "libraries", "technique"] };

const digest = value => createHash("sha256").update(value).digest("hex");
const refusal = text => Object.assign(new Error(text), { blocked: true });
const belongs = ({ paper, session }) => [paper, session].every(name => typeof name === "string" && name !== "");

// Only a preview of these exact files, in the same workbook and session, proves anything.
function projectKey({ paper, session }, { files, libraries }) {
  return digest(JSON.stringify([paper, session, [...files], [...libraries].sort()]));
}

// What a preview showed. Console notes are left out, because writing one changes nothing on screen.
function readLook({ text, image }) {
  return { text: digest(text.split("\n\nConsole:\n")[0]), image: digest(image) };
}

// The first screen worked, and operating the experiment led to another one.
function isProven({ firsts, acted }) {
  if (!firsts.length) return false;
  const differs = part => acted.some(look => firsts.every(first => first[part] !== look[part]));
  // A picture that changes by itself says nothing about the controls.
  const steady = firsts.every(({ image }) => image === firsts[0].image);
  return differs("text") || (steady && differs("image"));
}

function createSkillEngine({ skills, store, now = Date.now }) {
  // Digests only: neither files nor pictures stay in memory.
  const proofs = new Map();
  let revision = 0;

  function findProof(key) {
    const proof = proofs.get(key);
    if (proof && proof.expires > now()) return proof;
    proofs.delete(key);
    return undefined;
  }

  async function preview(work, result) {
    let key, acting;
    try {
      const project = checkedProject(work);
      key = projectKey(work, project);
      acting = project.actions.length > 0;
    } catch { return; } // Such a request never ran.
    if (!belongs(work)) return;
    if (result?.ok !== true || typeof result.text !== "string" || typeof result.image !== "string" || !result.image) {
      proofs.delete(key);
      return;
    }
    const proof = findProof(key) ?? { firsts: [], acted: [], claimed: false };
    const looks = acting ? proof.acted : proof.firsts;
    looks.push(readLook(result));
    if (looks.length > maxLooks) looks.shift();
    proof.expires = now() + lifetimeMs;
    // Put back at the end, so the one left alone the longest goes first.
    proofs.delete(key);
    proofs.set(key, proof);
    if (proofs.size > maxProofs) proofs.delete(proofs.keys().next().value);
  }

  // An error from the disk names folders on this computer, and these texts reach the AI.
  async function guard(task, text) {
    try { return await task(); }
    catch (error) {
      console.warn(text, error?.code);
      throw new Error(text);
    }
  }
  const snapshot = () => guard(() => skills.snapshot(), "Skills could not be read");
  const keep = card => guard(() => skills.keep(card), "The skill could not be saved");

  async function permit(running) {
    const policy = await store.getPolicy();
    if (policy.mode === "off") throw refusal("Programs disabled");
    if (running && !policy.javascript) throw refusal("Language disabled");
  }

  async function search({ query }, check) {
    if (query != null && (typeof query !== "string" || query.length > maxQuery * 2 || [...query].length > maxQuery))
      throw new Error(`query must be text with at most ${maxQuery} characters`);
    await permit();
    const state = await snapshot(), enabled = state.enabled === true;
    check();
    return { enabled, skills: enabled ? searchSkills(state.skills, query ?? "") : [] };
  }

  async function read({ id, skillId = id }, check) {
    if (typeof skillId !== "string" || !idForm.test(skillId)) throw new Error("read needs a skillId that search returned");
    await permit();
    const state = await snapshot();
    check();
    if (state.enabled !== true) throw new Error("Skill learning is off in settings");
    const skill = state.skills.find(item => item.id === skillId);
    if (!skill) throw new Error("Skill not found");
    if (skill.disabled) throw new Error("This skill is disabled in settings");
    return skill;
  }

  async function capture(work, check, pending) {
    const project = checkedProject(work);
    const given = work.technique == null ? null : checkedTechnique(work.technique);
    if (given && isCopied(given, project.files, [work.paper, work.session]))
      throw new Error("Invalid technique: describe the method in general words, without text or names from this project");
    if (!await pending()) throw new Error("Request expired");
    if ((await snapshot()).enabled !== true) return { saved: false };
    await permit(true);
    check();
    // Nothing waits from here to keep(), so one proof cannot be used twice.
    const key = projectKey(work, project), proof = findProof(key);
    if (!proof || !isProven(proof))
      throw new Error("First preview these exact files and libraries in this session: once without actions, " +
        "and once with actions that change what the screen shows. A failed preview starts this over.");
    if (proof.claimed) throw new Error("This experiment is already being kept as a skill");
    proof.claimed = true;
    try {
      const card = await keep({ kind: project.libraries.includes("three") ? "3d" : "general", ...(given ?? experimentTechnique(project)) });
      if (!card) return { saved: false };
      // One success counts once. What a newer preview proved in the meantime is part of it.
      if (proofs.get(key) === proof) proofs.delete(key);
      return { saved: true, id: card.id };
    } finally { proof.claimed = false; }
  }

  const actions = { search, read, capture };
  async function execute(work, signal, pending = async () => true) {
    const version = revision;
    const check = () => {
      if (version !== revision || signal.aborted) throw new Error("Program cancelled");
    };
    try {
      if (!belongs(work)) throw new Error("Program unavailable");
      check();
      if (!Object.hasOwn(actions, work.action)) throw new Error("Invalid action");
      const extra = Object.keys(work).filter(name => !common.includes(name) && !own[work.action].includes(name));
      if (extra.length) throw new Error(`${work.action} does not accept ${extra.join(", ").slice(0, 200)}`);
      return { ok: true, text: JSON.stringify(await actions[work.action](work, check, pending)) };
    } catch (error) {
      return { ok: false, text: String(error.message).slice(0, 2000), ...(error.blocked && { blocked: true }) };
    }
  }

  // These two follow work that is already done. A problem here must not turn it into a failure.
  async function follow(kind, describe) {
    try { return await keep({ kind, ...describe() }); } catch { return null; }
  }
  const video = async (project, timing) => follow("video", () => videoTechnique(project, timing));
  async function tool(work, result) {
    if (work?.action !== "learn" || result?.ok !== true) return null;
    return follow("general", () => toolTechnique(JSON.parse(result.text).name, work.skill));
  }

  function reset() {
    revision++;
    proofs.clear();
  }
  return { preview, execute, video, tool, reset };
}
module.exports = { createSkillEngine };
