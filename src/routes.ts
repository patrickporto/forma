import { tr } from "./i18n";
import { validate } from "uuid";

const instanceTabs = [
  "access",
  "language-model",
  "comfyui",
  "images",
  "retrieval",
  "mcp",
] as const;
export type InstanceTab = (typeof instanceTabs)[number];
export function isInstanceTab(tab: string | null): tab is InstanceTab {
  return instanceTabs.some((id) => id === tab);
}
export type SettingsTab =
  "appearance" | "account" | "general" | "memory" | "skills" | "personal-mcp" | InstanceTab;
export type WebView = {
  mode: "preview" | "code" | "split";
  mobile: boolean;
};
export const preview: WebView = { mode: "preview", mobile: false };
export const emptyDrive = {
  query: "",
  kind: "",
  tag: "",
  star: false,
  published: false,
  list: false,
  sorted: false,
};
export type DriveFilters = typeof emptyDrive;
export type WorkspacePage =
  | { type: "home" }
  | { type: "chat"; id: string; panel: boolean; expanded: boolean }
  | {
      type: "artifact";
      id: string;
      version?: number;
      expanded: boolean;
      web: WebView;
    }
  | { type: "project"; id: string }
  | { type: "projects"; query: string }
  | {
      type: "drive";
      project?: string;
      folder: string | null;
      filters: DriveFilters;
    };
export function address(page: WorkspacePage, settings?: SettingsTab) {
  const params = new URLSearchParams();
  let path = "/";
  switch (page.type) {
    case "chat":
      path = "/chat/" + page.id;
      if (page.panel) params.set("panel", "artifacts");
      if (page.panel && page.expanded) params.set("expanded", "1");
      break;
    case "artifact":
      path = "/artifact/" + page.id;
      if (page.version) params.set("v", String(page.version));
      if (page.web.mode !== "preview") params.set("mode", page.web.mode);
      if (page.web.mobile) params.set("device", "mobile");
      if (page.expanded) params.set("expanded", "1");
      break;
    case "project":
      path = "/workspace/project/" + page.id;
      break;
    case "projects":
      path = "/workspace/projects";
      if (page.query) params.set("q", page.query);
      break;
    case "drive": {
      path = "/workspace/artifacts" + (page.folder ? "/" + page.folder : "");
      const f = page.filters;
      if (page.project) params.set("project", page.project);
      if (f.query) params.set("q", f.query);
      if (f.kind) params.set("type", f.kind);
      if (f.tag) params.set("tag", f.tag);
      if (f.star) params.set("favorites", "1");
      if (f.published) params.set("published", "1");
      if (f.list) params.set("view", "list");
      if (f.sorted) params.set("sort", "name");
      break;
    }
  }
  if (settings) params.set("settings", settings);
  return path + (params.size ? "?" + params : "");
}
export function parseAddress(
  path: string,
  admin: boolean,
): { page: WorkspacePage; settings?: SettingsTab } {
  const url = new URL(path, "https://forma.local");
  const q = url.searchParams;
  const tab = q.get("settings");
  const settings =
    tab === "appearance" ||
    tab === "account" ||
    tab === "general" ||
    tab === "memory" ||
    tab === "personal-mcp" ||
    tab === "skills" ||
    (admin && isInstanceTab(tab))
      ? tab
      : undefined;
  const expanded = q.get("expanded") === "1";
  const query = q.get("q")?.slice(0, 300) || "";
  const [, area, id, sub, ...extra] = url.pathname
    .replace(/\/+$/, "")
    .split("/");
  const invalid = () => {
    throw Error(tr("Invalid workspace address."));
  };
  const uuid = (s: string) => (validate(s) ? s : invalid());
  if (extra.length) invalid();
  let page: WorkspacePage;
  if (!area) page = { type: "home" };
  else if (area === "chat" && !sub)
    page = {
      type: "chat",
      id: uuid(id),
      panel: q.get("panel") === "artifacts",
      expanded,
    };
  else if (area === "artifact" && !sub) {
    const v = q.get("v");
    if (v !== null && !/^[1-9]\d{0,8}$/.test(v)) invalid();
    page = {
      type: "artifact",
      id: uuid(id),
      version: v ? Number(v) : undefined,
      expanded,
      web: {
        mode:
          q.get("mode") === "code"
            ? "code"
            : q.get("mode") === "split"
              ? "split"
              : "preview",
        mobile: q.get("device") === "mobile",
      },
    };
  } else if (area === "workspace" && id === "project")
    page = { type: "project", id: uuid(sub) };
  else if (area === "workspace" && id === "projects" && !sub)
    page = { type: "projects", query };
  else if (area === "workspace" && id === "artifacts") {
    const kind = q.get("type") || "";
    const project = q.get("project");
    page = {
      type: "drive",
      project: project ? uuid(project) : undefined,
      folder: sub ? uuid(sub) : null,
      filters: {
        query,
        tag: q.get("tag")?.slice(0, 100) || "",
        kind: ["folder", "file", "image", "doc", "slides", "whiteboard", "todo", "sheet", "html", "persona","knowledge","style","music","video"].includes(
          kind,
        )
          ? kind
          : "",
        published: q.get("published") === "1",
        star: q.get("favorites") === "1",
        sorted: q.get("sort") === "name",
        list: q.get("view") === "list",
      },
    };
  } else return invalid();
  return { page, settings };
}
// Keep typing and presentation changes within one history entry.
export function replaces(from: string, to: string) {
  const old = new URL(from, "https://forma.local"),
    next = new URL(to, "https://forma.local");
  if (old.pathname !== next.pathname) return false;
  const a = old.searchParams,
    b = next.searchParams;
  if (!a.has("settings") && b.has("settings")) return false;
  if (a.has("settings") && !b.has("settings")) return true;
  for (const key of ["settings", "mode", "device", "expanded", "q"]) {
    a.delete(key);
    b.delete(key);
  }
  return a.toString() === b.toString();
}
