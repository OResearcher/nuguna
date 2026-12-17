/* 阅读页快捷键的执行。键位、总开关和功能开关在 common/features.js，改键在“设置 → 快捷键”。
   选中文字后的 1–4 划线、N 笔记、Q 提问，和 Esc 关闭，只受总开关控制。 */
(function (PR) {
  "use strict";
  /* 문제집에서는 서랍·PDF·AI 질문만. 글자 크기·보기 전환·문단 키는 논문 본문용이다 */
  const STUDY_KEYS = ["toc", "pages", "chat", "pagePrev", "pageNext"];
  PR.runAction = function (id) {
    if (PR.mode === "study") {
      if (!STUDY_KEYS.includes(id)) return false;
      if (id === "chat") { PR.toggleChat(); return true; }
    }
    const g = {
      mode: () => PR.setPref("mode", PR.prefs.mode === "bi" ? "zh" : "bi"),
      toc: () => PR.toggleDrawer(null, "toc"),
      fontUp: () => PR.bumpFont(1), fontDown: () => PR.bumpFont(-1), fontReset: () => PR.resetType(),
      pages: () => PR.togglePages(), notes: () => PR.toggleNotesPanel(),
      chat: () => { const b = (PR.currentBlock && PR.currentBlock()) || PR.readingBlock(); PR.blockById[b] ? PR.chatAsk({ anchor: b }) : PR.toggleChat(); },
      pagePrev: () => PR.pageStep(-1), pageNext: () => PR.pageStep(1),
    }[id];
    if (g) { g(); return true; }
    return PR.blockAction(id);
  };
})(window.PR);
