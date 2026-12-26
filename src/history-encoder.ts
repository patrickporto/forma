import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

const python = ".venv-search/bin/python";
export const localEncoder = existsSync(python)
  ? "local:multilingual-miniLM-v1"
  : "";
function start() {
  const child = spawn(python, ["-u", import.meta.dir + "/history-encoder.py"], {
    stdio: ["pipe", "pipe", "ignore"],
    env: {
      ...process.env,
      HF_HUB_OFFLINE: "1",
      TOKENIZERS_PARALLELISM: "false",
      CUDA_VISIBLE_DEVICES: "",
    },
  });
  // Missing runtimes and broken pipes must fall back to FTS, not terminate the server.
  child.on("error", () => child.stdout.destroy());
  child.stdin.on("error", () => child.kill());
  const lines = createInterface({ input: child.stdout })[
    Symbol.asyncIterator
  ]();
  return { child, lines };
}
let worker: ReturnType<typeof start> | undefined;
let queue = Promise.resolve();
let retryAfter = 0;
export function localEmbeddings(texts: string[]) {
  const run = queue.then(async () => {
    if (Date.now() < retryAfter) throw Error("Encoder unavailable");
    const { child, lines } = (worker ??= start());
    const timer = setTimeout(() => child.kill(), 15000);
    try {
      child.stdin.write(JSON.stringify(texts) + "\n");
      const { value, done } = await lines.next();
      if (done) throw Error("Encoder exited");
      const vectors = JSON.parse(value) as number[][];
      if (!vectors || vectors.length !== texts.length)
        throw Error("Encoder failed");
      return vectors.map((v) => Buffer.from(new Float32Array(v).buffer));
    } catch (e) {
      child.kill();
      worker = undefined;
      retryAfter = Date.now() + 30000;
      throw e;
    } finally {
      clearTimeout(timer);
    }
  });
  queue = run.then(
    () => {},
    () => {},
  );
  return run;
}
