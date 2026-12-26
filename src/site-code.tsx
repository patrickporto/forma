import {
  autoUpdate,
  computePosition,
  flip,
  shift,
  offset,
} from "@floating-ui/dom";
import { createPortal } from "react-dom";
import { ArrowUp, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EditorView, WidgetType, Decoration, keymap } from "@codemirror/view";
import { StateEffect, StateField, Prec } from "@codemirror/state";
import { InlineDiff } from "./inline-diff";
import { Sparkles, X } from "lucide-react";
import { language, tr } from "./i18n";
import { completionText } from "./code-completion";
class Hint extends WidgetType {
  constructor(readonly value: string) {
    super();
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "siteHint";
    el.textContent = this.value;
    return el;
  }
}
const hint = StateEffect.define<string>();
const ghost = StateField.define({
  create: () => "",
  update(value, tr) {
    if (tr.docChanged || tr.selection) value = "";
    for (const effect of tr.effects) if (effect.is(hint)) value = effect.value;
    return value;
  },
});
const ghostView = EditorView.decorations.compute(
  [ghost, "selection"],
  (state) => {
    const value = state.field(ghost);
    return value
      ? Decoration.set([
          Decoration.widget({ widget: new Hint(value), side: 1 }).range(
            state.selection.main.head,
          ),
        ])
      : Decoration.none;
  },
);
type Task = "complete" | "edit" | "explain" | "fix" | "refactor" | "tests";
export type Assistance = {
  model: string;
  files?: Record<string, string>;
  error?: string;
  tests?: (text: string) => void;
};
export function useCodeAI(
  instance: React.RefObject<EditorView | null>,
  file: string,
  options: Assistance,
) {
  const [auto, toggle] = useState(
      () => sessionStorage.getItem("forma.code.auto") === "1",
    ),
    [opened, open] = useState(false),
    [prompt, set] = useState(""),
    [busy, wait] = useState(false),
    [message, report] = useState("");
  const [proposal, review] = useState<{
    from: number;
    to: number;
    before: string;
    after: string;
    tests: boolean;
  }>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  function cancel() {
    clearTimeout(timer.current);
    request.current?.abort();
    wait(false);
    review(undefined);
    report("");
  }
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );
  const floating = useRef<HTMLDivElement>(null);
  const [selected, mark] = useState(false);
  const [anchor, move] = useState(0);
  function dismiss() {
    cancel();
    set("");
    open(false);
    instance.current?.focus();
  }
  function start() {
    cancel();
    const v = instance.current;
    if (!v) return;
    v.dispatch({ effects: hint.of("") });
    mark(!v.state.selection.main.empty);
    open(true);
  }
  useEffect(() => {
    const v = instance.current,
      box = floating.current;
    if (!v || !box || (!opened && !selected)) return;
    const position = v.state.selection.main.head;
    const reference = {
      contextElement: v.contentDOM,
      getBoundingClientRect() {
        const rect = v.coordsAtPos(Math.min(position, v.state.doc.length));
        if (!rect) return v.contentDOM.getBoundingClientRect();
        return new DOMRect(rect.left, rect.top, 2, rect.bottom - rect.top);
      },
    };
    const stop = autoUpdate(reference, box, () => {
      void computePosition(reference, box, {
        strategy: "fixed",
        placement: opened ? "bottom-start" : "top",
        middleware: [offset(8), flip({ padding: 10 }), shift({ padding: 10 })],
      }).then(({ x, y }) =>
        Object.assign(box.style, { left: x + "px", top: y + "px" }),
      );
    });
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.isComposing) {
        e.stopImmediatePropagation();
        if (opened) dismiss();
        else mark(false);
      }
    }
    function outside(event: PointerEvent) {
      if (box?.contains(event.target as Node)) return;
      cancel();
      open(false);
      mark(false);
    }
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      stop();
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [opened, selected, anchor]);

  async function ask(task: Task, quiet = false) {
    const v = instance.current;
    if (!v) return;
    cancel();
    const { doc, selection } = v.state;
    const range = selection.main;
    const full = range.empty && task !== "complete" && task !== "edit";
    const from = full ? 0 : range.from,
      to = full ? doc.length : range.to;
    const before = doc.sliceString(from, to);
    if (task === "complete" && !range.empty) return;
    if (before.length > 50000) {
      report(tr("Select a smaller section"));
      return;
    }
    const c = (request.current = new AbortController());
    wait(true);
    const prefix = doc.sliceString(Math.max(0, from - 5000), from),
      suffix = doc.sliceString(to, to + 3000);
    const context = [
      options.error?.slice(0, 1500),
      ...Object.entries(options.files ?? {})
        .filter(([k]) => k !== file)
        .map(([k, s]) => k + "\n" + s.slice(0, 1200)),
    ]
      .join("\n")
      .slice(0, 12000);
    try {
      const res = await fetch("/web/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body: JSON.stringify({
          model: options.model,
          task,
          file,
          prefix,
          suffix,
          selection: before,
          instruction: task === "edit" ? prompt : "",
          context,
          language,
        }),
      });
      if (!res.ok) throw Error(await res.text());
      const { text } = await res.json();
      if (c.signal.aborted || v.state.doc !== doc) return;
      if (task === "complete") {
        const value = completionText(prefix, suffix, text);
        if (value) {
          open(false);
          v.focus();
          v.dispatch({ effects: hint.of(value) });
        } else if (!quiet) report(tr("No differences"));
      } else if (task === "explain") report(text);
      else {
        if (task === "tests" && !Array.isArray(JSON.parse(text)))
          throw Error("Invalid tests.json");
        review({
          before:
            task === "tests" ? (options.files?.["tests.json"] ?? "") : before,
          after: text,
          from,
          to,
          tests: task === "tests",
        });
      }
    } catch (e) {
      if (!c.signal.aborted && !quiet) report((e as Error).message);
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  const current = useRef({ auto, opened, ask, cancel, dismiss });
  current.current = { auto, opened, ask, cancel, dismiss };
  const extensions = [
    ghost,
    ghostView,
    Prec.highest(
      keymap.of([
        {
          key: "Mod-k",
          run: () => {
            start();
            return true;
          },
        },
        {
          key: "Alt-\\",
          run: () => {
            void current.current.ask("complete");
            return true;
          },
        },
        {
          key: "Tab",
          run: (v) => {
            const value = v.state.field(ghost);
            if (!value) return false;
            v.dispatch(v.state.replaceSelection(value));
            return true;
          },
        },
        {
          key: "Escape",
          run: (v) => {
            if (current.current.opened) {
              current.current.dismiss();
              return true;
            }
            if (!v.state.field(ghost)) return false;
            v.dispatch({ effects: hint.of("") });
            return true;
          },
        },
      ]),
    ),
    EditorView.updateListener.of((u) => {
      if (!u.docChanged && !u.selectionSet) return;
      current.current.cancel();
      mark(!u.state.selection.main.empty);
      move(u.state.selection.main.head);
      open(false);
      if (
        u.docChanged &&
        current.current.auto &&
        !current.current.opened &&
        u.state.selection.main.empty
      )
        timer.current = setTimeout(() => {
          if (u.view.hasFocus && !u.view.composing)
            void current.current.ask("complete", true);
        }, 850);
    }),
  ];
  const trigger = (
    <button
      className="codeSpark"
      type="button"
      title={tr("Edit with AI") + " · ⌘ / Ctrl K"}
      aria-label={tr("Edit with AI")}
      onMouseDown={(e) => e.preventDefault()}
      onClick={start}
    >
      <Sparkles size={16} />
    </button>
  );
  const ui =
    !opened && !selected
      ? trigger
      : createPortal(
          <div
            ref={floating}
            className="codeAI"
            role="group"
            aria-label={tr("Edit with AI")}
          >
            {!opened ? (
              trigger
            ) : (
              <section>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy && prompt.trim()) void ask("edit");
                  }}
                >
                  <Sparkles size={16} />
                  <input
                    autoFocus
                    maxLength={2000}
                    value={prompt}
                    placeholder={
                      selected
                        ? tr("Describe the change")
                        : tr("Insert code at cursor")
                    }
                    onChange={(e) => set(e.target.value)}
                  />
                  <button
                    className="sendEdit"
                    disabled={busy || !prompt.trim()}
                    aria-label={tr("Generate")}
                  >
                    {busy ? <LoaderCircle size={16} /> : <ArrowUp size={16} />}
                  </button>
                  <button
                    type="button"
                    aria-label={tr("Close")}
                    onClick={dismiss}
                  >
                    <X size={16} />
                  </button>
                </form>
                <div className="codeAIRow">
                  {(["explain", "fix", "refactor", "tests"] as const).map(
                    (task, i) =>
                      task === "tests" && !options.tests ? null : (
                        <button
                          key={task}
                          disabled={busy}
                          onClick={() => ask(task)}
                        >
                          {
                            [
                              tr("Explain"),
                              tr("Fix"),
                              tr("Refactor"),
                              tr("Generate tests"),
                            ][i]
                          }
                        </button>
                      ),
                  )}
                </div>
                {!selected && (
                  <div className="codeAIRow">
                    <button disabled={busy} onClick={() => ask("complete")}>
                      {tr("Complete")} ⇥
                    </button>
                    <button
                      role="switch"
                      aria-checked={auto}
                      onClick={() => {
                        sessionStorage.setItem(
                          "forma.code.auto",
                          auto ? "0" : "1",
                        );
                        toggle(!auto);
                      }}
                    >
                      {tr("Auto completion")}
                      <i />
                    </button>
                  </div>
                )}
                {proposal && (
                  <>
                    <small>{proposal.tests ? "tests.json" : file}</small>
                    <InlineDiff
                      key={proposal.after}
                      before={proposal.before}
                      after={proposal.after}
                      apply={(value) => {
                        if (value !== proposal.before) {
                          if (proposal.tests) {
                            try {
                              if (!Array.isArray(JSON.parse(value)))
                                throw Error();
                            } catch {
                              return report("Invalid tests.json");
                            }
                            options.tests?.(value);
                          } else
                            instance.current?.dispatch({
                              changes: {
                                from: proposal.from,
                                to: proposal.to,
                                insert: value,
                              },
                            });
                        }
                        dismiss();
                      }}
                    />
                  </>
                )}
              </section>
            )}
            {message && <pre role="status">{message}</pre>}
          </div>,
          document.body,
        );
  return { extensions, ui };
}
