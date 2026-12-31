"use strict";
// Finds kept skills for a task described in Korean or English. Only words decide, so
// the same question over the same skills always gets the same answer.

const maxResults = 10;
const weights = { title: 4, kind: 3, purpose: 2, steps: 1 };

// Words for the same thing. A skill written in one language is found in the other one too.
// The first word of the first three groups is the name of a kind.
const groups = [
  ["3d", "3차원", "입체", "threejs", "webgl"],
  ["video", "영상", "동영상", "비디오", "webm", "녹화", "recording"],
  ["general", "일반"],
  ["animation", "animate", "motion", "playback", "play", "time", "애니메이션", "움직이기", "움직임", "움직이", "재생", "시간"],
  ["slider", "range", "슬라이더"],
  ["button", "버튼"],
  ["choice", "choose", "select", "option", "조건", "선택"],
  ["drag", "끌기", "끌어서"],
  ["canvas", "캔버스"],
  ["draw", "drawing", "picture", "그림", "그리기"],
  ["graph", "chart", "plot", "그래프", "차트"],
  ["shape", "geometry", "도형"],
  ["arrow", "vector", "화살표", "벡터"],
  ["rotate", "rotation", "회전"],
  ["gear", "기어", "톱니바퀴"],
  ["camera", "카메라"],
  ["calculate", "calculation", "compute", "계산"],
  ["verify", "check", "확인", "검산"]
];
const groupOf = new Map(groups.flatMap(words => words.map(word => [word, words[0]])));

const common = new Set(["a", "an", "the", "and", "or", "to", "for", "of", "in", "on", "at", "by", "with", "from", "as", "is",
  "are", "be", "it", "this", "that", "i", "me", "my", "we", "you", "how", "what", "which", "can", "please", "make", "create",
  "build", "show", "use", "using", "좀", "및", "수", "때", "것", "써요", "해요", "해줘", "해주세요", "보여", "보여줘", "줘요", "만들기",
  "만들어", "만들어줘", "만드는", "방법", "하기", "하는", "있는", "있어요"]);
const cjk = /[\p{Script=Hangul}\p{Script=Han}]/u;
const particle = /(?:으로|에서|로|을|를|은|는|이|가|의|에|와|과)$/;

function readWords(text) {
  const found = text.normalize("NFKC").toLowerCase().replaceAll("three.js", "threejs").match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  return [...new Set(found)].filter(word => !common.has(word)).map(word => {
    // Two words may differ only in the particle after them. A short one is a word by itself.
    const cut = word.replace(particle, ""), stem = cut.length >= 2 ? cut : word;
    return { word, stem, group: groupOf.get(word) ?? groupOf.get(stem) ?? groupOf.get(word.replace(/s$/, "")) };
  });
}

function closeness(asked, known) {
  if (asked.word === known.word || asked.stem === known.stem) return 1;
  if (asked.group && asked.group === known.group) return 0.8;
  const [short, long] = asked.stem.length <= known.stem.length ? [asked.stem, known.stem] : [known.stem, asked.stem];
  // Joined Korean words hold shorter ones. A few Latin letters inside another word mean nothing.
  return short.length >= (cjk.test(short) ? 2 : 4) && long.includes(short) ? 0.6 : 0;
}

// The caution says when not to use a skill, so its words never recommend it.
function score(asked, { kind, title, purpose, steps }) {
  const known = { title: readWords(title), purpose: readWords(purpose), steps: readWords(steps.join(" ")) };
  let total = 0, matched = 0, clear = false;
  for (const word of asked) {
    let best = word.group === kind ? weights.kind : 0;
    if (best) clear = true;
    for (const [field, words] of Object.entries(known)) {
      const value = weights[field] * words.reduce((most, other) => Math.max(most, closeness(word, other)), 0);
      if (value && field === "title") clear = true;
      best = Math.max(best, value);
    }
    total += best;
    if (best) matched++;
  }
  // Longer texts share single words by chance. Outside the title two of them must agree.
  return clear || matched >= Math.min(2, asked.length) ? total : 0;
}

// Without a question the most used skills come first. Steps are told only when one is read.
function searchSkills(skills, query) {
  const asked = readWords(query);
  return skills.filter(skill => !skill.disabled)
    .map(skill => ({ skill, value: asked.length ? score(asked, skill) : 1 }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value || b.skill.uses - a.skill.uses || (a.skill.id < b.skill.id ? -1 : 1))
    .slice(0, maxResults)
    .map(({ skill: { id, kind, title, purpose } }) => ({ id, kind, title, purpose }));
}
module.exports = { searchSkills };
