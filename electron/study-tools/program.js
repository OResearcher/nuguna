/* One disposable, offline browser worker per invocation. */
"use strict";
self.onmessage = async ({ data }) => {
  const send = self.postMessage.bind(self);
  const output = [];
  let length = 0;
  const write = (...parts) => {
    const line = parts.map(value => typeof value === "string" ? value : JSON.stringify(value)).join(" ");
    length += line.length + 1;
    if (length > 65536) throw new Error("Output limit exceeded");
    output.push(line);
  };
  try {
    if (data.language === "python") {
      importScripts("pyodide.js");
      const py = await loadPyodide({ indexURL: self.location.origin + "/", stdout: write, stderr: write });
      py.globals.set("inputData", py.toPy(data.input));
      await py.runPythonAsync(data.source);
    } else if (data.language === "javascript") {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const program = new AsyncFunction("inputData", "console", '"use strict";\n' + data.source);
      const result = await program(data.input, { log: write, warn: write, error: write, info: write });
      if (result !== undefined) write(result);
    } else throw new Error("Unknown language");
    if (length > 65536) throw new Error("Output limit exceeded");
    send({ ok: true, text: output.join("\n") });
  } catch (error) {
    send({ ok: false, text: String(error).slice(0, 4096) });
  }
};
