/* 해설 속 실험（result 의 artifact）: 제목, 대표 화면, 관찰할 점만 그린다. 코드는 이 문서에서 절대 돌지 않는다.
   '실험 열기' 를 눌렀을 때만 데스크톱 브리지에 넘기고, 권한 확인과 격리 실행은 메인 프로세스가 맡는다.
   글은 textContent 로만 쓰고, 그림은 검사한 JPEG 만 data: 주소로 붙인다. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(root);
  else root.StudyBoardArtifact = make(root);
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const MAX_IMAGE = 131072;
  const opening = new Map();  // 실험 id → 여는 중인 요청. 단계를 오가며 다시 그려도 창을 두 번 열지 않는다
  let serial = 0;

  const plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const filled = (value) => typeof value === "string" && value.trim() !== "";
  const isJpeg = (value) => typeof value === "string" && value.length <= MAX_IMAGE && value.length % 4 === 0 &&
    value.startsWith("/9j/") && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
  const valid = (item) => plain(item) && item.kind === "artifact" && item.version === 1 && filled(item.id) &&
    filled(item.title) && filled(item.description) && plain(item.files) && Array.isArray(item.libraries) && isJpeg(item.image);

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.setAttribute("class", cls);
    if (text != null) node.textContent = text;
    return node;
  }
  function icon() {
    const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", "M13 5h6v6M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4");
    svg.append(path);
    return svg;
  }

  const canOpen = () => typeof root.easyreadDesktop?.studyTools === "function";
  /* 메인 프로세스가 준 까닭만 보여 준다. IPC 자체의 오류 글은 배우는 사람에게 뜻이 없다 */
  function open(item) {
    let job = opening.get(item.id);
    if (!job) {
      job = Promise.resolve().then(() => root.easyreadDesktop.studyTools({ action: "openArtifact", artifact: item }))
        .then(answer => ({ ok: answer?.ok === true, text: answer?.text }), () => ({ ok: false }))
        .finally(() => opening.delete(item.id));
      opening.set(item.id, job);
    }
    return job;
  }
  function reason(text, t) {
    switch (text) {
      case "Programs disabled": case "Language disabled": return t("打开实验需要在代码权限中允许 JavaScript。");
      case "Permission declined": return t("未获运行许可。");
      case "Program capacity reached. Try again later.": return t("请先关闭一个实验窗口，再试一次。");
      case "Program timed out": return t("实验启动超时，请重试。");
      case "Program cancelled": case "The experiment closed its window": return t("实验已停止。");
      default: return t("没能打开实验。请重试或让 AI 检查实验。");
    }
  }

  function opener(item, t, titleId, live) {
    const button = el("button", "ba-open"), label = el("span", "", t("打开实验")), status = el("p", "br-sr");
    button.type = "button";
    button.setAttribute("aria-describedby", titleId);
    button.append(icon(), label);
    status.setAttribute("role", "status");
    if (!live) return { button, status };  // 숨은 보드 검사: 배치만 같고 누를 수 없다
    const say = (text, failed) => { status.setAttribute("class", failed ? "br-issue ba-error" : "br-sr"); status.textContent = text; };
    /* disabled 를 쓰면 포커스를 잃으므로 aria-disabled 로 막는다 */
    const busy = (on) => {
      for (const name of ["aria-disabled", "aria-busy"]) if (on) button.setAttribute(name, "true"); else button.removeAttribute(name);
      label.textContent = on ? t("正在打开实验…") : t("打开实验");
    };
    const follow = async () => {
      busy(true); say(t("正在打开实验…"), false);
      const { ok, text } = await open(item);
      busy(false);
      if (ok) say(t("实验已在新窗口打开。"), false);
      else say(reason(text, t), true);
    };
    button.addEventListener("click", () => { if (button.getAttribute("aria-disabled") !== "true") follow(); });
    if (opening.has(item.id)) follow();
    return { button, status };
  }

  /* opts.live: 배우기 화면이면 true, 숨은 보드 검사면 false. opts.report: 보일 수 없는 까닭을 받는다（AI 가 읽는 글） */
  function mount(host, item, translate, opts) {
    const t = typeof translate === "function" ? translate : (key) => key, { live = true, report = () => {} } = opts || {};
    host.textContent = "";
    const card = el("section", "br ba"), notice = (text) => { const p = el("p", "br-issue", text); p.setAttribute("role", "note"); return p; };
    card.setAttribute("data-kind", "artifact");
    host.append(card);
    if (!valid(item)) {
      card.append(notice(t("无法显示这个实验。")));
      report("This experiment result is damaged; publish it again from workspace");
      return null;
    }
    const titleId = "ba-title-" + (++serial), head = el("header", "br-head"), title = el("h2", "br-title", item.title);
    title.id = titleId;
    card.setAttribute("aria-labelledby", titleId);
    head.append(title); card.append(head);
    if (!live || canOpen()) {
      const { button, status } = opener(item, t, titleId, live);
      head.append(button); card.append(status);
    }
    const figure = el("figure", "ba-figure"), image = el("img", "ba-image"), caption = el("figcaption", "ba-caption", item.description);
    image.alt = t("实验画面：{title}", { title: item.title });
    caption.setAttribute("data-st-text", "");
    image.addEventListener("error", () => {
      image.replaceWith(notice(t("无法显示实验画面。")));
      report("The preview picture of this experiment cannot be shown; preview and publish it again");
    });
    image.src = "data:image/jpeg;base64," + item.image;
    figure.append(image, caption); card.append(figure);
    if (live && !canOpen()) card.append(el("p", "ba-hint", t("可以在桌面应用中打开这个实验。")));
    return card;
  }

  return { mount, valid };
});
