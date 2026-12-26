import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Workflow, X, Trash2 } from "lucide-react";
import { tr } from "./i18n";
import { Markdown } from "./response-ui";
import { CitationScope } from "./citations";
import { modal } from "./dialog";
import "./agent.css";

const labels = {
  queued: "Queued",
  planning: "Planning",
  searching: "Searching",
  writing: "Writing",
  reviewing: "Reviewing",
  revising: "Revising",
  done: "Completed",
  cancelled: "Cancelled",
  failed: "Failed",
} as const;
type Run = {
  id: string;
  task: string;
  model: string;
  stage: keyof typeof labels;
  research: number;
  error?: string;
  plan?: string;
  critique?: string;
  report?: string;
  sources?: { url: string; title: string; snippet: string }[];
};
const working = (r: Run) => !["done", "failed", "cancelled"].includes(r.stage);
export function Agents({ model, web }: { model: string; web: boolean }) {
  const [open, toggle] = useState(false),
    [runs, set] = useState<Run[]>([]),
    [task, write] = useState(""),
    [research, select] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [rev, reload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const res = await fetch("/agents", { signal: abort.signal });
        if (!res.ok) throw Error();
        const list: Run[] = await res.json();
        if (abort.signal.aborted) return;
        set(list);
        if (list.some(working)) timer = setTimeout(load, 3000);
      } catch {
        if (!abort.signal.aborted) fail(tr("Could not load tasks"));
      }
    }
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [open, rev]);
  async function post(path = "", body?: object) {
    lock(true);
    fail("");
    try {
      const r = await fetch("/agents" + path, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error(tr("Could not update tasks"));
      if (!path) write("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      reload((v) => v + 1);
      lock(false);
    }
  }
  return (
    <>
      <button
        className="settingsOpen"
        title={tr("Background agents")}
        aria-label={tr("Background agents")}
        onClick={() => toggle(true)}
      >
        <Workflow />
      </button>
      {open &&
        createPortal(
          <dialog
            className="agentPanel"
            ref={dialog}
            onClose={() => toggle(false)}
          >
            <header>
              <strong>{tr("Background agents")}</strong>
              <button
                aria-label={tr("Close")}
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy) void post("", { task, model, research });
              }}
            >
              <nav>
                <button
                  type="button"
                  aria-pressed={!research}
                  onClick={() => select(false)}
                >
                  {tr("Text task")}
                </button>
                <button
                  type="button"
                  aria-pressed={research}
                  onClick={() => select(true)}
                >
                  {tr("Deep research")}
                </button>
              </nav>
              <textarea
                value={task}
                onChange={(e) => write(e.target.value)}
                maxLength={6000}
                required
                placeholder={tr("Describe the result you need")}
                aria-label={tr("Task")}
              />
              <small>
                {research
                  ? web
                    ? tr(
                        "Compares web search excerpts with numbered citations.",
                      )
                    : tr("Enable web search in instance settings.")
                  : tr("Uses only this brief. You can close this tab.")}
              </small>
              <footer>
                <small>{model}</small>
                <button
                  disabled={
                    busy || !model || !task.trim() || (research && !web)
                  }
                >
                  {tr("Start task")}
                </button>
              </footer>
            </form>
            {error && <p role="alert">{error}</p>}
            {runs.map((r) => (
              <article key={r.id}>
                <small role="status">
                  {tr(r.research ? "Deep research" : "Text task")} ·{" "}
                  {tr(labels[r.stage])}
                </small>
                <h3>{r.task}</h3>
                {r.plan && (
                  <details>
                    <summary>{tr("Plan")}</summary>
                    {r.plan}
                  </details>
                )}
                {r.report && (
                  <CitationScope
                    event={r.id}
                    sources={JSON.stringify(
                      r.sources?.map((s) => ({ ...s, kind: "web" })),
                    )}
                    cited={[
                      ...new Set(
                        Array.from(
                          r.report.matchAll(/\[(\d+)\]/g),
                          (m) => +m[1],
                        ),
                      ),
                    ]}
                  >
                    <Markdown text={r.report} />
                  </CitationScope>
                )}
                {r.critique && (
                  <details>
                    <summary>{tr("Review")}</summary>
                    {r.critique}
                  </details>
                )}
                {r.error && <p role="alert">{r.error}</p>}
                <footer>
                  {working(r) ? (
                    <button
                      disabled={busy}
                      onClick={() => post("/" + r.id + "/cancel")}
                    >
                      {tr("Cancel")}
                    </button>
                  ) : (
                    <>
                      {r.stage !== "done" && (
                        <button
                          disabled={busy}
                          onClick={() => post("/" + r.id + "/retry")}
                        >
                          {tr("Retry")}
                        </button>
                      )}
                      <button
                        disabled={busy}
                        aria-label={tr("Delete")}
                        onClick={async () => {
                          if (
                            await modal({
                              title: tr("Delete task?"),
                              danger: true,
                              action: tr("Delete"),
                            })
                          )
                            await post("/" + r.id + "/delete");
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </footer>
              </article>
            ))}
          </dialog>,
          document.body,
        )}
    </>
  );
}
