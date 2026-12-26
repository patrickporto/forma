import { useState, useEffect, useRef } from "react";
import { v7 } from "uuid";
import { BookOpen, Plus, X, Trash2, ArrowLeft, Sparkles } from "lucide-react";
import { tr } from "./i18n";
import type { Knowledge, KnowledgeEntry } from "./knowledge";
import "./knowledge.css";
const statuses = {
  confirmed: "Confirmed",
  proposed: "Proposed",
  inferred: "Inferred",
  disputed: "Disputed",
  deprecated: "Deprecated",
} as const;
const blank = (): KnowledgeEntry => ({
  id: v7(),
  name: "",
  fields: [],
  text: "",
  kind: "",
  source: "",
  links: [],
  status: "confirmed",
});
type Version = Knowledge & {
  version: number;
  history: { version: number; created: number }[];
};
export function KnowledgeEditor({
  id,
  version,
  parent,
  model,
  groups,
  close,
  saved,
}: {
  id: string;
  version?: number;
  parent: string | null;
  model: string;
  groups: { title: string; items: { id: string; name: string }[] }[];
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [doc, set] = useState<Knowledge>({
    name: "",
    entries: [],
    targets: [],
    base: 0,
    parent,
  });
  const [history, versions] = useState<Version["history"]>([]);
  const [view, show] = useState("list"),
    [query, search] = useState(""),
    [text, write] = useState(""),
    [error, report] = useState(""),
    [busy, wait] = useState(!!id),
    [dirty, mark] = useState(false),
    [discard, ask] = useState(false);
  const entry = doc.entries.find((e) => e.id === view);
  const targets = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
  function update(p: Partial<Knowledge>) {
    set({ ...doc, ...p });
    mark(true);
    report("");
  }
  function patch(p: Partial<KnowledgeEntry>) {
    update({
      entries: doc.entries.map((e) => (e === entry ? { ...e, ...p } : e)),
    });
  }
  async function request(path: string, body?: unknown) {
    const r = await fetch(
      path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    if (!r.ok) throw Error(await r.text());
    return r.json();
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    report("");
    try {
      await fn();
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function load(v: Version) {
    versions(v.history);
    set({
      id: v.id,
      parent,
      name: v.name,
      base: v.history[0].version,
      entries: v.entries,
      targets: v.targets.filter((t) => targets.has(t)),
    });
    mark(v.version !== v.history[0].version);
    show("list");
    search("");
  }
  useEffect(() => {
    dialog.current?.showModal();
    if (id)
      void run(async () =>
        load(
          await request(
            "/knowledge/" + id + (version ? "?version=" + version : ""),
          ),
        ),
      );
  }, []);
  function exit() {
    if (!busy) dirty ? ask(true) : close();
  }
  const valid =
    doc.name.trim() &&
    doc.entries.every(
      (e) =>
        e.name.trim() &&
        e.fields.every((f) => f.key.trim()) &&
        e.links.every((l) => l.label.trim()),
    );
  return (
    <dialog
      ref={dialog}
      className="knowledge"
      aria-label={tr("Knowledge")}
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
    >
      <header>
        <BookOpen />
        <strong>{tr("Knowledge")}</strong>
        {doc.base > 0 && <small>v{doc.base}</small>}
        <button aria-label={tr("Close")} onClick={exit}>
          <X />
        </button>
      </header>
      {discard ? (
        <div className="kActions">
          {tr("Discard changes?")}
          <button onClick={() => ask(false)}>{tr("Cancel")}</button>
          <button onClick={close}>{tr("Discard")}</button>
        </div>
      ) : (
        <>
          <fieldset disabled={busy}>
            <input
              className="kTitle"
              aria-label={tr("Name")}
              placeholder={tr("Name your knowledge base")}
              value={doc.name}
              maxLength={160}
              onChange={(e) => update({ name: e.target.value })}
            />
            {entry ? (
              <>
                <button onClick={() => show("list")}>
                  <ArrowLeft />
                  {tr("Entries")}
                </button>
                <label>
                  {tr("Name")}
                  <input
                    value={entry.name}
                    maxLength={160}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <label>
                  {tr("Type (optional)")}
                  <input
                    list="kTypes"
                    maxLength={100}
                    value={entry.kind}
                    onChange={(e) => patch({ kind: e.target.value })}
                  />
                </label>
                <datalist id="kTypes">
                  {[
                    ...new Set(doc.entries.map((e) => e.kind).filter(Boolean)),
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </datalist>
                {entry.fields.map((f, i) => (
                  <div className="kActions" key={i}>
                    <input
                      placeholder={tr("Field name")}
                      value={f.key}
                      maxLength={100}
                      onChange={(e) =>
                        patch({
                          fields: entry.fields.map((x) =>
                            x === f ? { ...x, key: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <input
                      placeholder={tr("Value")}
                      value={f.value}
                      maxLength={500}
                      onChange={(e) =>
                        patch({
                          fields: entry.fields.map((x) =>
                            x === f ? { ...x, value: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <button
                      aria-label={tr("Remove")}
                      onClick={() =>
                        patch({ fields: entry.fields.filter((x) => x !== f) })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                <button
                  disabled={entry.fields.length >= 50}
                  onClick={() =>
                    patch({ fields: [...entry.fields, { key: "", value: "" }] })
                  }
                >
                  <Plus />
                  {tr("Add field")}
                </button>
                <label>
                  {tr("Content")}
                  <textarea
                    rows={6}
                    maxLength={12000}
                    value={entry.text}
                    onChange={(e) => patch({ text: e.target.value })}
                  />
                </label>
                <label>
                  {tr("Source")}
                  <textarea
                    rows={2}
                    value={entry.source}
                    maxLength={1000}
                    onChange={(e) => patch({ source: e.target.value })}
                  />
                </label>
                <label>
                  {tr("Status")}
                  <select
                    value={entry.status}
                    onChange={(e) =>
                      patch({
                        status: e.target.value as KnowledgeEntry["status"],
                      })
                    }
                  >
                    {Object.entries(statuses).map(([value, k]) => (
                      <option key={value} value={value}>
                        {tr(k)}
                      </option>
                    ))}
                  </select>
                </label>
                {entry.links.map((l, i) => (
                  <div className="kActions" key={i}>
                    <input
                      maxLength={120}
                      placeholder={tr("Relationship")}
                      value={l.label}
                      onChange={(e) =>
                        patch({
                          links: entry.links.map((x) =>
                            x === l ? { ...x, label: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <button onClick={() => show(l.to)}>
                      {doc.entries.find((x) => x.id === l.to)?.name}
                    </button>
                    <button
                      aria-label={tr("Remove")}
                      onClick={() =>
                        patch({ links: entry.links.filter((x) => x !== l) })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                {doc.entries.length > 1 && (
                  <select
                    aria-label={tr("Link to entry")}
                    value=""
                    onChange={(e) =>
                      patch({
                        links: [
                          ...entry.links,
                          { label: "", to: e.target.value },
                        ],
                      })
                    }
                  >
                    <option value="" disabled>
                      {tr("Link to entry")}
                    </option>
                    {doc.entries
                      .filter((x) => x !== entry)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                )}
                <div className="kActions">
                  <button
                    onClick={() => {
                      update({
                        entries: doc.entries
                          .filter((e) => e !== entry)
                          .map((e) => ({
                            ...e,
                            links: e.links.filter((l) => l.to !== entry.id),
                          })),
                      });
                      show("list");
                    }}
                  >
                    <Trash2 />
                    {entry.status === "proposed" ? tr("Reject") : tr("Delete")}
                  </button>
                  <button
                    className="dark"
                    disabled={
                      !entry.name.trim() ||
                      entry.fields.some((f) => !f.key.trim()) ||
                      entry.links.some((l) => !l.label.trim())
                    }
                    onClick={() => {
                      if (entry.status === "proposed")
                        patch({ status: "confirmed" });
                      show("list");
                    }}
                  >
                    {entry.status === "proposed" ? tr("Accept") : tr("Done")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <nav>
                  {(["list", "extract", "links", "history"] as const).map(
                    (k, i) => (
                      <button
                        key={k}
                        aria-pressed={view === k}
                        onClick={() => show(k)}
                      >
                        {
                          [
                            tr("Entries"),
                            tr("Extract"),
                            tr("Connections"),
                            tr("History"),
                          ][i]
                        }
                      </button>
                    ),
                  )}
                </nav>
                {view === "list" && (
                  <>
                    <div className="kActions">
                      <input
                        type="search"
                        placeholder={tr("Search")}
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                      <button
                        onClick={() => {
                          const e = blank();
                          update({ entries: [e, ...doc.entries] });
                          search("");
                          show(e.id);
                        }}
                      >
                        <Plus />
                        {tr("New entry")}
                      </button>
                    </div>
                    {!doc.entries.length && (
                      <p>
                        {tr(
                          "Start with a blank entry or extract suggestions from text.",
                        )}
                      </p>
                    )}
                    {doc.entries
                      .filter((e) =>
                        [
                          e.name,
                          e.kind,
                          e.source,
                          e.text,
                          ...e.fields.flatMap((f) => [f.key, f.value]),
                        ]
                          .join(" ")
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                      )
                      .map((e) => (
                        <button
                          key={e.id}
                          className="kRow"
                          onClick={() => show(e.id)}
                        >
                          <span>
                            {e.name || tr("Untitled")}
                            <small>{e.kind || e.text.slice(0, 90)}</small>
                          </span>
                          <small>{tr(statuses[e.status])}</small>
                        </button>
                      ))}
                  </>
                )}
                {view === "extract" && (
                  <>
                    <p>
                      {tr(
                        "Paste text to propose entries. Review each suggestion before confirming it.",
                      )}
                    </p>
                    <textarea
                      maxLength={16000}
                      rows={9}
                      value={text}
                      onChange={(e) => write(e.target.value)}
                    />
                    <button
                      disabled={!model || !text.trim()}
                      onClick={() =>
                        run(async () => {
                          const items = await request("/knowledge/suggest", {
                            model,
                            text,
                          });
                          if (!items.length)
                            throw Error(tr("No supported entries found."));
                          update({
                            entries: [
                              ...items.map((x: object) => ({
                                ...blank(),
                                ...x,
                                status: "proposed",
                              })),
                              ...doc.entries,
                            ],
                          });
                          show("list");
                          search("");
                          write("");
                        })
                      }
                    >
                      <Sparkles />
                      {tr("Extract")}
                    </button>
                  </>
                )}
                {view === "links" && (
                  <>
                    <p>
                      {tr(
                        "Only confirmed entries are used in linked conversations, projects and personas.",
                      )}
                    </p>
                    {groups.map((g) => (
                      <div key={g.title}>
                        <strong>{g.title}</strong>
                        {g.items.map((i) => (
                          <label className="kLink" key={i.id}>
                            <input
                              type="checkbox"
                              checked={doc.targets.includes(i.id)}
                              onChange={(e) =>
                                update({
                                  targets: e.target.checked
                                    ? [...doc.targets, i.id]
                                    : doc.targets.filter((t) => t !== i.id),
                                })
                              }
                            />
                            {i.name}
                          </label>
                        ))}
                      </div>
                    ))}
                  </>
                )}
                {view === "history" && (
                  <>
                    <p>
                      {tr(
                        "Restore a previous version as a draft. Connections stay unchanged.",
                      )}
                    </p>
                    {history.map((h) => (
                      <button
                        disabled={dirty || h.version === doc.base}
                        key={h.version}
                        onClick={() =>
                          run(async () =>
                            load(
                              await request(
                                "/knowledge/" +
                                  doc.id +
                                  "?version=" +
                                  h.version,
                              ),
                            ),
                          )
                        }
                      >
                        v{h.version} · {new Date(h.created).toLocaleString()}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <footer>
            <small>
              {busy
                ? tr("Working…")
                : !valid
                  ? tr("Check names and relationships.")
                  : dirty
                    ? tr("Unsaved changes")
                    : tr("Changes saved")}
            </small>
            <button
              className="dark"
              disabled={!valid || !dirty || busy}
              onClick={() =>
                run(async () => {
                  load(await request("/knowledge", doc));
                  saved();
                })
              }
            >
              {tr("Save version")}
            </button>
          </footer>
        </>
      )}
    </dialog>
  );
}
