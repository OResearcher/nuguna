/* 设置 → 侧边栏：管理文献库左侧栏里的分类。
   内置分类和自建分类用同一种行：开关决定在侧栏显示还是隐藏，图钉按钮置顶；自建分类还能改名、删除。
   “全部”始终显示。改动立刻生效（和在侧栏右键操作一样），不用等“保存”。 */
(function (PR) {
  "use strict";
  const L = PR.lib;
  const BUILTIN = [["reading", PR.t("在读")], ["unread", PR.t("未读")], ["done", PR.t("已读")], ["starred", PR.t("星标")],
    ["questions", PR.t("有待回答的问题"), PR.t("有问题没回答时才出现")], ["translating", PR.t("翻译中"), PR.t("有论文在翻译时才出现")]];

  function row(o) {
    const pinned = o.pinKey && L.side.pinned.includes(o.pinKey);
    if (o.renaming) return '<div class="sb-row"><input class="input" id="libRenameInput" value="' + PR.esc(PR.catTree.leaf(o.name)) + '" maxlength="' + PR.catTree.MAX_NAME + '"><button class="btn sm accent" data-lib="rename-ok" data-c="' + PR.esc(o.name) + '">' + PR.t("好") + '</button><button class="btn sm" data-lib="cancel">' + PR.t("取消") + "</button></div>";
    const icon = o.custom ? (L.catIcon ? L.catIcon(o.name) : "tag") : (o.icon || "book");
    return '<div class="sb-row"><span class="sb-name">' + PR.icon(icon, "sm") + '<span class="sb-text"><b>' + PR.esc(o.label || o.name) + "</b>" + (o.sub ? "<small>" + PR.esc(o.sub) + "</small>" : "") + "</span></span>" +
      (o.custom ? '<button class="btn sm" data-lib="rename" data-c="' + PR.esc(o.name) + '">' + PR.t("改名") + '</button><button class="btn sm danger" data-lib="del" data-c="' + PR.esc(o.name) + '">' + PR.t("删除") + "</button>" : "") +
      (o.pinKey ? '<button class="sb-pin' + (pinned ? " on" : "") + '" data-lib="pin" data-key="' + PR.esc(o.pinKey) + '" title="' + (pinned ? PR.t("取消置顶") : PR.t("置顶到侧栏最上面")) + '" aria-pressed="' + !!pinned + '" aria-label="' + PR.esc((pinned ? PR.t("取消置顶") : PR.t("置顶到侧栏最上面")) + " · " + (o.label || o.name)) + '">' + PR.icon("pin", "sm") + "</button>" : '<span class="sb-pin-space"></span>') +
      (o.fixed ? '<span class="sb-fixed">' + PR.t("始终显示") + "</span>" : '<input type="checkbox" class="switch" aria-label="' + PR.esc(PR.t("在侧栏显示") + " · " + (o.label || o.name)) + '" title="' + PR.t("在侧栏显示") + '" data-libshow="' + PR.esc(o.hideKey) + '"' + (L.side.hidden.includes(o.hideKey) ? "" : " checked") + ">") + "</div>";
  }

  PR.settingsTabs.library = {
    render(s) {
      const count = (fn) => L.items.filter(fn).length;
      const cats = L.cats();
      return PR.setSection(PR.t("内置分类"),
        row({ name: PR.t("全部"), fixed: true }) +
        BUILTIN.map(([k, name, note]) => {
          const v = L.VIEWS.find((x) => x[0] === k) || [];
          return row({ name, icon: v[2] || "book", sub: note || PR.t("{n} 篇", { n: count(v[3] || (() => false)) }), pinKey: "v:" + k, hideKey: k });
        }).join(""), { note: PR.t("开关决定在左侧栏里显不显示，图钉会放到最上面。") }) +
        PR.setSection(PR.t("我的分类"),
          cats.map((c) => row({ name: c, label: PR.catTree.label(c), sub: PR.t("{n} 篇", { n: count((x) => L.inCat(x, c)) }), pinKey: "c:" + c, hideKey: "c:" + c, custom: true, renaming: s.libRename === c })).join("") +
          '<div class="set-row set-add"><input class="input" id="libNewInput" placeholder="' + PR.t("新分类名称") + '" aria-label="' + PR.t("新分类名称") + '" maxlength="' + PR.catTree.MAX_NAME + '"><button type="button" class="btn line" data-lib="add">' + PR.icon("plus", "sm") + PR.t("新分类") + "</button></div>",
          { note: PR.t("一篇论文可以放进好几个分类。在论文上右键，或者把它拖到侧栏的分类上。") }) +
        PR.setReset('data-lib="reset"', PR.t("恢复本页默认"));
    },
    async click(e, s) {
      const b = e.target.closest("[data-lib]");
      if (!b) return false;
      const c = b.dataset.c, act = b.dataset.lib;
      if (act === "add") L.addCat(PR.$("#libNewInput").value);
      if (act === "pin") L.togglePin(b.dataset.key);
      if (act === "rename") s.libRename = c;
      if (act === "cancel") s.libRename = null;
      if (act === "rename-ok") {
        const par = PR.catTree.parent(c), raw = PR.$("#libRenameInput").value;
        L.renameCat(c, par ? PR.catTree.make(par, raw) : raw);
        s.libRename = null;
      }
      if (act === "del") await L.deleteCat(c, b);
      if (act === "reset") {  // 这页改了就生效，所以先问；只还原显示和置顶，分类本身和里面的论文不动
        if (!(await PR.confirm({ title: PR.t("恢复侧栏默认显示？"), body: PR.t("所有分类都会显示在侧栏，置顶全部取消。分类本身和其中的论文不变。"), ok: PR.t("恢复默认") }))) return false;
        L.side.hidden = []; L.side.pinned = [];
        L.saveSide(); L.render();
      }
      return true;
    },
    change(e) {
      if (e.target.dataset.libshow) L.setHidden(e.target.dataset.libshow, !e.target.checked);
      return false;
    },
  };
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (e.target.id === "libNewInput") { e.preventDefault(); PR.$('[data-lib="add"]').click(); }
    if (e.target.id === "libRenameInput") { e.preventDefault(); PR.$('[data-lib="rename-ok"]').click(); }
  }, true);
})(window.PR);
