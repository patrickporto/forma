import { SiteTree } from "./site-tree";
import { useContext, useEffect, useRef, useState } from "react";
import {
  Eye,
  CodeXml,
  Columns2,
  FolderTree,
  ArrowUp,
  X,
  Plus,
  Trash2,
  PenLine,
  RefreshCw,
  Smartphone,
  Terminal,
  PackagePlus,
  GitBranch,
  ScanEye,
  Play,
  Sparkles,
} from "lucide-react";
import { tr } from "./i18n";
import { modal, showError } from "./dialog";
import { WebNavigation, Editor } from "./web";
import {
  encodeProject,
  readProject,
  filename,
  packages,
  packageParts,
  type WebProject,
} from "./web-project";
import "./project-editor.css";
const bridge = `<script>(()=>{let remaining=150;function log(level,...args){if(remaining--<=0)return;try{parent.postMessage({formaConsole:{level,text:args.map(v=>typeof v==="string"?v:v instanceof Error?v.message:JSON.stringify(v)).join(" ").slice(0,1400)}},"*")}catch{}}
for(const level of ["log","info","warn","error"]){const fn=console[level];console[level]=(...args)=>{log(level,...args);fn.apply(console,args)}}
addEventListener("error",e=>log("error",e.message||"Resource error"));addEventListener("unhandledrejection",e=>log("error",e.reason))})();</script>`;
async function post(path: string, data: unknown, signal?: AbortSignal) {
  const r = await fetch("/web/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
  if (!r.ok) throw Error((await r.text()).slice(0, 1500));
  return r;
}
export function ProjectEditor({
  project,
  update,
  model,
  doc,
  version,
  versionControl,
  canAsk,
}: {
  project: WebProject;
  update: (source: string) => void;
  model: string;
  doc?: string;
  version: number;
  versionControl?: React.ReactNode;
  canAsk: boolean;
}) {
  const { view, change, ask } = useContext(WebNavigation)!;
  const [active, select] = useState(
    project.files["src/App.tsx"] !== undefined ? "src/App.tsx" : "src/main.tsx",
  );
  const [html, render] = useState(""),
    [building, buildingNow] = useState(true),
    [error, fail] = useState("");
  const [logs, log] = useState<{ text: string; level: string }[]>([]);
  const [panel, open] = useState<"console" | "packages" | "tests" | "git" | "">(
    "",
  );
  const [revision, reload] = useState(0),
    [running, run] = useState(false),
    [output, report] = useState("");
  const [caps, cap] = useState<{
    github?: boolean;
    vision?: boolean;
    visionModel?: string;
  }>({});
  const [brief, setBrief] = useState<string>();
  const [tree, showTree] = useState(() => innerWidth > 850);
  const [repo, setRepo] = useState(""),
    [linked, setLinked] = useState(""),
    [token, setToken] = useState("");
  useEffect(() => {
    if (panel !== "git") setToken("");
  }, [panel]);
  const [spec, setSpec] = useState("");
  useEffect(() => {
    if (!doc) return;
    const c = new AbortController();
    fetch("/web/repository/" + doc, { signal: c.signal })
      .then((r) => r.json())
      .then(({ repo }) => {
        setRepo(repo);
        setLinked(repo);
      })
      .catch(() => {});
    return () => c.abort();
  }, [doc]);
  async function connect() {
    try {
      const name = repo
        .trim()
        .replace(/^https:\/\/github\.com\//i, "")
        .replace(/\.git$|\/$/, "");
      await post("repository", { doc, repo: name });
      setLinked(name);
      setRepo(name);
    } catch (e) {
      void showError(e);
    }
  }
  async function install() {
    run(true);
    try {
      const { spec: resolved } = await (
        await post("package", { spec: spec.trim() })
      ).json();
      const next = readProject(latest.current)!;
      next.dependencies = next.dependencies
        .filter((d) => packageParts(d).name !== packageParts(resolved).name)
        .concat(resolved);
      update(encodeProject(next));
      setSpec("");
    } catch (e) {
      void showError(e);
    } finally {
      run(false);
    }
  }
  const iframe = useRef<HTMLIFrameElement>(null);
  const source = encodeProject(project);
  const { files, dependencies } = project;
  const file = Object.hasOwn(files, active) ? active : "src/main.tsx";
  useEffect(() => {
    fetch("/web/capabilities")
      .then((r) => r.json())
      .then(cap)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const c = new AbortController();
    buildingNow(true);
    fail("");
    report("");
    const timer = setTimeout(async () => {
      try {
        const result = await (await post("build", project, c.signal)).json();
        if (c.signal.aborted) return;
        log([]);
        render(result.html.replace("<head>", "<head>" + bridge));
      } catch (e) {
        if (!c.signal.aborted) {
          fail((e as Error).message);
          open("console");
        }
      } finally {
        if (!c.signal.aborted) buildingNow(false);
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [source]);
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (e.source !== iframe.current?.contentWindow) return;
      const data = e.data?.formaConsole;
      if (
        typeof data?.text !== "string" ||
        !["error", "log", "warn", "info"].includes(data.level)
      )
        return;
      log((prev) => [
        ...prev.slice(-99),
        { text: data.text.slice(0, 1400), level: data.level },
      ]);
      if (data.level === "error") open("console");
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  function setFiles(next: Record<string, string>) {
    update(encodeProject({ ...project, files: next }));
  }
  async function edit(action: "new" | "rename" | "delete") {
    const next = { ...files };
    if (action === "delete") {
      if (
        !(await modal({
          title: tr("Delete file"),
          message: file,
          action: tr("Delete"),
          danger: true,
        }))
      )
        return;
      delete next[file];
      select("src/main.tsx");
    } else {
      const path = await modal({
        title: action === "new" ? tr("New file") : tr("Rename"),
        field: "src/Component.tsx",
        initial: action === "new" ? "src/" : file,
        action: tr("Apply"),
        maxLength: 180,
      });
      if (!path || path === file) return;
      if (!filename.test(path) || Object.hasOwn(next, path))
        return void showError(
          Error(tr("Choose an unused path under src/ or tests.json.")),
        );
      next[path] = action === "new" ? "" : files[file];
      if (action === "rename") delete next[file];
      select(path);
      if (view.mode === "preview") change({ ...view, mode: "code" });
    }
    setFiles(next);
  }
  const latest = useRef(source);
  latest.current = source;
  async function check(inspect: boolean) {
    run(true);
    report("");
    try {
      const data = await (
        await post("check", { project, model, inspect })
      ).json();
      if (latest.current === source)
        report(
          data.results
            .map((r: any) => (r.ok ? "✓ " : "✕ ") + r.name + " " + r.detail)
            .join("\n") +
            (data.report ? "\n\n" + data.model + "\n" + data.report : ""),
        );
    } catch (e) {
      report((e as Error).message);
    } finally {
      run(false);
    }
  }
  async function git(push: boolean) {
    if (
      push &&
      !(await modal({
        title: tr("Push to GitHub"),
        message:
          linked +
          " · forma/" +
          doc +
          " · " +
          tr("Includes saved version history"),
        action: tr("Push to GitHub"),
      }))
    )
      return;
    run(true);
    try {
      const res = await post("git", {
        doc,
        version,
        push,
        repo: linked,
        token: push && token ? token : undefined,
      });
      if (push) {
        setToken("");
        const { url } = await res.json();
        await modal({
          title: tr("Pushed to GitHub"),
          message: url,
          action: tr("Close"),
        });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = "forma.bundle";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      void showError(e);
    } finally {
      run(false);
    }
  }
  return (
    <div className="projectStudio">
      <div className="projectTabs siteModes">
        <div className="siteSegments">
          {(["preview", "code", "split"] as const).map((mode, i) => (
            <button
              key={mode}
              aria-label={[tr("Preview"), tr("Code"), tr("Split")][i]}
              aria-pressed={view.mode === mode}
              onClick={() => change({ ...view, mode })}
            >
              {[<Eye />, <CodeXml />, <Columns2 />][i]}
              <span>{[tr("Preview"), tr("Code"), tr("Split")][i]}</span>
            </button>
          ))}
        </div>
        {versionControl}
        <button
          aria-label={tr("Mobile preview")}
          aria-pressed={view.mobile}
          onClick={() => change({ ...view, mobile: !view.mobile })}
        >
          <Smartphone />
        </button>
        <button aria-label={tr("Refresh")} onClick={() => reload(revision + 1)}>
          <RefreshCw />
        </button>
        {canAsk && view.mode === "preview" && (
          <button
            aria-label={tr("Edit with AI")}
            aria-expanded={brief !== undefined}
            onClick={() => setBrief(brief === undefined ? "" : undefined)}
          >
            <Sparkles />
          </button>
        )}
      </div>
      {brief !== undefined && view.mode === "preview" && (
        <form
          className="siteBrief"
          onSubmit={(e) => {
            e.preventDefault();
            if (brief.trim()) {
              ask(brief);
              setBrief(undefined);
            }
          }}
        >
          <Sparkles />
          <input
            autoFocus
            placeholder={tr("Describe the change")}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
          />
          <button disabled={!brief.trim()} aria-label={tr("Apply")}>
            <ArrowUp />
          </button>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={() => setBrief(undefined)}
          >
            <X />
          </button>
        </form>
      )}
      {view.mode !== "preview" && (
        <div className="projectTabs projectFiles">
          <button
            aria-expanded={tree}
            aria-label={tr("Files")}
            title={tr("Files")}
            onClick={() => showTree(!tree)}
          >
            <FolderTree />
          </button>
          <code style={{ flex: 1 }}>{file}</code>
          <button aria-label={tr("New file")} onClick={() => edit("new")}>
            <Plus />
          </button>
          <button
            aria-label={tr("Rename")}
            disabled={file === "src/main.tsx"}
            onClick={() => edit("rename")}
          >
            <PenLine />
          </button>
          <button
            aria-label={tr("Delete file")}
            disabled={file === "src/main.tsx"}
            onClick={() => edit("delete")}
          >
            <Trash2 />
          </button>
        </div>
      )}
      <div className="webPanes" data-mode={view.mode}>
        {view.mode !== "preview" && (
          <div className="siteSource">
            {tree && (
              <SiteTree
                paths={Object.keys(files)}
                active={file}
                select={(path) => {
                  select(path);
                  if (innerWidth < 850) showTree(false);
                }}
              />
            )}
            <Editor
              assistance={{
                model,
                files,
                error,
                tests: (text) => setFiles({ ...files, "tests.json": text }),
              }}
              key={file}
              file={file}
              source={files[file]}
              update={(text) => setFiles({ ...files, [file]: text })}
            />
          </div>
        )}
        <div className="webPreview" data-mobile={view.mobile}>
          <iframe
            ref={iframe}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            key={revision}
            title={tr("React preview")}
            srcDoc={html}
            style={{ maxWidth: view.mobile ? 390 : "100%" }}
          />
        </div>
      </div>
      <div className="projectTabs projectDock">
        <span
          role="status"
          aria-label={
            error ? tr("Build failed") : building ? tr("Building") : tr("Ready")
          }
          data-error={!!error}
          data-busy={building}
        />
        <button
          aria-pressed={panel === "console"}
          onClick={() => open(panel === "console" ? "" : "console")}
        >
          <Terminal />
          {tr("Console")} {logs.length || ""}
        </button>
        <button
          aria-pressed={panel === "packages"}
          onClick={() => open(panel === "packages" ? "" : "packages")}
        >
          <PackagePlus />
          {tr("Packages")}
        </button>
        <button
          aria-pressed={panel === "tests"}
          onClick={() => open(panel === "tests" ? "" : "tests")}
        >
          <Play />
          {tr("Tests")}
        </button>
        <button
          aria-pressed={panel === "git"}
          onClick={() => open(panel === "git" ? "" : "git")}
        >
          <GitBranch />
          Git
        </button>
      </div>
      {panel && (
        <section className="projectPanel">
          {panel === "console" && (
            <>
              <button onClick={() => log([])}>{tr("Clear")}</button>
              {error && <pre role="alert">{error}</pre>}
              {!error && !logs.length && <p>{tr("No console messages")}</p>}
              {logs.map((v, i) => (
                <pre key={i} data-level={v.level}>
                  {v.level} · {v.text}
                </pre>
              ))}
            </>
          )}
          {panel === "packages" && (
            <>
              <p>React 19 · TypeScript · Tailwind CSS 4</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void install();
                }}
              >
                <input
                  aria-label={tr("Package name")}
                  placeholder="npm · lodash-es, zod@4.1.0, @scope/package"
                  value={spec}
                  onChange={(e) => setSpec(e.target.value)}
                />
                <button disabled={running || !spec.trim()}>
                  {running ? "…" : tr("Install")}
                </button>
              </form>
              {dependencies.map((d) => (
                <button
                  key={d}
                  onClick={() =>
                    update(
                      encodeProject({
                        ...project,
                        dependencies: dependencies.filter((v) => v !== d),
                      }),
                    )
                  }
                >
                  {d}
                  {packages[d] ? "@" + packages[d] : ""} <Trash2 />
                </button>
              ))}
            </>
          )}
          {panel === "tests" && (
            <>
              <button
                disabled={running || building || !!error}
                onClick={() => check(false)}
              >
                <Play />
                {tr("Run tests")}
              </button>
              <button
                disabled={running || building || !!error || !caps.vision}
                onClick={() => check(true)}
              >
                <ScanEye />
                {tr("Visual review")}
              </button>
              <button
                onClick={() => {
                  select("tests.json");
                  change({ ...view, mode: "code" });
                  if (!files["tests.json"])
                    setFiles({
                      ...files,
                      "tests.json":
                        '[{"name":"App","steps":[{"visible":"#root > *"}]}]',
                    });
                }}
              >
                tests.json
              </button>
              <p>
                {caps.vision
                  ? tr("Vision model") + " · " + (caps.visionModel || model)
                  : tr("Vision is disabled")}
              </p>
              <pre role="status">{running ? tr("Please wait…") : output}</pre>
            </>
          )}
          {panel === "git" && (
            <>
              <p>
                {doc
                  ? tr("Includes saved version history") + " · v" + version
                  : tr("Save a version first")}
              </p>
              <button disabled={!doc || running} onClick={() => git(false)}>
                {tr("Download Git bundle")}
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void connect();
                }}
              >
                <input
                  aria-label={tr("Repository")}
                  value={repo}
                  placeholder="owner/repository"
                  onChange={(e) => setRepo(e.target.value)}
                />
                <button disabled={!doc || repo === linked}>{tr("Save")}</button>
              </form>
              {window.isSecureContext ? (
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="GitHub token"
                  aria-label="GitHub token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              ) : (
                !caps.github && <p>{tr("Use HTTPS to connect GitHub.")}</p>
              )}
              <button
                disabled={
                  !doc ||
                  running ||
                  !linked ||
                  repo !== linked ||
                  (!caps.github && !token)
                }
                onClick={() => git(true)}
              >
                {tr("Push to GitHub")}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
