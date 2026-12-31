/* Reusable skills inside the tool library dialog: an opt-in switch, its disclosure,
   the saved cards and their management. Cards are untrusted text and never markup.
   The host owns the setting, the SKILL.md files and the export dialog. */
(function (PR) {
  "use strict";
  const { esc, t, studyToolSettings: api } = PR;
  const KINDS = { general: () => t("通用"), "3d": () => t("3D"), video: () => t("视频") };
  const line = (value, max) => typeof value === "string" && value.trim().length <= max ? value.trim() : "";

  /* Anything but a complete card is ignored, so a damaged file cannot break the list. */
  function card(raw) {
    if (!raw || typeof raw !== "object" || !/^[0-9a-f]{64}$/.test(raw.id) || !Object.hasOwn(KINDS, raw.kind)) return null;
    const out = { id: raw.id, kind: raw.kind, title: line(raw.title, 80), disabled: raw.disabled === true,
      uses: Number.isSafeInteger(raw.uses) && raw.uses > 0 ? raw.uses : 1 };
    for (const key of ["purpose", "caution", "check"]) out[key] = line(raw[key], 240);
    out.steps = Array.isArray(raw.steps) && raw.steps.length <= 5 ? raw.steps.map(step => line(step, 240)) : [];
    return out.title && out.purpose && out.caution && out.check && out.steps.length && out.steps.every(Boolean) ? out : null;
  }
  const normalize = raw => ({ enabled: raw?.enabled === true,
    skills: (Array.isArray(raw?.skills) ? raw.skills : []).map(card).filter(Boolean) });

  function filter(skills, query, kind) {
    const terms = String(query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    return skills.filter(x => {
      if (kind && x.kind !== kind) return false;
      const text = [KINDS[x.kind](), x.title, x.purpose, ...x.steps, x.caution, x.check].join(" ").toLowerCase();
      return terms.every(term => text.includes(term));
    });
  }

  function panel(on) {
    return '<div class="tl-learn"><label><span><b id="tlSkillName">' + esc(t("让 AI 保存并复用技能")) +
      '</b><small id="tlSkillHint">' + esc(t("把成功的做法整理成文字步骤，供以后的讲解使用。此开关与工具学习分开。")) +
      '</small></span><input type="checkbox" role="switch" class="switch" id="tlSkillEnabled"' +
      ' aria-labelledby="tlSkillName" aria-describedby="tlSkillHint tlSkillPrivacy"' + (on ? " checked" : "") + '></label>' +
      // Open until people opt in, so the disclosure is read before the choice.
      '<details' + (on ? "" : " open") + '><summary>' + esc(t("保存和发送的内容")) + '</summary><ul id="tlSkillPrivacy">' +
      [t("技能来自验证通过的工具、互动实验和 3D 场景，以及已保存的 WebM 视频。每个技能以 SKILL.md 文件保存在这台电脑上，不会自动安装到其他应用。"),
        t("开启后，技能内容可能会发送给你所选的 AI 模型，并用于其他习题集。使用外部模型时，这些内容会离开这台电脑。"),
        t("关闭后，AI 无法查看、使用或保存任何技能。已保存的文件会保留。")]
        .map(text => '<li>' + esc(text) + '</li>').join("") + '</ul></details></div>';
  }
  const meta = x => '<small class="tool-meta"><span class="tool-tag">' + esc(KINDS[x.kind]()) + '</span>' +
    (x.disabled ? '<span class="tool-tag">' + esc(t("已停用")) + '</span>' : "") +
    '<span class="tool-tag">' + esc(t("成功 {n} 次", { n: x.uses })) + '</span></small>';

  function create({ $, page, say, task, button, actions, hint, back }) {
    let snap = normalize(), current, query = "", kind = "";
    const call = async request => { snap = normalize(await api.callTools(request)); };
    const failed = () => { throw new Error(t("技能已不存在，请重新打开列表。")); };

    function rows() {
      const found = filter(snap.skills, query, kind);
      $("#tlSkills").innerHTML = found.map(x =>
        '<button type="button" class="tl-row" data-lib="skillDetail" data-id="' + esc(x.id) + '"><b dir="auto">' + esc(x.title) +
        '</b>' + meta(x) + '<small dir="auto">' + esc(x.purpose) + '</small></button>').join("") ||
        hint(snap.skills.length ? t("没有找到匹配的技能。") :
          snap.enabled ? t("还没有技能。AI 保存成功的做法后会显示在这里。") : t("还没有技能。开启后，AI 才会保存成功的做法。"));
    }
    function list() {
      current = null;
      page(t("可复用技能"), actions(back()) + panel(snap.enabled) +
        '<div class="tl-search"><input class="input" type="search" id="tlSkillSearch" placeholder="' +
        esc(t("按标题、用途或步骤搜索")) + '" aria-label="' + esc(t("搜索技能")) + '" value="' + esc(query) +
        '"><select class="input" id="tlSkillKind" aria-label="' + esc(t("技能类型")) + '"><option value="">' + esc(t("全部类型")) + '</option>' +
        Object.keys(KINDS).map(key => '<option value="' + key + '"' + (key === kind ? " selected" : "") + '>' +
          esc(KINDS[key]()) + '</option>').join("") + '</select></div><div id="tlSkills"></div>');
      rows();
    }
    const note = () => !snap.enabled ? t("技能复用已关闭，AI 不会使用此技能。文件仍会保留。") :
      current.disabled ? t("此技能已停用，AI 不会使用它。") : t("说明由 AI 撰写，请自行核对。");
    function detail(id) {
      current = snap.skills.find(x => x.id === id) || failed();
      const field = (label, html) => '<div><dt>' + esc(label) + '</dt><dd dir="auto">' + html + '</dd></div>';
      page(current.title, actions(button("skills", "‹ " + t("可复用技能")) + button("skillExport", t("导出 SKILL.md"), "line") +
        button("skillRemove", t("删除"), "danger")) + '<div id="tlSkillMeta">' + meta(current) + '</div><div class="tl-skill"><dl>' +
        field(t("用途"), esc(current.purpose)) +
        field(t("步骤"), '<ol>' + current.steps.map(step => '<li dir="auto">' + esc(step) + '</li>').join("") + '</ol>') +
        field(t("注意事项"), esc(current.caution)) + field(t("核对方法"), esc(current.check)) +
        '</dl><p class="hint" id="tlSkillNote">' + esc(note()) + '</p></div>' +
        '<label class="tl-skill-toggle"><input type="checkbox" id="tlSkillDisabled"' + (current.disabled ? " checked" : "") + '> ' +
        esc(t("停用技能")) + '</label>');
    }
    async function setEnabled(box) {
      try { await call({ action: "setSkillLearning", enabled: box.checked }); }
      finally { box.checked = snap.enabled; }
      rows();
      say(snap.enabled ? t("已开启技能复用。") : t("已关闭技能复用。已保存的文件会保留。"));
    }
    async function setDisabled(box) {
      try { await call({ action: "setSkillDisabled", id: current.id, disabled: box.checked }); }
      finally { box.checked = (snap.skills.find(x => x.id === current.id) || current).disabled; }
      current = snap.skills.find(x => x.id === current.id) || failed();
      $("#tlSkillMeta").innerHTML = meta(current);
      $("#tlSkillNote").textContent = note();
      say(current.disabled ? t("已停用技能。") : t("已启用技能。"));
    }
    async function remove() {
      if (!await PR.confirm({ title: t("删除技能“{title}”？", { title: current.title }),
        body: t("这台电脑上的 SKILL.md 文件也会删除，且无法撤销。AI 不会再次保存相同的技能。已导出的副本不受影响。"),
        ok: t("删除"), danger: true })) return;
      await call({ action: "removeSkill", id: current.id });
      list();
      say(t("已删除技能。"));
    }
    async function save() {
      const response = await api.callTools({ action: "exportSkill", id: current.id });
      if (response?.ok === true) say(t("已导出"));
      else if (response?.cancelled !== true) throw new Error(t("未能导出技能，请重试。"));
    }

    return {
      click(key, target) {
        if (key === "skills") return task(async () => { await call({ action: "skillLibrary" }); list(); });
        if (key === "skillDetail") return task(async () => detail(target.dataset.id));
        if (key === "skillExport") return task(save);
        if (key === "skillRemove") return task(remove);
      },
      /* Both return true for the controls of this view: they apply at once and are never unsaved edits. */
      input({ id, value }) {
        if (id === "tlSkillSearch") query = value;
        else if (id === "tlSkillKind") kind = value;
        else return id === "tlSkillEnabled" || id === "tlSkillDisabled";
        rows();
        return true;
      },
      change(box) {
        if (box.id === "tlSkillEnabled") task(() => setEnabled(box));
        else if (box.id === "tlSkillDisabled") task(() => setDisabled(box));
        else return false;
        return true;
      },
    };
  }

  PR.skillLibrary = { normalize, filter, create };
})(window.PR);
