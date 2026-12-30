"use strict";
// Writes one silent VP9 track as a WebM file that knows its length and where to
// jump to. Every size is known beforehand, so nothing has to be patched later.

// An element is its id, the length of its content and the content.
function element(id, ...parts) {
  const body = parts.map(part => typeof part === "string" ? Buffer.from(part) : part);
  const size = body.reduce((sum, part) => sum + part.length, 0);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(0x01000000 + Math.floor(size / 2 ** 32));
  head.writeUInt32BE(size % 2 ** 32, 4);
  return Buffer.concat([Buffer.from(id, "hex"), head, ...body]);
}
// Always four bytes, so the index is as long before its positions are known.
function number(id, value) {
  const body = Buffer.alloc(4);
  body.writeUInt32BE(value);
  return element(id, body);
}
function decimal(id, value) {
  const body = Buffer.alloc(8);
  body.writeDoubleBE(value);
  return element(id, body);
}

/* frames: [{ time, key, data }] with whole milliseconds in rising order, the first
   one a key frame. A key frame starts a new cluster, and the index lists them all. */
function writeWebm({ width, height, duration, frames }) {
  if (!frames[0]?.key || frames[0].time !== 0) throw new Error("A video starts with a key frame");
  const clusters = [];
  let last = -1;
  for (const frame of frames) {
    if (frame.key) clusters.push({ time: frame.time, blocks: [] });
    const { time, blocks } = clusters.at(-1), offset = frame.time - time;
    if (!Number.isInteger(frame.time) || frame.time <= last || offset > 32767) throw new Error("Invalid video time");
    last = frame.time;
    // Track 1, the time since the cluster began, and whether it stands on its own.
    const head = Buffer.from([0x81, offset >> 8, offset & 255, frame.key ? 0x80 : 0]);
    blocks.push(element("a3", head, frame.data));
  }
  const parts = clusters.map(({ time, blocks }) => element("1f43b675", number("e7", time), ...blocks));
  const info = element("1549a966", number("2ad7b1", 1000000), decimal("4489", Math.max(duration, last + 1)),
    element("4d80", "Nuguna"), element("5741", "Nuguna"));
  const tracks = element("1654ae6b", element("ae", number("d7", 1), number("73c5", 1), number("83", 1), number("9c", 0),
    element("86", "V_VP9"), element("e0", number("b0", width), number("ba", height))));
  const index = first => {
    let position = first;
    return element("1c53bb6b", ...clusters.map(({ time }, i) => {
      const point = element("bb", number("b3", time), element("b7", number("f7", 1), number("f1", position)));
      position += parts[i].length;
      return point;
    }));
  };
  const before = info.length + tracks.length;
  return Buffer.concat([
    element("1a45dfa3", number("4286", 1), number("42f7", 1), number("42f2", 4), number("42f3", 8),
      element("4282", "webm"), number("4287", 4), number("4285", 2)),
    element("18538067", info, tracks, index(before + index(0).length), ...parts)
  ]);
}
module.exports = { writeWebm };
