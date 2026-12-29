"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { COLORS, LIMITS, read, split } = require("../../easyread/web/js/study/board-picture.js");
const good = { title: "Loop", width: 300, height: 200, svg: '<g transform="translate(5 5)">\n<resistor x1="0" y1="1" x2="90" y2="1" stroke="red"/>\n<text x="1" y="20">a &amp; b</text>\n</g>' };

test("a picture is accepted as written and split from the values beside it", () => {
  assert.deepEqual(read(good), good);
  assert.deepEqual(split({ I: 2, picture: good }), { value: { I: 2 }, picture: good });
  for (const value of [3, null, [good], { I: 2 }]) assert.deepEqual(split(value), { value, picture: null });
});

test("a broken picture names the line and the reason", () => {
  for (const [svg, line, word] of [
    ["<g>\n<script>1</script></g>", 2, /script/], ['<text onclick="x">a</text>', 1, /onclick/], ['<image href="x"/>', 1, /image/],
    ['<line x1="0"/>\n<line x1="NaN"/>', 2, /x1/], ['<circle fill="crimson"/>', 1, /crimson/], ["<text>a & b</text>", 1, /&/],
    ["<text>{{v}}</text>", 1, /\{\{/], ["<g>\n<text>a</text>", 2, /<g> is not closed/], ["<text x=1>a</text>", 1, /./], ["<!DOCTYPE x>", 1, /./], ["  ", 0, /./],
  ]) assert.throws(() => read({ ...good, svg }), (error) => word.test(error.message) && (!line || error.message.includes("line " + line)), svg);
  for (const patch of [{ width: 99 }, { width: "300" }, { height: 1401 }, { title: "" }, { title: "가".repeat(81) }, { extra: 1 }, { svg: undefined },
    { svg: "<g></g>\n".repeat(LIMITS.bytes / 8 + 1) }]) assert.throws(() => read({ ...good, ...patch }), /picture/i, JSON.stringify(patch).slice(0, 60));
});

test("lessons, results and pictures share one list of colours and one drawing engine", () => {
  const web = path.join(__dirname, "../../easyread/web");
  const doc = fs.readFileSync(path.join(web, "js/study/board-doc.js"), "utf8");
  assert.deepEqual(JSON.parse(doc.match(/const COLORS = (\[[^\]]+\])/)[1]), COLORS);
  const css = fs.readFileSync(path.join(web, "css/board-picture.css"), "utf8");
  for (const colour of COLORS) assert.equal(css.split("--bd-" + colour + ":").length, 3, colour);
  for (const page of ["reader.html", "board-room.html", "library.html"]) {
    const html = fs.readFileSync(path.join(web, page), "utf8"), at = (name) => html.indexOf(name);
    assert.ok(at("board-picture.css") > 0 && at("board-picture.js") > 0, page);
    for (const user of ["study/board.js", "tool-result.js"]) assert.ok(at(user) < 0 || at("board-picture.js") < at(user), page + " " + user);
  }
});
