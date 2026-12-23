/* "AI에게 질문"의 대화 목록. 거르고, 여럿을 골라 한꺼번에 지우고, 지운 것을 되돌린다.
   지운 대화는 서버의 휴지통에 30일 남으므로 묻지 않고 지우고 되돌리기를 준다. 답하는 중인 대화는 고를 수 없다.
   고르는 셈은 문제 목록·해설 관리와 같은 PR.pick 을 쓴다. */
(function (PR) {
  "use strict";
  const t = (s, v) => PR.t(s, v), esc = (s) => PR.esc(s);

  /* 문제집에서 물은 대화인가: 서버가 mode 를 적어 준다. 이 화면에서 막 시작한 대화는 질문을 보고 안다 */
  const modeOf = (x) => x.mode || ((x.messages || []).some((m) => m.study) ? "study" : "paper");
  const about = (x, problem) => (x.messages || []).some((m) => m.study && m.study.problem === problem);

  /* hooks: render() 는 패널 전체를 다시 그린다. left() 는 보던 대화가 없어졌을 때 새 대화로 돌린다 */
  PR.createChatList = function (st, hooks) {
    const list = { picking: false, picked: new Set(), last: "", filter: "all", bin: false, working: false };
    st.trash = [];
    const here = () => PR.chatContext?.()?.study.problem || "";
    const busy = (x) => !!st.streaming && x.id === st.cur;

    function filters() {
      const modes = new Set(st.threads.map(modeOf)), out = [["all", t("全部")]];
      if (modes.size > 1) out.push(["study", t("习题集")], ["paper", t("论文")]);
      if (here()) out.push(["here", t("当前题目")]);
      return out.length > 1 ? out : [];
    }
    function shown() {
      const on = filters().some(([id]) => id === list.filter) ? list.filter : "all";
      return st.threads.filter((x) => on === "all" || (on === "here" ? about(x, here()) : modeOf(x) === on));
    }
    const free = () => shown().filter((x) => !busy(x)).map((x) => x.id);
    const call = (op, body) => PR.api("/api/p/" + PR.pid + "/chat/" + op, { method: "POST", body });
    const title = (x) => '<div class="tt">' + PR.md(x.title, { cite: false, xref: false }) + "</div>";
    const meta = (n, at) => t("{n} 问", { n }) + " · " + esc(at ? PR.shortTime(at) : "");
    const asked = (x) => Math.round((x.messages || []).length / 2);

    function row(x) {
      const stop = busy(x) ? ' disabled title="' + esc(t("请先停止当前回答")) + '"' : "";
      if (list.picking) {
        return '<label class="ch-thread pickable' + (list.picked.has(x.id) ? " on" : "") + '"><input type="checkbox" data-c="pick-row" data-id="' + esc(x.id) + '"' +
          (list.picked.has(x.id) ? " checked" : "") + stop + "><span>" + title(x) + '<div class="tm">' + (busy(x) ? esc(t("正在回答")) : meta(asked(x), x.updated)) + "</div></span></label>";
      }
      return '<div class="ch-thread' + (x.id === st.cur ? " on" : "") + '" data-t="' + esc(x.id) + '">' + title(x) + '<div class="tm">' + meta(asked(x), x.updated) + "</div>" +
        '<button class="tx" data-c="rename" aria-label="' + esc(t("改名")) + '"' + (stop || ' title="' + esc(t("改名")) + '"') + ">" + PR.icon("edit", "sm") + "</button>" +
        '<button class="tx" data-c="del" aria-label="' + esc(t("删除")) + '"' + (stop || ' title="' + esc(t("删除")) + '"') + ">" + PR.icon("trash", "sm") + "</button></div>";
    }
    function binHtml() {
      return '<div class="ch-list-top"><button class="btn sm" data-c="bin-close">' + PR.icon("back", "sm") + esc(t("返回对话")) + '</button><span class="grow"></span>' +
        '<button class="btn sm danger" data-c="bin-empty"' + (list.working || !st.trash.length ? " disabled" : "") + ">" + esc(t("清空")) + "</button></div>" +
        '<p class="hint ch-list-note">' + esc(t("删除的对话保留 30 天，之后彻底删除。")) + "</p>" +
        st.trash.map((x) => '<div class="ch-thread gone">' + title(x) + '<div class="tm">' + meta(Math.round(x.count / 2), x.updated) + '</div><button class="btn sm" data-c="bin-back" data-id="' +
          esc(x.id) + '"' + (list.working ? " disabled" : "") + ">" + esc(t("恢复")) + "</button></div>").join("");
    }
    function inner() {
      if (list.bin) return binHtml();
      const rows = shown(), kinds = filters(), can = PR.canChat();
      const cover = PR.pick.coverage(list.picked, free());
      const top = list.picking
        ? '<label class="ch-list-all"><input type="checkbox" data-c="pick-all" data-cover="' + cover + '"' + (cover === "all" ? " checked" : "") + ">" + esc(t("全选")) + '</label><span class="grow"></span><button class="btn sm" data-c="pick-end">' + esc(t("完成")) + "</button>"
        : (can ? '<button class="ch-list-new" data-c="new">' + PR.icon("plus", "sm") + esc(t("新对话")) + "</button>" : "") + '<span class="grow"></span>' +
          (can && st.threads.length ? '<button class="btn sm" data-c="pick-start">' + esc(t("选择")) + "</button>" : "");
      return '<div class="ch-list-top">' + top + "</div>" +
        (kinds.length ? '<div class="seg ch-list-kinds" role="group" aria-label="' + esc(t("筛选对话")) + '">' + kinds.map(([id, name]) => {
          const on = id === list.filter || (id === "all" && !kinds.some(([k]) => k === list.filter));
          return '<button data-c="list-filter" data-f="' + id + '" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '">' + esc(name) + "</button>";
        }).join("") + "</div>" : "") +
        (rows.map(row).join("") || '<div class="hint ch-list-note">' + esc(st.threads.length ? t("这里没有对话。") : t("还没有对话。")) + "</div>") +
        (list.picking ? '<div class="ch-list-bar"><span aria-live="polite">' + esc(t("已选 {n} 个", { n: list.picked.size })) + '</span><button class="btn sm danger" data-c="pick-del"' +
          (list.picked.size && !list.working ? "" : " disabled") + ">" + PR.icon("trash", "sm") + esc(t("删除")) + "</button></div>"
          : can && st.trash.length ? '<button class="ch-list-bin" data-c="bin-open">' + PR.icon("trash", "sm") + esc(t("已删除的对话")) + " " + st.trash.length + "</button>" : "");
    }
    const html = () => '<div class="ch-list">' + inner() + "</div>";

    /* 고를 때마다 대화 전체를 다시 그리지 않는다. 목록만 바꾸고 굴린 자리와 초점을 지킨다 */
    function paint() {
      const el = PR.$("#chatpanel .ch-list");
      if (!el) return hooks.render();
      const at = el.scrollTop, on = el.contains(document.activeElement) ? document.activeElement.dataset : null;
      el.innerHTML = inner();
      el.scrollTop = at;
      settle();
      if (on?.c) [...el.querySelectorAll('[data-c="' + on.c + '"]')].find((x) => x.dataset.id === on.id && x.dataset.f === on.f)?.focus();
    }
    function settle() {
      const all = PR.$('#chatpanel [data-c="pick-all"]');
      if (all) all.indeterminate = all.dataset.cover === "some";
    }
    function reset() { Object.assign(list, { picking: false, picked: new Set(), last: "", bin: false }); }
    const failed = (err) => PR.toast(t("操作没有完成：{msg}", { msg: esc(err.message) }));
    async function work(fn) {
      if (list.working) return;
      list.working = true;
      try { await fn(); } catch (err) { failed(err); } finally { list.working = false; st.listOpen ? paint() : hooks.render(); }
    }

    async function remove(ids) {
      const drop = st.threads.filter((x) => ids.includes(x.id) && !busy(x));
      const sent = drop.filter((x) => !x.local).map((x) => x.id);
      const r = sent.length ? await call("delete", { threads: sent }) : { deleted: [] };
      /* 답하는 중인 대화의 객체는 그대로 두어야 하므로 서버가 준 목록으로 갈아끼우지 않는다 */
      const gone = new Set([...r.deleted, ...drop.filter((x) => x.local).map((x) => x.id)]);
      st.threads = st.threads.filter((x) => !gone.has(x.id));
      if (r.trash) st.trash = r.trash;
      list.picked = new Set([...list.picked].filter((id) => !gone.has(id)));
      if (gone.size) reset();  // 지웠으면 고르기를 마친다. 되돌리기는 알림에 있다
      if (gone.has(st.cur)) { hooks.left(); hooks.render(); }
      const undo = r.batch ? { label: t("撤销"), fn: () => work(() => restore({ batch: r.batch })) } : null;
      if (gone.size) PR.toast(t("已删除 {n} 个对话", { n: gone.size }), undo, 10000);
      else if (r.busy?.length) PR.toast(t("正在回答的对话没有删除"));
    }
    async function restore(body) {
      const r = await call("restore", body), have = new Set(st.threads.map((x) => x.id));
      st.threads = st.threads.concat(r.threads.filter((x) => r.restored.includes(x.id) && !have.has(x.id)))
        .sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
      st.trash = r.trash;
      if (!st.trash.length) list.bin = false;
      PR.toast(t("已恢复 {n} 个对话", { n: r.restored.length }));
    }

    /* 목록 안의 단추. 여기서 처리했으면 true */
    function act(c, b, e) {
      if (c === "pick-start") { reset(); list.picking = true; paint(); }
      else if (c === "pick-end") { reset(); paint(); }
      else if (c === "pick-row") { list.picked = PR.pick.toggle(list.picked, free(), b.dataset.id, b.checked, e?.shiftKey ? list.last : ""); list.last = b.dataset.id; paint(); }
      else if (c === "pick-all") { list.picked = PR.pick.coverage(list.picked, free()) === "all" ? new Set() : new Set(free()); paint(); }
      else if (c === "pick-del") work(() => remove([...list.picked]));
      else if (c === "list-filter") {
        list.filter = b.dataset.f;
        const can = new Set(free());  // 안 보이는 것이 고른 채로 남아 함께 지워지지 않게
        list.picked = new Set([...list.picked].filter((id) => can.has(id)));
        paint();
      } else if (c === "bin-open") { reset(); list.bin = true; paint(); }
      else if (c === "bin-close") { list.bin = false; paint(); }
      else if (c === "bin-back") work(() => restore({ threads: [b.dataset.id] }));
      else if (c === "bin-empty") {
        PR.confirm({ title: t("彻底删除这 {n} 个对话？", { n: st.trash.length }), body: t("彻底删除后不能恢复。"), ok: t("彻底删除"), danger: true, at: b })
          .then((ok) => ok && work(async () => { st.trash = (await call("purge", {})).trash; list.bin = false; }));
      } else return false;
      return true;
    }
    /* Esc: 한 겹씩 물러난다 */
    function back() {
      if (!st.listOpen) return false;
      if (list.bin || list.picking) { reset(); paint(); } else { st.listOpen = false; hooks.render(); }
      return true;
    }
    return { html, act, back, reset, settle, remove: (id) => work(() => remove([id])) };
  };
})(window.PR);
