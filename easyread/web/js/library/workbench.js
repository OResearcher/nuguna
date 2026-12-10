/* Two views of the same collection; the preview is always drawn from existing reading state. */
(function (PR) {
  "use strict";
  const L = PR.lib, list = PR.$("#list"), resume = PR.$("#ngResume"), title = PR.$("#ngResumeTitle");
  const progress = PR.$("#ngResumeProgress"), meter = PR.$("#ngResumeMeter"), percent = PR.$("#ngResumePercent");
  const more = PR.$(".ng-list-more"), tabs = PR.$$("[data-desk-view]"), layouts = PR.$$("[data-desk-layout]");
  const key = "nuguna-library-layout";
  function setLayout(layout) {
    list.dataset.layout = layout;
    for (const control of layouts) control.setAttribute("aria-pressed", String(control.dataset.deskLayout === layout));
  }
  setLayout(PR.ls.get(key, "list") === "gallery" ? "gallery" : "list");
  for (const control of layouts) control.addEventListener("click", () => {
    const mode = control.dataset.deskLayout;
    PR.ls.set(key, mode); setLayout(mode);
  });
  for (const tab of tabs) tab.addEventListener("click", () => L.chooseView(tab.dataset.deskView));

  L.renderWorkbench = function () {
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(!L.tag && L.view === tab.dataset.deskView));
    let recent = null;
    if (!(L.q.trim() || L.tag || L.view !== "all" || L.picking)) {
      for (const paper of L.items) {
        if (!paper.last_opened || paper.status === "done" || paper.load_error || paper.progress >= 1) continue;
        if (!recent || String(paper.last_opened) > String(recent.last_opened)) recent = paper;
      }
    }
    resume.hidden = !recent;
    if (!recent) { resume.removeAttribute("href"); return; }
    const heading = PR.titles(recent).main;
    resume.href = "/read/" + encodeURIComponent(recent.id);
    resume.title = heading;
    title.textContent = heading;
    const pct = Math.max(0, Math.min(100, Math.round(Number(recent.progress) * 100)));
    progress.hidden = !Number.isFinite(pct) || pct < 1;
    meter.value = progress.hidden ? 0 : pct;
    meter.setAttribute("aria-label", PR.t("阅读进度 {p}%", { p: pct || 0 }));
    percent.textContent = progress.hidden ? "" : pct + "%";
  };

  more.addEventListener("click", e => {
    const button = e.target.closest("button");
    if (!button || button.classList.contains("theme-btn")) return;
    more.open = false;
    if (L.picking) PR.$("#batchBar input")?.focus();
    else if (!PR.$("dialog[open], .dialog-backdrop.open, #ctxmenu.open") && !button.hasAttribute("popovertarget")) {
      more.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", e => { if (more.open && !more.contains(e.target)) more.open = false; });
  more.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !more.open) return;
    e.preventDefault(); e.stopPropagation(); more.open = false; more.querySelector("summary").focus();
  });
})(window.PR);
