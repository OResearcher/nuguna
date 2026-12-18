/* 글 표면 엔진: 선택·형광펜·노트·인용·이동이 "이 앵커의 글은 어느 화면의 어디에 있나"를 묻는 단 한 곳.
   논문（블록 #b-<id>. 웹 기사도 같은 블록이라 논문 표면에 든다）과 문제집（배우기 장면） 같은 표면이 add() 로 들어오고,
   anchor.js·margin.js·notespanel.js·chat-references.js·chat.js·paper-note-sources.js 는 표면을 직접 알지 않고 여기만 부른다.

   표면（surface）이 갖출 것. 없는 칸은 BASE 의 기본값을 쓴다.
     id                       "paper" | "study" …
     mode                     이 표면이 그려지는 PR.mode（"paper" | "study"）. 다른 모드의 앵커로 가려면 link() 의 주소를 연다
     owns(anchor) → bool      이 표면의 앵커인가. paper 는 마지막 기본값이라 묻지 않는다
     read(range, sel) → Selected | null
                              지금 선택이 이 표면 안이면 Selected. 다른 표면의 것이면 null
     locate(part) → { el, i, length? } | null
                              화면에 그려진 글에서 인용（part: anchor, key, start, quote, prefix, suffix, side…）의 자리.
                              el 은 Element 또는 Element[]（PR.anchorText.fullText 로 잇는 글의 뿌리）, i 는 그 글에서의 위치
     shown(anchor) → bool     그 앵커의 글이 지금 화면에 그려져 있나. false 면 '잃음'이 아니라 '지금 여기 없음'
     scope(onlyAnchor) → Element | null
                              형광펜（mark.hl）을 지우고 다시 칠할 범위. null 이면 이번에 칠할 것이 없다
     clearMarks(onlyAnchor) / afterMarks(scope, onlyAnchor)
                              칠하기 앞뒤의 표면 고유의 일（논문: 웹 프레임, 거울 표시, 수식 표시）
     items() → [{ id, part, attrs }]
                              노트 말고도 이 표면이 칠할 것（논문: AI 토론 카드）. 기본 없음
     where(anchor, note) → { order, section, page }
                              노트 패널의 순서·묶음 머리, 인용 칩의 이름. 데이터가 없는 모드에서는 note.place 로 답한다
     place(selected) → object | null
                              새 노트에 함께 저장할 자리 정보（다른 모드에서도 이름을 보이려고）. 노트의 place 필드가 된다
     go(anchor, opts) → bool  같은 모드 안에서 그 자리로 간다（opts: note, noBack, instant, noFlash）. 못 가면 false
     canGo(anchor) → bool     같은 모드 안에서 갈 수 있나（노트 패널이 카드를 누를 수 있게 할지）
     link(anchor, noteId) → string
                              다른 모드에서 이 앵커를 여는 주소. 없으면 ""（갈 수 없음）
     host(anchor) → Element | null
                              그 앵커를 대표하는 화면 요소（깜박임, 출처 배지）
     tools(selected) → { pens, note, docNote, question, translate, ask, original, copy }
                              선택 막대에 보일 단추. original 은 원문 보기
     noteHome                 "margin" | "panel": 새 노트를 쓰는 곳
     cite(anchor) → bool      채팅 인용（참고 칩）으로 보낼 수 있나

   Selected = { anchor, key?, start, quote, prefix, suffix, side?, parts?, math?, quoteContent?, markdown, rect,
                sourceText?（원문 단추가 띄울 글）, place?, surface（read() 가 붙인다） } */
(function (PR) {
  "use strict";
  const BASE = {
    mode: "paper",
    owns: () => false,
    read: () => null,
    locate: () => null,
    shown: () => true,
    scope: () => null,
    clearMarks: () => {},
    afterMarks: () => {},
    items: () => [],
    where: () => ({ order: 1e9, section: "", page: null }),
    place: () => null,
    go: () => false,
    canGo: () => true,
    link: () => "",
    host: () => null,
    tools: () => ({ pens: true, note: true, docNote: true, question: true, translate: true, ask: true, original: false, copy: true }),
    noteHome: "margin",
    cite: () => true,
  };
  const list = [];  // 앞의 것부터 묻는다. paper 는 늘 맨 뒤의 기본값

  function add(surface) {
    const s = Object.assign({}, BASE, surface);
    const at = list.findIndex((x) => x.id === s.id);
    if (at >= 0) list.splice(at, 1);
    const paperAt = list.findIndex((x) => x.id === "paper");
    if (s.id === "paper" || paperAt < 0) list.push(s); else list.splice(paperAt, 0, s);
    return s;
  }
  const get = (id) => list.find((s) => s.id === id) || null;
  const of = (anchor) => list.find((s) => s.id !== "paper" && s.owns(String(anchor || ""))) || get("paper") || BASE;
  /* 지금 모드의 표면이 먼저 온다（노트 패널 순서） */
  const rank = (s) => (s.mode === (PR.mode || "paper") ? 0 : 1);

  PR.surfaces = {
    add, get, of,
    list: () => list.slice(),
    read(range, sel) {
      for (const s of list) {
        const r = s.read(range, sel);
        if (r) return Object.assign(r, { surface: s.id });
      }
      return null;
    },
    /* 같은 모드면 그 표면이 가고, 다른 모드면 그 모드의 주소를 연다. 갈 수 없으면 false */
    go(anchor, opts) {
      const s = of(anchor);
      if (s.mode === (PR.mode || "paper")) return s.go(anchor, opts || {}) !== false;
      const url = s.link(anchor, (opts || {}).note || "");
      if (!url) return false;
      location.href = url;
      return true;
    },
    canGo(anchor) {
      const s = of(anchor);
      return s.mode === (PR.mode || "paper") ? s.canGo(anchor) : !!s.link(anchor, "");
    },
    where: (anchor, note) => of(anchor).where(anchor, note),
    sortKey(anchor, note) { const s = of(anchor); return [rank(s), s.where(anchor, note).order]; },
    host: (anchor) => of(anchor).host(anchor),
  };
  /* 문서 하나에 하나뿐인 노트의 이름: 논문에서는 논문 노트, 문제집에서는 문제집 노트 */
  PR.docNoteName = () => (PR.mode === "study" ? PR.t("习题集笔记") : PR.t("论文笔记"));
  PR.docNoteHint = () => (PR.mode === "study" ? PR.t("整本习题集的感悟、总结、待办。自动保存。") : PR.t("整篇的感悟、总结、待办。自动保存。"));
})(window.PR);
