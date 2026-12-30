"use strict";
// Techniques the AI wrote down after work that succeeded, each with a portable copy in
// <skill-name>/SKILL.md. The index is the only thing read back. The copies are for the user to
// take along, so an edited one can never change what an AI is told.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { hasExactKeys, validateId, validateCard, validateStored, skillId, slug, renderSkill } = require("./skill-format.cjs");

const INDEX_FILE = "skills.json";
const SKILL_FILE = "SKILL.md";
const STATE_VERSION = 1;
const MAX_SKILLS = 200;
const MAX_REMOVED = 2000;
const MAX_INDEX_BYTES = 4 * 1024 * 1024;

function stateError(reason) {
  return new Error(`Invalid persisted skills state: ${reason}`);
}

function validateState(value) {
  if (!hasExactKeys(value, ["version", "enabled", "skills", "removed"])) throw stateError("schema");
  const { version, enabled, skills, removed } = value;
  if (version !== STATE_VERSION) throw stateError("version");
  if (typeof enabled !== "boolean") throw stateError("enabled");
  if (!Array.isArray(skills) || skills.length > MAX_SKILLS) throw stateError("skills");
  if (!Array.isArray(removed) || removed.length > MAX_REMOVED) throw stateError("removed");
  const state = { version, enabled };
  try {
    state.skills = skills.map(validateStored);
    state.removed = removed.map(validateId);
  } catch {
    throw stateError("skill");
  }
  const ids = [...state.skills.map(skill => skill.id), ...state.removed];
  if (new Set(ids).size !== ids.length) throw stateError("duplicate skill id");
  return state;
}

// Never follows a link, so nothing outside the folder is read, written or deleted.
async function lstat(target) {
  try {
    return await fs.lstat(target);
  } catch (cause) {
    if (cause?.code === "ENOENT") return null;
    throw cause;
  }
}

// On Windows another program may hold a file for a moment.
async function retry(task) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await task();
    } catch (cause) {
      if (attempt >= 9 || !["EPERM", "EACCES", "EBUSY"].includes(cause?.code)) throw cause;
      await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
}

// Writes beside the target first, so a file appears whole or not at all.
async function stage(dir, name, data) {
  const temp = path.join(dir, `.${name}.${randomUUID()}.tmp`);
  const discard = () => fs.rm(temp, { force: true }).catch(() => {});
  async function orDiscard(task) {
    try {
      await task();
    } catch (cause) {
      await discard();
      throw cause;
    }
  }
  await orDiscard(async () => {
    const handle = await fs.open(temp, "wx", 0o600);
    try {
      await handle.writeFile(data, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
  });
  return { discard, commit: () => orDiscard(() => retry(() => fs.rename(temp, path.join(dir, name)))) };
}

// A crash while writing can leave a temporary file behind, with the text still in it.
async function sweep(dir, name) {
  for (const entry of await fs.readdir(dir)) {
    if (entry.startsWith(`.${name}.`) && /^[a-f0-9-]{36}\.tmp$/.test(entry.slice(name.length + 2)))
      await retry(() => fs.rm(path.join(dir, entry), { force: true }));
  }
}

function createSkillStore(dir) {
  if (typeof dir !== "string" || !dir.trim()) throw new TypeError("Skill directory must be a non-empty path");
  const root = path.resolve(dir);
  const index = path.join(root, INDEX_FILE);
  let queue = Promise.resolve();

  // All operations run one at a time so read-modify-write updates never race.
  function enqueue(task) {
    const result = queue.then(task);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  // A damaged index is reported and left as it is, never replaced by an empty one.
  async function read() {
    const folder = await lstat(root);
    if (folder && !folder.isDirectory()) throw stateError("not a folder");
    const stat = folder && await lstat(index);
    if (!stat) return { version: STATE_VERSION, enabled: false, skills: [], removed: [] };
    if (!stat.isFile()) throw stateError("not a file");
    if (stat.size > MAX_INDEX_BYTES) throw stateError("too large");
    const raw = await fs.readFile(index, "utf8");
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw stateError("not valid JSON");
    }
    return validateState(parsed);
  }

  async function write(state) {
    await fs.mkdir(root, { recursive: true });
    await (await stage(root, INDEX_FILE, `${JSON.stringify(state)}\n`)).commit();
  }

  // Fails when the user keeps other files there, and those stay.
  const removeEmpty = home => fs.rmdir(home).catch(() => {});

  // Prepares the copy of a skill, or returns null when its place is already taken.
  // Whatever is there stays: for a known skill it is a copy the user may have edited,
  // and a new skill is refused unless the very same copy is there.
  async function stageCopy(skill, known) {
    const home = path.join(root, slug(skill)), file = path.join(home, SKILL_FILE), data = renderSkill(skill);
    const folder = await lstat(home);
    const found = folder?.isDirectory() ? await lstat(file) : folder;
    if (found) {
      if (known) return null;
      if (folder.isDirectory() && found.isFile() && found.size === Buffer.byteLength(data) &&
          await fs.readFile(file, "utf8") === data) return null;
      throw new Error("Another file is in the place of this skill");
    }
    await fs.mkdir(home, { recursive: true });
    try {
      const { discard, commit } = await stage(home, SKILL_FILE, data);
      return { commit, discard: () => discard().then(() => removeEmpty(home)) };
    } catch (cause) {
      await removeEmpty(home);
      throw cause;
    }
  }

  async function removeCopy(skill) {
    await sweep(root, INDEX_FILE);
    const home = path.join(root, slug(skill)), file = path.join(home, SKILL_FILE);
    if (!(await lstat(home))?.isDirectory()) return;
    await sweep(home, SKILL_FILE);
    const found = await lstat(file);
    if (found && !found.isDirectory()) await retry(() => fs.unlink(file));
    await removeEmpty(home);
  }

  const view = ({ enabled, skills }) => ({ enabled, skills });

  function find(state, id) {
    validateId(id);
    const skill = state.skills.find(item => item.id === id);
    if (!skill) throw new Error("Skill not found");
    return skill;
  }

  return {
    async snapshot() {
      return enqueue(async () => view(await read()));
    },

    // Turning it off keeps what was learned. Only the user's settings may call this.
    async setEnabled(enabled) {
      return enqueue(async () => {
        if (typeof enabled !== "boolean") throw new Error("Invalid skill learning setting");
        const state = await read();
        if (state.enabled !== enabled) {
          state.enabled = enabled;
          await write(state);
        }
        return view(state);
      });
    },

    async setDisabled(id, disabled) {
      return enqueue(async () => {
        if (typeof disabled !== "boolean") throw new Error("Invalid skill setting");
        const state = await read();
        const skill = find(state, id);
        if (skill.disabled !== disabled) {
          skill.disabled = disabled;
          await write(state);
        }
        return view(state);
      });
    },

    // Only the id is remembered, so the same technique is not learned again. The copy goes
    // first: if that fails the skill is still listed, and nothing is left behind unseen.
    async remove(id) {
      return enqueue(async () => {
        validateId(id);
        const state = await read();
        const target = state.skills.find(skill => skill.id === id);
        if (target) {
          await removeCopy(target);
          state.skills = state.skills.filter(skill => skill.id !== id);
          state.removed = [...state.removed, id].slice(-MAX_REMOVED);
          await write(state);
        }
        return view(state);
      });
    },

    // Seeing a technique again only counts it. The text the user may have reviewed stays.
    async keep(input) {
      return enqueue(async () => {
        const state = await read();
        if (!state.enabled) return null;
        const card = validateCard(input);
        const id = skillId(card);
        if (state.removed.includes(id)) return null;
        const known = state.skills.find(skill => skill.id === id);
        if (known?.disabled) return null;
        if (!known && state.skills.length >= MAX_SKILLS) throw new Error("Too many learned skills");
        const skill = known ?? { id, ...card, uses: 0, disabled: false };
        if (skill.uses < Number.MAX_SAFE_INTEGER) skill.uses += 1;
        if (!known) state.skills.push(skill);
        // A copy that went missing is put back here as well.
        const copy = await stageCopy(skill, Boolean(known));
        try {
          await write(state);
        } catch (cause) {
          await copy?.discard();
          throw cause;
        }
        // Should only this last step fail, the skill is listed and its next use adds the copy.
        await copy?.commit();
        return skill;
      });
    },

    // Made from the index, not from the copy on disk.
    async markdown(id) {
      return enqueue(async () => renderSkill(find(await read(), id)));
    },
  };
}

module.exports = { createSkillStore };
