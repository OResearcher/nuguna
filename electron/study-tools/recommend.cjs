"use strict";

// Recommends tool metadata only. The caller owns permission filtering,
// presentation and any decision to run a tool.

const { readSkill } = require("./learning.cjs");

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;
// The name is the clearer sign, so the same word in a skill counts a little less.
const SKILL_WEIGHT = 0.8;

const LETTER = /\p{L}/u;
const CJK = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Generic task words would otherwise connect unrelated tools.
const STOPWORDS = new Set([
  // English
  "a", "an", "the", "and", "or", "to", "for", "of", "in", "on", "at", "by", "with",
  "from", "as", "is", "are", "was", "were", "be", "been", "being", "do", "does", "did",
  "i", "me", "my", "we", "you", "your", "it", "this", "that", "these", "those",
  "how", "what", "which", "please", "can", "could", "would", "should", "will",
  "using", "use", "write", "make", "find", "calculate", "compute", "get", "check",
  "tool", "program", "code", "script",
  // Korean
  "은", "는", "이", "가", "을", "를", "의", "에", "에서", "으로", "로", "와", "과", "도", "만", "좀",
  "해줘", "해주세요", "알려줘", "구하기", "구해줘", "계산", "계산기", "계산해줘",
  "찾기", "찾아줘", "만들기", "만들어줘", "도구", "코드", "프로그램", "하는", "하기", "방법"
]);

function normalize(text) {
  return String(text).normalize("NFKC").toLowerCase();
}

function tokenize(text) {
  const separated = String(text).normalize("NFKC")
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2");
  return separated.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || [];
}

function normalizedKey(text) {
  return tokenize(text).join(" ");
}

function tokenLength(token) {
  return [...token].length;
}

function isMeaningful(token) {
  return tokenLength(token) >= 2 && LETTER.test(token) && !STOPWORDS.has(token);
}

function tokenQuality(queryToken, toolToken) {
  if (queryToken === toolToken) return 1;
  if (!isMeaningful(queryToken)) return 0;
  if (tokenLength(toolToken) < 2 || !LETTER.test(toolToken)) return 0;
  if (toolToken.startsWith(queryToken) || queryToken.startsWith(toolToken)) return 0.8;
  const shorterLength = Math.min(tokenLength(queryToken), tokenLength(toolToken));
  const shorter = tokenLength(queryToken) <= tokenLength(toolToken) ? queryToken : toolToken;
  // Longer English fragments must be whole substrings; short Hangul/Chinese
  // words can sit inside a joined compound name.
  if (shorterLength >= 4 || (shorterLength >= 2 && CJK.test(shorter))) {
    if (toolToken.includes(queryToken) || queryToken.includes(toolToken)) return 0.6;
  }
  return 0;
}

// Sentences hold many short words that merely begin or end another one.
function skillQuality(queryToken, skillToken) {
  const quality = tokenQuality(queryToken, skillToken);
  const enough = CJK.test(skillToken) ? 2 : 3;
  return quality === 1 || Math.min(tokenLength(queryToken), tokenLength(skillToken)) >= enough ? quality : 0;
}

// The caution says when not to use the tool, so its words never recommend it.
function skillTokens(skill) {
  return skill ? [...new Set(tokenize(`${skill.purpose} ${skill.method}`).filter(isMeaningful))] : [];
}

function wordScore(queryTokens, entry) {
  const best = (tokens, quality) => tokens.reduce((most, token) => Math.max(most, quality(token)), 0);
  let named = 0;
  let exact = 0;
  let combined = 0;
  let matched = 0;
  for (const queryToken of queryTokens) {
    const name = best(entry.toolTokens, token => tokenQuality(queryToken, token));
    const skill = best(entry.skillTokens, token => skillQuality(queryToken, token)) * SKILL_WEIGHT;
    named += name;
    if (name === 1) exact += 1;
    combined += Math.max(name, skill);
    if (name || skill) matched += 1;
  }
  // Sentences also share single words by chance. Unless the query is one word, two must agree.
  const sum = matched >= Math.min(2, queryTokens.length) ? combined : named;
  return Math.round(1000 * (sum / queryTokens.length) + 500 * (exact / queryTokens.length));
}

function publicMetadata(tool) {
  if (!tool || typeof tool !== "object" || Array.isArray(tool)) return null;
  if (typeof tool.id !== "string" || !tool.id) return null;
  if (typeof tool.name !== "string" || !tool.name.trim()) return null;
  if (typeof tool.language !== "string" || !tool.language.trim()) return null;
  const metadata = { id: tool.id, name: tool.name, language: tool.language };
  if (Number.isInteger(tool.checks) && tool.checks >= 1 && tool.checks <= 5) metadata.checks = tool.checks;
  if (Number.isSafeInteger(tool.revision) && tool.revision >= 1) metadata.revision = tool.revision;
  if (typeof tool.baseId === "string" && tool.baseId) metadata.baseId = tool.baseId;
  const skill = tool.skill === undefined ? null : readSkill(tool.skill);
  if (skill) metadata.skill = skill;
  return metadata;
}

function familyRoot(entry, byId) {
  let current = entry;
  const seen = new Set();
  while (current.metadata.baseId !== undefined && !seen.has(current.metadata.id)) {
    seen.add(current.metadata.id);
    const parent = byId.get(current.metadata.baseId);
    if (!parent) return current.metadata.baseId;
    current = parent;
  }
  return current.metadata.id;
}

function normalizeLimit(limit) {
  if (limit === undefined || limit === null) return DEFAULT_LIMIT;
  if (typeof limit !== "number" || Number.isNaN(limit)) return DEFAULT_LIMIT;
  if (!Number.isFinite(limit)) return limit > 0 ? MAX_LIMIT : 0;
  return Math.min(MAX_LIMIT, Math.max(0, Math.floor(limit)));
}

function recommendTools(tools, query, limit) {
  if (!Array.isArray(tools) || typeof query !== "string") return [];
  const max = normalizeLimit(limit);
  if (max === 0) return [];
  const queryText = normalize(query).trim();
  const queryKey = normalizedKey(query);
  if (!queryText || !queryKey) return [];
  const queryTokens = [...new Set(tokenize(query).filter(isMeaningful))];

  const entries = [];
  for (let index = 0; index < tools.length; index += 1) {
    const metadata = publicMetadata(tools[index]);
    if (!metadata) continue;
    entries.push({
      index,
      metadata,
      idKey: normalize(metadata.id).trim(),
      nameKey: normalizedKey(metadata.name),
      toolTokens: tokenize(metadata.name),
      skillTokens: skillTokens(metadata.skill),
      checked: metadata.checks === undefined ? 0 : 1,
      revision: metadata.revision === undefined ? 1 : metadata.revision,
      family: metadata.id
    });
  }
  if (!entries.length) return [];

  const byId = new Map();
  for (const entry of entries) {
    if (!byId.has(entry.metadata.id)) byId.set(entry.metadata.id, entry);
  }
  for (const entry of entries) entry.family = familyRoot(entry, byId);

  const candidates = [];
  for (const entry of entries) {
    let relevance = 0;
    if (entry.idKey === queryText) relevance = 5000;
    else if (entry.nameKey === queryKey) relevance = 4000;
    else if (queryTokens.length > 0) {
      if (queryText.length >= 2 && LETTER.test(queryText) && entry.idKey.startsWith(queryText))
        relevance = 3000;
      else if (queryKey.length >= 2 && LETTER.test(queryKey) && entry.nameKey.startsWith(queryKey))
        relevance = 2500;
    }
    if (relevance < 1500 && queryTokens.length > 0) {
      relevance = Math.max(relevance, wordScore(queryTokens, entry));
    }
    if (relevance > 0) candidates.push({ entry, relevance });
  }

  // Use the first matching member as the family's position. Comparing the
  // input index across families but the revision within one is non-transitive.
  const first = new Map();
  for (const { entry } of candidates) {
    if (!first.has(entry.family)) first.set(entry.family, entry.index);
  }
  candidates.sort((left, right) => {
    if (left.relevance !== right.relevance) return right.relevance - left.relevance;
    if (left.entry.checked !== right.entry.checked) return right.entry.checked - left.entry.checked;
    if (left.entry.family !== right.entry.family)
      return first.get(left.entry.family) - first.get(right.entry.family);
    if (left.entry.revision !== right.entry.revision)
      return right.entry.revision - left.entry.revision;
    return left.entry.index - right.entry.index;
  });
  return candidates.slice(0, max).map(candidate => ({ ...candidate.entry.metadata }));
}

module.exports = recommendTools;
module.exports.recommendTools = recommendTools;
