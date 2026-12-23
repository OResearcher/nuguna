/* 책에서 문제의 범위 잡기: AI 가 놓친 문제를 끌어서 감싸거나, 있는 문제의 상자를 고친다. 단이나 쪽이 나뉘면 여러 개를 잡는다.
   끌고 옮기는 일은 PDF 창의 공통 부품（reader/page-regions.js）이 하고, 여기서는 무엇을 할지（AI 가 읽기·직접 입력·범위만 바꾸기）를 맡는다. */
(function (PR) {
  "use strict";
  const MAX = 3;  // study/reread.py 의 MAX_REGIONS
  if (PR.mode !== "study") return;
  const S = PR.study, esc = PR.esc, t = PR.t;
  let tool = null, bar = null, target = null, busy = false, back = null;
  const X = PR.studyRange = { isOpen: () => !!tool };

  function say(text, bad) { const el = bar.querySelector(".pv-range-say"); el.textContent = text; el.classList.toggle("bad", !!bad); }
  const idle = () => say(tool && tool.rows().length ? t("拖动方框可以移动，拖边可以改大小。分栏或跨页就再框一个。") : t("分栏或跨页的题，可以接着再框一个（最多 {n} 个）。", { n: MAX }));
  function sync() {
    const n = tool.rows().length;
    bar.querySelectorAll("[data-range-do=read], [data-range-do=hand], [data-range-do=save]").forEach((b) => { b.disabled = busy || !n; });
    bar.querySelector("[data-range-do=undo]").disabled = busy || !n;
  }
  /* o: {problem: id} 면 그 문제의 범위를 고친다. {page} 면 그 쪽에서 새 문제를 잡는다 */
  X.open = function (o) {
    close();
    target = o.problem ? S.problem(o.problem) : null;
    back = document.activeElement;
    if (PR.studyBook && !PR.studyBook.isOpen()) PR.studyBook.show(true);
    const b = (act, text, cls) => '<button type="button" class="btn sm' + (cls || "") + '" data-range-do="' + act + '">' + esc(text) + "</button>";
    bar = document.createElement("div");
    bar.className = "pv-rangebar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", t("框选题目范围"));
    bar.innerHTML = "<p><b>" + esc(target ? t("重新框选第 {page} 页 {no} 题", { page: target.page, no: target.no || "?" }) : t("在原书上拖动，把漏掉的题框起来")) + '</b><span class="pv-range-say" role="status"></span></p>' +
      '<input class="input" maxlength="300" autocomplete="off" placeholder="' + esc(t("想告诉 AI 的一句话（可以不写）")) + '" aria-label="' + esc(t("想告诉 AI 的一句话（可以不写）")) + '">' +
      '<div class="pv-range-acts">' + b("add", t("放一个方框"), " pv-range-add") + b("cancel", t("取消")) + b("undo", t("去掉一个")) + '<span class="grow"></span>' + (target ? b("save", t("只改范围")) : b("hand", t("手动输入"))) + b("read", target ? t("按这个范围重新识别") : t("让 AI 读"), " accent") + "</div>";
    PR.$("#pageview").append(bar);
    document.body.classList.add("st-ranging");
    tool = PR.pageRegions({ rows: S.places(target), max: MAX, onChange: (_, done) => { sync(); if (done) idle(); }, onFull: () => say(t("最多框 {n} 个。先去掉一个再框。", { n: MAX }), true) });
    bar.addEventListener("click", (e) => { const x = e.target.closest("[data-range-do]"); if (x) act(x.dataset.rangeDo); });
    bar.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !e.isComposing) { e.preventDefault(); act("read"); } });
    idle(); sync();
    if (target) PR.emit("study-locate", { problem: target.id, quiet: true }); else if (o.page) PR.pageview.center(o.page, [], true);
    bar.querySelector("[data-range-do=cancel]").focus({ preventScroll: true });
  };
  function close(focus) {
    if (!tool) return;
    tool.stop(); bar.remove();
    tool = bar = target = null; busy = false;
    document.body.classList.remove("st-ranging");
    if (focus && back && back.isConnected) back.focus({ preventScroll: true });
  }
  async function act(what) {
    if (busy) return;
    if (what === "cancel") return close(true);
    if (what === "undo") return tool.undo();
    if (what === "add") return tool.add(PR.pageview.page());
    const regions = tool.rows().map((r) => ({ page: r.page, box: r.box.map((v) => Math.round(v * 1e4) / 1e4) })), hint = bar.querySelector("input").value.trim();
    if (!regions.length) return;
    if (target && !regions.some((r) => r.page === target.page)) return say(t("至少要有一个范围在第 {n} 页", { n: target.page }), true);
    if (what === "hand") { close(); return PR.studyForm.open({ regions }); }
    busy = true; sync();
    try {
      if (what === "save") {
        const own = regions.filter((r) => r.page === target.page).map((r) => r.box), others = [...new Set(regions.map((r) => r.page))].filter((n) => n !== target.page).sort((a, b) => a - b);
        S.op({ op: "fix", problem: target.id, set: { boxes: own, more: others.map((n) => ({ page: n, boxes: regions.filter((r) => r.page === n).map((r) => r.box) })) } }, true);
        await S.flush(); await S.load();
        PR.toast(esc(t("范围已保存")));
      } else {
        await S.run("read", { regions, problem: target ? target.id : "", hint });
        PR.toast(esc(t("开始读了。结果会先给你看。")));
      }
      close(true);
    } catch (e) { busy = false; if (tool) { sync(); say(e.message, true); } }
  }
  document.addEventListener("keydown", (e) => { if (tool && e.key === "Escape" && !document.querySelector("dialog[open]")) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
  PR.on("study-now", (now) => { if (now.mode !== "find") close(); });
})(window.PR);
