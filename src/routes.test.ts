import { test, expect } from "bun:test";
import {
  address,
  parseAddress,
  replaces,
  emptyDrive,
  preview,
  type WorkspacePage,
} from "./routes";
const id = Bun.randomUUIDv7(),
  legacy = crypto.randomUUID();
test("private routes round-trip IDs, filters, modes and tabs", () => {
  const pages: WorkspacePage[] = [
    { type: "home" },
    { type: "chat", id: legacy, panel: true, expanded: true },
    { type: "projects", query: "Design & café + #1" },
    { type: "project", id },
    {
      type: "artifact",
      id,
      version: 3,
      expanded: true,
      web: { mode: "split", mobile: true },
    },
    { type: "artifact", id: legacy, expanded: false, web: preview },
    {
      type: "drive",
      project: legacy,
      folder: id,
      filters: {
        ...emptyDrive,
        kind: "html",
        star: true,
        sorted: true,
        list: true,
        published: true,
        tag: "À faire",
        query: "R&D? +40%",
      },
    },
  ];
  for (const page of pages) {
    const path = address(page, "access");
    expect(parseAddress(path, true)).toEqual({ page, settings: "access" });
    expect(parseAddress(path, false).settings).toBeUndefined();
  }
});
test("rejects invalid paths and drops unknown parameters", () => {
  for (const path of [
    "/chat/bad",
    "/c/" + id,
    "/a/" + id,
    "/workspace/project",
    "/workspace/artifacts/not-a-folder",
    "/workspace/projects/other",
    "/artifact/" + id + "?v=-1",
    "/artifact/" + id + "?v=1.5",
    "/public/token",
  ])
    expect(() => parseAddress(path, false)).toThrow();
  const result = parseAddress(
    "/workspace/artifacts?type=unknown&star=1&view=other&settings=unknown",
    false,
  );
  expect(address(result.page, result.settings)).toBe("/workspace/artifacts");
});
test("typing, resizing and switching tabs replace the current history entry", () => {
  const url = "/workspace/artifacts";
  expect(replaces(url, url + "?q=a")).toBe(true);
  expect(replaces(url + "?q=a", url + "?q=ab")).toBe(true);
  expect(replaces(url, url + "?view=list")).toBe(false);
  expect(replaces(url, url + "?settings=general")).toBe(false);
  expect(replaces(url + "?settings=general", url + "?settings=memory")).toBe(
    true,
  );
  const artifact = "/artifact/" + id;
  expect(replaces(artifact + "?v=2", artifact + "?v=2&mode=code")).toBe(true);
  expect(replaces(artifact + "?v=2", artifact + "?v=1")).toBe(false);
});
test("image configuration is an admin-only instance page", () => {
  expect(parseAddress("/?settings=images", false).settings).toBeUndefined();
  expect(parseAddress("/?settings=images", true).settings).toBe("images");
});

test("instance sections have independent administrator routes", () => {
  for (const section of [
    "access",
    "language-model",
    "comfyui",
    "images",
    "retrieval",
    "mcp",
  ] as const) {
    const path = "/?settings=" + section;
    expect(parseAddress(path, true).settings).toBe(section);
    expect(parseAddress(path, false).settings).toBeUndefined();
  }
});
