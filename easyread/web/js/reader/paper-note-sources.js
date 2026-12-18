/* 文档笔记（论文笔记 / 习题集笔记）中的正文链接，同时作为正文侧的关联笔记入口。 */
(function (PR) {
  "use strict";
  let references = new Map();
  /* 出处链接 #b-<…>。编辑器和 markdown 只认 [\w-]，带 "/" "%" 的习题集锚点写成 x--（其余字符记作 _十六进制）；论文块 id 原样。 */
  PR.noteSource = {
    href: anchor => "#b-" + (/^[\w-]+$/.test(anchor) ? anchor : "x--" + anchor.replace(/[^A-Za-z0-9-]/g, c => "_" + c.charCodeAt(0).toString(16).padStart(2, "0"))),
    anchor(href) {
      const id = href.replace(/^#b-/, "");
      return id.startsWith("x--") ? id.slice(3).replace(/_([0-9a-f]{2})/g, (m, hex) => String.fromCharCode(parseInt(hex, 16))) : id;
    },
  };
  const menu = document.createElement("div"); menu.className = "pn-reference-menu"; menu.setAttribute("popover", "auto"); document.body.appendChild(menu);
  function refresh() {
    const body = PR.paperNoteEditor.getBody() ?? (PR.state.reader.paper_note || {}).body ?? "";
    const rendered = document.createElement("template");
    rendered.innerHTML = PR.mdBlocks(body, { cite: false, xref: false });
    const counts = new Map(); references = new Map();
    for (const link of rendered.content.querySelectorAll('a[href^="#b-"]')) {
      const anchor = PR.noteSource.anchor(link.getAttribute("href"));
      counts.set(anchor, (counts.get(anchor) || 0) + 1);
      const quote = link.closest('blockquote') || link.parentElement;
      const text = quote.textContent.trim().slice(0, 80);
      references.set(anchor, [...(references.get(anchor) || []), text]);
    }
    PR.$$(".pn-source-links").forEach(el => el.remove());
    for (const [anchor, count] of counts) {
      const block = PR.surfaces.host(anchor);
      if (!block) continue;
      const row = document.createElement("div"); row.className = "pn-source-links";
      const button = document.createElement("button"); button.className = "btn sm";
      button.dataset.paperNoteSource = anchor;
      button.title = PR.t("关联笔记 {n}", { n: count }); button.setAttribute("aria-label", button.title);
      button.innerHTML = PR.icon("note", "sm");
      button.onclick = e => { e.preventDefault(); e.stopPropagation(); open(button); };
      row.appendChild(button); block.appendChild(row);
    }
  }
  const refreshSoon = PR.debounce(refresh, 120);
  PR.on("rendered", refresh);
  PR.on("block-rendered", refresh);
  PR.on("study-scene", refreshSoon);  // 习题集换了场景，徽标跟着重画
  PR.on("reader", op => { if (!op || op.op === "paper_note") refreshSoon(); });
  PR.$("#notespanel").addEventListener("input", e => { if (e.target.id === "paperNote") refreshSoon(); });
  function open(button) {
    const anchor = button.dataset.paperNoteSource, entries = references.get(anchor) || [];
    const reveal = index => { PR.openPaperNote(); PR.paperNoteEditor.revealSource(anchor, index); };
    if (entries.length <= 1) { reveal(0); return; }
    menu.replaceChildren();
    entries.forEach((text, index) => {
      const item = document.createElement("button"); item.className = "btn"; item.textContent = text;
      item.onclick = () => { menu.hidePopover(); reveal(index); }; menu.appendChild(item);
    });
    const rect = button.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - 300)) + "px";
    menu.style.top = Math.min(rect.bottom + 4, innerHeight - 220) + "px";
    menu.showPopover();
  }
})(window.PR);
