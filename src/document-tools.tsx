import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";
import { createPortal } from "react-dom";
import { openActions } from "./action-menu";
import { InlineDiff } from "./inline-diff";
import { useImperativeHandle, useEffect, useRef, useState } from "react";
import type { Block, BlockNoteEditor } from "@blocknote/core";
import {
  ArrowUp,
  MessagesSquare,
  Ellipsis,
  X,
  Check,
  Trash2,
} from "lucide-react";
import { tr } from "./i18n";
import { showError, Picker } from "./dialog";
import type { Revision } from "./document";
import {
  paragraph,
  excerpt,
  compareBlocks,
  type Change,
} from "./document-review";
import "./document-tools.css";

type Note = {
  id: string;
  version: number;
  anchor: string;
  quote: string;
  kind: "comment" | "note";
  content: string;
  resolved: number;
};
async function request(path: string, body?: object, signal?: AbortSignal) {
  const r = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        }
      : { signal },
  );
  if (!r.ok) throw Error((await r.text()).slice(0, 250));
  return r;
}
function Highlight({ value, other }: { value: string; other?: string }) {
  if (!other || other === value) return <>{value}</>;
  const words = value.split(/(\s+)/),
    reference = other.split(/(\s+)/);
  let left = 0,
    right = 0;
  while (left < words.length && words[left] === reference[left]) left++;
  while (
    right < Math.min(words.length, reference.length) - left &&
    words.at(-1 - right) === reference.at(-1 - right)
  )
    right++;
  return (
    <>
      {words.slice(0, left).join("")}
      <strong>{words.slice(left, words.length - right).join("")}</strong>
      {words.slice(words.length - right).join("")}
    </>
  );
}
export function DocumentTools({
  ref,
  actions,
  modified,
  editor,
  entry,
  versions,
  model,
  title,
}: {
  actions: HTMLDivElement | null;
  modified: boolean;
  ref: React.Ref<(panel: "rewrite" | "notes" | "compare") => void>;
  editor: BlockNoteEditor;
  entry: Revision;
  versions: Revision[];
  model: string;
  title: string;
}) {
  const [panel, open] = useState<"rewrite" | "compare" | "notes" | "">("");
  const [selection, select] = useState<Block[]>([]);
  const [changes, review] = useState<Change[]>([]);
  const [instruction, instruct] = useState("");
  const [comment, write] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [pending, setPending] = useState(false);
  const [comparison, setComparison] = useState("");
  const [progress, setProgress] = useState("");
  const controller = useRef<AbortController | null>(null);
  const path = "/docs/" + entry.doc + "/notes";
  const anchor = selection[0];
  useEffect(() => {
    if (!entry.doc) return;
    const c = new AbortController();
    request(path, undefined, c.signal)
      .then((r) => r.json())
      .then(setNotes)
      .catch((e) => {
        if (!c.signal.aborted) void showError(e);
      });
    return () => c.abort();
  }, [path, panel === "notes"]);
  useEffect(() => () => controller.current?.abort(), []);
  const range = useRef<typeof editor.prosemirrorState.selection | null>(null);
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = popup.current;
    const selected = range.current;
    if (panel !== "rewrite" || !box || !selected) return;
    const view = editor.prosemirrorView;
    const reference = {
      contextElement: view.dom,
      getBoundingClientRect() {
        const pos = view.coordsAtPos(
          Math.min(selected.to, view.state.doc.content.size),
        );
        return new DOMRect(pos.left, pos.top, 1, pos.bottom - pos.top);
      },
    };
    const stop = autoUpdate(reference, box, () => {
      void computePosition(reference, box, {
        strategy: "fixed",
        placement: "bottom-start",
        middleware: [offset(10), flip({ padding: 10 }), shift({ padding: 10 })],
      }).then(({ x, y }) =>
        Object.assign(box.style, { left: x + "px", top: y + "px" }),
      );
    });
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing) {
        event.stopImmediatePropagation();
        close();
        editor.focus();
      }
    }
    window.addEventListener("keydown", escape, true);
    return () => {
      stop();
      window.removeEventListener("keydown", escape, true);
    };
  }, [panel, selection]);
  function selectedText() {
    const r = range.current;
    return r &&
      !r.empty &&
      r.$from.sameParent(r.$to) &&
      r.$from.parent.isTextblock
      ? r.$from.doc.textBetween(r.from, r.to, " ", " ")
      : "";
  }
  function close() {
    controller.current?.abort();
    range.current = null;
    instruct("");
    open("");
    setPending(false);
    review([]);
    setProgress("");
    setComparison("");
  }
  useImperativeHandle(ref, () => (next) => toggle(next, true));
  function toggle(next: typeof panel, force = false) {
    if (!force && next === panel) {
      close();
      return;
    }
    close();
    if (next === "rewrite") range.current = editor.prosemirrorState.selection;
    if (next === "rewrite" || next === "notes") {
      const blocks =
        next === "notes" && !force
          ? []
          : (editor.getSelection()?.blocks ?? [
              editor.getTextCursorPosition().block,
            ]);
      select(
        blocks.filter((b) => Array.isArray(b.content) && paragraph(b).trim()),
      );
    }
    if (next === "compare")
      compare(
        versions.find((v) => v.version !== entry.version)?.version ??
          entry.version,
      );
    open(next);
  }
  function compare(version: number) {
    const chosen = versions.find((v) => v.version === version);
    setComparison(String(version));
    review(compareBlocks(editor.document, chosen?.blocks ?? []));
  }
  async function rewrite() {
    const c = (controller.current = new AbortController());
    setPending(true);
    review([]);
    try {
      for (const [i, b] of selection.entries()) {
        setProgress(i + 1 + " / " + selection.length);
        const { text } = await (
          await request(
            "/docs/rewrite",
            {
              chat: entry.library ? undefined : entry.chat,
              model,
              instruction,
              text: selectedText() || paragraph(b),
            },
            c.signal,
          )
        ).json();
        if (c.signal.aborted) return;
        const after = {
          ...b,
          content: [{ type: "text", text, styles: {} }],
        } as Block;
        if (text !== (selectedText() || paragraph(b)))
          review((prev) => [...prev, { before: b, after }]);
      }
      setProgress(tr("Review changes"));
    } catch (e) {
      if (!c.signal.aborted) {
        setProgress("");
        void showError(e);
      }
    } finally {
      if (!c.signal.aborted) setPending(false);
    }
  }
  function decide(change: Change, accept: boolean, text?: string) {
    const { before, after, order, position } = change;
    if (accept) {
      try {
        if (range.current && selectedText() && after) {
          const view = editor.prosemirrorView;
          const r = range.current;
          if (!view.state.doc.eq(r.$from.doc))
            throw Error(tr("This paragraph changed. Review it again."));
          view.dispatch(
            view.state.tr.insertText(text ?? paragraph(after), r.from, r.to),
          );
          close();
          editor.focus();
          return;
        }
        if (before) {
          const live = editor.getBlock(before.id);
          if (!live || JSON.stringify(live) !== JSON.stringify(before))
            throw Error(tr("This paragraph changed. Review it again."));
          if (after)
            editor.updateBlock(
              before.id,
              text === undefined
                ? { ...after, id: before.id }
                : { content: text },
            );
          else editor.removeBlocks([before.id]);
        } else if (after && order && position !== undefined) {
          const next = order
            .slice(position + 1)
            .find((id) => editor.getBlock(id));
          const prev = order
            .slice(0, position)
            .reverse()
            .find((id) => editor.getBlock(id));
          const inserted = editor.insertBlocks(
            [{ ...after, id: undefined }],
            next ?? prev ?? editor.document[0].id,
            next ? "before" : "after",
          );
          order[position] = inserted[0].id;
        }
      } catch (e) {
        void showError(e);
        return;
      }
    }
    review((prev) => prev.filter((x) => x !== change));
    if (changes.length === 1 && !pending) close();
  }
  async function noteAction(
    kind: Note["kind"] | "delete" | "toggle",
    id?: string,
  ) {
    setPending(true);
    try {
      if (id) await request(path + "/" + id, { action: kind });
      else {
        await request(path, {
          version: entry.version,
          anchor: anchor?.id ?? "",
          quote: anchor ? paragraph(anchor).slice(0, 500) : "",
          kind,
          text: comment.trim(),
        });
        write("");
      }
      setNotes(await (await request(path)).json());
    } catch (e) {
      void showError(e);
    } finally {
      setPending(false);
    }
  }
  async function download(format: "md" | "pdf" | "docx") {
    setPending(true);
    try {
      const blob =
        format === "md"
          ? new Blob([editor.blocksToMarkdownLossy(editor.document)], {
              type: "text/markdown;charset=utf-8",
            })
          : await (
              await request("/docs/export", {
                chat: entry.library ? undefined : entry.chat,
                format,
                blocks: editor.document,
              })
            ).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        (title.trim() || "Document").replace(/[\\/:*?"<>|]/g, "-") +
        "." +
        format;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      void showError(e);
    } finally {
      setPending(false);
    }
  }
  const unresolved = notes.filter((n) => !n.resolved).length;
  function renderPanel(content: React.ReactNode) {
    return panel === "rewrite"
      ? createPortal(
          <div className="docTools inlineRewrite">{content}</div>,
          document.body,
        )
      : content;
  }
  const panelTitle =
    panel === "compare"
      ? tr("Compare versions")
      : panel === "notes"
        ? tr("Comments")
        : tr("Rewrite");
  return (
    <div className="docTools">
      {actions &&
        createPortal(
          <>
            {entry.doc && (
              <button
                aria-label={tr("Comments")}
                title={tr("Comments")}
                aria-pressed={panel === "notes"}
                onClick={() => toggle("notes")}
              >
                <MessagesSquare />
                {unresolved > 0 && <sup>{unresolved}</sup>}
              </button>
            )}
            <button
              aria-label={tr("Document options")}
              title={tr("Document options")}
              aria-haspopup="menu"
              disabled={pending}
              onClick={(event) => {
                const button = event.currentTarget;
                const rect = button.getBoundingClientRect();
                openActions(
                  {
                    currentTarget: button,
                    clientX: rect.left,
                    clientY: rect.bottom + 6,
                  },
                  [
                    ...(entry.doc && (versions.length > 1 || modified)
                      ? [
                          {
                            id: "compare",
                            label: tr("Compare versions"),
                            run: () => toggle("compare"),
                          },
                        ]
                      : []),
                    {
                      id: "download",
                      label: tr("Export"),
                      children: (["pdf", "docx", "md"] as const).map(
                        (format) => ({
                          id: format,
                          label:
                            format === "md"
                              ? "Markdown"
                              : format === "docx"
                                ? "Word (.docx)"
                                : "PDF",
                          run: () => download(format),
                        }),
                      ),
                    },
                  ],
                );
              }}
            >
              <Ellipsis />
            </button>
          </>,
          actions,
        )}
      {panel &&
        renderPanel(
          <div
            ref={popup}
            className="docPanel"
            role="region"
            aria-label={panelTitle}
          >
            <h3>{panelTitle}</h3>
            <button
              className="docClose"
              aria-label={tr("Close")}
              onClick={close}
            >
              <X />
            </button>
            {panel === "rewrite" && (
              <>
                {!selection.length ? (
                  <p>
                    {tr(
                      "Place the cursor in a paragraph or select text first.",
                    )}
                  </p>
                ) : (
                  <>
                    <blockquote>
                      {(
                        selectedText() || selection.map(paragraph).join(" · ")
                      ).slice(0, 160)}
                    </blockquote>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void rewrite();
                      }}
                    >
                      <textarea
                        rows={1}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing
                          ) {
                            event.preventDefault();
                            if (!pending && instruction.trim() && model)
                              event.currentTarget.form?.requestSubmit();
                          }
                        }}
                        autoFocus
                        maxLength={2000}
                        value={instruction}
                        onChange={(e) => instruct(e.target.value)}
                        placeholder={tr("How should these paragraphs change?")}
                      />
                      <button
                        aria-label={tr("Rewrite")}
                        className="dark"
                        disabled={pending || !instruction.trim() || !model}
                      >
                        <ArrowUp />
                      </button>{" "}
                      <small role="status">{progress}</small>
                    </form>
                    {!pending && progress && !changes.length && (
                      <p>{tr("No differences")}</p>
                    )}
                  </>
                )}
              </>
            )}
            {panel === "compare" && (
              <>
                <strong>{tr("Draft")} → </strong>
                <Picker
                  label={tr("Compare with")}
                  value={comparison}
                  onChange={(v) => compare(Number(v))}
                  choices={versions.map((v) => ({
                    value: String(v.version),
                    label: tr("Version") + " " + v.version,
                  }))}
                />
                <p>
                  {changes.length
                    ? tr("Accept to apply the selected version to your draft.")
                    : tr("No differences")}
                </p>
              </>
            )}
            {changes.map((change, i) => {
              const { before, after } = change;
              const simple = (b: Block) =>
                Array.isArray(b.content) &&
                b.content.every(
                  (x) => x.type === "text" && !Object.keys(x.styles).length,
                );
              const key = JSON.stringify([
                comparison,
                before?.id,
                after?.id,
                change.position,
              ]);
              if (
                before &&
                after &&
                (selectedText() || simple(before)) &&
                simple(after) &&
                before.type === after.type &&
                JSON.stringify(before.props) === JSON.stringify(after.props) &&
                JSON.stringify(before.children) ===
                  JSON.stringify(after.children) &&
                (selectedText() || paragraph(before)) !== paragraph(after)
              ) {
                return (
                  <div className="docChange" key={key}>
                    <InlineDiff
                      before={selectedText() || paragraph(before)}
                      after={paragraph(after)}
                      apply={(value) =>
                        decide(
                          change,
                          value !== (selectedText() || paragraph(before)),
                          value,
                        )
                      }
                    />
                  </div>
                );
              }
              return (
                <div className="docChange" key={key}>
                  {before && (
                    <del>
                      <Highlight
                        value={excerpt(before) || before.type}
                        other={after && excerpt(after)}
                      />
                    </del>
                  )}
                  {after && (
                    <ins>
                      <Highlight
                        value={excerpt(after) || after.type}
                        other={before && excerpt(before)}
                      />
                    </ins>
                  )}
                  <button onClick={() => decide(changes[i], true)}>
                    <Check />
                    {tr("Accept")}
                  </button>
                  <button onClick={() => decide(changes[i], false)}>
                    <X />
                    {tr("Reject")}
                  </button>
                </div>
              );
            })}
            {panel === "notes" && (
              <>
                <p className="reviewPrivacy">
                  {tr("Only you can see these comments and notes.")}
                </p>
                {anchor && (
                  <blockquote>{paragraph(anchor).slice(0, 160)}</blockquote>
                )}
                <textarea
                  placeholder={tr("Write a comment or a private note…")}
                  maxLength={4000}
                  value={comment}
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  disabled={pending || !comment.trim()}
                  onClick={() => noteAction("comment")}
                >
                  {tr("Comment")}
                </button>
                <button
                  disabled={pending || !comment.trim()}
                  onClick={() => noteAction("note")}
                >
                  {tr("Add note")}
                </button>
                {notes
                  .toSorted((a, b) => Number(a.resolved) - Number(b.resolved))
                  .map((n) => (
                    <div className="docNote" key={n.id}>
                      <small>
                        {n.kind === "comment" ? tr("Comment") : tr("Note")} · v
                        {n.version} {n.resolved ? "✓" : ""}
                      </small>
                      {n.quote && (
                        <button
                          disabled={!editor.getBlock(n.anchor)}
                          onClick={() => {
                            editor.setTextCursorPosition(n.anchor);
                            editor.focus();
                            close();
                            requestAnimationFrame(() =>
                              editor.domElement
                                ?.querySelector(
                                  '[data-id="' + CSS.escape(n.anchor) + '"]',
                                )
                                ?.scrollIntoView({ block: "center" }),
                            );
                          }}
                        >
                          {n.quote.slice(0, 120)}
                        </button>
                      )}
                      <p>{n.content}</p>
                      <button
                        disabled={pending}
                        onClick={() => noteAction("toggle", n.id)}
                      >
                        {n.resolved ? tr("Reopen") : tr("Resolve")}
                      </button>
                      <button
                        disabled={pending}
                        aria-label={tr("Delete")}
                        onClick={() => noteAction("delete", n.id)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
              </>
            )}
          </div>,
        )}
    </div>
  );
}
