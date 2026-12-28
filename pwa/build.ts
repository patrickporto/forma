import {formaMark} from "../src/forma-mark";
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("public/icons", { recursive: true });
const mark=formaMark.map(d=>`<path d="${d}"/>`).join("");
await Bun.write("public/icons/forma.svg",`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#74265f">${mark}</svg>`);
const icons: Record<string, string> = {
  chat: '<path d="M24 32h48v36H42L24 80z"/><path d="M40 50h16m-8-8v16"/>',
  projects: '<path d="M18 30h22l7 8h31v34H18z"/>',
  artifacts:
    '<rect x="20" y="20" width="22" height="22" rx="4"/><rect x="54" y="20" width="22" height="22" rx="4"/><rect x="20" y="54" width="22" height="22" rx="4"/><rect x="54" y="54" width="22" height="22" rx="4"/>',
};
for (const name of [
  "32",
  "180",
  "192",
  "512",
  "maskable",
  ...Object.keys(icons),
]) {
  const size = icons[name] ? 96 : Number(name) || 512;
  const art = icons[name]
    ? `<g transform="scale(5.333)" fill="none" stroke="#74265f" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">${icons[name]}</g>`
    : `<g transform="translate(96 96) scale(10)" fill="#fff9ef">${mark}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="${["maskable", "180"].includes(name) ? 0 : 112}" fill="${icons[name]?"#fff9ef":"#74265f"}"/>${art}</svg>`;
  await sharp(Buffer.from(svg))
    .resize(size)
    .png()
    .toFile("public/icons/" + name + ".png");
}
// Keep math fonts out of the main stylesheet and let browsers request only the faces in use.
const katex = "node_modules/katex/dist/";
const mathCss = (await Bun.file(katex + "katex.min.css").text()).replace(
  /src:url\(fonts\/([\w-]+\.woff2)\)[^}]+/g,
  'src:url($1) format("woff2")',
);
for (const match of mathCss.matchAll(/url\(([\w-]+\.woff2)\)/g))
  await Bun.write("public/" + match[1], Bun.file(katex + "fonts/" + match[1]));
await Bun.write("public/katex.css", mathCss);
const hash = createHash("sha256");
for (const path of [
  "index.html",
  "public/app.js",
  "public/board-canvas.js",
  "public/deck-studio.js",
  "public/deck-studio.css",
  "public/board-canvas.css",
  "public/app.css",
  "public/katex.css",
  "public/plot.js",
  "public/mermaid.min.js",
  "public/elk-worker.min.js",
  "public/diagram-frame.js",
  "public/highlight.js",
  "pwa/build.ts",
  "src/forma-mark.ts",
  "pwa/worker.js",
  "pwa/manifest.webmanifest",
  "pwa/offline.html",
])
  hash.update(await Bun.file(path).bytes());
const revision = hash.digest("hex").slice(0, 16);
for (const path of ["offline.html", "manifest.webmanifest"])
  await Bun.write("public/" + path, Bun.file("pwa/" + path));
await Bun.write(
  "public/sw.js",
  (await Bun.file("pwa/worker.js").text()).replace("__REVISION__", revision),
);
await Bun.write(
  "public/index.html",
  (await Bun.file("index.html").text()).replace(
    /\/assets\/app\.(css|js)/g,
    "$&?v=" + revision,
  ),
);
