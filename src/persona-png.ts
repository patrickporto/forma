import { crc32 } from "node:zlib";
import sharp from "sharp";
import { exportCard, importCard } from "./persona-card";
import type { Persona } from "./personas";
export async function pngCard(profile: Persona, format: "V2" | "V3") {
  const png = await (
    profile.portrait
      ? sharp(Buffer.from(profile.portrait.split(",")[1], "base64"), {
          limitInputPixels: 16000000,
        })
      : sharp({
          create: {
            width: 384,
            height: 384,
            channels: 3,
            background: "#e4e9f6",
          },
        })
  )
    .png()
    .toBuffer();
  const data = Buffer.from(
    JSON.stringify(exportCard(profile, format)),
  ).toString("base64");
  const chunk = Buffer.from(
    "tEXt" + (format === "V3" ? "ccv3" : "chara") + "\0" + data,
  );
  const header = Buffer.alloc(4),
    footer = Buffer.alloc(4);
  header.writeUInt32BE(chunk.length - 4);
  footer.writeUInt32BE(crc32(chunk));
  return Buffer.concat([
    png.subarray(0, -12),
    header,
    chunk,
    footer,
    png.subarray(-12),
  ]);
}
export async function readPngCard(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a")
    throw Error("Invalid PNG");
  let card: Persona | undefined;
  for (let i = 8; i + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(i);
    const chunk = bytes.subarray(i + 4, i + 8 + length);
    if (
      i + 12 + length > bytes.length ||
      crc32(chunk) !== bytes.readUInt32BE(i + length + 8)
    )
      throw Error("Broken PNG");
    i += 12 + length;
    if (chunk.toString("ascii", 0, 4) !== "tEXt") continue;
    const split = chunk.indexOf(0);
    const key = chunk.toString("ascii", 4, split);
    if (key !== "chara" && key !== "ccv3") continue;
    card = importCard(
      JSON.parse(
        Buffer.from(chunk.toString("ascii", split + 1), "base64").toString(),
      ),
    );
    if (key === "ccv3") break;
  }
  if (!card) throw Error("Missing card");
  card.portrait ??=
    "data:image/webp;base64," +
    (
      await sharp(bytes, { limitInputPixels: 16000000 })
        .resize(384, 384)
        .webp()
        .toBuffer()
    ).toString("base64");
  return card;
}
