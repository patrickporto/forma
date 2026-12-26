import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, FoldVertical, LoaderCircle } from "lucide-react";
import { language, tr } from "./i18n";
import { dismissDialog, cancelDialog } from "./dialog-motion";
import {
  estimateHistory,
  messageLimit,
  bytesPerToken,
  type ContextRow,
} from "./context-usage";
import "./context-meter.css";

const number = new Intl.NumberFormat(language);
type Details = {
  digest: string;
  files: { name: string; bytes: number }[];
  history: {
    created: number;
    beforeTokens: number;
    afterTokens: number;
    count: number;
    manual: number;
    throughId: string;
  }[];
};
const names = {
  user: tr("You"),
  assistant: tr("Assistant"),
  tool: tr("Tool results"),
  summary: tr("Summary"),
};
export function ContextMeter({
  chat,
  model,
  refresh,
  rows,
  limit,
  through,
  summaryBytes,
  draft,
}: {
  chat: string;
  model: string;
  refresh: () => Promise<unknown>;
  rows: ContextRow[];
  limit: number;
  through?: string | null;
  summaryBytes: number;
  draft: string;
}) {
  const [opened, show] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [details, setDetails] = useState<Details>();
  const [folding, fold] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [focus, setFocus] = useState("");
  async function load(manual = false) {
    fold(manual);
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        "/context/" + chat,
        manual
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ model }),
            }
          : {},
      );
      if (!r.ok) throw Error(await r.text());
      const result = await r.json();
      if (manual) {
        fold(true);
        const list = dialog.current?.querySelector(".contextRows");
        if (
          list &&
          dialog.current?.open &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          list.scrollTop = 0;
          const rows = Array.from(list.children).slice(0, -2);
          const animations = rows.slice(0, 10).map((element, i) =>
            element.animate(
              [
                { transform: "translateY(0)", opacity: 1 },
                {
                  transform:
                    "translateY(-" +
                    i * element.clientHeight +
                    "px) scale(.96)",
                  opacity: 0,
                },
              ],
              { duration: 300, easing: "ease-in", fill: "forwards" },
            ),
          );
          await Promise.allSettled(animations.map((a) => a.finished));
          animations.forEach((a) => a.cancel());
        }
        await refresh();
        setFocus("summary");
      }
      setDetails(result);
    } catch (e) {
      setError((e as Error).message.slice(0, 200));
    } finally {
      fold(false);
      setBusy(false);
    }
  }
  const { entries, used, count, pending, summary, lastInput } = useMemo(
    () => estimateHistory(rows, through, summaryBytes, limit),
    [rows, through, summaryBytes, limit],
  );
  const slices = summary
    ? [
        {
          id: "summary",
          kind: "summary" as const,
          label: tr("Included summary"),
          tokens: summary,
        },
        ...entries,
      ]
    : entries;
  const latest = details?.history[0];
  const draftTokens = Math.ceil(
    new TextEncoder().encode(draft).length / bytesPerToken,
  );
  const ratio = Math.min(1, used / limit);
  const percent = used && ratio < 0.01 ? "<1%" : Math.floor(ratio * 100) + "%";
  const hint =
    tr("Context usage") +
    " · " +
    percent +
    " · " +
    number.format(used) +
    " / " +
    number.format(limit) +
    " · " +
    tr("Recent messages") +
    " " +
    count +
    "/" +
    messageLimit +
    (pending
      ? " · " + tr("Older messages will be summarized on the next send.")
      : "");
  return (
    <>
      <button
        type="button"
        className="contextMeter"
        data-level={
          pending
            ? "full"
            : ratio >= 0.8 || count >= messageLimit - 2
              ? "near"
              : "normal"
        }
        aria-label={hint}
        title={hint}
        aria-haspopup="dialog"
        onClick={() => {
          show(true);
          dialog.current?.showModal();
          if (rows.length && !busy) void load();
        }}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <circle cx="12" cy="12" r="9" opacity=".2" />
          <circle
            cx="12"
            cy="12"
            r="9"
            pathLength="100"
            strokeLinecap="round"
            strokeDasharray="100"
            strokeDashoffset={100 - ratio * 100}
            transform="rotate(-90 12 12)"
          />
          {pending && (
            <circle cx="12" cy="12" r="3" stroke="none" fill="currentColor" />
          )}
        </svg>
        <span>{percent}</span>
      </button>
      {createPortal(
        <dialog
          onClose={() => {
            show(false);
            setFocus("");
          }}
          ref={dialog}
          className="formaDialog contextDialog"
          aria-label={tr("Context usage")}
          onCancel={cancelDialog}
          onClick={(e) => {
            if (e.target === dialog.current) dismissDialog(dialog.current);
          }}
        >
          {opened && (
            <section>
              <header>
                <h2>{tr("Context usage")}</h2>
                <button
                  aria-label={tr("Close")}
                  onClick={() => dismissDialog(dialog.current)}
                >
                  <X />
                </button>
              </header>
              <div className="contextStats">
                <strong>{percent}</strong>
                <span>
                  ≈ {number.format(used)} / {number.format(limit)}{" "}
                  <small>tokens</small>
                </span>
              </div>
              <small>
                {tr("Estimated history tokens")} ·{" "}
                {number.format(Math.max(0, limit - used))} {tr("remaining")}
              </small>
              <div className="tokenStrip" aria-label={tr("History budget")}>
                {slices.map((s) => (
                  <button
                    key={s.id}
                    data-kind={s.kind}
                    aria-label={s.label + " · " + s.tokens}
                    title={s.label + " · " + s.tokens}
                    style={{ flexGrow: s.tokens }}
                    onClick={() => {
                      setFocus(s.id);
                      document
                        .getElementById("slice-" + s.id)
                        ?.scrollIntoView({ block: "nearest" });
                    }}
                  />
                ))}
                <span style={{ flexGrow: Math.max(0, limit - used) }} />
              </div>
              <div className="contextLegend">
                {Object.entries(names).map(([kind, name]) => {
                  const cost = slices
                    .filter((s) => s.kind === kind)
                    .reduce((n, s) => n + s.tokens, 0);
                  return cost ? (
                    <span key={kind} data-kind={kind}>
                      {name} · {number.format(cost)}
                    </span>
                  ) : null;
                })}
              </div>
              <div className="contextRows" key={through}>
                {slices.map((s) => (
                  <button
                    key={s.id}
                    id={"slice-" + s.id}
                    data-kind={s.kind}
                    aria-expanded={focus === s.id}
                    onClick={() => setFocus(focus === s.id ? "" : s.id)}
                  >
                    <span>
                      {s.kind === "summary" && focus === "summary"
                        ? details?.digest || s.label
                        : focus === s.id && s.kind !== "summary"
                          ? "content" in s
                            ? s.content
                            : s.label
                          : s.label}
                    </span>
                    <small>{number.format(s.tokens)}</small>
                  </button>
                ))}
              </div>
              <div className="contextAction">
                <small>
                  {pending
                    ? tr("Older messages will be summarized on the next send.")
                    : tr("Auto above") +
                      " " +
                      number.format(limit) +
                      " tokens " +
                      tr("or") +
                      " " +
                      messageLimit +
                      " " +
                      tr("messages")}
                </small>
                <button
                  className="dark"
                  disabled={busy || count <= 2 || !model}
                  onClick={() => void load(true)}
                >
                  {busy ? <LoaderCircle /> : <FoldVertical />}
                  {folding ? tr("Compacting conversation") : tr("Compact now")}
                </button>
              </div>
              <small>
                {tr(
                  "Keeps the last two messages and preserves the original chat.",
                )}
              </small>
              {error && <p role="alert">{error}</p>}
              {latest && (
                <details className="contextHistory">
                  <summary>
                    {tr("Compactions")} · {details?.history.length}{" "}
                    <span>
                      {latest.beforeTokens > latest.afterTokens
                        ? number.format(
                            latest.beforeTokens - latest.afterTokens,
                          ) +
                          " " +
                          tr("tokens saved last time")
                        : ""}
                    </span>
                  </summary>
                  {details?.history.map((h) => (
                    <div key={h.created}>
                      <span>
                        {new Date(h.created).toLocaleString(language)} ·{" "}
                        {h.manual ? tr("Manual") : tr("Auto")} · {h.count}{" "}
                        {tr("messages")}
                      </span>
                      <strong>
                        {number.format(h.beforeTokens)} →{" "}
                        {number.format(h.afterTokens)}
                      </strong>
                    </div>
                  ))}
                </details>
              )}
              {!!details?.files.length && (
                <details className="contextHistory">
                  <summary>
                    {tr("Files")} · {details.files.length}
                  </summary>
                  <small>
                    {tr(
                      "Extracted text, retrieved on demand. Excluded from the history budget.",
                    )}
                  </small>
                  {details.files.map((f, i) => (
                    <div key={i}>
                      {f.name}
                      <small>
                        ≈ {number.format(Math.ceil(f.bytes / bytesPerToken))}
                      </small>
                    </div>
                  ))}
                </details>
              )}
              <dl>
                <div>
                  <dt>{tr("Recent messages")}</dt>
                  <dd>
                    {count} / {messageLimit}
                  </dd>
                </div>
                {summary > 0 && (
                  <div>
                    <dt>{tr("Summary")}</dt>
                    <dd>≈ {number.format(summary)}</dd>
                  </div>
                )}
                {draftTokens > 0 && (
                  <div>
                    <dt>{tr("Draft tokens")}</dt>
                    <dd>≈ {number.format(draftTokens)}</dd>
                  </div>
                )}
                {lastInput !== undefined && (
                  <div>
                    <dt>{tr("Last reported input tokens")}</dt>
                    <dd>{number.format(lastInput)}</dd>
                  </div>
                )}
              </dl>
              <small>
                {tr(
                  "This estimate covers saved history only. The model also receives your request, instructions and any attached context.",
                )}
              </small>
            </section>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
