"use strict";
// The same KaTeX distribution as the reader, served only inside the experiment.
// All input is typeset in its sandbox. The main process only reads packaged assets.
const fs = require("node:fs/promises");
const path = require("node:path");

const base = path.join(__dirname, "../../easyread/web/vendor/katex");
let pending;
async function assets() {
  const [script, css] = await Promise.all(["katex.min.js", "katex.min.css"].map(file =>
    fs.readFile(path.join(base, file), "utf8")));
  // The sandbox only permits embedded fonts. Chromium needs a single format.
  const sources = /src:url\(fonts\/(KaTeX_[\w-]+\.woff2)\)[^}]+/g;
  const fonts = new Map(await Promise.all(Array.from(css.matchAll(sources), async ([, name]) =>
    [name, await fs.readFile(path.join(base, "fonts", name), "base64")])));
  const style = css.replace(sources, (_, name) => 'src:url(data:font/woff2;base64,' + fonts.get(name) + ') format("woff2")');
  if (!fonts.size || style.includes("url(fonts/")) throw new Error("Missing math fonts");
  return { script, style };
}

function loadMath(files) {
  if (!/\sdata-tex\s*=/i.test(files.get("index.html") || "")) return null;
  return pending ??= assets().catch(() => {
    pending = null;
    throw new Error("The built-in math renderer could not be loaded");
  });
}

// This function is sent as application code, never interpolated with project text.
function typeset() {
  const nodes = document.querySelectorAll("[data-tex]");
  if (nodes.length > 64) throw new Error("Use at most 64 formulas per experiment");
  for (const node of nodes) {
    const tex = node.getAttribute("data-tex");
    if (tex.length > 1024) throw new Error("Use at most 1024 characters per formula");
    window.katex.render(tex, node, {
      displayMode: node.hasAttribute("data-display"), trust: false, maxExpand: 300, maxSize: 10
    });
  }
}

module.exports = { loadMath, typeset };
