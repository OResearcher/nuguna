/* 문제집 보드의 그래프 엔진（scripts/plot）을 한 파일로 묶는다. --test 면 묶는 대신 테스트를 돌린다. */
const { build } = require("esbuild");
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require("fs");
const { spawnSync } = require("child_process");
const os = require("os");
const path = require("path");

const root = path.resolve(__dirname, "..");
const from = (...p) => path.join(root, "scripts", "plot", ...p);
const nodePaths = (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean);

async function bundle() {
  const out = await build({ entryPoints: [from("src", "index.ts")], bundle: true, minify: true, format: "iife", globalName: "StudyPlot",
    target: "es2022", write: false, nodePaths, legalComments: "none", logLevel: "warning" });
  const three = path.join(path.dirname(require.resolve("three")), "..", "LICENSE");
  const vendor = path.join(root, "easyread", "web", "vendor");
  writeFileSync(path.join(vendor, "study-plot.js"), out.outputFiles[0].text);
  writeFileSync(path.join(vendor, "study-plot.LICENSE.txt"),
    "study-plot.js\n\n" + readFileSync(from("LICENSE"), "utf8") + "\n\nthree.js\n\n" + readFileSync(three, "utf8"));
  console.log("study-plot.js " + Math.round(out.outputFiles[0].text.length / 1024) + " KB");
}

const tests = ["language", "compile", "live", "motion", "solids"];

async function test() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "nuguna-plot-"));
  try {
    await build({ entryPoints: tests.map((name) => from("test", name + ".test.ts")), bundle: true, platform: "node",
      format: "cjs", outdir: dir, nodePaths, logLevel: "warning" });
    const run = spawnSync(process.execPath, ["--test", ...tests.map((name) => path.join(dir, name + ".test.js"))],
      { cwd: root, stdio: "inherit" });
    process.exitCode = run.status || 0;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

(process.argv.includes("--test") ? test() : bundle()).catch((error) => { console.error(error); process.exitCode = 1; });
