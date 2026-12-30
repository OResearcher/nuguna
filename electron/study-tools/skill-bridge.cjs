"use strict";
// Separate the desktop-only management API from the model's narrow read/capture channel.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { createSkillStore } = require("./skill-store.cjs");
const { createSkillEngine } = require("./skill-engine.cjs");

const actions = new Set(["skillLibrary", "setSkillLearning", "setSkillDisabled", "removeSkill", "exportSkill"]);

async function exportFile(target, text) {
  if (path.extname(target).toLowerCase() !== ".md") throw new Error("Choose a Markdown file");
  const temp = path.join(path.dirname(target), ".nuguna-" + randomUUID() + ".tmp");
  try {
    await fs.writeFile(temp, text, { flag: "wx", mode: 0o600 });
    await fs.rename(temp, target);
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

function connectSkills({ app, store, dialog, getWindow, enabled }) {
  const skills = createSkillStore(path.join(app.getPath("userData"), "study-skills"));
  const engine = createSkillEngine({ skills, store });
  let version = 0;
  function reset() {
    version++;
    engine.reset();
  }

  async function manage({ action, enabled: allow, id, disabled }) {
    switch (action) {
      case "skillLibrary": return skills.snapshot();
      case "setSkillLearning":
        reset();
        return skills.setEnabled(allow);
      case "setSkillDisabled": return skills.setDisabled(id, disabled);
      case "removeSkill": return skills.remove(id);
      case "exportSkill": {
        const text = await skills.markdown(id);
        const result = await dialog.showSaveDialog(getWindow(), {
          defaultPath: path.join(app.getPath("downloads"), "SKILL.md"),
          filters: [{ name: "Markdown", extensions: ["md"] }],
          properties: ["showOverwriteConfirmation", "createDirectory"]
        });
        if (result.canceled || !result.filePath || !enabled()) return { ok: false, cancelled: true };
        // A second window may have removed the method while the picker was open.
        if (text !== await skills.markdown(id)) return { ok: false };
        await exportFile(result.filePath, text);
        return { ok: true };
      }
      default: throw new Error("Unknown skill setting");
    }
  }

  const wrap = execute => async (work, signal, pending = async () => true) => {
    const generation = version;
    const current = () => enabled() && generation === version && !signal.aborted;
    if (work.kind === "skill") {
      if (!current() || !work.session || !work.paper || !["capture", "search", "read"].includes(work.action))
        return { ok: false, text: "Skills unavailable" };
      try {
        const result = await engine.execute(work, signal, async () => current() && await pending() && current());
        if (current()) return result;
      } catch { /* Never pass system paths or file contents to the model. */ }
      return { ok: false, text: "Skills unavailable" };
    }
    const result = await execute(work, signal, pending);
    if (!current()) return result;
    try {
      if (work.kind === "artifact") await engine.preview(work, result);
      if (work.kind === "program" && work.action === "learn" && result.ok) await engine.tool(work, result);
    } catch {
      // A learning failure is not a reason to repeat a successful computation or preview.
      console.warn("Could not remember a study method");
    }
    return result;
  };
  return { wrap, reset, manage, handles: action => actions.has(action), video: engine.video };
}

module.exports = { connectSkills };
