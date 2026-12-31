"use strict";
// Saves what happens in one experiment as a silent video. Only the reader can ask
// for it, on a lesson card. The place comes from this app's own save dialog, so
// neither the request nor the experiment ever names a file.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { checkedArtifact } = require("./artifact-contract.cjs");
const { createLauncher, failure } = require("./artifact.cjs");
const { openEncoder } = require("./video-encoder.cjs");

const ticketForm = /^[A-Za-z0-9-]{8,64}$/;
const actions = ["exportArtifact", "exportProgress", "finishExport", "cancelExport"];

// Written beside its destination and moved there whole. A video that replaces an
// older file therefore leaves that one untouched until the new one is complete.
async function writeVideo(file, data, check) {
  const temp = path.join(path.dirname(file), `.nuguna-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, data, { flag: "wx" });
    for (let attempt = 0; ; attempt++) {
      check();
      try { return await fs.rename(temp, file); }
      catch (error) {
        // A virus scanner or a player may hold the file for a moment.
        if (attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
        await new Promise(done => setTimeout(done, 50 * (attempt + 1)));
      }
    }
  } finally {
    await fs.rm(temp, { force: true, maxRetries: 3 }).catch(error => console.warn("Video cleanup failed", error.code));
  }
}

function createVideos({ store, confirm, record, windows, chooseFile, onSaved, enabled = () => true, encoder = openEncoder, limitMs = 30000 }) {
  let current = null; // One at a time: a recording takes the reader's attention and two windows.
  function check(job) {
    if (job.controller.signal.aborted || !enabled()) throw new Error("Program cancelled");
  }
  const launch = createLauncher({ store, check, confirm, record });

  async function film(job, project, { signal, timeoutMs }) {
    const time = timeoutMs + limitMs + 10000, video = await encoder({ signal, timeoutMs: time });
    try {
      const length = await windows.record({ project, title: project.title, signal, timeoutMs: time, limitMs, stop: job.stop.signal,
        add: video.add, progress: elapsed => {
          // Expect about 42 ms at 24 fps. Keep only an indication of repeated long stalls.
          if (job.stage === "recording" && elapsed - job.elapsed >= 200) job.stalls++;
          Object.assign(job, { stage: "recording", elapsed });
        } });
      job.stage = "saving";
      return await video.finish(length);
    } finally {
      await video.close();
    }
  }

  async function save({ ticket, artifact }) {
    if (typeof ticket !== "string" || !ticketForm.test(ticket)) return { ok: false, text: "Invalid video request" };
    if (current) return { ok: false, text: "Video export in progress" };
    const job = current = { ticket, stage: "waiting", elapsed: 0, stalls: 0, controller: new AbortController(), stop: new AbortController() };
    try {
      const project = checkedArtifact(artifact);
      check(job);
      await launch(job, { experiment: project, video: true }, async options => {
        const file = await chooseFile(project.title);
        if (!file) job.controller.abort();
        check(job);
        if (path.extname(file).toLowerCase() !== ".webm") throw new Error("Unsupported video file name");
        job.stage = "starting";
        const data = await film(job, project, options);
        await writeVideo(file, data, () => check(job)).catch(error => {
          check(job);
          // The original error names folders on this computer.
          console.warn("Could not save the video", error.code);
          throw new Error("The video could not be saved");
        });
      });
      // Only a completed write is evidence. An optional note must never make a saved video fail.
      if (onSaved && !job.controller.signal.aborted) {
        try { await onSaved(project, { stalled: job.stalls >= 2 }); }
        catch { console.warn("Could not remember video technique"); }
      }
      return { ok: true };
    } catch (error) {
      return failure(error, job);
    } finally {
      current = null;
    }
  }

  // Only the card that started a video knows its ticket and can steer it.
  function request({ action, ticket, artifact }) {
    if (action === "exportArtifact") return save({ ticket, artifact });
    if (!current || current.ticket !== ticket) return null;
    if (action === "cancelExport") current.controller.abort();
    if (action === "finishExport" && current.stage === "recording") current.stop.abort();
    return { stage: current.stage, elapsed: current.elapsed, limit: limitMs };
  }
  return {
    request,
    handles: action => actions.includes(action),
    running: () => current ? 1 : 0,
    stop: () => current?.controller.abort()
  };
}
module.exports = { createVideos };
