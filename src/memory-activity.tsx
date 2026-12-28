import { useEffect, useState } from "react";
import type { TraceCall } from "./answer-activity";
import { language, tr } from "./i18n";

type Memory = { id: string; kind: string; body: string; updated: number };
function category(kind: string) {
  switch (kind.split(":")[0]) {
    case "project":
      return tr("Project writing style");
    case "writing":
      return tr("Writing style");
    case "correction":
      return tr("Inferred preference");
    case "responses":
      return tr("Response preference");
    case "language":
      return tr("Language");
    case "name":
      return tr("Name");
    case "occupation":
      return tr("Occupation");
    case "manual":
      return tr("Added manually");
    default:
      return tr("Saved fact");
  }
}
export function MemoryActivity({ refs }: { refs: TraceCall["memories"] }) {
  const [data, set] = useState<{ enabled: boolean; items: Memory[] }>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const available = !!refs?.length;
  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    fail(false);
    fetch("/memory", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted) set(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [available, attempt]);
  if (!refs?.length)
    return (
      <small>
        {tr("This response was recorded without individual memory details.")}
      </small>
    );
  if (failed)
    return (
      <div role="alert">
        {tr("Could not load memories.")}{" "}
        <button className="pill" onClick={() => retry((n) => n + 1)}>
          {tr("Try again")}
        </button>
      </div>
    );
  if (!data) return <small role="status">{tr("Loading…")}</small>;
  if (!data.enabled) return <small>{tr("Memory is turned off.")}</small>;
  return (
    <div className="memoryTrace">
      <small>
        {tr("These memories were included in the context for this response.")}
      </small>
      {refs.map((ref) => {
        const item = data.items.find((i) => i.id === ref.id);
        const date = new Date(ref.updated);
        return (
          <div key={ref.id}>
            <strong>
              {item && item.updated === ref.updated
                ? category(item.kind)
                : tr("Memory")}
            </strong>
            <time dateTime={date.toISOString()}>
              {date.toLocaleDateString(language, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </time>
            <p>
              {!item
                ? tr("Memory no longer available")
                : item.updated !== ref.updated
                  ? tr("Edited since this response")
                  : item.body}
            </p>
          </div>
        );
      })}
    </div>
  );
}
