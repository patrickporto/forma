import { renderTimeline, timeline, probe, execVideo } from "./src/video-export";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const original = process.cwd(),
  tmp = mkdtempSync(tmpdir() + "/forma-export-");
process.chdir(tmp);
mkdirSync("data");
try {
  const id = crypto.randomUUID(),
    second = crypto.randomUUID();
  await execVideo([
    "-f",
    "lavfi",
    "-i",
    "color=blue:s=320x240:d=2",
    "-f",
    "lavfi",
    "-i",
    "anullsrc=d=2",
    "-c:v",
    "libx264",
    "-c:a",
    "aac",
    "one.mp4",
  ]);
  await execVideo([
    "-f",
    "lavfi",
    "-i",
    "color=red:s=320x240:d=2",
    "-c:v",
    "libx264",
    "two.mp4",
  ]);
  await renderTimeline(
    "test",
    timeline.parse({
      size: "720",
      shots: [
        {
          id,
          end: 1,
          zoom: 1.2,
          fade: 0.1,
          caption: "Olá, 100% : 'example'",
          overlay: second,
        },
        { id: second, speed: 2, voice: id },
      ],
    }),
    (key) => (key === id ? "one.mp4" : "two.mp4"),
  );
  const m = await probe("data/test.mp4");
  console.log(m);
  assert.equal(m.width, 1280);
  assert(m.audio && Math.abs(m.seconds - 2) < 0.12);
} finally {
  process.chdir(original);
  rmSync(tmp, { force: true, recursive: true });
}
