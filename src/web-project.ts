export const projectPrefix = "FORMA-WEB/1\n";
export const packages: Record<string, string> = {
  "lucide-react": "1.96.0",
  motion: "15.0.3",
  uuid: "14.0.3",
} as const;
export type Package = string;
export const packageSpec =
  /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:@\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?)?$/;
export function packageParts(spec: string) {
  const i = spec.lastIndexOf("@");
  return i > 0
    ? { name: spec.slice(0, i), version: spec.slice(i + 1) }
    : { name: spec, version: undefined };
}
export function validPackage(spec: string) {
  return (
    spec.length <= 240 &&
    packageSpec.test(spec) &&
    (Object.hasOwn(packages, spec) || !!packageParts(spec).version)
  );
}
export type WebProject = {
  files: Record<string, string>;
  dependencies: Package[];
};
export const filename =
  /^(?:src\/(?:[\w-]+\/)*[\w.-]+\.(?:tsx?|jsx?|css|json)|tests\.json)$/;
export const encodeProject = (value: WebProject) =>
  projectPrefix + JSON.stringify(value);
export function readProject(source: string): WebProject | undefined {
  if (!source.startsWith(projectPrefix)) return;
  try {
    const value = JSON.parse(source.slice(projectPrefix.length));
    if (
      typeof value?.files?.["src/main.tsx"] === "string" &&
      Object.entries(value.files).every(
        ([key, text]) => filename.test(key) && typeof text === "string",
      ) &&
      Array.isArray(value.dependencies) &&
      value.dependencies.every(
        (name: unknown) => typeof name === "string" && validPackage(name),
      )
    )
      return value;
  } catch {
    // A damaged draft can still be opened as source for recovery.
  }
}
export const reactStarter = encodeProject({
  dependencies: [],
  files: {
    "src/main.tsx": `import { createRoot } from "react-dom/client";
import App from "./App";
import "./style.css";

createRoot(document.getElementById("root")!).render(<App />);
`,
    "src/App.tsx": `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState<number>(0);
  return (
    <main className="min-h-screen grid place-items-center bg-stone-100 text-stone-900 p-8">
      <section className="text-center">
        <p className="text-sm tracking-widest uppercase">Forma / Playground</p>
        <h1 className="text-5xl font-semibold my-6">Hello, React.</h1>
        <button className="rounded-full px-6 py-3 bg-teal-800 text-white hover:bg-teal-700"
          onClick={() => setCount(n => n + 1)}>
          Clicks: {count}
        </button>
      </section>
    </main>
  );
}
`,
    "src/style.css": "body { margin: 0; }\nbutton { cursor: pointer; }\n",
    "tests.json": JSON.stringify(
      [
        {
          name: "Counter",
          steps: [
            { click: "button" },
            { selector: "button", text: "Clicks: 1" },
          ],
        },
      ],
      null,
      2,
    ),
  },
});
