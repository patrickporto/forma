import { useLayoutEffect, useEffect, useRef, useState, useId } from "react";
import { Check, X, Sparkles, FunctionSquare, ArrowUp } from "lucide-react";
import { language, tr } from "./i18n";
import { columnLabel, type Rows } from "./sheet";
import { tokens, context, signature, preview } from "./formula";
const t = (en: string, pt: string) => (language === "pt-BR" ? pt : en);
function Highlight({ value }: { value: string }) {
  return (
    <>
      {tokens(value).map(({ text, index, kind }) => (
        <span key={index} className={"fx-" + kind}>
          {text}
        </span>
      ))}
    </>
  );
}
export function FormulaEditor({
  model,
  raw,
  rows,
  address,
  cell,
  revealCell,
  commit,
  readOnly,
}: {
  model?: string;
  raw: string;
  rows: Rows;
  address: string;
  cell: { row: number; col: number };
  revealCell: () => void;
  commit: (value: string) => void;
  readOnly: boolean;
}) {
  const [draft, set] = useState(raw),
    [pos, move] = useState(raw.length),
    [index, pick] = useState(0);
  const [mode, show] = useState<"edit" | "help" | "ai" | "closed">("closed");
  const [instruction, ask] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [proposal, offer] = useState<ReturnType<typeof preview>>();
  const input = useRef<HTMLTextAreaElement>(null),
    mirror = useRef<HTMLDivElement>(null),
    request = useRef<AbortController | null>(null),
    discard = useRef(false);
  const id = useId(),
    ctx = context(draft, pos),
    matches = mode === "edit" && !readOnly ? ctx.matches : [];
  const selected = matches[index] ?? matches[0],
    name = selected ?? ctx.active?.name ?? "SUM",
    info = signature(name, language === "pt-BR");
  const ai = !!model && !readOnly;
  useEffect(() => () => request.current?.abort(), []);
  function close() {
    request.current?.abort();
    wait(false);
    show("closed");
    offer(undefined);
    say("");
  }
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    input.current?.setSelectionRange(
      pendingCaret.current,
      pendingCaret.current,
    );
    pendingCaret.current = null;
  });
  function insert(fn: string) {
    const next = ctx.insert(fn);
    if (next.value.length > 8000) return;
    input.current?.focus();
    set(next.value);
    move(next.pos);
    pick(0);
    show("edit");
    pendingCaret.current = next.pos;
  }
  async function assist(task: "edit" | "fix" | "explain" | "value") {
    const c = new AbortController();
    request.current?.abort();
    request.current = c;
    wait(true);
    offer(undefined);
    say("");
    try {
      const headers = Object.fromEntries(
        (rows[0] ?? []).map((v, i) => [
          columnLabel(i),
          String(v ?? "").slice(0, 80),
        ]),
      );
      const res = await fetch("/sheet/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body: JSON.stringify({
          task,
          model,
          language,
          address,
          formula: draft,
          headers,
          rowCount: rows.length,
          instruction,
        }),
      });
      if (!res.ok) throw Error();
      const { text } = await res.json();
      if (c.signal.aborted) return;
      if (task === "explain") say(text);
      else if (task === "value")
        offer({ value: text, result: text, invalid: false });
      else offer(preview(rows, cell, text));
    } catch {
      if (!c.signal.aborted)
        say(
          t(
            "No suggestion. Try a more specific request.",
            "Sem sugestão. Tente um pedido mais específico.",
          ),
        );
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  const help = t("Formula help", "Ajuda de fórmulas"),
    label = t("Ask AI", "Pedir à IA");
  return (
    <div
      className="fxBar"
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        if (!discard.current && !readOnly && raw !== draft) commit(draft);
        discard.current = false;
        close();
      }}
      onKeyDownCapture={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (ai && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          show("ai");
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (mode === "ai" || mode === "help" || matches.length) {
            close();
            input.current?.focus();
            show("closed");
          } else {
            discard.current = true;
            set(raw);
            input.current?.blur();
          }
        }
      }}
    >
      <button
        aria-label={help}
        title={help}
        aria-expanded={mode === "help"}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          const open = mode !== "help";
          close();
          input.current?.focus();
          show(open ? "help" : "closed");
        }}
      >
        <FunctionSquare />
      </button>
      <div className="fxField">
        <div ref={mirror} aria-hidden="true">
          <Highlight value={draft} />
          {"\u200b"}
        </div>
        <textarea
          ref={input}
          rows={1}
          aria-label={tr("Value or formula")}
          aria-autocomplete="list"
          aria-controls={matches.length ? id : undefined}
          aria-activedescendant={selected ? id + index : undefined}
          value={draft}
          maxLength={8000}
          readOnly={readOnly}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder={tr("Value or formula")}
          onFocus={() => {
            close();
            show("edit");
            revealCell();
          }}
          onChange={(e) => {
            set(e.target.value);
            move(e.target.selectionStart);
            pick(0);
            show("edit");
          }}
          onSelect={(e) => {
            move(e.currentTarget.selectionStart);
            pick(0);
          }}
          onScroll={(e) => {
            if (mirror.current) {
              mirror.current.scrollTop = e.currentTarget.scrollTop;
              mirror.current.scrollLeft = e.currentTarget.scrollLeft;
            }
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (matches.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              const n =
                (index + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
                matches.length;
              pick(n);
              document
                .getElementById(id + n)
                ?.scrollIntoView({ block: "nearest" });
            } else if (
              selected &&
              (e.key === "Tab" || e.key === "Enter") &&
              !e.shiftKey
            ) {
              e.preventDefault();
              insert(selected);
            } else if (e.key === "Enter") {
              e.preventDefault();
              input.current?.blur();
            }
          }}
        />
      </div>
      {ai && (
        <button
          title={label + " (Ctrl/⌘ K)"}
          aria-label={label}
          aria-expanded={mode === "ai"}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => (mode === "ai" ? input.current?.focus() : show("ai"))}
        >
          <Sparkles />
        </button>
      )}
      {mode === "edit" && !readOnly && (
        <button
          aria-label={tr("Done")}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => input.current?.blur()}
        >
          <Check />
        </button>
      )}
      {mode === "ai" ? (
        <div
          className="fxPanel"
          onPointerDown={(e) => {
            if ((e.target as Element).closest("button")) e.preventDefault();
          }}
        >
          <div className="fxRow">
            <input
              autoFocus
              value={instruction}
              maxLength={2000}
              aria-label={label}
              placeholder={t(
                "Describe a formula or text edit…",
                "Descreva uma fórmula ou edição de texto…",
              )}
              onChange={(e) => ask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void assist("edit");
                }
              }}
            />
            <button
              disabled={busy}
              aria-label={label}
              onClick={() => assist("edit")}
            >
              <ArrowUp />
            </button>
            <button
              aria-label={tr("Close")}
              onClick={() => input.current?.focus()}
            >
              <X />
            </button>
          </div>
          <div className="fxRow">
            <small>{address}</small>
            <button
              disabled={busy || !instruction.trim()}
              onClick={() => assist("value")}
            >
              {t("Edit cell text", "Editar texto da célula")}
            </button>
            {draft.startsWith("=") && (
              <>
                <button disabled={busy} onClick={() => assist("fix")}>
                  {t("Fix", "Corrigir")}
                </button>
                <button disabled={busy} onClick={() => assist("explain")}>
                  {t("Explain", "Explicar")}
                </button>
              </>
            )}
          </div>
          <div role="status">
            {busy ? t("Thinking…", "Pensando…") : message}
          </div>
          {proposal && (
            <>
              <code>
                <Highlight value={proposal.value} />
              </code>
              <div className="fxRow">
                <strong>
                  {proposal.invalid
                    ? t("Formula error", "Erro na fórmula")
                    : t("Result", "Resultado")}{" "}
                  · {proposal.result || "∅"}
                </strong>
                <button onClick={() => offer(undefined)}>{tr("Cancel")}</button>
                <button
                  disabled={proposal.invalid}
                  onClick={() => {
                    close();
                    set(proposal.value);
                    commit(proposal.value);
                  }}
                >
                  {t("Apply", "Aplicar")}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        (mode === "help" || (mode === "edit" && (selected || ctx.active))) && (
          <div className="fxPanel" onPointerDown={(e) => e.preventDefault()}>
            <div className="fxSignature">
              <b>{name}</b>(
              {info.args.map((arg, i) => (
                <span key={i}>
                  {i ? ", " : ""}
                  <span
                    className={
                      !selected &&
                      i === Math.min(ctx.active?.arg ?? 0, info.args.length - 1)
                        ? "fxCurrent"
                        : ""
                    }
                  >
                    {arg}
                  </span>
                </span>
              ))}
              {info.repeat ? ", …" : ""})
            </div>
            {info.example && <code>={info.example}</code>}
            {mode === "help" && (
              <p>
                {t(
                  "Start with =. Use A1:A10 for a range and $A$1 to lock a reference. Tab inserts a suggestion. Enter saves.",
                  "Comece com =. Use A1:A10 para intervalos e $A$1 para fixar uma referência. Tab insere a sugestão. Enter salva.",
                )}
              </p>
            )}
            {matches.length > 0 && (
              <div role="listbox" id={id} aria-label={help}>
                {matches.map((n, i) => (
                  <button
                    role="option"
                    key={n}
                    id={id + i}
                    aria-selected={n === selected}
                    onClick={() => insert(n)}
                  >
                    {n}
                    <small>{signature(n).example}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
