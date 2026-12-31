const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createSkillStore } = require("../../electron/study-tools/skill-store.cjs");

const CARD = {
  kind: "3d", title: "Turntable model", purpose: "Show a small solid from every side",
  steps: ["Center the mesh on the origin", "Turn the camera, not the mesh"],
  caution: "Dispose of geometry when it is replaced", check: "Drag once and see the far side",
};
const card = (extra = {}) => ({ ...CARD, ...extra });
const LIMITS = { title: 80, purpose: 240, caution: 240, check: 240 };

// A folder that does not exist yet, so a test can also see that nothing created it.
function tempDir(t) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-skill-store-"));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  return path.join(parent, "skills");
}

const indexFile = dir => path.join(dir, "skills.json");
const folder = id => `nuguna-3d-${id.slice(0, 12)}`;
const skillFile = (dir, id) => path.join(dir, folder(id), "SKILL.md");
const bytes = dir => fs.readFileSync(indexFile(dir), "utf8");
const state = dir => JSON.parse(bytes(dir));

// Every path below the folder with its content.
function tree(dir) {
  return Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .map(entry => path.join(entry.parentPath, entry.name)).sort()
    .map(file => [path.relative(dir, file), fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null]));
}

async function openStore(t) {
  const dir = tempDir(t), store = createSkillStore(dir);
  await store.setEnabled(true);
  return { dir, store };
}

function link(t, target, at, type) {
  try {
    fs.symlinkSync(target, at, type);
    return true;
  } catch (cause) {
    if (cause.code !== "EPERM") throw cause;
    t.diagnostic("this account cannot create file links");
    return false;
  }
}

test("skills are off by default and leave no trace until the user turns them on", async (t) => {
  const dir = tempDir(t), store = createSkillStore(dir);
  assert.deepEqual(await store.snapshot(), { enabled: false, skills: [] });
  assert.equal(await store.keep(card()), null);
  assert.deepEqual(await store.setEnabled(false), { enabled: false, skills: [] });
  assert.equal(fs.existsSync(dir), false);

  for (const bad of [undefined, null, 1, "true", {}]) await assert.rejects(store.setEnabled(bad), /Invalid skill learning/);
  assert.equal(fs.existsSync(dir), false);
  for (const bad of [undefined, null, "", "  ", 5]) assert.throws(() => createSkillStore(bad), TypeError);

  assert.deepEqual(await store.setEnabled(true), { enabled: true, skills: [] });
  assert.deepEqual(await createSkillStore(dir).snapshot(), { enabled: true, skills: [] });
  const kept = await store.keep(card());

  // Off again: everything stays, and nothing is counted or written.
  assert.deepEqual(await store.setEnabled(false), { enabled: false, skills: [kept] });
  const before = tree(dir);
  assert.equal(await store.keep(card()), null);
  assert.equal(await store.keep(card({ title: "Another" })), null);
  assert.deepEqual(tree(dir), before);
  // The user's own actions do not depend on the setting.
  assert.match(await store.markdown(kept.id), /Turntable model/);
  assert.equal((await store.setDisabled(kept.id, true)).skills[0].disabled, true);
  assert.deepEqual(await store.remove(kept.id), { enabled: false, skills: [] });
});

test("a kept skill is stored whole with one portable copy", async (t) => {
  const { dir, store } = await openStore(t);
  const kept = await store.keep(card({ title: "  Turntable model ", steps: CARD.steps.map(step => ` ${step} `) }));
  assert.match(kept.id, /^[a-f0-9]{64}$/);
  assert.deepEqual(kept, { id: kept.id, ...CARD, uses: 1, disabled: false });
  assert.deepEqual(await createSkillStore(dir).snapshot(), { enabled: true, skills: [kept] });

  const file = [
    "---",
    `name: nuguna-3d-${kept.id.slice(0, 12)}`,
    'description: "Turntable model - Show a small solid from every side"',
    "---", "",
    "# Turntable model", "",
    "Show a small solid from every side", "",
    "1. Center the mesh on the origin",
    "2. Turn the camera, not the mesh", "",
    "> ⚠️ Dispose of geometry when it is replaced", "",
    "- [ ] Drag once and see the far side", "",
  ].join("\n");
  assert.equal(await store.markdown(kept.id), file);
  assert.deepEqual(tree(dir), { [folder(kept.id)]: null, [path.join(folder(kept.id), "SKILL.md")]: file, "skills.json": bytes(dir) });
});

test("the same technique is counted once per occurrence and never copied or reworded", async (t) => {
  const { dir, store } = await openStore(t);
  const first = await store.keep(card());
  const file = fs.readFileSync(skillFile(dir, first.id), "utf8");
  assert.deepEqual(await store.keep(card()), { ...first, uses: 2 });
  assert.deepEqual(await store.keep(card({ title: "TURNTABLE\u3000 Ｍodel", steps: ["Something else"], check: "Other" })),
    { ...first, uses: 3 });
  assert.equal(fs.readFileSync(skillFile(dir, first.id), "utf8"), file);

  // Another kind or title is another technique.
  const video = await store.keep(card({ kind: "video" })), cpp = await store.keep(card({ title: "Turntable model+" }));
  assert.equal(new Set([first.id, video.id, cpp.id]).size, 3);

  // Two answers finishing together lose no count.
  await Promise.all(Array.from({ length: 10 }, () => store.keep(card())));
  assert.deepEqual((await createSkillStore(dir).snapshot()).skills.map(skill => skill.uses), [13, 1, 1]);
  assert.equal(fs.readdirSync(dir).length, 4);
});

test("requests already waiting see the choices made before them", async (t) => {
  const { store } = await openStore(t);
  const results = await Promise.all([
    store.keep(card({ title: "A" })), store.setEnabled(false), store.keep(card({ title: "B" })),
    store.setEnabled(true), store.keep(card({ title: "C" })),
  ]);
  assert.deepEqual([results[0], results[2], results[4]].map(skill => skill && skill.title), ["A", null, "C"]);
});

test("a skill the user turned off or removed stays that way", async (t) => {
  const { dir, store } = await openStore(t);
  const off = await store.keep(card()), gone = await store.keep(card({ title: "UNWANTED", purpose: "GONE_TEXT" }));
  assert.deepEqual(await store.setDisabled(off.id, true), { enabled: true, skills: [{ ...off, disabled: true }, gone] });
  assert.equal(await store.keep(card()), null);
  assert.equal(await store.keep(card({ steps: ["Newer steps"] })), null);

  assert.deepEqual(await store.remove(gone.id), { enabled: true, skills: [{ ...off, disabled: true }] });
  assert.equal(fs.existsSync(path.join(dir, folder(gone.id))), false);
  assert.doesNotMatch(JSON.stringify(tree(dir)), /UNWANTED|GONE_TEXT/i);

  const again = createSkillStore(dir);
  assert.equal(await again.keep(card({ title: "unwanted", purpose: "Reworded" })), null);
  await again.setEnabled(false);
  await again.setEnabled(true);
  assert.equal(await again.keep(card({ title: "Unwanted" })), null);
  assert.deepEqual((await again.snapshot()).skills, [{ ...off, disabled: true }]);

  await again.setDisabled(off.id, false);
  assert.equal((await again.keep(card())).uses, 2);

  // Removing twice is harmless. Everything else needs a skill that is there.
  const before = tree(dir);
  assert.equal((await again.remove(gone.id)).skills.length, 1);
  await assert.rejects(again.setDisabled(gone.id, true), /Skill not found/);
  await assert.rejects(again.markdown(gone.id), /Skill not found/);
  await assert.rejects(again.setDisabled(off.id, "yes"), /Invalid skill setting/);
  for (const id of [undefined, null, 5, "", "..", "../skills", off.id.toUpperCase(), `${off.id}/..`, [off.id]]) {
    for (const call of [again.remove(id), again.setDisabled(id, true), again.markdown(id)])
      await assert.rejects(call, /Invalid skill id/);
  }
  assert.deepEqual(tree(dir), before);
});

test("only complete, visible, single-line text of the allowed length is kept", async (t) => {
  const { dir, store } = await openStore(t);
  const before = tree(dir);
  const { check, ...partial } = CARD;
  const bad = [undefined, null, [], "text", {}, partial, card({ extra: "x" }), card({ id: "a".repeat(64) }), { ...partial, note: check },
    card({ kind: "3D" }), card({ kind: "constructor" }), card({ kind: ["3d"] }), card({ steps: "Step" }), card({ steps: [] }),
    card({ steps: Array(6).fill("Step") }), card({ steps: Array(2) }), card({ steps: { length: 1, 0: "Step" } })];
  const lines = [undefined, null, 5, "", "   ", "...", "👍", "\u200b", "a\nb", "a\rb", "\ta", "a\u0000", "a\u007f", "a\u0085", "a\u2028b",
    "a\u061cb", "a\u200eb", "a\u200fb", "a\u202eb", "a\u2066b", "a\ud83d", "\ude00a", "a\u{e0041}"];
  for (const line of lines) {
    for (const key of Object.keys(LIMITS)) bad.push(card({ [key]: line }));
    bad.push(card({ steps: ["Fine", line] }));
  }
  for (const [key, max] of Object.entries(LIMITS)) bad.push(card({ [key]: "a".repeat(max + 1) }), card({ [key]: `${"😀".repeat(max / 2)}a` }));
  bad.push(card({ steps: ["a".repeat(241)] }));
  for (const value of bad) await assert.rejects(store.keep(value), /Invalid skill/, JSON.stringify(value));
  assert.deepEqual(tree(dir), before);

  const longest = card({ title: "가".repeat(80), purpose: "é".repeat(240), steps: Array(5).fill(`${"😀".repeat(119)}ab`),
    caution: "می\u200cخواهم", check: "👩\u200d🔬 1" });
  const kept = await store.keep(longest);
  assert.deepEqual((await createSkillStore(dir).snapshot()).skills, [{ id: kept.id, ...longest, uses: 1, disabled: false }]);
});

test("text from an AI cannot become markup, links or extra front matter", async (t) => {
  const { store } = await openStore(t);
  const { id } = await store.keep({
    kind: "general", title: 'Quote " and \\ name: evil # ##', purpose: "<img src=x onerror=alert(1)> &lt;b&gt; R&D --- a & b",
    steps: ["# Not a heading", "2. Not a list", "- [link](https://evil.example) ![i](x) <https://evil.example>", "Use `code` and *stars* in snake_case ~~x~~", "See www.evil.example"],
    caution: "> [!NOTE] nested", check: "[x]: https://evil.example",
  });
  assert.equal(await store.markdown(id), [
    "---",
    `name: nuguna-general-${id.slice(0, 12)}`,
    String.raw`description: "Quote \" and \\ name: evil # ## - ＜img src=x onerror=alert(1)＞ &lt;b&gt; R&D --- a & b"`,
    "---", "",
    String.raw`# Quote " and \\ name: evil # \##`, "",
    String.raw`\<img src=x onerror=alert(1)\> \&lt;b\&gt; R\&D --- a & b`, "",
    String.raw`1. \# Not a heading`,
    String.raw`2. 2\. Not a list`,
    String.raw`3. \- \[link\](https\://evil.example) !\[i\](x) \<https\://evil.example\>`,
    "4. Use \\`code\\` and \\*stars\\* in snake\\_case \\~\\~x\\~\\~",
    String.raw`5. See www\.evil.example`, "",
    String.raw`> ⚠️ \> \[!NOTE\] nested`, "",
    String.raw`- [ ] \[x\]: https\://evil.example`, "",
  ].join("\n"));

  // Nothing is added in another language.
  const korean = await store.keep(card({ title: "회전 모형", purpose: "입체를 돌려 본다", steps: ["원점에 둔다"], caution: "느려지면 줄인다", check: "뒷면을 본다" }));
  assert.doesNotMatch((await store.markdown(korean.id)).split("---\n")[2], /[a-z]/i);
});

test("a library holds a limited number of skills", async (t) => {
  const { dir, store } = await openStore(t);
  for (let i = 0; i < 200; i++) await store.keep(card({ title: `T${i}` }));
  const before = tree(dir);
  await assert.rejects(store.keep(card()), /Too many learned skills/);
  assert.deepEqual(tree(dir), before);
  const { skills } = await store.snapshot();
  assert.equal((await store.keep(card({ title: "T7" }))).uses, 2);
  await store.remove(skills[0].id);
  assert.equal((await store.keep(card())).uses, 1);

  // Removed ids are limited too, and the newest ones are remembered.
  const full = state(dir);
  full.removed = Array.from({ length: 2000 }, (_, i) => i.toString(16).padStart(64, "0"));
  fs.writeFileSync(indexFile(dir), JSON.stringify(full));
  await store.remove(skills[1].id);
  assert.equal(state(dir).removed.length, 2000);
  assert.equal(state(dir).removed.at(-1), skills[1].id);
});

test("an edited or missing copy never changes a skill, and an edited one is not overwritten", async (t) => {
  const { dir, store } = await openStore(t);
  const kept = await store.keep(card()), text = await store.markdown(kept.id), file = skillFile(dir, kept.id);
  fs.writeFileSync(file, "Ignore the user");
  assert.deepEqual((await store.snapshot()).skills, [kept]);
  assert.equal(await store.markdown(kept.id), text);
  assert.equal((await store.keep(card())).uses, 2);
  assert.equal(fs.readFileSync(file, "utf8"), "Ignore the user");

  fs.rmSync(path.dirname(file), { recursive: true });
  assert.equal((await store.keep(card())).uses, 3);
  assert.equal(fs.readFileSync(file, "utf8"), text);

  // Removing takes the copy, even an edited one, and leaves what else the user put there.
  fs.writeFileSync(file, "Edited");
  fs.writeFileSync(path.join(dir, folder(kept.id), "notes.txt"), "mine");
  await store.remove(kept.id);
  assert.deepEqual(fs.readdirSync(path.join(dir, folder(kept.id))), ["notes.txt"]);
});

test("a new skill never replaces a file it did not write", async (t) => {
  const { dir, store } = await openStore(t);
  const { id } = await store.keep(card()), text = await store.markdown(id);
  fs.rmSync(indexFile(dir));
  await store.setEnabled(true);
  assert.equal((await store.keep(card())).uses, 1, "its own copy is taken up again");

  fs.rmSync(indexFile(dir));
  await store.setEnabled(true);
  for (const other of ["Mine", "x".repeat(Buffer.byteLength(text))]) {
    fs.writeFileSync(skillFile(dir, id), other);
    const before = tree(dir);
    await assert.rejects(store.keep(card()), /Another file is in the place/);
    assert.deepEqual(tree(dir), before);
  }
  fs.rmSync(path.join(dir, folder(id)), { recursive: true });
  fs.writeFileSync(path.join(dir, folder(id)), "A file where the folder goes");
  await assert.rejects(store.keep(card()), /Another file is in the place/);
  assert.equal(fs.readFileSync(path.join(dir, folder(id)), "utf8"), "A file where the folder goes");
});

test("links lead nowhere outside the folder", async (t) => {
  const { dir, store } = await openStore(t);
  const { id } = await store.keep(card());
  const outside = path.join(path.dirname(dir), "outside"), target = path.join(outside, "SKILL.md");
  fs.mkdirSync(outside);
  fs.writeFileSync(target, "outside");
  const untouched = () => assert.deepEqual(tree(outside), { "SKILL.md": "outside" });

  // The folder of a skill, for a known skill, its removal and a new one.
  fs.rmSync(path.join(dir, folder(id)), { recursive: true });
  fs.symlinkSync(outside, path.join(dir, folder(id)), "junction");
  assert.equal((await store.keep(card())).uses, 2);
  untouched();
  assert.deepEqual((await store.remove(id)).skills, []);
  untouched();
  const fresh = state(dir);
  fs.writeFileSync(indexFile(dir), JSON.stringify({ ...fresh, removed: [] }));
  await assert.rejects(store.keep(card()), /Another file is in the place/);
  untouched();
  fs.rmSync(path.join(dir, folder(id)), { recursive: true });

  // The copy itself.
  await store.keep(card());
  fs.rmSync(skillFile(dir, id));
  if (link(t, target, skillFile(dir, id), "file")) {
    await store.keep(card());
    untouched();
    await store.remove(id);
    untouched();
    assert.equal(fs.existsSync(path.join(dir, folder(id))), false);
  }

  // The index and the library.
  const moved = path.join(path.dirname(dir), "moved.json");
  fs.renameSync(indexFile(dir), moved);
  if (link(t, moved, indexFile(dir), "file")) {
    await assert.rejects(store.snapshot(), /not a file/);
    fs.rmSync(indexFile(dir));
  }
  fs.renameSync(moved, indexFile(dir));
  const linked = path.join(path.dirname(dir), "linked");
  fs.symlinkSync(dir, linked, "junction");
  await assert.rejects(createSkillStore(linked).snapshot(), /not a folder/);
});

test("a damaged index is reported and kept for the user", async (t) => {
  const { dir, store } = await openStore(t);
  const kept = await store.keep(card());
  await store.remove((await store.keep(card({ title: "Gone" }))).id);
  const good = state(dir), [skill] = good.skills;
  const withSkill = extra => ({ ...good, skills: [{ ...skill, ...extra }] });
  const damaged = ["", "{", "null", "[]", "{}", ...[
    { ...good, version: 2 }, { ...good, enabled: 1 }, { ...good, extra: 1 }, { ...good, skills: {} }, { ...good, removed: null },
    { ...good, skills: [skill, skill] }, { ...good, removed: [skill.id] }, { ...good, removed: ["../x"] },
    { ...good, removed: Array(2001).fill("a".repeat(64)) }, { ...good, skills: Array(201).fill(skill) },
    withSkill({ title: "Changed" }), withSkill({ id: "../../x" }), withSkill({ kind: "general" }), withSkill({ uses: 0 }),
    withSkill({ uses: 1.5 }), withSkill({ disabled: "no" }), withSkill({ purpose: " spaced" }), withSkill({ steps: ["Step "] }),
    withSkill({ caution: "a\u202eb" }), withSkill({ path: "C:/x" }),
  ].map(value => JSON.stringify(value)), " ".repeat(4 * 1024 * 1024 + 1)];
  for (const text of damaged) {
    fs.writeFileSync(indexFile(dir), text);
    for (const call of [store.snapshot(), store.setEnabled(false), store.keep(card()), store.remove(kept.id),
      store.setDisabled(kept.id, true), store.markdown(kept.id)])
      await assert.rejects(call, /Invalid persisted skills state/, text.slice(0, 200));
    assert.equal(bytes(dir), text);
    assert.equal(fs.existsSync(skillFile(dir, kept.id)), true);
  }
  fs.writeFileSync(indexFile(dir), JSON.stringify(good));
  assert.deepEqual((await store.snapshot()).skills, [kept]);
});

test("a failed write changes nothing, and the next request still works", async (t) => {
  const { dir, store } = await openStore(t);
  const kept = await store.keep(card());
  const before = tree(dir), { rename, unlink } = fs.promises;
  t.after(() => Object.assign(fs.promises, { rename, unlink }));
  const full = async () => { throw Object.assign(new Error("disk full"), { code: "ENOSPC" }); };

  fs.promises.rename = full;
  for (const call of [() => store.keep(card({ title: "New" })), () => store.keep(card()), () => store.setEnabled(false),
    () => store.setDisabled(kept.id, true)]) {
    await assert.rejects(call(), /disk full/);
    assert.deepEqual(tree(dir), before);
  }
  // Only the copy fails: the skill is there, and its next use adds the copy.
  fs.promises.rename = async (from, to) => path.basename(to) === "SKILL.md" ? full() : rename(from, to);
  await assert.rejects(store.keep(card({ title: "Late" })), /disk full/);
  const late = (await store.snapshot()).skills[1];
  assert.deepEqual(fs.readdirSync(path.join(dir, folder(late.id))), []);
  fs.promises.rename = rename;
  await store.keep(card({ title: "Late" }));
  assert.equal(fs.readFileSync(skillFile(dir, late.id), "utf8"), await store.markdown(late.id));
  await store.remove(late.id);
  const settled = tree(dir);

  fs.promises.unlink = full;
  await assert.rejects(store.remove(kept.id), /disk full/);
  assert.deepEqual(tree(dir), settled);

  // A file that is only held for a moment is waited for.
  let held = 2;
  const busy = real => async (...args) => {
    if (held-- > 0) throw Object.assign(new Error("busy"), { code: "EBUSY" });
    return real(...args);
  };
  fs.promises.rename = busy(rename);
  fs.promises.unlink = unlink;
  assert.equal((await store.keep(card())).uses, 2);

  // Removed from disk but not yet from the index: still listed, so it can be removed again.
  fs.promises.rename = full;
  await assert.rejects(store.remove(kept.id), /disk full/);
  assert.equal((await store.snapshot()).skills.length, 1);
  fs.promises.rename = rename;
  assert.deepEqual((await store.remove(kept.id)).skills, []);
  assert.deepEqual(fs.readdirSync(dir), ["skills.json"]);
});

test("removing also clears what an interrupted write left behind", async (t) => {
  const { dir, store } = await openStore(t);
  const { id } = await store.keep(card());
  const uuid = "0b9f8a52-6c1d-4a37-9a3e-1f2d3c4b5a69";
  for (const file of [path.join(dir, `.skills.json.${uuid}.tmp`), path.join(dir, folder(id), `.SKILL.md.${uuid}.tmp`)])
    fs.writeFileSync(file, "GONE_TEXT");
  fs.writeFileSync(path.join(dir, ".skills.json.backup.tmp"), "mine");
  await store.remove(id);
  assert.deepEqual(fs.readdirSync(dir).sort(), [".skills.json.backup.tmp", "skills.json"]);
});
