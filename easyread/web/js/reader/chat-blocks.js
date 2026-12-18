/* 채팅 답의 특별한 코드 블록을 그리는 엔진（PR.chatBlocks）. 담당: W4.
   PR.chatBlocks.add(lang, { render(text, ctx) → html, bind?(el, ctx) })
   ctx = { message, done（블록이 닫혔나）, live（답이 아직 흘러오는 중）, text, key（"<메시지 id>:<몇 번째>"） }
   등록한 lang 의 펜스 블록만 코드 상자 대신 render 결과가 된다. 나머지 글은 부른 쪽이 그대로 그린다.
   답 목록은 자주 통째로 다시 그려지므로 카드의 상태는 등록한 쪽이 key 로 기억한다. */
(function (PR) {
  "use strict";
  const kinds = new Map(), shown = new Map();
  const OPEN = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)/;

  /* 답을 [{text}] 와 [{lang, text, done}] 로 나눈다. 다른 코드 블록 안의 펜스는 글자로 둔다. */
  function split(content) {
    const out = [];
    let plain = [], fence = "", block = null;
    const flush = () => { if (plain.join("").trim()) out.push({ text: plain.join("\n") }); plain = []; };
    for (const line of String(content || "").split("\n")) {
      const close = fence && line.trim();
      const closes = close && close[0] === fence[0] && close.length >= fence.length && close === close[0].repeat(close.length);
      if (block) {
        if (closes) { block.done = true; block = null; fence = ""; } else block.lines.push(line);
        continue;
      }
      if (fence) {
        plain.push(line);
        if (closes) fence = "";
        continue;
      }
      const m = OPEN.exec(line);
      if (m && kinds.has(m[2])) {
        flush();
        fence = m[1]; block = { lang: m[2], lines: [], done: false }; out.push(block);
        continue;
      }
      if (m) fence = m[1];
      plain.push(line);
    }
    flush();
    return out.map((p) => (p.lines ? { lang: p.lang, text: p.lines.join("\n"), done: p.done } : p));
  }

  const paint = (ctx, lang) => kinds.get(lang).render(ctx.text, ctx);

  /* message 의 본문 HTML. md(message) 는 보통 글을 그리는 함수 */
  function body(message, md, live) {
    const parts = split(message.content);
    if (!parts.some((p) => p.lang)) return md(message);
    let n = 0;
    return parts.map((p) => {
      if (!p.lang) return md(Object.assign({}, message, { content: p.text }));
      const key = (message.id || "live") + ":" + n++;
      const ctx = { message, done: p.done, live: !!live, text: p.text, key };
      shown.set(key, { ctx, lang: p.lang });
      return '<div class="ch-block" data-block="' + PR.esc(key) + '">' + paint(ctx, p.lang) + "</div>";
    }).join("");
  }

  const all = (root) => Array.from(root.querySelectorAll(".ch-block"));
  /* 화면에 넣은 뒤에 부른다 */
  function mount(root) {
    if (root) all(root).forEach((el) => {
      const it = shown.get(el.dataset.block);
      if (it) kinds.get(it.lang).bind?.(el, it.ctx);
    });
  }
  /* 상태가 바뀐 카드만 다시 그린다. key 를 안 주면 모두. 쥐고 있던 단추의 초점은 돌려준다 */
  function repaint(key) {
    all(document).forEach((el) => {
      const it = shown.get(el.dataset.block);
      if (!it || (key && el.dataset.block !== key)) return;
      const held = el.contains(document.activeElement);
      el.innerHTML = paint(it.ctx, it.lang);
      if (held) el.querySelector("button:not([disabled]), summary")?.focus();
    });
  }

  PR.chatBlocks = { add: (lang, def) => { kinds.set(lang, def); }, split, body, mount, repaint, get: (key) => shown.get(key)?.ctx };
})(window.PR);
