/* Portable source only. Never transfer permissions, history or verification claims. */
(function (PR) {
  "use strict";
  const format = "nuguna-tool", version = 1;
  const invalid = () => new Error(PR.t("请选择有效的 Nuguna 工具文件。"));
  function pack({ name, language, source }) {
    if (typeof name !== "string" || !name.trim() || name.length > 80 || /[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name) ||
        !["python", "javascript"].includes(language) || typeof source !== "string" ||
        !source.trim() || source.includes("\0") || new TextEncoder().encode(source).length > 65536) throw invalid();
    return { format, version, name: name.trim(), language, source };
  }
  async function read(file) {
    // Even 64 KiB of escaped control characters fit in this envelope.
    if (!file || file.size > 400000) throw invalid();
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw invalid(); }
    if (data?.format !== format || data.version !== version || Object.keys(data).length !== 5) throw invalid();
    return pack(data);
  }
  async function write(tool) {
    const data = pack(tool);
    const filename = "Nuguna-" + data.name.replace(/[\\/:*?"<>|]/g, "_") + ".nuguna-tool.json";
    const target = await PR.chooseExportFile(filename);
    if (!target) return false;
    return target.save(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  }
  PR.toolFile = { read, write };
})(window.PR);
