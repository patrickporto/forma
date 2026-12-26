import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  X,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { tr } from "./i18n";
import { FileAnchor } from "./pdf-link";
import { dismissDialog, cancelDialog } from "./dialog-motion";
import "./citations.css";

type Source = {
  kind: "web" | "local";
  title?: string;
  snippet?: string;
  url?: string;
};
type Detail = {
  body: string;
  file?: string;
  title?: string;
  page?: number;
  doc?: string;
  version?: number;
  chat?: string;
  event?: string;
  role?: string;
};
export const CitationContext = createContext<{
  count: number;
  open: (n: number) => void;
} | null>(null);
export function CitationLink({ n }: { n: number }) {
  const ctx = useContext(CitationContext);
  if (!ctx) return <>[{n}]</>;
  if (!n || n > ctx.count)
    return (
      <span className="missingCitation" title={tr("Unknown source")}>
        [{n}?]
      </span>
    );
  return (
    <button
      className="citationMark"
      aria-haspopup="dialog"
      aria-label={tr("Source ·") + " " + n}
      onClick={() => ctx.open(n)}
    >
      {n}
    </button>
  );
}
export function CitationScope({
  event,
  sources,
  cited,
  children,
}: {
  event: string;
  sources?: string;
  cited: number[];
  children: ReactNode;
}) {
  const [number, open] = useState(0);
  if (!sources || sources === "[]") return <>{children}</>;
  const list: Source[] = JSON.parse(sources);
  if (
    !list.length ||
    !list.every((s) => s.kind === "local" || s.kind === "web")
  )
    return <>{children}</>;
  const ids = cited
    .filter((n) => n > 0 && n <= list.length)
    .sort((a, b) => a - b);
  if (!ids.length) return <>{children}</>;
  return (
    <CitationContext.Provider value={{ count: list.length, open }}>
      {children}
      <button
        className="citationIndex"
        aria-haspopup="dialog"
        onClick={() => open(ids[0])}
      >
        <BookOpen size={15} />
        {tr("Retrieved sources")} · {ids.length}
      </button>
      {number > 0 &&
        createPortal(
          <EvidenceDialog
            ids={ids}
            event={event}
            list={list}
            n={number}
            open={open}
          />,
          document.body,
        )}
    </CitationContext.Provider>
  );
}
function EvidenceDialog({
  ids,
  event,
  list,
  n,
  open,
}: {
  event: string;
  ids: number[];
  list: Source[];
  n: number;
  open: (n: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => dismissDialog(dialog.current, () => open(0));
  return (
    <dialog
      className="formaDialog evidenceDialog"
      aria-label={tr("Retrieved sources")}
      ref={dialog}
      onClose={(e) => {
        if (e.target === e.currentTarget) open(0);
      }}
      onCancel={cancelDialog}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <section>
        <header>
          <h2>
            {tr("Source ·")} {n}
          </h2>
          <button aria-label={tr("Close")} onClick={close}>
            <X />
          </button>
        </header>
        {ids.length > 1 && (
          <nav>
            <button
              disabled={n === ids[0]}
              aria-label={tr("Previous source")}
              onClick={() => open(ids[ids.indexOf(n) - 1])}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label={tr("Retrieved sources")}
              value={n}
              onChange={(e) => open(+e.target.value)}
            >
              {list.map(
                (s, i) =>
                  ids.includes(i + 1) && (
                    <option key={i} value={i + 1}>
                      {i + 1} · {s.title || tr("Local excerpt")}
                    </option>
                  ),
              )}
            </select>
            <button
              disabled={n === ids.at(-1)}
              aria-label={tr("Next source")}
              onClick={() => open(ids[ids.indexOf(n) + 1])}
            >
              <ChevronRight />
            </button>
          </nav>
        )}
        <Evidence key={n} source={list[n - 1]} event={event} n={n} />
      </section>
    </dialog>
  );
}
function Evidence({
  source,
  event,
  n,
}: {
  source: Source;
  event: string;
  n: number;
}) {
  const [detail, set] = useState<Detail | null>();
  useEffect(() => {
    if (source.kind === "web") return;
    const ctrl = new AbortController();
    fetch("/citations/" + event + "/" + n, {
      signal: ctrl.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!ctrl.signal.aborted) set(null);
      });
    return () => ctrl.abort();
  }, [event, n, source.kind]);
  if (source.kind === "web" && source.url && /^https?:\/\//i.test(source.url))
    return (
      <>
        <strong>{source.title || new URL(source.url).hostname}</strong>
        <small>
          {tr("Search result excerpt")} · {new URL(source.url).hostname}
        </small>
        <blockquote>{source.snippet}</blockquote>
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {tr("Open original")} <ArrowUpRight />
        </a>
      </>
    );
  if (detail === undefined) return <progress />;
  if (!detail)
    return (
      <p role="alert">
        {tr(
          "This excerpt could not be verified. The source may have changed or been removed.",
        )}
      </p>
    );
  return (
    <>
      <strong>
        {detail.title ||
          (detail.role === "user"
            ? tr("User message")
            : tr("Assistant message"))}
        {detail.version ? " · v" + detail.version : ""}
        {detail.page ? " · " + tr("Page") + " " + detail.page : ""}
      </strong>
      <small>{tr("Excerpt matches the saved source")}</small>
      <blockquote>{detail.body}</blockquote>
      {detail.file ? (
        <FileAnchor
          href={"/files/" + detail.file}
          download={detail.title}
          initialPage={detail.page}
        >
          {tr("Open original")} <ArrowUpRight />
        </FileAnchor>
      ) : (
        <a
          href={
            detail.doc
              ? "/artifact/" + detail.doc + "?v=" + detail.version
              : "/chat/" + detail.chat + "#message-" + detail.event
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr("Open original")} <ArrowUpRight />
        </a>
      )}
    </>
  );
}
