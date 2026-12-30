/* 복사는 문제집 안에서만 허용한다. 같은 실험이 여러 단계에 있어도 승인과 저장은 한 번씩 한다. */
(function (PR) {
  "use strict";
  const pending = new Set();
  const t = (key, vars) => PR.t(key, vars);

  function paint(button, shared) {
    const on = shared.includes(button.dataset.result);
    button.setAttribute("aria-checked", String(on));
    button.setAttribute("aria-disabled", String(pending.has(button.dataset.problem)));
  }

  function refresh(problem, saved) {
    if (!Array.isArray(saved?.shared)) return;
    for (const button of document.querySelectorAll("#stLesson .st-share")) {
      if (button.dataset.problem === problem) paint(button, saved.shared);
    }
  }

  async function toggle(button, title) {
    const { problem, result } = button.dataset;
    const S = PR.study, saved = S.lessons[problem];
    if (pending.has(problem) || !Array.isArray(saved?.shared)) return;
    const on = !saved.shared.includes(result);
    pending.add(problem);
    refresh(problem, saved);
    try {
      if (on && !await PR.confirm({
        title: t("允许复制“{title}”？", { title }),
        body: t("AI 可以在本书的其他题目中查看和复制这个实验的源代码。请先确认没有个人信息。关闭后将停止新复制，已有的副本会保留。"),
        ok: t("允许复制")
      })) return;
      if (!button.isConnected || S.lessons[problem] !== saved) return;
      const response = await S.api("share", { problem, result, on });
      if (response.problem !== problem || !Array.isArray(response.shared) || response.shared.includes(result) !== on) {
        throw new Error("Invalid experiment sharing response");
      }
      if (S.lessons[problem] !== saved) {
        await S.refresh(problem);
        return;
      }
      saved.shared = response.shared;
    } catch {
      PR.toast(PR.esc(t("未能更改复制权限，请重试。")));
    } finally {
      pending.delete(problem);
      refresh(problem, S.lessons[problem]);
    }
  }

  function controls(problem, saved) {
    if (!Array.isArray(saved?.shared)) return null;
    return (card, item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "st-share";
      button.dataset.problem = problem;
      button.dataset.result = item.id;
      button.setAttribute("role", "switch");
      button.textContent = t("允许在本书的其他题目中复制");
      button.setAttribute("aria-label", button.textContent + " · " + item.title);
      paint(button, saved.shared);
      button.addEventListener("click", () => toggle(button, item.title));
      card.append(button);
    };
  }
  PR.studyShare = { controls, refresh };
})(window.PR);
