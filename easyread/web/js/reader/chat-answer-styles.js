/* 답변 방식. 논문과 문제집은 고를 수 있는 방식이 다르고, 고른 것도 모드마다 따로 기억한다.
   직접 만든 템플릿에는 쓸 곳（where: paper / study / both）이 있다.
   지난 답에는 그때 쓴 템플릿의 이름이 남는다. */
(function (PR) {
  "use strict";
  const mode = PR.mode === "study" ? "study" : "paper";
  const row = (id, name, about) => ({ id, name, about });
  const builtins = {
    paper: [
      row("standard", PR.t("基本说明"), PR.t("先给答案，分清论文的依据和 AI 的补充")),
      row("brief", PR.t("简短"), PR.t("只说结论和重要的数字、条件")),
      row("easy", PR.t("浅显讲解"), PR.t("没有背景知识也能看懂术语和公式")),
      row("deep", PR.t("深入推敲"), PR.t("推敲设计理由、公式计算和实验漏洞")),
    ],
    study: [
      row("standard", PR.t("基本说明"), PR.t("先说为什么，再举一个能想象出来的例子")),
      row("brief", PR.t("简短"), PR.t("用两三句话说要点")),
      row("easy", PR.t("更简单"), PR.t("用比喻和小数字从头讲")),
      row("hint", PR.t("只给提示"), PR.t("不说答案，只给下一步")),
    ],
  };
  const own = new Map(builtins[mode].map((x) => [x.id, x]));
  const all = new Map([...builtins.paper, ...builtins.study].map((x) => [x.id, x]));
  let choices = new Map(own), templates = [];
  const resolve = id => choices.has(id) ? id : "standard";
  const places = { study: PR.t("习题集"), paper: PR.t("论文"), both: PR.t("两处都用") };
  PR.chatStyles = {
    resolve,
    /* 설정을 받아 이 모드에서 고를 수 있는 것을 정하고, 새 대화의 방식을 돌려준다 */
    configure(settings) {
      templates = settings?.templates || [];
      choices = new Map(own);
      for (const x of templates) if ((x.where || "both") === "both" || x.where === mode) choices.set(x.id, x);
      return resolve(settings?.defaults?.[mode]);
    },
    name(id) { return (choices.get(id) || all.get(id))?.name || ""; },
    /* 고른 방식은 이 모드의 새 대화에서도 쓴다. 저장하지 못해도 지금 대화에는 이미 적용되어 있다 */
    remember(id) { return PR.api("/api/chat/templates", { method: "POST", body: { action: "default", mode, id } }).catch(() => null); },
    picker(st) {
      const item = choices.get(resolve(st.answerStyle));
      const button = '<button class="ch-pill ch-style' + (item.id === "standard" ? "" : " on") + '" data-c="style" data-style="' +
        PR.esc(item.id) + '"' + (st.streaming ? " disabled" : "") + ' aria-expanded="' + st.styleOpen + '" title="' +
        PR.esc(PR.t("回答方式")) + '"><span>' + PR.esc(item.name) + '</span>' + PR.icon("chevron", "sm") + '</button>';
      if (!st.styleOpen) return button;
      return button + '<div class="ch-menu ch-style-menu">' + [...choices.values()].map(({ id, name, about }) => {
        const on = id === item.id;
        return '<button data-c="style-pick" aria-pressed="' + on + '" data-s="' + PR.esc(id) + '"><b><span>' +
          PR.esc(name) + '</span>' + (on ? PR.icon("check", "sm") : "") + "</b>" + (about ? "<small>" + PR.esc(about) + "</small>" : "") + "</button>";
      }).join("") + '<hr><button data-c="manage-templates">' + PR.t("模板管理") + '</button></div>';
    },
    manage(activeStyle, defaultStyle, onChange) {
      const dialog = PR.$("#chatTemplateDialog");
      if (dialog.open) return;
      const find = selector => dialog.querySelector(selector);
      const form = find("form"), overview = find("[data-overview]"), title = find("h2");
      const name = form.elements.namedItem("name"), prompt = form.elements.namedItem("prompt"), where = form.elements.namedItem("where");
      const error = find("[role=alert]"), remove = find("[data-delete]"), add = find("[data-add]");
      const custom = find("[data-custom]");
      const detail = find("[data-detail]"), back = find("[data-back]"), copy = find("[data-copy]");
      let editing, id, busy = false, viewing = null, prompts;

      function line(t, builtin) {
        const status = builtin ? [] : [places[t.where || "both"]];
        if (t.id === resolve(activeStyle)) status.push(PR.t("当前使用"));
        if (t.id === resolve(defaultStyle)) status.push(PR.t("新对话默认"));
        return '<li><button type="button" ' + (builtin ? "data-view" : "data-edit") + '="' + PR.esc(t.id) + '">' +
          '<span>' + PR.esc(t.name) + (t.about ? "<em>" + PR.esc(t.about) + "</em>" : "") + '</span><small>' + status.join(" · ") + "</small>" + PR.icon("back", "sm") + "</button></li>";
      }

      function showList() {
        title.textContent = PR.t("模板管理");
        find("[data-builtins]").innerHTML = builtins[mode].map(t => line(t, true)).join("");
        custom.innerHTML = templates.map(t => line(t, false)).join("");
        detail.hidden = back.hidden = true;
        form.hidden = true; overview.hidden = false; error.hidden = true;
        if (dialog.open) (find('[data-view="' + viewing + '"]') || add).focus();
        viewing = null;
      }
      async function inspect(key) {
        viewing = key;
        const text = find("[data-prompt]");
        title.textContent = choices.get(key).name;
        back.hidden = detail.hidden = false;
        overview.hidden = form.hidden = error.hidden = true;
        copy.disabled = true;
        text.textContent = PR.t("加载中…");
        back.focus();
        try {
          prompts ||= (await PR.api("/api/p/" + encodeURIComponent(PR.pid) + "/answer-templates"))[mode];
          if (!dialog.open || viewing !== key) return;
          text.textContent = prompts[key].trim();
          text.scrollTop = 0;
          copy.disabled = false;
        } catch (err) {
          if (!dialog.open || viewing !== key) return;
          text.textContent = "";
          error.textContent = err.message; error.hidden = false;
        }
      }
      function edit(template, source) {
        editing = template;
        id = template?.id || PR.uid("custom-");
        title.textContent = template ? PR.t("编辑模板") : PR.t("新建模板");
        name.value = template?.name || (source ? PR.t("{name}（副本）", { name: choices.get(source).name }) : "");
        prompt.value = template?.prompt || (source ? prompts[source].trim() : "");
        where.value = template ? template.where || "both" : mode;
        remove.hidden = !template;
        overview.hidden = detail.hidden = error.hidden = true;
        form.hidden = back.hidden = false;
        name.focus();
        name.select();
      }
      async function save(action) {
        if (busy) return;
        busy = true;
        dialog.querySelectorAll("button, input, textarea, select").forEach(node => node.disabled = true);
        try {
          const body = { action, id, previous: editing };
          if (action !== "delete") Object.assign(body, { name: name.value, prompt: prompt.value, where: where.value });
          PR.chatStyles.configure(await PR.api("/api/chat/templates", { method: "POST", body }));
          PR.ls.set("easyread-answer-prompts-changed", PR.uid());
          onChange();
          showList();
        } catch (err) {
          error.textContent = err.message;
          error.hidden = false;
        } finally {
          busy = false;
          dialog.querySelectorAll("button, input, textarea, select").forEach(node => node.disabled = false);
          if (!overview.hidden) add.focus();
        }
      }
      add.onclick = () => edit(null);
      back.innerHTML = PR.icon("back", "sm");
      back.onclick = showList;
      copy.onclick = () => edit(null, viewing);
      find("[data-builtins]").onclick = event => {
        const button = event.target.closest("[data-view]");
        if (button) inspect(button.dataset.view);
      };
      custom.onclick = event => {
        const button = event.target.closest("[data-edit]");
        if (button) edit(templates.find(t => t.id === button.dataset.edit));
      };
      find("[data-close]").onclick = () => dialog.close();
      find("[data-cancel]").onclick = showList;
      dialog.oncancel = event => {
        if (busy || overview.hidden) event.preventDefault();
        if (!busy && overview.hidden) showList();
      };
      dialog.onclose = () => {
        viewing = null;
        PR.$('[data-c="style"]')?.focus();
      };
      remove.onclick = async () => {
        if (await PR.confirm({ title: PR.t("删除「{name}」？", { name: editing.name }), ok: PR.t("删除"), danger: true })) {
          await save("delete");
        }
      };
      form.onsubmit = async event => {
        event.preventDefault();
        await save(editing ? "update" : "create");
      };
      showList();
      dialog.showModal();
    },
  };
})(window.PR);
