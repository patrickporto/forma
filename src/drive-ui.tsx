import {ListChecks} from "lucide-react";
import {GalleryHorizontal,Sheet,Presentation} from "lucide-react";
import {Music2,Film,Palette} from "lucide-react";
import {PersonaMark} from "./persona-mark";
import { showDownloads } from "./image-download";
import { copyValue } from "./clipboard";
import { contextActions, openActions } from "./action-menu";
import { FileAnchor } from "./pdf-link";
import { dismissDialog } from "./dialog-motion";
import { language } from "./i18n";
import { tr } from "./i18n";
import { emptyDrive, type DriveFilters } from "./routes";
import { trackedUpload, validUpload } from "./ingestion";
import { v7 } from "uuid";
import { BookOpen,ContactRound, Globe, Link2 } from "lucide-react";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { motion } from "motion/react";
import {
  Folder,
  Plus,
  Search,
  Star,
  Tag,
  Ellipsis,
  Trash2,
  LayoutGrid,
  List,
  ChevronRight,
  ChevronDown,
  FolderKanban,
  X,
  Check,
  FileText,
  Image,
  CodeXml,
  Paperclip,
  FolderInput,
  ArrowDownAZ,
  Files,
  ArrowUpRight,
} from "lucide-react";
import { modal, showError } from "./dialog";
import { useScreenTransition, reveal } from "./motion";
import "./drive.css";
function FolderMark() {
  return (
    <svg className="folderMark" viewBox="0 0 48 40" aria-hidden="true">
      <path fill="currentColor" d="M2 9a5 5 0 0 1 5-5h11c3 0 4 5 8 5h15a5 5 0 0 1 5 5v17a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5Z"/>
      <rect className="folderPaper" x="6" y="12" width="36" height="20" rx="3" fill="white"/>
      <path className="folderFace" d="M1 19a4 4 0 0 1 4-4h38a4 4 0 0 1 4 4l-2 14a5 5 0 0 1-5 4H8a5 5 0 0 1-5-4Z"/>
    </svg>
  );
}

function SiteCover({item}:{item:Entry}){
 const [loaded,setLoaded]=useState(false);
 const color=["#253950","#24443c","#473455","#513532","#323647"][Array.from(item.id).reduce((sum,c)=>sum+c.charCodeAt(0),0)%5];
 return <span className="siteCover" style={{backgroundColor:color}} aria-hidden>
  <span className="siteArtwork"><Globe/><b>{item.name}</b><ArrowUpRight/></span>
  <img loading="lazy" decoding="async" draggable={false} alt="" src={"/site-cover/"+item.event} onLoad={()=>setLoaded(true)} onError={()=>setLoaded(false)} style={{opacity:loaded?1:0}}/>
 </span>
}
const kinds = {
  music:tr("Music"),video:tr("Videos"),
  style:tr("Style presets"),
  knowledge:tr("Knowledge"),
  persona: tr("Personas"),
  folder: tr("Folders"),
  slides:tr("Presentations"),
  whiteboard:tr("Whiteboards"),
  todo:tr("Lists"),
  sheet:tr("Spreadsheets"),
  doc: tr("Documents"),
  html: tr("Websites"),
  image: tr("Images"),
  file: tr("Attachments"),
};
const icons = {
  music:Music2,video:Film,
  style:Palette,
  knowledge:BookOpen,
  persona: ContactRound,
  folder: Folder,
  slides:GalleryHorizontal,
  whiteboard:Presentation,
  todo:ListChecks,
  sheet:Sheet,
  doc: FileText,
  html: CodeXml,
  image: Image,
  file: Paperclip,
};
export type Entry = {
  mediaId?:string;
  mode?:string;
  entryCount?: number;
  topics?: string[];
  id: string;
  chat: string;
  project: string | null;
  name: string;
  parent: string | null;
  event: string;
  imageEvents?:string[];
  publishedImage?:string;
  kind: keyof typeof kinds;
  version: number;
  tags: string[];
  preview: string;
  starred: boolean;
  published?: number;
  publicVersion?: number;
};
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const sortName = (a: Entry, b: Entry) =>
  a.name.localeCompare(b.name, language, { numeric: true });
function Tags({
  items,
  tags,
  save,
  close: onDismiss,
}: {
  items: Entry[];
  tags: string[];
  save: (add: string[], remove: string[]) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(dialog.current, onDismiss);
  const [text, type] = useState(""),
    [add, setAdd] = useState<string[]>([]),
    [remove, setRemove] = useState<string[]>([]);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.focus();
  }, []);
  function toggle(tag: string) {
    const on =
      add.includes(tag) ||
      (!remove.includes(tag) && items.every((i) => i.tags.includes(tag)));
    setAdd(on ? add.filter((t) => t !== tag) : [...add, tag]);
    setRemove(on ? [...remove, tag] : remove.filter((t) => t !== tag));
  }
  function clean() {
    return text
      .split(",")
      .map((t) => t.trim().replace(/^#/, "").trim())
      .filter(Boolean)
      .map((t) => tags.find((v) => v.toLowerCase() === t.toLowerCase()) || t);
  }
  function include() {
    const incoming = clean();
    setAdd([...new Set([...add, ...incoming])]);
    setRemove(remove.filter((t) => !incoming.includes(t)));
    type("");
  }
  return (
    <dialog
      ref={dialog}
      className="formaDialog tagsForm"
      aria-label={tr("Manage tags")}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await save([...new Set([...add, ...clean()])], remove);
          close();
        }}
      >
        <header>
          <h2>{tr("Manage tags")}</h2>
          <button type="button" aria-label={tr("Close")} onClick={close}>
            <X />
          </button>
        </header>
        <p>
          {items.length === 1
            ? items[0].name
            : items.length + " " + tr("items selected")}
        </p>
        <label>
          {tr("New tag")}
          <input
            placeholder={tr("Type and press Enter")}
            value={text}
            onChange={(e) => type(e.target.value)}
            maxLength={36}
            onKeyDown={(e) => {
              if (e.key === "Enter" && text) {
                e.preventDefault();
                include();
              }
            }}
          />
        </label>
        <div className="tagOptions">
          {[...new Set([...tags, ...add])].map((tag) => {
            const checked =
              add.includes(tag) ||
              (!remove.includes(tag) &&
                items.every((i) => i.tags.includes(tag)));
            const mixed =
              !checked &&
              !remove.includes(tag) &&
              items.some((i) => i.tags.includes(tag));
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={mixed ? "mixed" : checked}
                onClick={() => toggle(tag)}
              >
                {checked ? <Check /> : mixed ? "−" : <Tag />}
                {tag}
              </button>
            );
          })}
        </div>
        <footer>
          <button type="button" onClick={close}>
            {tr("Cancel")}
          </button>
          <button className="dark">{tr("Save tags")}</button>
        </footer>
      </form>
    </dialog>
  );
}
type Props = {
  useReference:(id:string)=>void;
  createDocument: (kind: "doc" | "website" | "todo" | "sheet" | "whiteboard" | "slides") => void;
  createStyle:()=>void;
  createKnowledge:()=>void;
  createPersona:()=>void;
  media?: React.ReactNode;
  filters: DriveFilters;
  changeFilters: (patch: Partial<DriveFilters>) => void;
  invalidFolder: () => void;
  share: (id: string, version?: number) => void;
  project?: string;
  projects: {id:string;name:string}[];
  filterProject: (id?:string)=>void;
  titles: Map<string, string>;
  origin: (id: string) => void;
  open: (item: Entry, version?: number) => void;
  refresh: () => Promise<unknown>;
  revision: number;
  folder: string | null;
  navigate: (id: string | null) => void;
};
export function Drive({
  useReference,
  createDocument,
  createStyle,
  createKnowledge,
  createPersona,
  media,
  filters,
  changeFilters,
  invalidFolder,
  share,
  project,
  projects,
  filterProject,
  titles,
  origin,
  open,
  refresh,
  revision,
  folder,
  navigate,
}: Props) {
  const [data, set] = useState<Entry[]>([]),
    [loading, load] = useState(true),
    [selected, select] = useState<string[]>([]),
    [editing, tagsFor] = useState<Entry[]>(),
    [over, hover] = useState<string>(),
    [notice, notify] = useState("");
  const { query, kind, published, star, tag, list, sorted } = filters;
  useEffect(() => {
    select([]);
  }, [filters, folder, project]);
  useEffect(() => {
    if (
      !loading &&
      folder &&
      !data.some((i) => i.kind === "folder" && i.id === folder)
    )
      invalidFolder();
  }, [loading, data, folder]);
  const surface = useScreenTransition<HTMLElement>([project, folder].join("/"));
  const serial = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, upload] = useState(""),
    [matches, match] = useState<string[]>([]);
  useEffect(() => {
    match([]);
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/drive/search?q=" + encodeURIComponent(query), {
          signal: controller.signal,
        });
        if (r.ok && !controller.signal.aborted)
          match((await r.json()) as string[]);
      } catch {}
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, data]);
  async function importFiles(files: File[], destination: string | null) {
    if (!files.length || uploading) return;
    const id = v7();
    upload(tr("Preparing files…"));
    let count = 0;
    try {
      const chat = await fetch("/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, temporary: false, project }),
      });
      if (!chat.ok) throw Error(tr("Could not start import."));
      const failures: string[] = [];
      for (const f of files) {
        if (!validUpload(f)) {
          failures.push(
            f.name +
              " · " +
              tr(
                "Choose nonempty documents up to 50 MB or images up to 14 MB.",
              ),
          );
          continue;
        }
        const form = new FormData();
        form.append("chat", id);
        form.append("file", f);
        if (destination) form.append("parent", destination);
        const result = await trackedUpload(
          f,
          form,
          (value) => upload(value || tr("Preparing files…")),
          (options) => fetch("/drive/upload", options),
        );
        if (!result.ok)
          failures.push(f.name + " · " + (await result.text()).slice(0, 160));
        else count++;
      }
      if (!count) await fetch("/chats/" + id, { method: "DELETE" });
      if (count) {
        enter(destination);
        notify(
          count === 1
            ? tr("File imported")
            : count + " " + tr("files imported"),
        );
      }
      if (failures.length) await showError(Error(failures.join("\n")));
    } catch (e) {
      await showError(e);
    } finally {
      upload("");
      await Promise.all([read(), refresh()]).catch(showError);
    }
  }
  async function read() {
    const seq = ++serial.current;
    const response = await fetch("/drive");
    if (!response.ok) throw Error(tr("Could not load artifacts."));
    const rows = (await response.json()) as Entry[];
    if (seq === serial.current) {
      set(rows);
      load(false);
    }
  }
  useEffect(() => {
    void read().catch(showError);
    return () => {
      serial.current++;
    };
  }, [revision]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2700);
    return () => clearTimeout(timer);
  }, [notice]);
  const items = data.filter(
    (d) => d.kind === "folder" || !project || d.project === project,
  );
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.parent) counts.set(item.parent,(counts.get(item.parent) ?? 0)+1);
  }
  const folders = items.filter((i) => i.kind === "folder").sort(sortName);
  const map = new Map(items.map((i) => [i.id, i]));
  const tags = [...new Set(items.flatMap((i) => i.tags))].sort();
  function path(id: string | null) {
    const result: Entry[] = [];
    while (id && map.has(id)) {
      const next = map.get(id)!;
      result.unshift(next);
      id = next.parent;
    }
    return result;
  }
  const trail = path(folder),
    parent = trail.at(-1)?.id ?? null;
  const chosen = items.filter((i) => selected.includes(i.id));
  const searching = !!(project || query.trim() || tag || kind || star || published);
  function reset() {
    changeFilters({ ...emptyDrive, list, sorted });
    select([]);
  }
  function enter(id: string | null) {
    navigate(id);
    reset();
  }
  const found = new Set(matches);
  const shown = items.filter((i) => {
    if (!searching) return i.parent === parent;
    if (project && i.kind === "folder") return false;
    if (parent && !path(i.parent).some((f) => f.id === parent)) return false;
    return (
      (!published || !!i.published) &&
      (!star || i.starred) &&
      (!tag || i.tags.includes(tag)) &&
      (!kind || i.kind === kind) &&
      (found.has(i.id) ||
        fold(
          [
            i.name,
            i.tags.join(" "),
            i.preview,
            titles.get(i.chat)?.slice(0, 160),
          ].join(" "),
        ).includes(fold(query.trim())))
    );
  });
  const groups = [
    shown.filter((i) => i.kind === "folder").sort(sortName),
    shown.filter((i) => i.kind !== "folder"),
  ];
  if (sorted) groups[1].sort(sortName);
  async function change(body: object, message: string) {
    try {
      const r = await fetch("/drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error(await r.text());
      select([]);
      await Promise.all([read(), refresh()]);
      notify(message);
    } catch (e) {
      await showError(e);
    }
  }
  async function create() {
    const name = await modal({
      title: tr("New folder"),
      action: tr("Create folder"),
      field: tr("Folder name"),
    });
    if (name) {
      reset();
      await change({ action: "folder", name, parent }, tr("Folder created"));
    }
  }
  async function act(action: string, group: Entry[]) {
    const first = group[0],
      ids = group.map((i) => i.id);
    if (action === "share") return share(first.publishedImage??first.id, first.kind==="image"?undefined:first.version || undefined);
    if (action === "tags") return tagsFor(group);
    if (action === "download") {
      if (first.kind === "image") return showDownloads(first.id, undefined, first.name.replace(/\.(png|jpe?g|webp)$/i, ""));
      const a = document.createElement("a");
      a.href = first.mediaId ? (first.kind==="music"?"/music/":"/videos/")+first.mediaId : "/files/" + first.id;
      a.download = first.name+(first.mediaId?(first.kind==="music"?".mp3":".mp4"):"");
      a.click();
      return;
    }
    if (action === "reference") return useReference(first.id);
    if (action === "origin") return origin(first.chat);
    if (action === "versions") {
      const v = await modal({
        title: tr("Version history"),
        action: tr("Close"),
        choices: Array.from({ length: first.version }, (_, i) => ({
          value: String(first.version - i),
          label:
            tr("Version") +
            " " +
            (first.version - i) +
            (i ? "" : " " + tr("· Current")),
        })),
      });
      if (v) open(first, Number(v));
      return;
    }
    if (action === "star") {
      const starred = !group.every((i) => i.starred);
      return change(
        { action, ids, starred },
        starred ? tr("Added to favorites") : tr("Removed from favorites"),
      );
    }
    if (action === "rename") {
      const name = await modal({
        title: tr("Rename"),
        field: tr("Name"),
        initial: first.name,
        action: tr("Save"),
        maxLength: first.version ? 180 : 220,
      });
      if (name && name !== first.name)
        return change({ action, id: first.id, name }, tr("Name updated"));
    }
    if (action === "move") {
      const dest = await modal({
        title: tr("Move to"),
        action: tr("Cancel"),
        choices: [
          { label: tr("My artifacts"), value: "root" },
          ...folders
            .filter((f) => !path(f.id).some((p) => ids.includes(p.id)))
            .map((f) => ({
              value: f.id,
              label: path(f.id)
                .map((i) => i.name)
                .join(" / "),
            })),
        ],
      });
      if (dest)
        return change(
          { action, ids, parent: dest === "root" ? null : dest },
          tr("Items moved"),
        );
    }
    if (action === "delete") {
      const only = group.every((i) => i.kind === "folder");
      if (
        await modal({
          title: only ? tr("Delete folder?") : tr("Delete permanently?"),
          message:
            (group.length === 1
              ? "“" + first.name + "”"
              : group.length + " " + tr("items")) +
            ". " +
            (only
              ? tr("Contents will move to the parent folder.")
              : tr(
                  "Selected artifacts and all versions will also be deleted from the chat. Contents of deleted folders move up one level. This cannot be undone.",
                )),
          action: tr("Delete"),
          danger: true,
        })
      )
        await change({ action, ids }, tr("Deletion complete"));
    }
  }
  function actions(i: Entry) {
    const options = [
      ["rename", tr("Rename")],
      ["move", tr("Move to")],
      ["tags", tr("Manage tags")],
      [
        "star",
        i.starred ? tr("Remove from favorites") : tr("Add to favorites"),
      ],
    ];
    if (i.chat&&!i.mediaId) options.unshift(["share", tr("Share and publish")]);
    if (i.version) options.push(["versions", tr("Version history")]);
    if (i.mediaId||i.kind === "image" || i.kind === "file")
      options.push(["download", tr("Download")]);
    if (i.chat) options.unshift(["origin", tr("Open original chat")]);
    if(i.kind==="image") options.unshift(["reference",tr("Use as reference")]);
    options.push(["delete", tr("Delete")]);
    return options.map(([id, label]) => ({
      id,
      label,
      checked: id === "star" ? !!i.starred : undefined,
      run: () => act(id, [i]),
    }));
  }
  function drop(id: string | null) {
    return {
      onDragOver: (e: React.DragEvent) => {
        if (
          e.dataTransfer.types.includes("application/x-forma") ||
          e.dataTransfer.types.includes("Files")
        ) {
          e.preventDefault();
          hover(id || "root");
        }
      },
      onDragLeave: () => hover(undefined),
      onDrop: (e: React.DragEvent) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          hover(undefined);
          void importFiles(Array.from(e.dataTransfer.files), id);
          return;
        }
        const raw = e.dataTransfer.getData("application/x-forma");
        hover(undefined);
        if (!raw) return;
        e.preventDefault();
        e.stopPropagation();
        const ids = raw.split(",").filter((key) => map.has(key));
        if (ids.length)
          void change({ action: "move", ids, parent: id }, tr("Items moved"));
      },
    };
  }
  function toggle(id: string) {
    select(
      selected.includes(id)
        ? selected.filter((v) => v !== id)
        : [...selected, id],
    );
  }
  function newArtifact(event: React.MouseEvent<HTMLButtonElement>) {
    const anchor = event.currentTarget;
    const rect = anchor.getBoundingClientRect();
    openActions({currentTarget: anchor, clientX: rect.left, clientY: rect.bottom + 6}, [
      {id:"document", label:tr("Document"), run:()=>createDocument("doc")},
      {id:"slides",label:tr("Presentation"),run:()=>createDocument("slides")},
      {id:"whiteboard",label:tr("Whiteboard"),run:()=>createDocument("whiteboard")},
      {id:"todo",label:tr("List"),run:()=>createDocument("todo")},
      {id:"sheet",label:tr("Spreadsheet"),run:()=>createDocument("sheet")},
      {id:"react", label:tr("Website"), run:()=>createDocument("website")},
      {id:"style",label:tr("Image style"),run:createStyle},
      {id:"knowledge", label:tr("Knowledge base"), run:createKnowledge},
      {id:"persona", label:tr("Persona"), run:createPersona},
      {id:"folder", label:tr("New folder"), run:create},
      {id:"upload", label:tr("Upload files"), run:()=>fileInput.current?.click()},
    ]);
  }
  const emptyKind = !query && !star && !published && !tag && kind;
  return (
    <article
      ref={surface}
      className="drive"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        void importFiles(Array.from(e.dataTransfer.files), parent);
      }}
    >
      <div className="driveHeading">
        <h1>{tr("Artifacts")}</h1>
        <input
          hidden
          type="file"
          multiple
          ref={fileInput}
          accept=".txt,.md,.csv,.tsv,.xlsx,.json,.jsonl,.docx,.odt,.pptx,.pdf,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            void importFiles(Array.from(e.currentTarget.files || []), parent);
            e.currentTarget.value = "";
          }}
        />
        <button className="dark" aria-haspopup="menu" onClick={newArtifact}>
          <Plus />{tr("New")}
        </button>
      </div>
      <div className="driveSearch">
        <Search />
        <input
          maxLength={300}
          aria-label={tr("Search artifacts")}
          type="search"
          placeholder={tr("Search by name, tag or content")}
          value={query}
          onChange={(e) => {
            changeFilters({ query: e.target.value });
            select([]);
          }}
        />
      </div>
      <div className="driveTools">
        <label className="driveProjectFilter" data-active={!!project}>
          <FolderKanban aria-hidden="true"/>
          <span>{projects.find(p=>p.id===project)?.name || tr("All projects")}</span>
          <ChevronDown aria-hidden="true"/>
          <select aria-label={tr("Filter by project")} value={project??""}
            onChange={e=>filterProject(e.target.value||undefined)}>
            <option value="">{tr("All projects")}</option>
            {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button
          aria-pressed={star}
          onClick={() => {
            changeFilters({ star: !star });
            select([]);
          }}
        >
          <Star />
          {tr("Favorites")}
        </button>
        <button
          aria-pressed={published}
          onClick={() => {
            changeFilters({ published: !published });
            select([]);
          }}
        >
          <Globe />
          {tr("Published items")}
        </button>
        <button
          aria-pressed={!!kind}
          onClick={async () => {
            const v = await modal({
              title: tr("Artifact type"),
              action: tr("Close"),
              current: kind,
              choices: [
                { value: "", label: tr("All types") },
                ...Object.entries(kinds).map(([value, label]) => ({
                  value,
                  label,
                })),
              ],
            });
            if (v !== null) {
              changeFilters({ kind: v });
              select([]);
            }
          }}
        >
          <Files />
          {kinds[kind as keyof typeof kinds] || tr("Type")}
        </button>
        <button
          aria-pressed={!!tag}
          onClick={async () => {
            if (!tags.length) {
              await modal({
                title: "Tags",
                message: tr(
                  "Open an item’s menu and choose Manage tags to create your first tag.",
                ),
                action: tr("Got it"),
              });
              return;
            }
            const v = await modal({
              title: tr("Filter by tag"),
              current: tag,
              action: tr("Close"),
              choices: [
                { value: "", label: tr("All tags") },
                ...tags.map((t) => ({ value: t, label: t })),
              ],
            });
            if (v !== null) {
              changeFilters({ tag: v });
              select([]);
            }
          }}
        >
          <Tag />
          {tag || "Tags"}
        </button>
        {searching && (
          <button onClick={()=>{filterProject();reset()}} aria-label={tr("Clear filters")}>
            <X />
          </button>
        )}
        <div className="driveView">
          {media}
          <button
            title={tr("Copy link to this view")}
            aria-label={tr("Copy link to this view")}
            onClick={async () => {
              const link =
                location.origin + location.pathname + location.search;
              try {
                if (!(await copyValue(link))) return;
                notify(tr("Private link copied"));
              } catch {
                await modal({
                  title: tr("Private link"),
                  message: link,
                  action: tr("Close"),
                });
              }
            }}
          >
            <Link2 />
          </button>
          <button
            title={tr("Sort by name")}
            aria-label={tr("Sort by name")}
            aria-pressed={sorted}
            onClick={() => changeFilters({ sorted: !sorted })}
          >
            <ArrowDownAZ />
          </button>
          <button
            aria-label={tr("Grid")}
            aria-pressed={!list}
            onClick={() => changeFilters({ list: false })}
          >
            <LayoutGrid />
          </button>
          <button
            aria-label={tr("List")}
            aria-pressed={list}
            onClick={() => changeFilters({ list: true })}
          >
            <List />
          </button>
        </div>
      </div>
      <div className="driveTrail">
        <button
          {...drop(null)}
          data-over={over === "root"}
          onClick={() => enter(null)}
        >
          {tr("My artifacts")}
        </button>
        {trail.map((i) => (
          <div key={i.id}>
            <ChevronRight />
            <button
              data-over={over === i.id}
              {...drop(i.id)}
              onClick={() => enter(i.id)}
            >
              {i.name}
            </button>
          </div>
        ))}
      </div>
      {chosen.length > 0 && (
        <div className="driveSelection">
          <button aria-label={tr("Deselect")} onClick={() => select([])}>
            <X />
          </button>
          <strong>
            {chosen.length}{" "}
            {chosen.length > 1 ? tr("selected items") : tr("selected")}
          </strong>
          {(
            [
              ["move", tr("Move"), FolderInput],
              ["tags", "Tags", Tag],
              ["star", tr("Favorite"), Star],
              ["delete", tr("Delete"), Trash2],
            ] as const
          ).map(([a, label, Icon]) => (
            <button
              key={a}
              title={label}
              aria-label={label + " " + tr("selection")}
              onClick={() => act(a, chosen)}
            >
              <Icon />
            </button>
          ))}
        </div>
      )}
      {loading ? (
        <p>{tr("Loading artifacts…")}</p>
      ) : !shown.length ? (
        <div className="driveEmpty">
          {emptyKind === "knowledge" ? <BookOpen /> : <Files />}
          <h2>{emptyKind === "knowledge" ? tr("Build a knowledge base")
            : emptyKind === "persona" ? tr("Create a character or an expert")
            : searching ? tr("No results") : parent ? tr("Empty folder") : tr("All your artifacts in one place")}</h2>
          <p>{emptyKind === "knowledge" ? tr("Connect notes, facts and sources. Choose which chats and projects can use them.")
            : emptyKind === "persona" ? tr("Define a voice, save versions and start a dedicated chat.")
            : searching ? tr("Try another search or clear the filters.")
            : tr("Create an artifact or drop files here to get started.")}</p>
          {emptyKind === "knowledge" ? <button onClick={createKnowledge}>{tr("New knowledge base")}</button>
            : searching && !emptyKind ? <button onClick={()=>{filterProject();reset()}}>{tr("Clear filters")}</button>
            : <button onClick={newArtifact} aria-haspopup="menu">{tr("New artifact")}</button>}
        </div>
      ) : (
        groups.map(
          (group, n) =>
            group.length > 0 && (
              <section key={n}>
                <h3>
                  {n ? tr("Artifacts") : tr("Folders")}{" "}
                  <small>{group.length}</small>
                </h3>
                <div className={"driveGrid" + (list ? " asList" : "")}>
                  {group.map((i, j) => {
                    const Icon = icons[i.kind],
                      checked = selected.includes(i.id),
                      isFolder = i.kind === "folder";
                    const location = searching
                      ? path(i.parent)
                          .map((x) => x.name)
                          .join(" / ")
                      : "";
                    const count = counts.get(i.id) ?? 0;
                    const name = <><strong title={i.name}>{i.name}</strong>
                      {isFolder && <small>{count === 0 ? tr("Empty folder") : count === 1 ? tr("1 item") : count+" "+tr("items")}</small>}
                    </>;
                    return (
                      <motion.div
                        key={i.id}
                        {...reveal(j)}
                        className={"driveTile dt-" + i.kind}
                        data-checked={checked}
                        data-over={over === i.id}
                        {...contextActions(() => actions(i))}
                        {...(isFolder ? drop(i.id) : {})}
                      >
                        <div
                          className="tileContent"
                          draggable
                          onDragEnd={() => hover(undefined)}
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              "application/x-forma",
                              (checked ? selected : [i.id]).join(","),
                            );
                            if(i.kind==="file"&&(!checked||selected.length===1)){
                              e.dataTransfer.setData("application/x-forma-file",i.id);
                              e.dataTransfer.effectAllowed="copyMove";
                            }else e.dataTransfer.effectAllowed = "move";
                          }}
                        >
                          <div className="tileHead">
                            <button
                              title={tr("Select") + " " + i.name}
                              aria-label={tr("Select") + " " + i.name}
                              aria-pressed={checked}
                              className="tileCheck"
                              onClick={() => toggle(i.id)}
                            >
                              {checked ? <Check /> : isFolder ? <FolderMark/> : <Icon />}
                            </button>
                            {i.kind === "file" ? (
                              <FileAnchor
                                className="tileName"
                                href={"/files/" + i.id}
                                download={i.name}
                              >
                                {name}
                              </FileAnchor>
                            ) : (
                              <button
                                className="tileName"
                                onClick={() =>
                                  isFolder ? enter(i.id) : open(i)
                                }
                              >
                                {name}
                              </button>
                            )}
                            <button
                              className="tileStar"
                              aria-pressed={i.starred}
                              aria-label={tr("Favorite") + " " + i.name}
                              onClick={() => act("star", [i])}
                            >
                              <Star />
                            </button>
                            <button
                              aria-label={tr("Options for") + " " + i.name}
                              onClick={(e) => openActions(e, actions(i))}
                            >
                              <Ellipsis />
                            </button>
                          </div>
                          {!isFolder &&
                            !list &&
                            (i.kind === "file" ? (
                              <FileAnchor
                                className="tilePreview"
                                aria-label={tr("Download") + " " + i.name}
                                download={i.name}
                                href={"/files/" + i.id}
                              >
                                {i.preview}
                              </FileAnchor>
                            ) : (
                              <button
                                className="tilePreview"
                                aria-label={tr("Preview") + " " + i.name}
                                onClick={() => open(i)}
                              >
                                {i.kind==="video"?<video muted playsInline preload="metadata" src={"/videos/"+i.mediaId+"#t=0.1"}/>:i.kind==="music"?<span className="musicCover"><Music2/>{Array.from({length:40},(_,n)=><i key={n} style={{height:(12+i.id.charCodeAt(n%i.id.length)*13%50)+"%"}}/>)}</span>:i.kind==="style"?<span className="styleTile"><Palette/><img alt="" loading="lazy" src={"/image-styles/"+i.id+"/"+i.version+"/cover"} onError={e=>e.currentTarget.hidden=true}/></span>:i.kind === "knowledge" ? (
                                  <span className="knowledgeCover">
                                    <strong><BookOpen/>{tr("Knowledge base")}</strong>
                                    <small>{i.entryCount ?? 0} {i.entryCount === 1 ? tr("entry") : tr("entries")}</small>
                                    {i.topics?.map((name,index)=><span key={index}>{name}</span>)}
                                  </span>
                                ) : i.kind==="todo"?<span className="todoCover">{(i.preview||"").split("\n").slice(0,4).map((line,k)=><span key={k}>{line}</span>)}</span>:i.kind==="slides"?<span className="deckCover"><b>{i.preview?.split("\n")[0]||i.name}</b></span>:i.kind==="whiteboard"?<span className="boardCover">{(i.preview||i.name).split("\n").slice(0,4).map((s,j)=><span key={j}>{s}</span>)}</span>:i.kind==="sheet"?<span className="sheetCover">{Array.from({length:15},(_,j)=><span key={j}>{i.preview?.split("\n")[Math.floor(j/3)]?.split("\t")[j%3]||" "}</span>)}</span>:i.kind==="html"?<SiteCover key={i.event} item={i}/>:i.kind === "persona" ? (
                                  <><PersonaMark name={i.name} id={i.id} version={i.version}/><small>{i.mode==="expert"?tr("Expert"):tr("Character")}</small><span>{i.preview}</span></>
                                ) : i.kind === "image" ? (
                                  <img
                                    loading="lazy"
                                    draggable={false}
                                    src={"/image/" + i.id}
                                    alt={i.name}
                                  />
                                ) : (
                                  <span>{i.preview || i.name}</span>
                                )}
                              </button>
                            ))}
                          <div className="tileMeta">
                            {i.published && (
                              <button
                                className="liveArtifact"
                                onClick={() =>
                                  share(i.publishedImage??i.id, i.kind==="image"?undefined:i.version || undefined)
                                }
                              >
                                <Globe />
                                {tr("Public")}
                                {i.publicVersion
                                  ? " · v" + i.publicVersion
                                  : ""}
                              </button>
                            )}
                            {i.version ? (
                              <button onClick={() => act("versions", [i])}>
                                {tr("Version")} {i.version}
                              </button>
                            ) : i.kind === "image" ? (
                              <span>PNG</span>
                            ) : i.kind === "file" ? (
                              <span>
                                {i.name
                                  .split(".")
                                  .at(-1)
                                  ?.toUpperCase()
                                  .slice(0, 8)}
                              </span>
                            ) : null}
                            {i.tags.map((t) => (
                              <button
                                className="driveTag"
                                key={t}
                                onClick={() => {
                                  changeFilters({ tag: t });
                                  select([]);
                                }}
                              >
                                {t}
                              </button>
                            ))}
                            {location && (
                              <button onClick={() => enter(i.parent)}>
                                {location}
                                <ArrowUpRight />
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            ),
        )
      )}
      {editing && (
        <Tags
          items={editing}
          tags={tags}
          close={() => tagsFor(undefined)}
          save={async (add, remove) => {
            await change(
              { action: "tags", ids: editing.map((i) => i.id), add, remove },
              tr("Tags updated"),
            );
          }}
        />
      )}
      {uploading && (
        <div className="driveToast" role="status">
          {uploading}
        </div>
      )}
      {!uploading && notice && (
        <div role="status" className="driveToast">
          <Check />
          {notice}
        </div>
      )}
    </article>
  );
}
