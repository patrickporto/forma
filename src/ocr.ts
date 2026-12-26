import { readSync, writeSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const t = await require("tesseract.js-core/tesseract-core-simd-lstm.wasm.js")();
for (const code of ["por", "eng"])
  t.FS.writeFile(
    "/" + code + ".traineddata",
    gunzipSync(
      require("fs").readFileSync(
        require.resolve(
          "@tesseract.js-data/" +
            code +
            "/4.0.0_best_int/" +
            code +
            ".traineddata.gz",
        ),
      ),
    ),
  );
const api = new t.TessBaseAPI();
if (api.Init(null, "por+eng", 1)) throw Error();
// One model load per PDF. Input frames are length-prefixed PNGs.
function readFrame(size: number) {
  const bytes = Buffer.allocUnsafe(size);
  for (let offset = 0; offset < size;) {
    const count = readSync(0, bytes, offset, size - offset, null);
    if (!count) process.exit(0);
    offset += count;
  }
  return bytes;
}
for (;;) {
  const size = readFrame(4).readUInt32BE();
  if (!size || size > 24 * 1024 * 1024) throw Error("Invalid OCR frame");
  t.FS.writeFile("/input", readFrame(size));
  if (api.SetImageFile(1, 0)) throw Error("Invalid OCR input");
  const output = Buffer.from(JSON.stringify(api.GetUTF8Text()) + "\n");
  for (let pos = 0; pos < output.length;)
    pos += writeSync(1, output, pos, output.length - pos);
  api.Clear();
}
