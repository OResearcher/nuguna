import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";

const result = await build({ entryPoints: ["scripts/study-coil.mjs"], bundle: true, minify: true,
  format: "esm", write: false });
// Three.js가 포함하는 GLSL 코드의 들여쓰기와 줄 끝 공백을 정리한다.
await writeFile("easyread/web/vendor/study-coil.js", result.outputFiles[0].text.replace(/^[ \t]+|[ \t]+$/gm, ""));
await writeFile("easyread/web/vendor/study-coil.LICENSE.txt", await readFile("node_modules/three/LICENSE"));
