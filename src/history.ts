import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { replaces } from "./routes";
import { showError } from "./dialog";
const href = () => location.pathname + location.search;
type Entry = { position: number; previous?: string };
const entry = (): Entry => history.state?.forma ?? { position: 0 };
function record(path: string, replace: boolean) {
  const current = entry();
  const next = replace
    ? current
    : { position: current.position + 1, previous: href() };
  const state = { ...history.state, forma: next };
  if (replace) history.replaceState(state, "", path);
  else history.pushState(state, "", path);
}
export function useWorkspaceHistory(
  loaded: boolean,
  path: string,
  apply: (url: string, signal: AbortSignal) => Promise<boolean>,
) {
  const [pending, read] = useState<{ url: string } | null>(() => ({
    url: href(),
  }));
  const active = useRef<AbortController | null>(null);
  const committed = useRef(entry());
  const canonical = useRef(true);
  const restoring = useRef(false);
  useEffect(() => {
    function pop() {
      active.current?.abort();
      if (restoring.current) {
        restoring.current = false;
        read(null);
        return;
      }
      canonical.current = true;
      read({ url: href() });
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!loaded || pending === null) return;
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    const requested = pending.url;
    async function restore() {
      try {
        const ok = await apply(requested, signal);
        if (signal.aborted) return;
        const delta = committed.current.position - entry().position;
        if (!ok && delta) {
          restoring.current = true;
          history.go(delta);
          return;
        }
      } catch (e) {
        if (signal.aborted) return;
        void showError(e);
      }
      read(null);
    }
    void restore();
    return () => controller.abort();
  }, [pending, loaded]);
  useLayoutEffect(() => {
    if (!loaded || pending !== null) return;
    if (href() !== path || !history.state?.forma)
      record(path, canonical.current || replaces(href(), path));
    committed.current = entry();
    canonical.current = false;
  }, [loaded, pending, path]);
  return {
    backIf: (test: (previous: string) => boolean) => {
      const prev = entry().previous;
      if (!prev || !test(prev) || pending !== null) return false;
      history.back();
      return true;
    },
    replaceNext: () => {
      canonical.current = true;
    },
  };
}
