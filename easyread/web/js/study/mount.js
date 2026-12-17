/* 문제집 모드（body.ng-study）일 때만 가운데 화면 틀（#studyStageTpl）을 #stage 뒤에 붙인다.
   논문 모드에서는 #stFind·#stLesson 이 없으므로 문제집 화면 파일들은 처음의 `if (!root) return` 에서 멈춘다. */
(function (PR) {
  "use strict";
  if (PR.mode !== "study") return;  // PR.mode 는 reader/store.js 가 정한다
  const tpl = document.getElementById("studyStageTpl"), stage = document.getElementById("stage");
  if (tpl && stage) stage.after(tpl.content.cloneNode(true));
})(window.PR);
