"use strict";
// Turns pictures of an experiment into a video. The encoder is Chromium's own and
// lives in an offline window that runs only the code below. From an experiment it
// gets nothing but pixels.
const { openIsolated } = require("./isolation.cjs");
const { writeWebm } = require("./webm.cjs");

const largest = { width: 960, height: 720 };
const maxBytes = 48 * 1024 * 1024, maxPicture = 64 * 1024 * 1024;
const keyEvery = 2000;
const settings = { codec: "vp09.00.31.08", bitrate: 3000000, framerate: 24, latencyMode: "quality", hardwareAcceleration: "prefer-software" };
const reasons = { cancelled: "Program cancelled", closed: "The video encoder stopped", late: "Program timed out", gone: "The video encoder stopped" };

// Holds the one picture that is waiting to be fetched.
function createSite(origin) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
  let picture = null;
  return {
    put(data) { picture = data; },
    allows: ({ method, url }) => method === "GET" && (url === origin || url === origin + "picture"),
    respond({ method, url }) {
      if (method === "GET" && url === origin)
        return new Response("<!doctype html><title>Nuguna</title>", { headers: { ...headers, "Content-Type": "text/html" } });
      if (method !== "GET" || url !== origin + "picture" || !picture) return Response.error();
      const body = picture;
      picture = null;
      return new Response(body, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
    }
  };
}

// Serialized into the encoder window.
function install(settings, { width, height }) {
  const canvas = new OffscreenCanvas(width, height), paint = canvas.getContext("2d", { alpha: false });
  let done = [], problem;
  const encoder = new VideoEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      done.push({ time: Math.round(chunk.timestamp / 1000), key: chunk.type === "key", data });
    },
    error(error) { problem = error; }
  });
  encoder.configure({ ...settings, width, height });
  const take = () => {
    if (problem) throw problem;
    const ready = done;
    done = [];
    return ready;
  };
  globalThis.nugunaVideo = {
    async add({ width: codedWidth, height: codedHeight, time, key }) {
      const pixels = await (await fetch("/picture")).arrayBuffer();
      const picture = new VideoFrame(pixels, { format: "BGRX", codedWidth, codedHeight, timestamp: 0 });
      paint.drawImage(picture, 0, 0, width, height);
      picture.close();
      const frame = new VideoFrame(canvas, { timestamp: time * 1000 });
      encoder.encode(frame, { keyFrame: key });
      frame.close();
      // A slow computer gets fewer pictures, never a growing queue.
      while (encoder.encodeQueueSize > 2 && !problem) await new Promise(ready => setTimeout(ready, 5));
      return take();
    },
    async finish() {
      await encoder.flush();
      return take();
    }
  };
}

// The picture's own shape, no larger than the limit. The encoder needs even sides.
function fit({ width, height }) {
  const scale = Math.min(1, largest.width / width, largest.height / height);
  const even = side => Math.max(2, Math.round(side * scale / 2) * 2);
  return { width: even(width), height: even(height) };
}

async function openEncoder({ signal, timeoutMs }, open = openIsolated) {
  const room = await open({ kind: "encoder", window: { skipTaskbar: true, focusable: false }, signal, timeoutMs, reasons });
  const { win, wc, race } = room, frames = [], site = createSite(room.origin);
  let size, bytes = 0, lastKey = 0;
  const run = code => race(wc.executeJavaScript(code));
  function keep(chunks) {
    for (const { time, key, data } of chunks) {
      bytes += data.length;
      if (bytes > maxBytes) throw new Error("The video is too large");
      frames.push({ time, key, data });
    }
  }
  try {
    room.serve(site);
    await race(win.loadURL(room.origin));
  } catch (error) {
    await room.close();
    throw error;
  }
  return {
    close: room.close,
    // One picture at a time. `time` is in whole milliseconds since the first one.
    async add(shot, time) {
      const picture = shot.getSize(), pixels = shot.toBitmap();
      if (pixels.length !== picture.width * picture.height * 4 || pixels.length > maxPicture)
        throw new Error("The experiment could not be drawn");
      const first = !size;
      if (first) {
        size = fit(picture);
        await run(`(${install})(${JSON.stringify(settings)}, ${JSON.stringify(size)})`);
      }
      const key = first || time - lastKey >= keyEvery;
      if (key) lastKey = time;
      site.put(pixels);
      keep(await run(`nugunaVideo.add(${JSON.stringify({ ...picture, time, key })})`));
    },
    async finish(duration) {
      keep(await run("nugunaVideo.finish()"));
      return writeWebm({ ...size, duration, frames });
    }
  };
}
module.exports = { openEncoder };
