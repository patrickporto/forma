import { useMemo, useState, useRef } from "react";
import { diffWordsWithSpace } from "diff";
import { Check, X, Undo2 } from "lucide-react";
import { tr } from "./i18n";

export function splitChanges(before: string, after: string) {
  const parts = diffWordsWithSpace(before, after, { maxEditLength: 800 });
  if (!parts) return [{ old: before, next: after }];
  const result: { old: string; next: string }[] = [];
  for (const part of parts) {
    const last = result.at(-1);
    if (!part.added && !part.removed)
      result.push({ old: part.value, next: part.value });
    else {
      const entry =
        last && last.old !== last.next ? last : { old: "", next: "" };
      if (entry !== last) result.push(entry);
      if (part.added) entry.next += part.value;
      else entry.old += part.value;
    }
  }
  for (let i = result.length - 2; i > 0; i--) {
    const mid = result[i],
      left = result[i - 1],
      right = result[i + 1];
    if (
      mid.old === mid.next &&
      !mid.old.trim() &&
      left.old !== left.next &&
      right.old !== right.next
    ) {
      left.old += mid.old + right.old;
      left.next += mid.next + right.next;
      result.splice(i, 2);
    }
  }
  return result;
}
export function InlineDiff({
  before,
  after,
  apply,
}: {
  before: string;
  after: string;
  apply: (value: string) => void;
}) {
  const parts = useMemo(() => splitChanges(before, after), [before, after]);
  const edits = parts
    .map((part, i) => (part.old !== part.next ? i : -1))
    .filter((i) => i >= 0);
  const [history, set] = useState<{ id: number; accept: boolean }[]>([]);
  const [selected, select] = useState(edits[0]);
  const root = useRef<HTMLDivElement>(null);
  const pending = edits.filter((id) => !history.some((h) => h.id === id));
  const active = pending.includes(selected) ? selected : pending[0];
  function finish(all: boolean) {
    apply(
      parts
        .map((p, id) =>
          (history.find((h) => h.id === id)?.accept ?? all) ? p.next : p.old,
        )
        .join(""),
    );
  }
  function decide(accept: boolean) {
    if (active === undefined) return;
    if (edits.length === 1) return apply(accept ? after : before);
    set([...history, { id: active, accept }]);
    select(pending.find((id) => id !== active) ?? -1);
    root.current?.focus({ preventScroll: true });
  }
  function undo() {
    const last = history.at(-1);
    if (last) {
      select(last.id);
      set(history.slice(0, -1));
    }
  }
  return (
    <div
      className="inlineReview"
      ref={root}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing)
          return;
        const k = e.key.toLowerCase();
        if (!["y", "n", "u"].includes(k)) return;
        e.preventDefault();
        e.stopPropagation();
        if (k === "u") undo();
        else decide(k === "y");
      }}
    >
      <div className="diffText">
        {parts.map((p, i) => {
          if (p.old === p.next) return p.old;
          const decision = history.find((h) => h.id === i);
          if (decision) return decision.accept ? p.next : p.old;
          return (
            <button
              key={i}
              aria-pressed={active === i}
              onClick={() => select(i)}
              onFocus={() => select(i)}
            >
              {p.old && <del>{p.old}</del>}
              {p.next && <ins>{p.next}</ins>}
            </button>
          );
        })}
      </div>
      <div className="diffActions">
        {pending.length > 0 ? (
          <>
            <button title="Y" onClick={() => decide(true)}>
              <Check />
              {tr("Accept")}
            </button>
            <button title="N" onClick={() => decide(false)}>
              <X />
              {tr("Reject")}
            </button>
          </>
        ) : (
          <button className="dark" onClick={() => finish(true)}>
            {tr("Apply changes")}
          </button>
        )}
        {history.length > 0 && (
          <button
            aria-label={tr("Undo")}
            title={tr("Undo") + " (U)"}
            onClick={undo}
          >
            <Undo2 />
          </button>
        )}
        {edits.length > 1 && (
          <small aria-live="polite">
            {history.length} / {edits.length}
          </small>
        )}
      </div>
      {pending.length > 1 && (
        <div className="diffActions">
          <button onClick={() => finish(true)}>{tr("Accept remaining")}</button>
          <button onClick={() => finish(false)}>
            {tr("Reject remaining")}
          </button>
        </div>
      )}
    </div>
  );
}
