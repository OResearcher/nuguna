/* API 连接：Key 存在哪一格，自己添加的连接（公司的、个人的，同一个地址可以有好几个）。
   Key 只存在后端；页面只知道哪一格存过，和写成 $环境变量 的名字。 */
(function (PR) {
  "use strict";
  const url = (value) => String(value || "").trim().replace(/\/+$/, "");
  /* 和后端 app/api_keys.py 的 key_id 一致 */
  PR.apiKeyId = (preset, base, connection) => preset || (connection ? "conn:" + connection : "url:" + url(base));
  PR.apiHasKey = (s, preset, base, connection) => {
    const slot = PR.apiKeyId(preset, base, connection);
    return (s.cfg.openai.saved_keys || []).includes(slot) || !!(s.chatKeys || {})[slot];
  };
  PR.apiEnvKey = (s, preset, base, connection) => {
    const slot = PR.apiKeyId(preset, base, connection), typed = (s.chatKeys || {})[slot];
    return typed ? (/^\$/.test(typed) ? typed : "") : (s.cfg.openai.env_keys || {})[slot] || "";
  };

  const same = (c, m) => (c.id || "") === (m.connection || "") && (!!c.id || url(c.base_url) === url(m.base_url));

  function list(s) {
    const out = (s.cfg.openai.custom_apis || []).map((c) => ({ ...c }));
    // 早先的模型卡片只记了地址，也当成一个连接列出来，不用重填 Key
    for (const m of (s.chat || {}).models || []) {
      if (m.engine === "openai" && !m.preset && m.base_url && !out.some((c) => same(c, m))) {
        out.push({ id: m.connection || "", name: hostName(m.base_url), base_url: url(m.base_url), api: m.api || "chat" });
      }
    }
    return out;
  }
  const find = (s, m) => list(s).find((c) => same(c, m));

  /* 名字空着就用地址里的域名 */
  function hostName(base) {
    try { return new URL(base).host.replace(/^(www|api)\./, ""); } catch (e) { return PR.t("自定义地址"); }
  }

  function valid(base) {
    try { return /^https?:$/.test(new URL(url(base)).protocol); } catch (e) { return false; }
  }

  /* http 地址不加密。本机和局域网没关系，外面的要提醒 */
  function exposed(base) {
    if (!valid(base)) return false;
    const u = new URL(url(base)), h = u.hostname;
    return u.protocol === "http:" && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[::1\]|\[f[cd])/.test(h) &&
      !/\.(local|lan|home|internal)$/.test(h) && h.includes(".");
  }

  /* f：{connection, connection_name, base_url, api, key}。存好后 f.connection 是它的编号 */
  function save(s, f) {
    const all = list(s), old = f.connection || f.saved_connection ? all.find((c) => same(c, f)) : null;
    const row = { id: old ? old.id || "" : "c" + Date.now().toString(36), name: String(f.connection_name || "").trim().slice(0, 80) || hostName(f.base_url),
      base_url: url(f.base_url), api: f.api || "chat" };
    if (old) Object.assign(old, row); else all.push(row);
    s.cfg.openai.custom_apis = all;
    f.connection = row.id; f.connection_name = row.name; f.saved_connection = true;
    for (const m of s.chat.models) if (m.engine === "openai" && !m.preset && same(row, m)) { m.source = row.name; m.base_url = row.id ? row.base_url : m.base_url; }
    return row;
  }

  PR.connections = { list, find, save, hostName, valid, exposed, url };
})(window.PR);
