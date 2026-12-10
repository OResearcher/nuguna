/* 界面语言。代码里只写中文：PR.t("已导入 {n} 篇", { n })；中文原文就是键，英文在 web/i18n/en.json。
   后端返回页面时按系统语言（或设置里选的）写好 <html lang>，不是简体中文时把词典塞进 #pr-i18n（繁体 zh-Hant.json、韩文 ko.json）。 */
window.PR = window.PR || {};
(function (PR) {
  "use strict";

  let dict = {};
  try { dict = JSON.parse((document.getElementById("pr-i18n") || {}).textContent || "{}"); } catch (e) { dict = {}; }
  PR.lang = ["en", "zh-Hant", "ko"].includes(document.documentElement.lang) ? document.documentElement.lang : "zh";
  PR.langChoice = document.documentElement.dataset.langChoice || "auto";  // 设置里选的：auto 跟随系统
  PR.target = document.documentElement.dataset.target || "zh";  // 译文语言（论文翻成什么），名字表在 util.js
  PR.targetChoice = document.documentElement.dataset.targetChoice || PR.target;  // 设置里选的：auto 跟着界面语言

  // 程序名：词条沿用 EasyRead 的原文（方便合并上游），显示时换成 Nuguna；先换名再填变量，论文标题等内容不受影响
  PR.APP = "Nuguna";
  const brand = (s) => s.replace(/EasyRead/g, PR.APP);
  const fill = (s, vars) => vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
  PR.t = (zh, vars) => fill(brand(PR.lang !== "zh" ? dict[zh] || zh : zh), vars);

  /* 写死在 HTML 里的中文：按原文整句对照替换，HTML 不用改 */
  const CJK = /[一-鿿]/;
  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  PR.translateDom = function (root) {
    if (PR.lang === "zh") return;
    root = root || document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const raw = n.nodeValue, key = raw.trim();
      if (key && CJK.test(key) && dict[key]) n.nodeValue = raw.replace(key, brand(dict[key]));
    }
    root.querySelectorAll("*").forEach((el) => ATTRS.forEach((a) => {
      const v = el.getAttribute(a);
      if (v && CJK.test(v) && dict[v.trim()]) el.setAttribute(a, brand(dict[v.trim()]));
    }));
  };
  if (PR.lang !== "zh") {
    if (dict[document.title]) document.title = dict[document.title];
    if (document.body) PR.translateDom(document.body);
    else document.addEventListener("DOMContentLoaded", () => PR.translateDom(document.body));
  }
})(window.PR);
