import { siteModules } from "./site-packages";
import { build } from "esbuild";
import { compile } from "tailwindcss";
import { posix } from "node:path";
import { z } from "zod";
import {
  filename,
  validPackage,
  type WebProject,
  readProject,
} from "./web-project";
const schema = z
  .object({
    files: z.record(z.string().regex(filename), z.string().max(250000)),
    dependencies: z.array(z.string().refine(validPackage)).max(64),
  })
  .strict();
export function validateProject(input: unknown): WebProject {
  const p = schema.parse(input);
  if (
    !p.files["src/main.tsx"] ||
    Object.keys(p.files).length > 80 ||
    JSON.stringify(p).length > 450000
  )
    throw Error("Expected src/main.tsx, up to 80 files and 450 KB.");
  return p;
}
const tailwind = Bun.file(
  new URL(import.meta.resolve("tailwindcss/index.css")),
).text();
const allowed = ["react", "react-dom", "react-dom/client", "react/jsx-runtime"];
export const sandboxPolicy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'";
export async function compileProject(input: unknown) {
  const { files, dependencies } = validateProject(input);
  const result = await build({
    entryPoints: ["./src/main.tsx"],
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    platform: "browser",
    target: "es2022",
    outdir: "dist",
    minify: true,
    logLevel: "silent",
    legalComments: "none",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "workspace",
        setup(api) {
          siteModules(api, dependencies);
          api.onResolve({ filter: /.*/ }, (args) => {
            if (args.namespace === "file" && args.kind !== "entry-point")
              return;
            const name = args.path;
            if (name.startsWith(".")) {
              const path = posix.join(
                posix.dirname(args.importer || "entry"),
                name,
              );
              const found = [
                "",
                ".tsx",
                ".ts",
                ".jsx",
                ".js",
                "/index.tsx",
                "/index.ts",
                "/index.jsx",
                "/index.js",
              ]
                .map((ext) => path + ext)
                .find((k) => Object.hasOwn(files, k) && k !== "tests.json");
              if (found) return { path: found, namespace: "project" };
            } else if (
              allowed.includes(name) ||
              dependencies.some(
                (d) =>
                  (!d.includes("@") && d === name) ||
                  (d === "motion" && name === "motion/react"),
              )
            ) {
              return api.resolve(name, {
                kind: args.kind,
                resolveDir: import.meta.dir,
                namespace: "file",
              });
            }
            return {
              errors: [
                { text: "Missing file or unapproved dependency: " + name },
              ],
            };
          });
          api.onLoad({ filter: /.*/, namespace: "project" }, (args) => ({
            contents: args.path.endsWith(".css")
              ? files[args.path].replace(
                  /^\s*@import\s+["']tailwindcss["']\s*;/,
                  "",
                )
              : files[args.path],
            loader: posix.extname(args.path).slice(1) as
              "tsx" | "js" | "ts" | "jsx" | "css" | "json",
          }));
        },
      },
    ],
  });
  const script = result.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
  const custom =
    result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
  const candidates = new Set(
    Object.values(files)
      .join(" ")
      .split(/[\s"'\x60<>{}]+/)
      .filter((s) => s.length && s.length <= 160),
  );
  if (candidates.size > 18000) throw Error("Too many CSS candidates");
  const css =
    (await compile(await tailwind)).build([...candidates]) + "\n" + custom;
  if (script.length + css.length > 4000000) throw Error("Bundle exceeds 4 MB");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${sandboxPolicy}"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css.replace(/<\/style/gi, "<\\/style")}</style></head><body><div id="root"></div><script>${script.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}
export function revisionSource(blocks: string): string {
  return (
    JSON.parse(blocks)[0]
      ?.content?.map((v: { text?: string }) => v.text ?? "")
      .join("") ?? ""
  );
}
export async function projectHTML(source: string) {
  const project = readProject(source);
  return project ? compileProject(project) : source;
}
