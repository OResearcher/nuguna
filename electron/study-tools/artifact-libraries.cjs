"use strict";
// Libraries an experiment may ask for. Each one ships inside the app at an
// exact version. Nothing is downloaded, and no path comes from an experiment.
const fs = require("node:fs/promises");
const path = require("node:path");

const packages = {
  three: {
    version: "0.188.0",
    files: ["three.module.js", "three.core.js"],
    // This version has no build for ordinary scripts, so a small module puts
    // its exports in the THREE global. A copy, because scripts may add to it.
    entry: "three-global.js",
    source: 'import * as THREE from "./three.module.js";\nglobalThis.THREE = { ...THREE };\n'
  }
};

function createLibraries({ resolve = require.resolve, readFile = fs.readFile } = {}) {
  const loaded = new Map();

  async function read(name) {
    const { version, files, entry, source } = packages[name];
    try {
      const folder = path.dirname(resolve(name));
      const found = JSON.parse(await readFile(path.join(folder, "..", "package.json"), "utf8"));
      if (found.name !== name || found.version !== version) throw new Error("Unexpected version");
      const texts = await Promise.all(files.map(file => readFile(path.join(folder, file), "utf8")));
      return { entry, files: new Map([[entry, source], ...files.map((file, i) => [file, texts[i]])]) };
    } catch {
      // The original error names folders on this computer, and this text reaches the AI.
      throw new Error(`The built-in library ${name}@${version} could not be loaded`);
    }
  }

  // Experiments that start together share one load. A failed one is forgotten.
  function load(name) {
    const key = name + "@" + packages[name].version;
    if (!loaded.has(key)) {
      const task = read(name);
      loaded.set(key, task);
      task.catch(() => loaded.delete(key));
    }
    return loaded.get(key);
  }
  return { load };
}
module.exports = { packages, createLibraries };
