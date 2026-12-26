import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { github, library, inspectSkills, parseSkill } from "./skills";
const sample =
  "---\nname: example\ndescription: >\n  Review frontend accessibility\nmetadata:\n  version: 1\n---\nCheck labels. [Guide](references/guide.md)";
test("GitHub links only target public archives and filter requested folders", () => {
  expect(github("https://github.com/org/repo/tree/main/design")).toMatchObject({
    url: "https://codeload.github.com/org/repo/zip/main",
    folder: "design",
  });
  expect(
    github("https://github.com/org/repo/blob/main/demo/SKILL.md").folder,
  ).toBe("demo");
  expect(() => github("https://github.com.example.org/org/repo")).toThrow();
  expect(() => github("https://github.com/")).toThrow();
});
test("Skills are scoped by user, manually invoked by default and can be disabled", () => {
  const db = new Database(":memory:");
  const lib = library(db);
  const s = parseSkill(sample, "example.zip");
  lib.change("a", [s]);
  expect(lib.context("a", "Review frontend")).toBe("");
  expect(lib.context("b", "/skill example")).toBe("");
  expect(lib.context("a", "/skill example help")).toContain("Check labels");
  lib.change("a", [{ ...s, mode: "auto" }]);
  expect(lib.context("a", "Review frontend")).toContain("Check labels");
  lib.change("a", [{ ...s, mode: "off" }]);
  expect(lib.context("a", "$example")).toBe("");
  expect(lib.change("a", [], "example")).toHaveLength(0);
  db.close();
});
test("ZIP includes referenced markdown and skips malformed skills, rejects traversal", async () => {
  function archive(name: string) {
    const buf = Bun.spawnSync([
      "python3",
      "-c",
      `import sys,zipfile
with zipfile.ZipFile(sys.stdout.buffer,'w') as z:
 z.writestr(sys.argv[1],sys.argv[2])
 z.writestr('demo/references/guide.md','Keyboard navigation')
 z.writestr('broken/SKILL.md','no metadata')
 z.writestr('demo/scripts/test.sh','never read')`,
      name,
      sample,
    ]).stdout;
    return new File([new Uint8Array(buf)], "skills.zip");
  }
  const data = await inspectSkills(archive("demo/SKILL.md"));
  const remote = await inspectSkills(
    "https://github.com/org/repo/tree/main/demo",
    (async (url: string) => {
      expect(url).toBe("https://codeload.github.com/org/repo/zip/main");
      return new Response(archive("repo-main/demo/SKILL.md"));
    }) as unknown as typeof fetch,
  );
  expect(remote.skipped).toBe(0);
  expect(remote.skills[0].name).toBe("example");
  expect(data.skipped).toBe(1);
  expect(data.skills[0].instructions).toContain("Keyboard navigation");
  expect(data.skills[0].instructions).not.toContain("never read");
  await expect(inspectSkills(archive("../SKILL.md"))).rejects.toThrow();
});
