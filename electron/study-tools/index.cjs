"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { shellPath } = require("../desktop-tabs.cjs");
const { createEngine } = require("./engine.cjs");
const { createArtifactWindows } = require("./artifact-window.cjs");
const { createVideos } = require("./artifact-video.cjs");
const { runWorkspace } = require("./workspace.cjs");
const { runHost, hostReady } = require("./host.cjs");
const { connectSkills } = require("./skill-bridge.cjs");
const { createStore } = require("./store.cjs");

async function host(options) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-program-"));
  try {
    options.signal.throwIfAborted();
    return await runHost({ ...options, cwd });
  } finally {
    await fs.rm(cwd, { recursive: true, force: true, maxRetries: 3 })
      .catch(error => console.warn("Program directory cleanup failed", error.code));
  }
}

const copy = {
  ko: ["실행 권한을 변경할까요?", "이 코드를 한 번 실행할까요?", "취소", "허용",
    "이 컴퓨터의 파일을 읽거나 변경하고, 인터넷과 외부 프로그램을 사용할 수 있습니다. 신뢰하는 작업에만 허용하세요.",
    "임시 작업 공간에서만 실행합니다. 컴퓨터의 파일과 인터넷에 접근할 수 없습니다.",
    "앞으로 실행할 때마다 묻습니다.", "다음부터 추가 확인 없이 실행합니다.", "입력", "문제집", "예제 {n}개를 작업 공간에서 확인할까요?",
    "이 실험을 작업 공간에서 실행할까요?", "이 실험을 작업 공간에서 실행하고 영상으로 저장할까요?",
    "실험 영상 저장 (최대 30초, 소리 없음)", "WebM 영상", "녹화 중 (최대 30초)"],
  en: ["Change program permissions?", "Run this code once?", "Cancel", "Allow",
    "Code can read or change files on this computer, use the network and start other programs. Allow only for trusted tasks.",
    "Code runs in a temporary workspace without access to local files or the network.",
    "Ask before each run.", "Future runs will not ask for approval.", "Input", "Workbook", "Check these examples in the workspace ({n})?",
    "Run this experiment in the workspace?", "Run this experiment in the workspace and save it as a video?",
    "Save experiment video (up to 30 seconds, no sound)", "WebM video", "Recording (up to 30 seconds)"],
  zh: ["更改运行权限？", "运行一次这段代码？", "取消", "允许",
    "代码能读写本机文件、访问网络并运行其他程序。仅允许可信任务。", "代码在临时工作区运行，不能访问本机文件或网络。",
    "每次运行前询问。", "以后运行时不再询问。", "输入", "习题集", "在工作区检查这 {n} 个样例？",
    "在工作区运行这个实验？", "在工作区运行这个实验并保存为视频？",
    "保存实验视频（最长 30 秒，无声）", "WebM 视频", "正在录制（最长 30 秒）"],
  hant: ["變更執行權限？", "執行一次這段程式碼？", "取消", "允許",
    "程式能讀寫本機檔案、存取網路並執行其他程式。僅允許可信任的工作。", "程式在暫存工作區執行，不能存取本機檔案或網路。",
    "每次執行前詢問。", "以後執行時不再詢問。", "輸入", "習題集", "在工作區檢查這 {n} 個範例？",
    "在工作區執行這個實驗？", "在工作區執行這個實驗並儲存為影片？",
    "儲存實驗影片（最長 30 秒，無聲）", "WebM 影片", "正在錄製（最長 30 秒）"]
};

// The files can fill many screens, so the question names them with their sizes.
function describe({ title, files, libraries }, workbook) {
  const sizes = [...files].map(([name, text]) => name + " · " + Math.ceil(Buffer.byteLength(text) / 1024) + " KB");
  return [[title, workbook].filter(Boolean).join(" · "), [...sizes, ...libraries].join("\n")].filter(Boolean);
}

// The title without what a file name cannot hold. The ending keeps names such as CON usable.
function videoName(title) {
  const name = title.replace(/[<>:"/\\|?*\p{Cc}]+/gu, " ").replace(/\s+/g, " ").replace(/^[. ]+/, "").trim();
  return (name && name + " - ") + "Nuguna.webm";
}

function registerStudyTools({ app, ipcMain, dialog, trustedWindow, getWindow, jobBackend, getRuntimePath }) {
  const enabled = () => !!getWindow() && !getWindow().isDestroyed();
  const store = createStore(path.join(app.getPath("userData"), "study-tools"));
  function words() {
    const locale = app.getLocale().toLowerCase();
    return /^zh-(tw|hk|hant)/.test(locale) ? copy.hant : copy[locale.split("-")[0]] || copy.en;
  }
  async function confirm({ policy, language, source, input, paper, signal, caseCount, step, total, experiment, video }) {
    if (!enabled() || signal?.aborted) return false;
    const t = words();
    const names = [policy.python && "Python", policy.javascript && "JavaScript"].filter(Boolean);
    const details = [policy.mode === "full" ? t[4] : t[5]];
    if (experiment) details.push(...describe(experiment, paper && t[9] + " " + paper));
    else if (language) {
      details.push(language + (paper ? " · " + t[9] + " " + paper : ""), source, t[8] + "\n" + JSON.stringify(input));
    } else details.push(names.join(", "), policy.approval === "always" ? t[6] : t[7]);
    const { response } = await dialog.showMessageBox(getWindow(), {
      type: policy.mode === "full" ? "warning" : "question",
      title: "Nuguna", message: (step ? "(" + step + "/" + total + ") " : "") +
        (video ? t[12] : experiment ? t[11] : caseCount ? t[10].replace("{n}", caseCount) : language ? t[1] : t[0]),
      detail: details.join("\n\n"),
      buttons: [t[2], t[3]], defaultId: 0, cancelId: 0, noLink: true, signal
    });
    return response === 1 && !signal?.aborted;
  }
  // The only place a video's path comes from. It is never sent to a page.
  async function chooseFile(title) {
    const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), { title: words()[13],
      defaultPath: path.join(app.getPath("downloads"), videoName(title)), filters: [{ name: words()[14], extensions: ["webm"] }],
      properties: ["showOverwriteConfirmation", "createDirectory"] });
    return canceled ? "" : filePath;
  }
  const skills = connectSkills({ app, store, dialog, getWindow, enabled });
  const windows = createArtifactWindows();
  const videos = createVideos({ store, confirm, enabled, chooseFile, onSaved: skills.video,
    windows: { record: options => windows.record({ ...options, title: words()[15] + " · " + options.title }) },
    record: (language, mode, status) => store.record({ time: Date.now(), language, mode, status })
      .catch(() => console.warn("Could not save program history")) });
  // New permissions end a running video, also one that began while they were being saved.
  const setPolicy = async policy => {
    skills.reset();
    videos.stop();
    try { return await store.setPolicy(policy); } finally { videos.stop(); }
  };
  const engine = createEngine({ store: { ...store, setPolicy }, workspace: runWorkspace, experiments: windows,
    host: options => host({ ...options, jobBackend, runtimePath: getRuntimePath?.() }),
    installed: language => hostReady(language, getRuntimePath?.()), confirm, enabled });
  const execute = skills.wrap(engine.execute);
  ipcMain.handle("nuguna:study-tools", async (event, request) => {
    trustedWindow(event);
    if (new URL(event.senderFrame.url).pathname !== shellPath) throw new Error("Not the desktop shell");
    if (skills.handles(request?.action)) return skills.manage(request);
    if (videos.handles(request?.action)) return videos.request(request);
    if (request?.action === "stop") { skills.reset(); videos.stop(); }
    const answer = await engine.settings(request);
    // The settings page counts what it can stop.
    return Number.isInteger(answer?.running) ? { ...answer, running: answer.running + videos.running() } : answer;
  });
  return { ...engine, execute, stop() { skills.reset(); videos.stop(); engine.stop(); } };
}
module.exports = { registerStudyTools };
