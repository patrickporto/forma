import { test, expect } from "bun:test";
import { mediaResponse } from "./media-response";

test("media playback supports bounded, open and suffix ranges", async () => {
  const file = Bun.file(import.meta.path);
  const size = file.size;
  expect(mediaResponse(file).status).toBe(200);
  const part = mediaResponse(file, "bytes=0-5");
  expect(part.status).toBe(206);
  expect(part.headers.get("content-range")).toBe("bytes 0-5/" + size);
  expect(await part.text()).toBe("import");
  expect(await mediaResponse(file, "bytes=-5").text()).toBe(
    (await file.text()).slice(-5),
  );
  expect(mediaResponse(file, "bytes=5-").headers.get("content-length")).toBe(
    String(size - 5),
  );
  expect(mediaResponse(file, "bytes=" + size + "-").status).toBe(416);
});
