import { expect, test } from "bun:test";
import { compileProject, validateProject } from "./project-build";
import { readProject, projectPrefix, reactStarter } from "./web-project";
test("Reject malformed drafts and paths outside the project", () => {
  expect(readProject(projectPrefix + "{")).toBeUndefined();
  const project = readProject(reactStarter)!;
  project.files["src/../hidden.ts"] = "export default 1";
  expect(() => validateProject(project)).toThrow();
});
test("Only enabled local packages are bundled", async () => {
  const project = readProject(reactStarter)!;
  for (const specifier of [
    "node:fs",
    "../../package.json",
    "uuid",
    "/etc/passwd",
  ]) {
    project.files["src/main.tsx"] =
      'import * as lib from "' + specifier + '"; console.log(lib)';
    await expect(compileProject(project)).rejects.toThrow(
      "unapproved dependency",
    );
  }
  project.dependencies = ["uuid"];
  project.files["src/main.tsx"] =
    'import {v7} from "uuid";import "./style.css";console.log(v7())';
  project.files["src/style.css"] = '@import "tailwindcss";';
  expect(await compileProject(project)).toContain("connect-src 'none'");
});

import { completionText } from "./code-completion";
import { packageParts, validPackage } from "./web-project";
test("Website accepts pinned scoped npm modules without allowing paths or URLs", () => {
  expect(packageParts("@org/widgets@2.3.0")).toEqual({
    name: "@org/widgets",
    version: "2.3.0",
  });
  expect(validPackage("@org/widgets@2.3.0")).toBe(true);
  for (const name of [
    "https://other.test",
    "file:package",
    "../local@1.0.0",
    "pkg@latest",
    "pkg@^3.0.0",
  ])
    expect(validPackage(name)).toBe(false);
});
test("Cursor completions do not duplicate surrounding code", () => {
  expect(completionText("let x = ", ";", "let x = 42;")).toBe("42");
  expect(completionText("x", "abc", "ab")).toBe("");
});

import { projectChanges } from "./project-response";
test("React generation accepts multiline JSX, literal quotes and incremental edits", async () => {
  const raw = `<<<FILE src/main.tsx>>>
import "./style.css"
const label = "Café"
document.body.innerHTML = '<main class="card">' + label + '</main>'
<<<END>>>
<<<FILE src/style.css>>>
.card { font-family: "Open Sans"; }
<<<END>>>`;
  const base = projectChanges(raw, {});
  const edits = projectChanges(
    '<<<EDIT src/main.tsx>>>\nconst label = "Café"\n<<<WITH>>>\nconst label = "$&"\n<<<END>>>',
    base,
  );
  expect(edits["src/main.tsx"]).toContain('"$&"');
  expect(base["src/main.tsx"]).toContain("Café");
  expect(
    await compileProject({ files: { ...base, ...edits }, dependencies: [] }),
  ).toContain("Open Sans");
  expect(projectChanges(JSON.stringify({ files: base }), {})).toEqual(base);
});
test("reject ambiguous, unsafe or truncated file updates", () => {
  for (const raw of [
    "<<<FILE src/main.tsx>>>\npartial",
    "<<<FILE ../bad.ts>>>\ndata\n<<<END>>>",
    "<<<EDIT src/a.ts>>>\na\n<<<WITH>>>\nb\n<<<END>>>",
    '{"files":{',
  ])
    expect(() => projectChanges(raw, { "src/a.ts": "a a" })).toThrow();
});
