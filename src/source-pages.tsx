import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  LoaderCircle,
} from "lucide-react";
import type { ChartData, Cell } from "./chart-data";
import { tr } from "./i18n";

type Page = { rows: Cell[][]; next?: string; marker?: string; total?: number };
type Batch = { pages: Page[]; index: number; filters?: Record<string, string> };
export function usePages(data: ChartData, event?: string) {
  const remote = event ? data.remote : undefined;
  const [batch, set] = useState<Batch>(() => ({
    pages: [
      {
        rows: data.rows,
        next: remote?.more ? "" : undefined,
        total: remote?.total,
      },
    ],
    index: 0,
  }));
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const { pages, index, filters } = batch;
  const count = pages.reduce((n, p) => n + p.rows.length, 0);
  const current = pages[index],
    last = pages.at(-1)!;
  async function request(
    signal: AbortSignal,
    token?: string,
    filters?: Record<string, string>,
  ) {
    const res = await fetch("/responses/" + event + "/page", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token || undefined, filters }),
      signal,
    });
    if (!res.ok) throw Error();
    return (await res.json()) as Page;
  }
  async function run<T>(action: (signal: AbortSignal) => Promise<T>) {
    if (active.current) return;
    const client = new AbortController();
    active.current = client;
    wait(true);
    fail("");
    try {
      return await action(client.signal);
    } catch {
      if (!client.signal.aborted)
        fail(
          tr(
            "Could not load the next results. Check the connection or retry with narrower filters.",
          ),
        );
    } finally {
      active.current = null;
      wait(false);
    }
  }
  async function load(all = false) {
    return run(async (signal) => {
      const cache = pages.slice();
      const markers = new Set(cache.map((p) => p.marker).filter(Boolean));
      let n = count;
      while (cache.at(-1)!.next !== undefined) {
        const page = await request(signal, cache.at(-1)!.next, filters);
        if (page.marker && markers.has(page.marker)) throw Error();
        if (page.marker) markers.add(page.marker);
        n += page.rows.length;
        if (cache.length >= 500 || n > 50000) {
          fail(
            tr(
              "Export limit reached. Narrow the source filters to 500 pages or 50,000 rows.",
            ),
          );
          return;
        }
        if (!page.rows.length && page.next === undefined) {
          cache[cache.length - 1] = { ...cache.at(-1)!, next: undefined };
          set({ pages: cache.slice(), index, filters });
          break;
        }
        cache.push(page);
        set({
          pages: cache.slice(),
          index: all ? index : cache.length - 1,
          filters,
        });
        if (!all) break;
      }
      return cache.flatMap((p) => p.rows);
    });
  }
  return remote
    ? {
        controls: remote.controls,
        current,
        pageToken: index ? pages[index - 1].next : undefined,
        count,
        total: pages.find((p) => p.total != null)?.total,
        index,
        busy,
        error,
        filters,
        hasNext: current.next !== undefined,
        multiple: pages.length > 1 || last.next !== undefined,
        cancel: () => active.current?.abort(),
        all: () => load(true),
        move: (i: number) => {
          fail("");
          if (pages[i]) set({ ...batch, index: i });
          else if (i === pages.length) void load();
        },
        apply: (values: Record<string, string>) =>
          run(async (signal) => {
            const page = await request(signal, undefined, values);
            set({ pages: [page], index: 0, filters: values });
            return true;
          }),
      }
    : undefined;
}
export type RemotePages = NonNullable<ReturnType<typeof usePages>>;
export function PageBar({ source: s }: { source: RemotePages }) {
  const [open, toggle] = useState(false),
    [form, change] = useState(s.filters ?? {});
  const active = Object.keys(s.filters ?? {}).length;
  return (
    <div className="sourcePages">
      <div>
        {Object.keys(s.controls).length > 0 && (
          <button
            title={tr("Source filters")}
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            <SlidersHorizontal />
            {active || null}
          </button>
        )}
        <span aria-live="polite">
          {s.count}
          {s.total != null ? " / " + s.total : ""} {tr("loaded")}
        </span>
        {s.busy ? (
          <button onClick={s.cancel}>
            <LoaderCircle />
            {tr("Cancel")}
          </button>
        ) : (
          s.multiple && (
            <>
              <button
                title={tr("Previous source page")}
                disabled={!s.index}
                onClick={() => s.move(s.index - 1)}
              >
                <ChevronLeft />
              </button>
              <strong>{s.index + 1}</strong>
              <button
                title={tr("Next source page")}
                disabled={!s.hasNext}
                onClick={() => s.move(s.index + 1)}
              >
                <ChevronRight />
              </button>
            </>
          )
        )}
      </div>
      {s.error && <p role="alert">{s.error}</p>}
      {open && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await s.apply(
                Object.fromEntries(
                  Object.entries(form).filter(([, v]) => v.trim()),
                ),
              )
            )
              toggle(false);
          }}
        >
          <strong>{tr("Source filters")}</strong>
          <small>
            {tr("Applied to every page. Blank fields use the original query.")}
          </small>
          {Object.entries(s.controls).map(([key, options]) => {
            const props = {
              value: form[key] ?? "",
              onChange: (e: { target: { value: string } }) =>
                change({ ...form, [key]: e.target.value }),
            };
            return (
              <label key={key}>
                {key.replaceAll("_", " ").replace(/([A-Z])/g, " $1")}
                {options.length ? (
                  <select {...props}>
                    <option value="">{tr("All values")}</option>
                    {options.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : (
                  <input {...props} maxLength={500} />
                )}
              </label>
            );
          })}
          <div>
            <button type="button" onClick={() => change({})}>
              {tr("Reset")}
            </button>
            <button disabled={s.busy}>{tr("Apply")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
