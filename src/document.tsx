import {ListChecks} from "lucide-react";
import {readTodo,todoBlock} from "./todo";
import {TodoEditor} from "./todo-editor";
import {useLive} from "./live";
import {DeckEditor} from "./deck-editor";
import {deckBlock,readDeck} from "./deck";
import {GalleryHorizontal} from "lucide-react";
import {BoardEditor} from "./board-editor";
import {boardBlock,readBoard} from "./whiteboard";
import {Presentation} from "lucide-react";
import {SheetEditor} from "./sheet-editor";
import {readSheet,sheetBlock} from "./sheet";
import { readProject } from "./web-project";
import { ProjectEditor } from "./project-editor";
import { DocumentTools } from "./document-tools";
import { pt, en } from "@blocknote/core/locales";
import { language, tr } from "./i18n";
import { createPortal } from "react-dom";
import { ArtifactBody } from "./motion";
import { WebEditor, pageSource, pageBlock } from "./web";
import type { Block } from "@blocknote/core";
import { showError, modal, Picker } from "./dialog";
import {
  ArrowLeft,
  Ellipsis,
  Sheet as SheetIcon, FileText,
  Save,
  Sparkles,
  MessageSquarePlus,
} from "lucide-react";
import {
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
  useCreateBlockNote,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/mantine/style.css";
import { useState, useEffect, useRef, useLayoutEffect } from "react";

export type Revision = {
  id?: string;
  library?: { project?: string; parent: string | null };
  doc?: string;
  title: string;
  blocks?: Block[];
  version: number;
  chat: string;
};
export function DocumentPanel({
  model,
  temporary,
  titleHost,
  versions,
  initial,
  select,
  dirty,
  saved,
}: {
  model: string;
  temporary: boolean;
  titleHost: HTMLDivElement | null;
  versions: Revision[];
  initial: number;
  select: (v: number) => void;
  dirty: React.MutableRefObject<boolean>;
  saved: (id: string) => void;
}) {
  const choice = initial;
  const [screen] = useState(() =>
    matchMedia(
      "(max-width:760px), (pointer:coarse) and (max-height:500px) and (max-width:960px)",
    ),
  );
  const [compact, setCompact] = useState(screen.matches);
  useEffect(() => {
    const sync = () => setCompact(screen.matches);
    screen.addEventListener("change", sync);
    return () => screen.removeEventListener("change", sync);
  }, [screen]);

  async function leave(action: () => void) {
    if (
      dirty.current &&
      !(await modal({
        title: tr("Discard changes?"),
        message: tr("Unsaved changes will be lost."),
        action: tr("Discard"),
        danger: true,
      }))
    )
      return;
    dirty.current = false;
    action();
  }
  const entry = versions.find((v) => v.version === choice) ?? versions[0];
  const web = pageSource(entry.blocks) !== undefined;
  return (
    <ArtifactBody className={web ? "document webDocument" : "document"}>
      <TextEditor
        model={model}
        versions={versions}
        dirty={dirty}
        draftKey={
          !temporary && entry.doc
            ? "forma.draft." + entry.doc + "." + entry.version
            : undefined
        }
        titleHost={titleHost}
        compact={compact}
        history={
          entry.doc ? (
            <>
            <button type="button" title={tr("Undo")} aria-label={tr("Undo")} disabled={!versions.some(v=>v.version<choice)} onClick={()=>leave(()=>select(versions.find(v=>v.version<choice)!.version))}>↶</button>
            <Picker
              triggerLabel={compact || !web ? "v" + entry.version : undefined}
              label={tr("Version history")}
              value={String(entry.version)}
              choices={versions.map((v, i) => ({
                value: String(v.version),
                label:
                  tr("Version") +
                  " " +
                  v.version +
                  (i === 0 ? " " + tr("· Current") : ""),
              }))}
              onChange={(value) => void leave(() => select(Number(value)))}
            />
            <button type="button" title={tr("Redo")} aria-label={tr("Redo")} disabled={!versions.some(v=>v.version>choice)} onClick={()=>leave(()=>select(versions.findLast(v=>v.version>choice)!.version))}>↷</button>
            </>
          ) : null
        }
        changed={() => {
          dirty.current = true;
        }}
        key={entry.version}
        entry={entry}
        base={versions[0].version}
        saved={saved}
      />
    </ArtifactBody>
  );
}
function TextEditor({
  model,
  versions,
  compact,
  draftKey,
  dirty,
  titleHost,
  history,
  changed,
  entry,
  base,
  saved,
}: {
  titleHost: HTMLDivElement | null;
  model: string;
  versions: Revision[];
  draftKey?: string;
  dirty: React.MutableRefObject<boolean>;
  compact: boolean;
  history: React.ReactNode;
  changed: () => void;
  entry: Revision;
  base: number;
  saved: (id: string) => void;
}) {
  const tools = useRef<
    ((panel: "rewrite" | "notes" | "compare") => void) | null
  >(null);
  const [SelectionActions] = useState(
    () =>
      function SelectionActions() {
        const [more, expand] = useState(false);
        const items = getFormattingToolbarItems();
        const primary = [
          "boldStyleButton",
          "italicStyleButton",
          "underlineStyleButton",
          "createLinkButton",
          "blockTypeSelect",
        ];
        const label = more ? tr("Back") : tr("More formatting");
        const switchTools = (
          <button
            className="inlineDocumentAction formatSwitch"
            aria-label={label}
            title={label}
            aria-pressed={more}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              const bar = e.currentTarget.closest(".bn-toolbar");
              if (bar) bar.scrollLeft = 0;
              expand(!more);
            }}
          >
            {more ? <ArrowLeft size={17} /> : <Ellipsis size={17} />}
          </button>
        );
        if (more)
          return (
            <FormattingToolbar>
              {switchTools}
              {items.filter((item) => !primary.includes(String(item.key)))}
            </FormattingToolbar>
          );
        return (
          <FormattingToolbar>
            <button
              className="inlineDocumentAction"
              aria-label={tr("Rewrite")}
              title={tr("Rewrite")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => tools.current?.("rewrite")}
            >
              <Sparkles size={17} />
            </button>
            {entry.doc && (
              <button
                className="inlineDocumentAction"
                aria-label={tr("Comment")}
                title={tr("Comment")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => tools.current?.("notes")}
              >
                <MessageSquarePlus size={17} />
              </button>
            )}
            <span className="formatDivider" aria-hidden />
            {primary.map((key) => items.find((item) => item.key === key))}
            {switchTools}
          </FormattingToolbar>
        );
      },
  );
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = paper.current;
    if (!container) return;
    // Resize only the editor scroll position. scrollIntoView can pan the iOS
    // layout viewport and move the entire workspace behind the keyboard.
    const observer = new ResizeObserver(() => {
      if (!document.documentElement.classList.contains("keyboard-open")) return;
      const selection = document.getSelection();
      if (
        !selection?.isCollapsed ||
        !selection.rangeCount ||
        !container.contains(selection.anchorNode)
      )
        return;
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (!rect.height) return;
      const box = container.getBoundingClientRect();
      const toolbar = document.querySelector(".bn-mobile-formatting-toolbar");
      const bottom =
        Math.min(
          box.bottom,
          toolbar?.getBoundingClientRect().top ?? box.bottom,
        ) - 12;
      if (rect.bottom > bottom) container.scrollTop += rect.bottom - bottom;
      else if (rect.top < box.top + 12)
        container.scrollTop += rect.top - box.top - 12;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  const [draft] = useState(() => {
    try {
      const saved = draftKey && sessionStorage.getItem(draftKey);
      if (saved) return JSON.parse(saved) as { title: string; blocks: Block[] };
    } catch {}
  });
  const [modified, mark] = useState(!!draft);
  const [serial, bump] = useState(0);
  const [stored, status] = useState(!!draft);
  useEffect(() => {
    if (draft) changed();
  }, []);
  function modify() {
    bump((n) => n + 1);
    status(false);
    mark(true);
    changed();
  }
  const [title, set] = useState(draft?.title ?? entry.title),
    [busy, wait] = useState(false);
  const [source, update] = useState(() =>
    pageSource(draft?.blocks ?? entry.blocks),
  );
  const [validBoard,boardStatus]=useState(true);
  const [deck,setDeck]=useState(()=>readDeck(draft?.blocks??entry.blocks));
  const [board,setBoard]=useState(()=>readBoard(draft?.blocks??entry.blocks));
  const [todo,setTodo]=useState(()=>readTodo(draft?.blocks??entry.blocks));
  const [sheet,setSheet]=useState(()=>readSheet(draft?.blocks??entry.blocks));
  const project = source ? readProject(source) : undefined;
  const editor = useCreateBlockNote({
    dictionary: language === "pt-BR" ? pt : en,
    initialContent:
      !todo && !deck && !board && !sheet && source === undefined ? (draft?.blocks ?? entry.blocks) : undefined,
  });
  function blocks() {
    if(deck)return [deckBlock(deck,entry.blocks?.[0]?.id)];
    if(board)return [boardBlock(board,entry.blocks?.[0]?.id)];
    if(todo)return [todoBlock(todo,entry.blocks?.[0]?.id)];
    if(sheet)return [sheetBlock(sheet,entry.blocks?.[0]?.id)];
    return source === undefined
      ? editor.document
      : [pageBlock(source, entry.blocks?.[0]?.id)];
  }
  const [original]=useState(()=>readTodo(entry.blocks)??readSheet(entry.blocks)??entry.blocks);
  const live=useLive({doc:draftKey&&entry.version===base&&source===undefined?entry.doc:undefined,version:entry.version,initial:original,read:()=>deck||board?undefined:todo??sheet??editor.document,apply:data=>{if(todo)setTodo(data);else if(sheet)setSheet(data);else editor.replaceBlocks(editor.document,data);modify()}});
  const committed = useRef(false);
  useEffect(() => {
    const clear = () => {
      committed.current = true;
    };
    window.addEventListener("forma-signout", clear);
    return () => window.removeEventListener("forma-signout", clear);
  }, []);
  useEffect(() => {
    if (!draftKey || !modified || !validBoard) return;
    function persist() {
      if (!dirty.current || committed.current) return;
      try {
        sessionStorage.setItem(
          draftKey!,
          JSON.stringify({ title, blocks: blocks() }),
        );
        status(true);
      } catch {
        status(false);
      }
    }
    const timer = setTimeout(persist, 400);
    window.addEventListener("pagehide", persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", persist);
    };
  }, [serial, source, title, modified, draftKey,validBoard]);
  useEffect(
    () => () => {
      if (draftKey && !dirty.current)
        try {
          sessionStorage.removeItem(draftKey);
        } catch {}
    },
    [draftKey],
  );
  const [incoming, receive] = useState<Revision>();
  async function save() {
    if (
      incoming &&
      !(await modal({
        title: tr("Keep this draft?"),
        message: tr(
          "Only changes you applied from the newer version will be included. Both versions will remain in the history.",
        ),
        action: tr("Save version"),
      }))
    )
      return;
    wait(true);
    try {
      const r = await fetch("/docs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || (todo?tr("Untitled list"):deck?tr("Untitled presentation"):board?tr("Untitled whiteboard"):sheet?tr("Untitled spreadsheet"):tr("Untitled document")),
          blocks: blocks(),
          chat: entry.chat,
          library: entry.library,
          doc: entry.doc,
          base: incoming?.version ?? base,
          liveSeq:live.info?.seq,
        }),
      });
      if (r.status === 409 && !todo && !deck && !board && !sheet && entry.doc && source === undefined) {
        const response = await fetch("/docs/" + entry.doc);
        if (response.ok) {
          const [latest]: Revision[] = await response.json();
          if (latest && latest.version > (incoming?.version ?? base)) {
            receive(latest);
            if (paper.current) paper.current.scrollTop = 0;
            return;
          }
        }
      }
      if (!r.ok) throw Error(await r.text());
      const result = await r.json();
      committed.current = true;
      if (draftKey)
        try {
          sessionStorage.removeItem(draftKey);
        } catch {}
      saved(result.doc);
    } catch (e) {
      void showError(e);
    } finally {
      wait(false);
    }
  }
  const versionControl =
    compact && history ? (
      <span className="versionControl" data-current={entry.version === base}>
        {history}
      </span>
    ) : null;
  const heading = useRef<HTMLTextAreaElement>(null);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if((sheet||todo||deck)&&compact)return;
    const field = heading.current;
    if (!field) return;
    const fit = () => {
      field.style.height = "0px";
      field.style.height = field.scrollHeight + "px";
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(field.parentElement!);
    return () => observer.disconnect();
  }, [title,compact,!!sheet,!!todo,!!deck]);
  const showSave = !entry.doc || modified || entry.version !== base;
  return (
    <>
      {titleHost &&
        source === undefined &&
        createPortal(
          <div className="writingBar">{live.badge}
            {todo?<ListChecks size={18}/>:deck?<GalleryHorizontal size={18}/>:board?<Presentation size={18}/>:sheet?<SheetIcon size={18}/>:<FileText size={18} />}
            {(sheet||todo||deck)&&compact?<textarea className={deck?"mobileArtifactName deckMobileName":todo?"mobileArtifactName todoMobileName":"mobileArtifactName sheetMobileName"} rows={1} ref={heading} aria-label={tr("Title")} value={title} placeholder={tr(deck?"Untitled presentation":todo?"Untitled list":"Untitled spreadsheet")} maxLength={180} onFocus={e=>e.target.select()} onBlur={e=>e.target.scrollLeft=0} onChange={e=>{set(e.target.value.replace(/[\r\n]/g," "));modify()}} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.blur()}}}/>:
            <button
              className="writingName"
              onClick={() => heading.current?.select()}
              title={title}
            >
              {title || (todo?tr("Untitled list"):deck?tr("Untitled presentation"):board?tr("Untitled whiteboard"):sheet?tr("Untitled spreadsheet"):tr("Untitled document"))}
            </button>}
            <small role="status">
              {busy
                ? tr("Saving…")
                : !entry.doc
                  ? tr("Draft")
                  : modified
                    ? stored
                      ? tr("Draft saved in this tab")
                      : tr("Unsaved changes")
                    : entry.version !== base
                      ? tr("Earlier version")
                      : tr("Saved")}
            </small>
            {history}
            <div ref={setActions} className="writingActions" />
            {showSave && (
              <button
                className="dark writingSave"
                title={tr("Save version")}
                aria-label={tr("Save version")}
                disabled={busy||!validBoard}
                onClick={save}
              >
                <Save size={16} />
                <span>{tr("Save version")}</span>
              </button>
            )}
          </div>,
          titleHost,
        )}
      {titleHost &&
        source !== undefined &&
        createPortal(
          <div className={source !== undefined ? "pageTitle" : "plainTitle"}>
            <textarea
              rows={2}
              maxLength={180}
              aria-label={tr("Title")}
              title={title}
              placeholder={tr("Document title")}
              value={title}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onChange={(e) => {
                modify();
                set(e.target.value.replace(/[\r\n]+/g, " "));
              }}
            />
          </div>,
          titleHost,
        )}
      {todo?<TodoEditor compact={compact} rows={todo} title={title} heading={heading} rename={v=>{set(v);modify()}} change={v=>{setTodo(v);modify()}}/>:deck ? <DeckEditor model={model} compact={compact} deck={deck} doc={draftKey&&entry.version===base?entry.doc:undefined} title={title} rename={value=>{set(value);modify()}} change={value=>{setDeck(value);modify()}} heading={heading}/> : board ? <BoardEditor status={valid=>{boardStatus(valid);if(!valid)modify()}} board={board} model={model} doc={draftKey&&entry.version===base?entry.doc:undefined} title={title} rename={value=>{set(value);modify()}} change={value=>{setBoard(value);modify()}} heading={heading}/> : sheet ? <SheetEditor model={model} compact={compact} rows={sheet} heading={heading} title={title} rename={value=>{set(value);modify()}} change={value=>{setSheet(value);modify()}}/> : project ? (
        <ProjectEditor
          model={model}
          doc={entry.doc}
          version={entry.version}
          project={project}
          versionControl={versionControl}
          canAsk={!!entry.version && entry.version === base && !modified}
          update={(next) => {
            modify();
            update(next);
          }}
        />
      ) : source !== undefined ? (
        <WebEditor model={model}
          versionControl={versionControl}
          canAsk={
            !!entry.version &&
            entry.version === base &&
            source === pageSource(entry.blocks) &&
            title === entry.title
          }
          source={source}
          title={title}
          update={(s) => {
            modify();
            update(s);
          }}
        />
      ) : (
        <>
          <div className="writingWorkspace">
            <DocumentTools
              actions={actions}
              modified={modified}
              ref={tools}
              editor={editor}
              model={model}
              entry={entry}
              versions={incoming ? [incoming, ...versions] : versions}
              title={title}
            />
            <div className="paper" ref={paper}>
              {incoming && (
                <div className="revisionNotice" role="status">
                  <span>
                    {tr("A newer version is available.")} · v{incoming.version}{" "}
                    · {incoming.title}
                  </span>
                  <button onClick={() => tools.current?.("compare")}>
                    {tr("Compare versions")}
                  </button>
                </div>
              )}
              <div className="writingPage">
                <textarea
                  ref={heading}
                  className="writingTitle"
                  rows={1}
                  maxLength={180}
                  aria-label={tr("Document title")}
                  placeholder={tr("Untitled document")}
                  value={title}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      editor.setTextCursorPosition(editor.document[0], "start");
                      editor.focus();
                    }
                  }}
                  onChange={(e) => {
                    modify();
                    set(e.target.value.replace(/[\r\n]+/g, " "));
                  }}
                />
                <BlockNoteView
                  editor={editor}
                  onChange={modify}
                  theme="light"
                  comments={false}
                  sideMenu={false}
                  formattingToolbar={false}
                >
                  <FormattingToolbarController
                    formattingToolbar={SelectionActions}
                  />
                </BlockNoteView>
              </div>
            </div>
          </div>
        </>
      )}
      {source !== undefined && (!compact || showSave) && (
        <footer className="revisionBar">
          {!compact && (history ?? <span>{tr("Draft")}</span>)}
          {entry.version < base ? (
            <small>
              {tr("Saving creates a new version and keeps previous ones.")}
            </small>
          ) : modified ? (
            <small key={String(stored)} role="status">
              {stored ? tr("Draft saved in this tab") : tr("Unsaved changes")}
            </small>
          ) : null}
          <button
            hidden={!showSave}
            disabled={!title.trim() || busy}
            className="dark"
            onClick={save}
          >
            {tr("Save version")}
          </button>
        </footer>
      )}
    </>
  );
}
