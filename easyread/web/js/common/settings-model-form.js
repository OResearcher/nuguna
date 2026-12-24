/* 设置 → AI 模型 → 添加 / 修改模型。从上往下三步：从哪里来 → 哪个模型 → 想多深。
   模型名单由后端给（/api/models/catalog），只有服务不给名单时才手填。
   填 API Key 后停一下就自动去读名单，不用另外点按钮。
   流程参考 deepseek-ai/deepseek-harness（MIT）的“读取模型 → 选择”，自定义接口的表单参考 lidge-jun/opencodex（MIT）。 */
(function (PR) {
  "use strict";
  const esc = PR.esc, root = () => PR.$("#settingsDlg"), conns = () => PR.connections;
  const preset = (s, id) => (s.presets || []).find((p) => p.id === id);
  const FIRST = ["deepseek", "opencode-go", "gemini", "openai", "anthropic", "openrouter"];  // 先露出来的几家，其余点“更多”
  const FORMATS = () => [["", PR.t("自动（看地址判断）")], ["chat", PR.t("OpenAI Chat（最常见）")], ["responses", "OpenAI Responses"],
    ["anthropic", "Anthropic"], ["google", "Google"], ["azure", "Azure OpenAI"]];
  const masked = (v) => String(v || "").startsWith("••••");
  let seq = 0, timer = null;

  /* ---------- 第一步：从哪里来 ---------- */
  function tile(key, name, note) {
    return '<button type="button" class="mp-source" data-mp-source="' + esc(key) + '"><b>' + esc(name) + "</b>" + (note ? "<small>" + esc(note) + "</small>" : "") + "</button>";
  }
  const group = (title, body) => '<section class="mp-group-box"><h4 class="set-h">' + title + "</h4>" + body + "</section>";

  function sourcesHtml(s) {
    const agents = (s.sources || []).filter((x) => x.installed), absent = (s.sources || []).filter((x) => !x.installed && x.install_url);
    const running = (s.locals || []).filter((x) => x.running), stopped = (s.locals || []).filter((x) => !x.running);
    const version = (id) => ((((s.found || {})[id] || {}).version || "").match(/\d+(\.\d+)+[\w.-]*/) || [""])[0];
    const waiting = s.scanError ? PR.t("检测失败，请重试") : !s.sources ? PR.t("检测中…") : "";
    const none = (text) => '<p class="hint">' + text + "</p>";
    const links = (rows) => '<div class="mp-links">' + rows.map((x) => '<a href="' + esc(x.install_url) + '" target="_blank" rel="noopener">' + esc(x.name) + " ↗</a>").join("") + "</div>";
    const guide = (label, rows) => rows.length ? '<details class="model-guides"><summary>' + label + "</summary>" + links(rows) + "</details>" : "";
    const apis = (s.presets || []).filter((p) => p.region !== "local"), has = (p) => PR.apiHasKey(s, p.id);
    const front = apis.filter((p) => has(p) || FIRST.includes(p.id)).sort((a, b) => has(b) - has(a) || FIRST.indexOf(a.id) - FIRST.indexOf(b.id));
    const rest = apis.filter((p) => !front.includes(p));
    const api = (p) => tile("api:" + p.id, p.name, has(p) ? PR.t("已存 Key") : p.free ? PR.t("有免费模型") : "");
    const own = conns().list(s).map((c) => tile("conn:" + (c.id || "") + "|" + c.base_url, c.name, c.base_url.replace(/^https?:\/\//, "")));
    return group(PR.t("这台电脑上的 AI 工具"), (waiting ? none(waiting) : agents.length ? '<div class="mp-sources">' + agents.map((x) => tile("cli:" + x.id, x.name, version(x.id))).join("") + "</div>"
      : none(PR.t("还没有找到已安装的工具。"))) + guide(PR.t("还能安装的工具"), absent)) +
      group(PR.t("这台电脑上运行的模型"), (running.length ? '<div class="mp-sources">' + running.map((x) => tile("api:" + x.id, x.name, PR.t("{n} 个模型", { n: x.count }))).join("") + "</div>"
        : waiting ? "" : none(PR.t("现在没有在运行的本机模型。打开 Ollama 或 LM Studio 后会出现在这里。"))) + guide(PR.t("安装和启动方法"), stopped)) +
      group(PR.t("用 API Key 连接"), '<div class="mp-sources">' + own.join("") + front.map(api).join("") +
        '<button type="button" class="mp-source mp-new" data-mp-source="new"><b>' + PR.icon("plus", "sm") + PR.t("自己填地址") + "</b><small>" + PR.t("公司服务器、中转接口等") + "</small></button></div>" +
        (rest.length ? '<details class="model-guides"><summary>' + PR.t("更多服务商（{n}）", { n: rest.length }) + '</summary><div class="mp-sources">' + rest.map(api).join("") + "</div></details>" : ""));
  }

  function choose(s, key) {
    const [kind, rest] = [key.split(":")[0], key.slice(key.indexOf(":") + 1)];
    const f = s.form = blank(kind === "cli" ? rest : "api");
    if (kind === "api") {
      const p = preset(s, rest);
      Object.assign(f, { preset: rest, base_url: p.base_url, api: p.api || "chat" });
    } else if (kind === "conn") {
      const [id, base] = [rest.slice(0, rest.indexOf("|")), rest.slice(rest.indexOf("|") + 1)];
      const c = conns().find(s, { connection: id, base_url: base });
      Object.assign(f, { connection: c.id || "", connection_name: c.name, base_url: c.base_url, api: c.api || "chat", saved_connection: true });
    }
    f.key = PR.apiEnvKey(s, f.preset, f.base_url, f.connection);
    load(s);
  }
  const blank = (kind) => ({ kind, preset: "", connection: "", connection_name: "", saved_connection: false, base_url: "", api: "", model: "", key: "", name: "",
    reasoning_effort: "", service_tier: "" });

  /* 卡片 → 表单 */
  function start(s, m) {
    s.pick = null;
    clearTimeout(timer); seq++;
    if (!m) { s.form = null; return; }
    const p = preset(s, m.preset), c = m.engine === "openai" && !m.preset ? conns().find(s, m) : null;
    s.form = Object.assign(blank(m.engine === "openai" ? "api" : m.engine), { preset: m.preset || "", connection: m.connection || "", saved_connection: !!c,
      connection_name: (c || {}).name || "", base_url: p && p.list_url ? p.base_url : m.base_url || (p || {}).base_url || "",
      api: p && p.list_url ? "chat" : m.api || (p || {}).api || "chat", call: p && p.list_url ? { api: m.api, base_url: m.base_url } : null,
      model: m.model || "", name: m.name || "", reasoning_effort: m.reasoning_effort || "", service_tier: m.service_tier || "" });
    s.form.key = PR.apiEnvKey(s, s.form.preset, s.form.base_url, s.form.connection);
    load(s);
  }

  /* ---------- 第二步：哪个模型 ---------- */
  function source(s) {
    const f = s.form;
    if (f.kind !== "api") return { engine: f.kind };
    return { engine: "openai", preset: f.preset, connection: f.connection, base_url: f.base_url, api: f.api, api_key: masked(f.key) ? "" : f.key || (s.chatKeys || {})[PR.apiKeyId(f.preset, f.base_url, f.connection)] || "" };
  }
  /* 还缺什么，填齐之前不去读名单 */
  function missing(s) {
    const f = s.form, p = preset(s, f.preset);
    if (f.kind !== "api") return "";
    if (!conns().valid(f.base_url)) return PR.t("填好接口地址后会自动读出模型。");
    if (p && p.key && !f.key && !PR.apiHasKey(s, f.preset)) return PR.t("填好 API Key 后会自动读出模型。");
    return "";
  }

  async function load(s, fresh) {
    const f = s.form, mine = ++seq, need = missing(s);
    clearTimeout(timer);
    const before = s.pick || {};
    s.pick = { q: before.q || "", typing: false, need, loading: !need, models: [], default: "" };
    paint(s);
    if (need) return;
    let got;
    try { got = await PR.api("/api/models/catalog", { method: "POST", body: Object.assign(source(s), { fresh: !!fresh }) }); }
    catch (err) { got = { models: [], error: err.message }; }
    if (mine !== seq || s.form !== f) return;  // 已经换了别的来源
    s.pick = Object.assign(s.pick, got, { loading: false });
    if (got.api && !f.api) f.api = got.api;
    if (!f.model && f.kind === "api") pickModel(s, got.default || (got.models.length === 1 ? got.models[0].id : ""));
    if (f.model && f.reasoning_effort && levels(s).known && !levels(s).list.includes(f.reasoning_effort)) {  // 名单变了，存着的档位没了
      PR.toast(PR.t("这个模型不再支持“{level}”，已改回默认。", { level: PR.effortLabel(f.reasoning_effort) }));
      f.reasoning_effort = "";
      PR.settingsTabs.chat.autoSave(s);
    }
    paint(s);
  }

  const row = (s) => ((s.pick || {}).models || []).find((m) => m.id === s.form.model);
  function pickModel(s, id) {
    const f = s.form, was = f.model;
    f.model = id;
    const m = row(s);
    f.call = m && m.api ? { api: m.api, base_url: m.base_url } : null;  // 有的服务每个模型的格式和地址不一样
    f.name = m ? m.name || m.id : "";
    if (was !== id) { f.reasoning_effort = ""; (s.pick || {}).check = null; }
  }

  function modelsHtml(s) {
    const f = s.form, k = s.pick || {};
    if (k.need) return '<p class="mp-empty">' + k.need + "</p>";
    if (k.loading) return '<p class="mp-empty" role="status"><span class="spin"></span> ' + PR.t("正在读取模型…") + "</p>";
    const err = k.error ? '<p class="mp-note bad" role="alert">' + esc(k.error) + (k.at && k.models.length ? " " + PR.t("下面是 {when} 读到的名单。", { when: new Date(k.at * 1000).toLocaleDateString() }) : "") +
      ' <button type="button" class="linkish" data-mp-reload>' + PR.t("重试") + "</button></p>" : "";
    const typing = k.typing || !k.models.length;
    if (typing) {
      return err + '<label class="field"><span>' + PR.t("模型 ID") + '</span><input class="input" data-mp="model" value="' + esc(f.model) + '" placeholder="' +
        (f.kind === "api" ? PR.t("服务商文档里的模型名") : PR.t("空着就用工具自己的默认模型")) + '"></label>' +
        (k.models.length ? '<button type="button" class="linkish" data-mp-typing="0">' + PR.t("从名单里选") + "</button>" : "");
    }
    const q = (k.q || "").trim().toLowerCase();
    const shown = k.models.filter((m) => !q || (m.id + " " + (m.name || "") + " " + (m.group || "")).toLowerCase().includes(q));
    let last = null, out = "";
    if (f.kind !== "api" && !q) out += line(s, { id: "", name: PR.t("工具的默认模型"), tag: PR.modelDefault(s, f.kind) || ((k.models.find((m) => m.id === k.default) || {}).name || ""), vision: true });
    for (const m of shown) {
      if ((m.group || "") !== last && (m.group || last)) out += '<div class="mp-group">' + esc(m.group || PR.t("其他")) + "</div>";
      last = m.group || "";
      out += line(s, m);
    }
    if (f.model && !k.models.some((m) => m.id === f.model) && !q) out = line(s, { id: f.model, tag: PR.t("名单里没有") }) + out;
    return err + (k.models.length >= 10 ? '<input class="input mp-search" type="search" data-mp-q value="' + esc(k.q || "") + '" placeholder="' + PR.t("在 {n} 个模型里找…", { n: k.models.length }) + '" aria-label="' + PR.t("找模型") + '">' : "") +
      '<div class="mp-list" role="radiogroup" aria-label="' + PR.t("模型") + '">' + (out || '<p class="mp-empty">' + PR.t("没有找到。") + "</p>") + "</div>" +
      '<button type="button" class="linkish" data-mp-typing="1">' + PR.t("名单里没有，自己填") + "</button>";
  }
  function line(s, m) {
    const name = s.form.kind === "claude" && m.id ? PR.modelName(s, "claude", m.id) : m.name || m.id;
    const sub = [m.tag && PR.t(m.tag), m.name && m.id && m.name !== m.id && s.form.kind !== "claude" && !m.id.startsWith("[") ? m.id : ""].filter(Boolean).join(" · ");
    const can = m.vision === false ? PR.t("只能读文字") : m.vision ? "" : PR.t("能否看图未知");
    return '<label class="mp-row"><input type="radio" name="mpModel" value="' + esc(m.id) + '"' + (m.id === s.form.model ? " checked" : "") + '><span class="mp-name"><b>' + esc(name) + "</b>" +
      (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + (can ? '<span class="mp-can">' + can + "</span>" : "") + "</label>";
  }

  /* ---------- 第三步：想多深 ---------- */
  function levels(s) {
    const f = s.form, m = row(s), k = s.pick || {};
    if (f.kind === "claude" || f.kind === "codex") return { known: true, list: PR.modelLevels({ engine: f.kind, model: f.model }, s.models) };
    const got = (m || {}).levels || k.levels;
    if (Array.isArray(got)) return { known: true, list: got };
    if (f.kind !== "api") return { known: false, list: [] };
    return { known: false, list: PR.modelLevels({ engine: "openai" }) };
  }
  function depthHtml(s) {
    const f = s.form, m = row(s), L = levels(s);
    if (f.kind === "api" && !f.model) return "";
    let out = "";
    const all = L.list.concat(f.reasoning_effort && !L.list.includes(f.reasoning_effort) ? [f.reasoning_effort] : []);
    if (all.length) {
      const auto = PR.usualEffort({ engine: f.kind, model: f.model }, s.models);
      out += '<fieldset class="mp-depth"><legend>' + PR.t("推理强度") + '</legend><div class="mp-levels">' + [""].concat(all).map((v) =>
        '<label><input type="radio" name="mpLevel" value="' + esc(v) + '"' + (v === f.reasoning_effort ? " checked" : "") + "><span>" + esc(v ? PR.effortLabel(v) : auto ? PR.t("默认（{level}）", { level: PR.effortLabel(auto) }) : PR.t("默认")) + "</span></label>").join("") +
        '</div><p class="hint">' + (L.known ? PR.t("越高想得越久，答得越慢。") : PR.t("不确定这个模型支持哪些档位。出错的话改回“默认”。")) + "</p></fieldset>";
    }
    if (f.kind === "codex" || f.preset === "openai" || f.service_tier) {
      out += '<label class="field mp-tier"><span>' + PR.t("速度") + '</span><select class="input" data-mp-tier>' + PR.opt([["", PR.t("跟随默认")], ["fast", PR.t("开启 Fast")], ["default", PR.t("标准速度")]], f.service_tier || "") + "</select></label>";
    }
    if (m && m.vision === false) out += '<p class="mp-note">' + PR.t("这个模型看不了图，图和公式的图片只能用文字告诉它。") + "</p>";
    const c = (s.pick || {}).check;
    if (s.editing === "new") out += '<div class="mp-uses">' + [["for_chat", PR.t("问 AI 时默认用它")], ["for_translation", PR.t("翻译时用它")]].map(([k, label]) =>
      '<label><input type="checkbox" data-mp-use="' + k + '"' + (f[k] ? " checked" : "") + "> " + label + "</label>").join("") + "</div>";
    return out + '<div class="mp-check"><button type="button" class="btn sm line" data-mp-check' + (c && c.busy ? " disabled" : "") + ">" + PR.t("确认能用") + "</button>" +
      (c ? '<span class="test-result ' + (c.busy ? "" : c.ok ? "ok" : "bad") + '" role="status">' + (c.busy ? '<span class="spin"></span> ' : "") + esc(c.text) + "</span>"
        : '<span class="hint">' + PR.t("会发一个很短的问题，按量付费的服务会收一点点费用。") + "</span>") + "</div>";
  }

  /* ---------- API 的连接信息 ---------- */
  function connectionHtml(s) {
    const f = s.form, p = preset(s, f.preset);
    if (f.kind !== "api") return "";
    const saved = PR.apiHasKey(s, f.preset, f.base_url, f.connection), local = p && !p.key;
    const input = (key, label, value, holder, type) => '<label class="field"><span>' + label + '</span><input class="input" type="' + (type || "text") + '" data-mp="' + key + '" value="' + esc(value || "") + '" placeholder="' + esc(holder) + '" autocomplete="off" spellcheck="false"></label>';
    const key = local ? "" : input("key", "API Key", f.key, saved ? PR.t("已保存，要换就填新的") : PR.t("sk-… 或 $环境变量名"), /^\$/.test(f.key) || !f.key && !saved ? "text" : "password");
    const format = '<label class="field"><span>' + PR.t("接口格式") + '</span><select class="input" data-mp="api">' + PR.opt(FORMATS(), f.api) + "</select></label>";
    const address = input("base_url", PR.t("接口地址"), f.base_url, "https://…/v1", "url") + '<p class="mp-note bad" data-mp-exposed' + (conns().exposed(f.base_url) ? "" : " hidden") + ">" +
      PR.t("这个地址没有加密（http），Key 在路上可能被别人看到。") + "</p>";
    if (p) {
      const link = p.key_url ? '<a href="' + esc(p.key_url) + '" target="_blank" rel="noopener">' + (p.key ? PR.t("获取 Key ↗") : PR.t("安装说明 ↗")) + "</a>" : "";
      return key + '<p class="hint preset-note">' + (p.note ? esc(PR.t(p.note)) + " " : "") + link + "</p>" +
        (p.list_url ? "" : '<details class="api-adv"' + (s.advOpen ? " open" : "") + "><summary>" + PR.t("换个地址") + "</summary>" + address + format + "</details>");
    }
    return '<div class="model-fields">' + input("connection_name", PR.t("名字（可不填）"), f.connection_name, f.base_url ? conns().hostName(f.base_url) : PR.t("例如：公司服务器")) + format + "</div>" + address + key;
  }

  /* ---------- 整页 ---------- */
  function title(s) {
    const f = s.form, p = f && preset(s, f.preset);
    if (!f) return PR.t("添加模型");
    return f.kind !== "api" ? PR.cliName(f.kind) : p ? p.name : f.saved_connection ? f.connection_name || conns().hostName(f.base_url) : PR.t("自己填地址");
  }
  function html(s) {
    const adding = s.editing === "new";
    const head = '<div class="model-heading">' + (adding && s.form ? '<button type="button" class="btn icon" data-mp-back aria-label="' + PR.t("换个来源") + '" title="' + PR.t("换个来源") + '">' + PR.icon("back", "sm") + "</button>" : "") +
      "<h3>" + esc(title(s)) + '</h3><button type="button" class="linkish" ' + (s.form ? "data-mp-reload" : "data-rescan") + ">" + PR.t("刷新") + "</button></div>";
    if (!s.form) return '<section class="model-editor">' + head + sourcesHtml(s) + "</section>";
    return '<section class="model-editor">' + head + connectionHtml(s) + "<div data-mp-models>" + modelsHtml(s) + "</div><div data-mp-depth>" + depthHtml(s) + "</div></section>";
  }
  /* 只重画名单和档位，正在打字的输入框不动 */
  function paint(s) {
    const list = PR.$("[data-mp-models]", root()), depth = PR.$("[data-mp-depth]", root());
    if (!s.form || !list || !depth) return;
    const box = PR.$(".mp-list", list), top = box ? box.scrollTop : null;
    list.innerHTML = modelsHtml(s);
    depth.innerHTML = depthHtml(s);
    const now = PR.$(".mp-list", list), on = now && PR.$("input:checked", now);
    if (now && top !== null) now.scrollTop = top;
    else if (on) now.scrollTop = Math.max(0, on.parentNode.offsetTop - now.clientHeight / 2);
  }

  function read(s) {
    const f = s.form;
    if (!f) return;
    PR.$$("[data-mp]", root()).forEach((el) => { f[el.dataset.mp] = el.value.trim(); });
    const adv = PR.$(".api-adv", root());
    s.advOpen = !!(adv && adv.open);
  }

  function input(e, s) {
    const el = e.target;
    if (el.matches("[data-mp-q]")) {
      const at = el.selectionStart;
      s.pick.q = el.value;
      paint(s);
      const again = PR.$("[data-mp-q]", root());
      if (again) { again.focus(); try { again.setSelectionRange(at, at); } catch (err) { /* 有的浏览器不让 */ } }
      return;
    }
    const key = s.form && el.dataset && el.dataset.mp;
    if (!key) return;
    s.form[key] = el.value.trim();
    if (key === "key") el.type = /^\$/.test(el.value) || !el.value ? "text" : "password";
    if (key === "base_url") {
      const warn = PR.$("[data-mp-exposed]", root());
      if (warn) warn.hidden = !conns().exposed(el.value);
    }
    if (key === "key" || key === "base_url") {  // 停下来再去读，免得每个字都发一次
      clearTimeout(timer);
      timer = setTimeout(() => load(s), 700);
    }
  }

  async function check(s) {
    const f = s.form, k = s.pick, call = f.call || {};
    if (f.kind === "api" && !f.model) return PR.toast(PR.t("先选一个模型"));
    k.check = { busy: true, text: PR.t("正在问一句…") };
    paint(s);
    const model = f.model;
    let r;
    try {
      r = await PR.api("/api/models/check", { method: "POST", body: Object.assign(source(s), { model, reasoning_effort: f.reasoning_effort, service_tier: f.service_tier, call_api: call.api || "", call_base_url: call.base_url || "" }) });
    } catch (err) { r = { ok: false, message: err.message }; }
    if (s.form !== f || s.pick !== k || f.model !== model) return;
    if (r.ok) { const m = row(s); if (m) m.vision = r.vision; }
    k.check = { ok: r.ok && !r.warning, text: !r.ok ? r.message : [PR.t("能用"), r.seconds >= 1 ? PR.t("{n} 秒", { n: r.seconds }) : "", r.vision ? PR.t("能看图") : PR.t("不能看图"), r.warning].filter(Boolean).join(" · ") };
    paint(s);
  }

  /* 返回 true：要重画整页；false：处理完了；null：不是这里的 */
  function click(e, s) {
    const t = (sel) => e.target.closest(sel);
    const from = t("[data-mp-source]");
    if (from) {
      if (from.dataset.mpSource === "new") { s.form = blank("api"); load(s); } else choose(s, from.dataset.mpSource);
      return true;
    }
    if (t("[data-mp-back]")) { start(s, null); return true; }
    if (!s.form) return null;
    if (t("[data-mp-reload]")) { read(s); load(s, true); return false; }
    const typing = t("[data-mp-typing]");
    if (typing) { s.pick.typing = typing.dataset.mpTyping === "1"; paint(s); return false; }
    if (t("[data-mp-check]")) { read(s); check(s); return false; }
    return null;
  }
  function change(e, s) {
    const el = e.target;
    if (!s.form) return null;
    if (el.name === "mpModel") { pickModel(s, el.value); paint(s); refocus("mpModel"); }
    else if (el.name === "mpLevel") { s.form.reasoning_effort = el.value; s.pick.check = null; paint(s); refocus("mpLevel"); }
    else if (el.dataset && el.dataset.mpUse) { s.form[el.dataset.mpUse] = el.checked; return false; }
    else if (el.matches("[data-mp-tier]")) s.form.service_tier = el.value;
    else if (el.dataset && el.dataset.mp) {
      const was = s.form.api;
      read(s);
      if (el.dataset.mp === "model") { pickModel(s, el.value.trim()); }
      if (el.dataset.mp === "api" && was !== s.form.api) load(s);
    } else return null;
    PR.settingsTabs.chat.autoSave(s);
    return false;
  }
  function refocus(name) {
    const el = PR.$('input[name="' + name + '"]:checked', root());
    if (el) el.focus({ preventScroll: true });
  }

  PR.modelForm = { start, html, read, input, change, click, load, levels };
})(window.PR);
