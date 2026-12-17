/* 문제집 모드: 원본 쪽은 논문 모드의 PDF 창（reader/pageview.js）을 그대로 쓴다. 이 파일은 study-now·study-spots 를
   PDF 창의 따라가기·짚기·덮개·쪽 고르기로 잇는다. PR.studyBook = { show(on), isOpen() } 도 여기서 준다. 담당: W2. */
(function (PR) {
  "use strict";
  if (PR.mode !== "study") return;
  PR.studyBook = {
    show: (on) => on ? PR.openSide("pages") : PR.closeDockTab("pages"),
    isOpen: () => PR.dockVisible("pages"),
  };
})(window.PR);
