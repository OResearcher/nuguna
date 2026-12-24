/* 设置页共用的积木：一节、一行、下拉框、开关。每一页都用它们拼，间距和对齐只在 settings.css 的 .set-* 里管。
   一行 = 左边名字和一句说明，右边控件；窄屏时下拉框换到下一行，开关仍在右边。 */
(function (PR) {
  "use strict";
  const attrs = (list) => Object.entries(list || {}).map(([k, v]) => v === true ? " " + k : v === false || v == null ? "" : " " + k + '="' + PR.esc(v) + '"').join("");

  /* title 可以空着；o.action 放在标题右边，o.note 是标题下面的一句话 */
  PR.setSection = (title, rows, o = {}) => '<section class="set-sec' + (o.cls ? " " + o.cls : "") + '">' +
    (title ? '<div class="set-sec-head"><h3>' + title + "</h3>" + (o.action || "") + "</div>" : "") +
    (o.note ? '<p class="set-note">' + o.note + "</p>" : "") + '<div class="set-rows">' + rows + "</div></section>";

  /* 控件只有一个输入时整行是 label，点名字也有用；有按钮或两个控件时用 div（o.plain） */
  PR.setRow = (name, hint, control, o = {}) => {
    const tag = o.plain ? "div" : "label";
    return "<" + tag + ' class="set-row' + (o.cls ? " " + o.cls : "") + '"><span class="set-row-text"><b>' + name + "</b>" + (hint ? "<small>" + hint + "</small>" : "") +
      (o.warn ? '<small class="set-warn">' + o.warn + "</small>" : "") + '</span><span class="set-row-control">' + control + "</span></" + tag + ">";
  };
  PR.setSelect = (key, options, value, o) => '<select class="input" ' + key + attrs(o) + ">" + PR.opt(options, value) + "</select>";
  PR.setSwitch = (name, hint, key, on) => PR.setRow(name, hint, '<input type="checkbox" class="switch" ' + key + (on ? " checked" : "") + ">", { cls: "inline" });
  PR.setReset = (key, label) => '<div class="set-reset"><button type="button" class="linkish" ' + key + ">" + label + "</button></div>";
})(window.PR);
