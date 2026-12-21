/* 문제집 모드: "AI에게 질문"은 논문 모드의 채팅（reader/chat.js）을 그대로 쓴다. 이 파일은 지금 보는 문제·장면을
   채팅의 맥락으로 건네고, 채팅에서 그 문제로 돌아오는 길을 잇는다. 담당: W3. */
(function (PR) {
  "use strict";
  if (PR.mode !== "study") return;
  const S = PR.study;
  const WITH_PROBLEM = ["skim", "learn", "recall"];

  function sceneTitle(problem, scene) {
    const d = S.lessons[problem];
    if (!d || !scene) return "";
    const concept = d.concept || {}, shared = /^concept\//.test(scene);
    const list = shared ? [].concat(concept.scenes || [], concept.short || []) : (d.lesson && d.lesson.scenes) || [];
    const id = shared ? scene.slice("concept/".length) : scene;
    return S.plain((list.find((s) => s.id === id) || {}).title);
  }

  PR.chatContext = function () {
    const now = S.now || {};
    const p = WITH_PROBLEM.includes(now.mode) && now.problem ? S.problem(now.problem) : null;
    if (!p) return null;
    const scene = now.mode === "learn" ? now.scene || "" : "";
    const title = sceneTitle(p.id, scene);
    // 배우기에서 몇 번째 장면·어느 단계인지（lesson.js 가 아는 것을 읽기만 한다）
    const pos = scene && PR.studyLessonPos ? PR.studyLessonPos(p.id) : null;
    const study = { problem: p.id, scene };
    if (pos && pos.at) { study.at = String(pos.at).slice(0, 120); study.step = String(pos.step || "").slice(0, 120); }
    return { study, label: PR.t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + (title ? " · " + title : "") + (study.at ? " · " + study.at : "") };
  };

  /* 지금 보는 장면 그림의 사진（data URL）. AI 가 배우는 사람과 같은 그림을 본다. 그림이 없거나 다른 장면이면 null */
  PR.chatShot = async function () {
    const c = PR.chatContext();
    if (!c || !c.study.scene || !PR.studyLesson || !PR.studyLesson.shot) return null;
    const s = await PR.studyLesson.shot();
    return s && s.problem === c.study.problem && s.scene === c.study.scene ? s.image : null;
  };

  PR.chatIntro = () => ({
    title: PR.t("看着题目提问"),
    text: PR.t("现在看的题目和步骤会一起发给 AI。不懂哪一步、为什么，直接问。"),
    asks: [PR.t("这一步为什么是这样？"), PR.t("能再举一个更简单的例子吗？"), PR.t("为什么答案是这个？")],
  });

  const refresh = () => PR.chatRefresh?.();
  PR.on("study-data", refresh);
  PR.on("study-now", (now) => {
    refresh();
    // 장면 제목은 설명을 받은 뒤에야 안다
    const p = now.mode === "learn" && now.problem ? S.problem(now.problem) : null;
    if (p && p.lesson && !S.lessons[p.id]) S.lesson(p.id).then(refresh, () => {});
  });
  PR.on("chat-study-open", (to) => {
    if (S.problem(to.problem)) S.go({ mode: "learn", problem: to.problem, scene: to.scene || "" });
  });
})(window.PR);
