/* 문제집의 글 표면（reader/surfaces.js 의 계약）: 배우기 장면의 글에서 고르고, 칠하고, 노트를 쓰고, 그 자리로 돌아온다.
   앵커는 study/p/<문제>/<장면> 또는 study/c/<공통 개념>/<개념 장면>. 논문 모드에서도 등록된다（자료가 없으니 note.place 로 답한다）.
   장면에 고를 수 있는 글은 lesson.js 가 [data-st-text] 로 표시한다. */
(function (PR) {
  "use strict";
  const enc = encodeURIComponent, dec = decodeURIComponent;
  const codec = PR.studyAnchor = {
    encode: (x) => (x.concept != null ? "study/c/" + enc(x.concept) : "study/p/" + enc(x.problem)) + "/" + enc(x.scene),
    decode(anchor) {
      const m = /^study\/([pc])\/([^/]+)\/([^/]+)$/.exec(String(anchor || ""));
      if (!m) return null;
      try {
        const out = { kind: m[1], scene: dec(m[3]) };
        out[m[1] === "p" ? "problem" : "concept"] = dec(m[2]);
        return out;
      } catch (e) { return null; }
    },
  };

  const S = () => PR.study;
  const inStudy = () => PR.mode === "study" && !!S();
  const learning = () => inStudy() && S().now.mode === "learn";
  const rendered = () => (learning() ? document.querySelector("#stLesson [data-st-anchor]") : null);
  function scope(only) {
    const el = rendered();
    if (!el) return null;
    if (!only) return el.closest(".st-scene") || el;
    if (el.getAttribute("data-st-anchor") === only) return el;
    return Array.from(document.querySelectorAll("#stLesson .st-read-step[data-st-anchor]"))
      .find(step => step.getAttribute("data-st-anchor") === only) || null;
  }
  const textRoots = (el) => Array.from(el.querySelectorAll("[data-st-text]"));
  /* 장면 제목의 글 표시（**, $, [[a|…]]）는 이름에 넣지 않는다 */
  const plain = (s) => S().plain(s);
  const label = (p, title) => PR.t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + (title ? " · " + plain(title) : "");

  /* ---------- 고른 글 ---------- */
  const elementOf = (n) => (n && n.nodeType === 1 ? n : n && n.parentElement);
  const inText = (n, scene) => {
    const el = elementOf(n), root = el && el.closest("[data-st-text]");
    return !!root && root.closest("#stLesson [data-st-anchor]") === scene;
  };
  /* 인용 노드: anchor.js 의 partOf 처럼 수식은 LaTeX 로. 뿌리마다 잘라 담아, 사이의 그림·용어 단추는 빠진다 */
  function contentOf(roots, range) {
    const content = [], whole = PR.mathSelectionRange(range);
    function collect(node) {
      if (node.nodeType === 3) { if (node.textContent) content.push({ type: "text", text: node.textContent }); return; }
      if (node.matches && node.matches(".katex")) {
        const tex = node.querySelector('annotation[encoding="application/x-tex"]');
        if (tex && tex.textContent) { content.push({ type: "inlineMath", attrs: { latex: tex.textContent } }); return; }
      }
      if (node.matches && node.matches(".katex-mathml, button")) return;
      node.childNodes.forEach(collect);
    }
    for (const root of roots) {
      if (!whole.intersectsNode(root)) continue;
      const r = whole.cloneRange();
      if (!root.contains(r.startContainer)) r.setStart(root, 0);
      if (!root.contains(r.endContainer)) r.setEnd(root, root.childNodes.length);
      collect(r.cloneContents());
    }
    return content;
  }
  function read(range) {
    if (!range || range.collapsed || !learning()) return null;
    const start = elementOf(range.startContainer), scene = start && start.closest("#stLesson [data-st-anchor]");
    /* 문단 세 번 누르기는 끝이 다음 요소의 0 번째에 온다: 거기서는 고른 글이 없으니 밖이어도 된다 */
    if (!scene || !inText(range.startContainer, scene) || (range.endOffset !== 0 && !inText(range.endContainer, scene))) return null;
    const anchor = scene.getAttribute("data-st-anchor"), d = codec.decode(anchor), problem = S().problem(S().now.problem);
    if (!d || !problem) return null;
    const roots = textRoots(scene), part = PR.selectionPart(roots, range, anchor, anchor);
    if (!part) return null;
    const now = PR.studyLesson && PR.studyLesson.state();
    const sc = now && (now.scenes.find(s => s.id === (d.kind === "c" ? "concept/" : "") + d.scene) || now.scenes[now.idx]);
    return Object.assign(part, {
      quoteContent: contentOf(roots, range),
      markdown: PR.selectionMarkdown(range),
      rect: range.getBoundingClientRect(),
      sourceText: problem.text || "",
      place: { problem: problem.id, scene: d.scene, page: problem.page, no: problem.no, label: label(problem, sc && sc.title) },
    });
  }
  function locate(part) {
    const el = scope(part.anchor);
    if (!el) return null;
    const roots = textRoots(el), A = PR.anchorText;
    const i = A.findQuote(A.fullText(roots), part.quote, part.prefix, part.suffix, part.start);
    return i < 0 ? null : { el: roots, i };
  }

  /* ---------- 순서와 이름 ---------- */
  /* 공통 개념 장면은 노트를 쓴 문제에 속한다. 그 문제가 없으면 지금 문제 */
  function problemOf(d, place) {
    if (d.kind === "p") return S().problem(d.problem);
    return (place && S().problem(place.problem)) || S().problem(S().now.problem);
  }
  /* 받아 둔 설명에서 장면의 자리와 제목 */
  function sceneOf(d, problem) {
    const got = S().lessons && S().lessons[problem.id];
    if (!got || !PR.studyLesson) return { at: 0, title: "" };
    const list = PR.studyLesson.expand(got.lesson, got.concept, false);
    const id = d.kind === "c" ? "concept/" + d.scene : d.scene;
    let at = list.findIndex((s) => s.id === id), sc = list[at];
    if (at < 0 && d.kind === "c") { at = list.findIndex((s) => s.fromConcept); sc = got.concept && got.concept.short; }
    return { at: Math.max(0, at), title: (sc && sc.title) || "" };
  }
  function where(anchor, note) {
    const d = codec.decode(anchor), place = note && note.place;
    const problem = d && inStudy() && problemOf(d, place);
    if (!problem) {
      return { order: place ? (+place.page || 0) * 1000 + (parseInt(place.no, 10) || 0) : 1e9, section: (place && place.label) || PR.t("习题集"), page: (place && place.page) || null };
    }
    const book = ((S().data && S().data.problems) || []).slice().sort((a, b) => a.page - b.page || a.no - b.no);
    const sc = sceneOf(d, problem);
    return {
      order: book.findIndex((p) => p.id === problem.id) * 1000 + sc.at,
      section: !sc.title && place && place.problem === problem.id && place.label ? place.label : label(problem, sc.title),
      page: problem.page,
    };
  }

  /* ---------- 그 자리로 ---------- */
  let pending = null;  // 장면이 그려지면 보여 줄 표시 { anchor, id }
  function reveal(id) {
    if (!id) return;
    const marks = Array.from(document.querySelectorAll('#stLesson mark.hl[data-note="' + String(id).replace(/["\\]/g, "\\$&") + '"]'));
    if (!marks.length) return;
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    marks[0].scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    marks.forEach((m) => m.classList.add("active"));
    setTimeout(() => marks.forEach((m) => m.classList.remove("active")), 1600);
  }
  /* opts.note 는 노트 id（surfaces.go 의 약속）. 노트 객체가 와도 받는다. 초점은 옮기지 않는다 */
  function go(anchor, opts) {
    const d = codec.decode(anchor);
    if (!d || !inStudy()) return false;
    const given = opts && opts.note, id = (given && given.id) || given || "";
    const note = given && given.id ? given : id && PR.myNotes && PR.myNotes().find((n) => n.id === id);
    const problem = problemOf(d, note && note.place);
    if (!problem) return false;
    const step = scope(anchor);
    if (step && S().now.problem === problem.id) {
      if (step.matches?.(".st-read-step")) {
        step.querySelectorAll("details").forEach(panel => {
          if (id && Array.from(panel.querySelectorAll("mark.hl")).some(m => m.dataset.note === id)) panel.open = true;
        });
        if (!id) step.scrollIntoView({ block: "start" });
      }
      reveal(id);
      return true;
    }
    pending = { anchor, id };
    S().go({ mode: "learn", problem: problem.id, scene: d.kind === "c" ? "concept/" + d.scene : d.scene });
    return true;
  }
  function canGo(anchor) {
    const d = codec.decode(anchor);
    if (!d || !inStudy()) return false;
    return d.kind === "p" ? !!S().problem(d.problem) : !!(S().data && S().data.problems.length);
  }
  function link(anchor, noteId) {
    const paper = PR.state && PR.state.paper;
    if (PR.store.mode === "static" || (paper && paper.meta && paper.meta.source_type === "web")) return "";
    return "/study/" + enc(PR.pid) + "#a=" + enc(anchor) + (noteId ? "&n=" + enc(noteId) : "");
  }

  PR.surfaces.add({
    id: "study", mode: "study", noteHome: "panel",
    owns: (a) => String(a).startsWith("study/"),
    read, locate, scope, where, go, canGo, link,
    shown: (a) => !!scope(a),
    host: (a) => scope(a),
    place: (selected) => (selected && selected.place) || null,
    tools: (selected) => ({ pens: true, note: true, docNote: true, question: true, ask: true, copy: true, translate: PR.store.mode === "server", original: !!(selected && selected.sourceText) }),
    cite: () => true,
  });

  PR.on("study-scene", (e) => {
    if (PR.applyMarks && !e.moved) PR.applyMarks(e.all ? undefined : e.anchor);
    const want = pending; pending = null;
    if (want && want.anchor === e.anchor) reveal(want.id);
  });
  /* 다른 모드에서 온 주소（#a=…&n=…）: 지난번 보던 곳을 연 뒤에（core.js 의 study-open） 한 번 간다 */
  PR.on("study-open", () => {
    if (PR.mode !== "study" || !/^#a=/.test(location.hash || "")) return;
    const q = new URLSearchParams(location.hash.slice(1));
    history.replaceState(history.state, "", location.pathname + (location.search || ""));
    go(q.get("a"), { note: q.get("n") || "" });
  });
})(window.PR);
