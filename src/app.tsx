import {diagramPNG} from "./diagram-render"
import {boardFromDrawing} from "./diagram"
import {sheetValues,type TableActions} from "./table-data";
import {ListChecks} from "lucide-react";
import {todoBlock} from "./todo";
import {Collaboration} from "./live";
import {GalleryHorizontal} from "lucide-react";
import {deckBlock,composeDeck} from "./deck";
import {Presentation} from "lucide-react";
import {boardSchema,boardBlock} from "./whiteboard";
import {sheetBlock} from "./sheet";
import {Sheet as SheetIcon} from "lucide-react";
import {useSendGesture} from "./send-gesture";
import {RenderMeter,RenderProgress,stepPercent} from "./render-progress";
import {wantsMusic} from "./music-intent";
import {MediaEditor} from "./media-editor";
import {Film as MediaFilm,Music2} from "lucide-react";
import {wantsVideo} from "./video-intent";
import {Video as VideoIcon} from "lucide-react";
import {editMentions,mentionAt,insertMention,foldName} from "./mentions";
import {type Choice,MentionList,MentionHighlights} from "./mention-list";
import {findImages,useArtifactImages} from "./reference-picker";
import {bindingsFor,mentionRanges,type ImageArtifact} from "./artifact-references";
import {imageHistories} from "./image-history";
import {useImageViewport} from "./image-viewport";
import {StyleEditor,type StyleDraft} from "./style-ui";
import {formaMark} from "./forma-mark";
import {KnowledgeEditor} from "./knowledge-ui";
import {PersonaMark} from "./persona-mark";
import type {PersonaChoice} from "./personas";
import {PersonaEditor} from "./persona-editor";
import {ContactRound} from "lucide-react";
import {ModelSelect} from "./model-select"

import {MusicStudio} from "./music-ui";
import { VideoMessage } from "./video-studio";
import { MediaButton, useVideoNotifications } from "./media-ui";
import { FileFan } from "./file-fan";
import { uploadBytes } from "./ingestion";
import { contextActions, openActions, copyValue } from "./action-menu";
import { SkillMenu } from "./skills-ui";
import { reactStarter, projectPrefix } from "./web-project";
import { ImageLab, type ImagePanel } from "./image-lab";
import { CitationScope } from "./citations";
import { ContextMeter } from "./context-meter";
import { FileAnchor } from "./pdf-link";
import { FocusPreview } from "./focus-preview";
import { McpMenu } from "./mcp-ui";
import { failureHint, legacyFailure } from "./response-failure";
import { RotateCcw } from "lucide-react";
import {
  restoreOutbox,
  storeOutbox,
  retryTransport,
  checkedFetch,
  checkResponse,
  transmit,
  type Turn,
  type Unsent,
} from "./delivery";
import { AnswerActivity, duration, type LiveActivity } from "./answer-activity-ui";
import { applyTheme } from "./appearance";
import { ImageDownload } from "./image-download";
import { language } from "./i18n";
import { tr } from "./i18n";
import {
  address,
  parseAddress,
  emptyDrive,
  preview,
  type SettingsTab,
  type WorkspacePage,
} from "./routes";
import { useWorkspaceHistory } from "./history";
import { WebNavigation } from "./web";
import { DataView } from "./charts";
import { Find, Starters, WebMode, Sources, type Hit } from "./find";
import { Search } from "lucide-react";
import { AppControls, useNetwork, Offline } from "./pwa";
import { Share, type Target } from "./share";
import { Share2, Link2 } from "lucide-react";
import { trackedUpload, validUpload } from "./ingestion";
import { v7 } from "uuid";
import { Choices } from "./choices";
import { AccessForm, type Access, type User } from "./access";
import { Settings } from "./settings";
import { Settings as SettingsIcon, Brain } from "lucide-react";
import { Drive } from "./drive-ui";
import { type ImageOptions } from "./image-options";
import { EffortControl, legacyEfforts, type Effort } from "./effort";
import { motion, AnimatePresence } from "motion/react";
import {
  MotionRoot,
  useScreenTransition,
  Activity,
  ArtifactBody,
  Selection,
  fade,
  rise,
  useQuiet,
  transition,
} from "./motion";
import { toolPreview } from "./answer-activity";
import { ActivityShortcut, MessageActions } from "./message-actions";
import { pageBlock } from "./web";
import {
  CodeXml,
  PanelRight,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Plus,
} from "lucide-react";
import { modal, showError, Attachment } from "./dialog";
import FingerprintJS from "@fingerprintjs/fingerprintjs";
import { Virtuoso } from "react-virtuoso";
import { ResponseUI } from "./response-ui";
import { responseText, type UIResponse } from "./response-text";

import {
  MessageCircleDashed,
  Timer,
  FileText,
  Ellipsis,
  Trash2,
} from "lucide-react";
import { DocumentPanel, type Revision } from "./document";
type Chat = {
 personaId?:string;groupSize?:number;participantNames?:string;
  personaName?:string; personaGreeting?:string; personaVersion?:number;
  throughEvent?: string | null;
  summaryBytes?: number | null;
  id: string;
  title?: string;
  titlePending?: boolean;
  responding?: boolean;
  progress?: LiveActivity["log"];
  receivedAt?: number;
  project?: string;
  expires?: number;
};
import { ProjectForm, ProjectIndex, type Project } from "./projects";
import { Folders, Settings2, NotebookText, FolderInput } from "lucide-react";
const post = async (path: string, body: unknown) => {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
};
async function session() {
  let fingerprint = "unavailable";
  try {
    fingerprint = (
      await (await FingerprintJS.load({ monitoring: false })).get()
    ).visitorId;
  } catch {}
  const legacy = legacyEfforts();
  const data = await post("/session", { fingerprint, legacy });
  applyTheme(data.theme);
  if (data.efforts)
    try {
      for (const { model } of legacy)
        if (Object.hasOwn(data.efforts, model))
          localStorage.removeItem("forma.effort." + model);
    } catch {}
  return data;
}
import React, { useState as state, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  ThreadPrimitive,
} from "@assistant-ui/react";
import {
  PanelLeft,
  Paperclip,
  Menu,
  SquarePen,
  Square,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  Download,
  X,
  Brush,
  Folder,
  ImagePlus,
  Undo2,
  Layers,
  Box,
} from "lucide-react";
import { Stage, Layer, Line, Image as MaskImage } from "react-konva";

import "@fontsource-variable/manrope";
import "./style.css";
import "./mobile.css";
import "./artifacts.css";
import "./projects.css";
import "./temporary.css";
import "./workspace.css";
import "./themes.css";
import { DeliveryButton } from "./delivery-button";
import {MessageEdit,MessageTools} from "./message-edit";
import { MessageQueue } from "./message-queue";
import "./composer.css";
import { ImageOptionsBar, Picture } from "./image-ui";
import { Redo2, Eraser, Eye, SendHorizontal } from "lucide-react";
type FileInfo = { id: string; name: string; event: string; chat: string };
function FileLink({ item }: { item: FileInfo }) {
  return (
    <FileAnchor
      draggable onDragStart={e=>{e.dataTransfer.setData("application/x-forma-file",item.id);e.dataTransfer.effectAllowed="copy"}}
      className="fileLink"
      href={"/files/" + item.id}
      download={item.name}
    >
      <FileText />
      <span title={item.name}>{item.name}</span>
      {/\.pdf$/i.test(item.name) ? <Eye /> : <Download />}
    </FileAnchor>
  );
}
type Row = {
  questionState?: string;
 speaker?:string;speakerId?:string;speakerVersion?:number;
  variantGroup?: string;
  variationRoot?: string;
  mediaRoot?:string;
  mediaState?:string; mediaProgress?:number;
  video?: string;
  music?: string;
  rating?: number;
  ratingReason?: import("./feedback").Reason;
  id: string;
  chat: string;
  body: string;
  role: "user" | "assistant";
  image?: string;
  parent?: string;
  status: string;
  step?: number;
  steps?: number;
  doc?: string;
  slides?: number;
  whiteboard?: number;
  todo?: number;
  sheet?: number;
  html?: number;
  version?: number;
  summary?: string;
  activity?: string;
  recipe?: string;
  delivery?: string;
  sources?: string;
};
const mobileQuery =
  "(max-width:760px), (pointer:coarse) and (max-height:500px) and (max-width:960px)";
const url = (id: string) => "/image/" + id;
const pending = (r: Row) => ["queued", "running"].includes(r.status);
async function upload(blob: Blob, chat: string) {
  const data = new FormData();
  data.append("chat", chat);
  data.append("image", blob, "image.png");
  const res = await fetch("/upload", { method: "POST", body: data });
  if (!res.ok)
    throw Error(tr("Check the image format and size (up to 14 MB)."));
  return (await res.json()).id;
}
function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" fill="var(--mark, #74265f)">
      {formaMark.map(d=><path key={d} d={d}/>)}
    </svg>
  );
}
function Canvas({
  removeVersion,
  temporary,
  row,
  rows,
  open,
  choose,
  refresh,
}: {
  removeVersion:(id:string)=>void;
  temporary: boolean;
  row: Row;
  rows: Row[];
  open: (r?: Row) => void;
  choose: (mask?: string) => void;
  refresh: () => Promise<Row[]>;
}) {
  const [smart, setSmart] = state<HTMLImageElement|HTMLCanvasElement>();
  const [lines, set] = state<number[][]>([]),
    [size, resize] = state([0, 0]),
    [brush, width] = state(32);
  const selected = !!smart || !!lines.length;
  const [eraser, erase] = state(false),
    [redo, restore] = state<number[][]>([]),
    [instruction, describe] = state(""),
    [saving, save] = state(false),
    [original, peek] = state(false);
  const [jobId, track] = state<string>(
    () =>
      rows.findLast(
        (r) => r.chat === row.chat && r.parent === row.image && pending(r),
      )?.id ?? "",
  );
  const [compare, split] = state(false),
    [fraction, move] = state(50);
  const job = jobId ? rows.find((r) => r.id === jobId) : undefined;
  const working = saving || (!!jobId && (!job || pending(job)));
  useEffect(() => {
    if (job?.status === "done" && job.image) open(job);
  }, [job?.id, job?.status]);
  useEffect(() => {
    if (!jobId || job) return;
    const timer = setInterval(() => void refresh().catch(() => {}), 1800);
    return () => clearInterval(timer);
  }, [jobId, job]);
  const drawing = useRef(false),
    stage = useRef<any>(null),
    img = useRef<HTMLImageElement>(null);
  function measureImage() {
    const image=img.current;
    if(!image?.width||!image.height)return;
    const {width,height}=image;
    resize(prev=>prev[0]===width&&prev[1]===height?prev:[width,height]);
  }
  useEffect(() => {
    const observer = new ResizeObserver(measureImage);
    observer.observe(img.current!);
    window.addEventListener("resize",measureImage);
    return () => {observer.disconnect();window.removeEventListener("resize",measureImage)};
  }, []);
  const recipe =
    row.recipe ??
    rows.find((r) => r.chat === row.chat && r.image === row.image && r.recipe)
      ?.recipe;
  const params: import("./images").Task | undefined = recipe
    ? JSON.parse(recipe)
    : undefined;
  const [panel,setPanel]=state<ImagePanel>(params?.plate?"layers":undefined);
  const [plane,mountPlane]=state<HTMLDivElement|null>(null);
  useEffect(measureImage,[compare,panel]);
  const [baseline,setBaseline]=state<string>();
  const viewport=useImageViewport(()=>{
    if(drawing.current){drawing.current=false;set(prev=>prev.slice(0,-1))}
  });
  const margins = baseline && baseline!==row.parent ? undefined : params?.margins;
  const naturalW = img.current?.naturalWidth || 1,
    naturalH = img.current?.naturalHeight || 1;
  const versions = React.useMemo(() => imageHistories(rows.filter(r=>r.chat===row.chat)).find(group=>group.some(v=>v.image===row.image))??[row], [rows,row]);
  const before=versions.find(v=>v.image===baseline)?.image??versions.find(v=>v.image===row.parent)?.image??versions.find(v=>v.image!==row.image)?.image;
  useEffect(()=>{if(!before)split(false)},[before]);
  async function apply(toChat = false) {
    if (working || compare || !size[0] || (!toChat && !instruction.trim()))
      return;
    save(true);
    try {
      if (lines.some((l) => l[0] < 0)) {
        const bitmap = stage.current.toCanvas();
        const pixels = bitmap
          .getContext("2d")
          .getImageData(0, 0, bitmap.width, bitmap.height).data;
        if (!pixels.some((v: number, i: number) => i % 4 === 3 && v > 55)) {
          setSmart(undefined);
          set([]);
          restore([]);
          erase(false);
          throw Error(
            tr("Selection cleared. Mark a new area or edit the entire image."),
          );
        }
      }
      const mask = selected
        ? await upload(
            await stage.current.toBlob({
              pixelRatio: Math.min(
                4,
                (img.current?.naturalWidth || size[0]) / size[0],
              ),
            }),
            row.chat,
          )
        : undefined;
      if (!stage.current) return;
      if (toChat) {
        choose(mask);
        return;
      }
      const result = await post("/image-edits", {
        chat: row.chat,
        image: row.image,
        mask,
        instruction: instruction.trim(),
      });
      track(result.id);
      await refresh();
    } catch (e) {
      void showError(e);
    } finally {
      save(false);
    }
  }
  return (
    <ArtifactBody className="imageStudio">
      <header>
        {before && (
          <button
            className="compareButton"
            aria-label={compare ? tr("Edit") : tr("Compare")}
            aria-pressed={compare}
            disabled={working}
            onClick={() => {
              viewport.hand(false);split(!compare);
              move(50);
            }}
          >
            <Eye />
            <span>{compare ? tr("Edit") : tr("Compare")}</span>
          </button>
        )}
        <small>
          {size[0]
            ? img.current?.naturalWidth + " × " + img.current?.naturalHeight
            : ""}
        </small>
        {!compare&&<div className="generationActions">
          <button disabled={working} title={tr("Generate with references")} aria-pressed={panel==="references"} onClick={()=>setPanel(panel==="references"?undefined:"references")}>{tr("References")}</button>
          {params&&!params.cutout&&!params.composite&&!params.upscale&&<button disabled={working} title={tr("Generation settings")} aria-pressed={panel==="repeat"} onClick={()=>setPanel(panel==="repeat"?undefined:"repeat")}>{tr("Regenerate")}</button>}
        </div>}
        <ImageDownload id={row.image!} />
      </header>
      <div className="imageWorkspace" data-tool={compare?undefined:panel}><div className="surface" {...viewport.bind} data-working={working}>
        {viewport.controls}
        <div
          className="drawing" ref={mountPlane}
          data-preview={original || compare}
          style={{ transform: `translate(${viewport.view.x}px,${viewport.view.y}px) scale(${viewport.view.z})`, "--brush": brush + "px" } as React.CSSProperties}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty(
              "--x",
              (e.clientX - box.left) / viewport.view.z + "px",
            );
            e.currentTarget.style.setProperty(
              "--y",
              (e.clientY - box.top) / viewport.view.z + "px",
            );
          }}
        >
          <img ref={img} onLoad={measureImage} src={url(row.image!)} alt={row.body} />
          <Stage
            ref={stage}
            width={size[0]}
            height={size[1]}
            style={{
              position: "absolute",
              inset: 0,
              opacity: original || compare || panel==="expand" || panel==="colors" ? 0 : 0.68,
            }}
            onPointerDown={(e) => {
              if (panel || viewport.pan || e.evt.button!==0 || original || working || compare || (!selected && eraser))
                return;
              drawing.current = true;
              restore([]);
              const { x, y } = e.target.getStage()!.getPointerPosition()!;
              if (size[0] && size[1])
                set([
                  ...lines,
                  [
                    (eraser ? -brush : brush) / size[0],
                    x / size[0],
                    y / size[1],
                    x / size[0],
                    y / size[1],
                  ],
                ]);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const { x, y } = e.target.getStage()!.getPointerPosition()!;
              set((a) =>
                a.length
                  ? [
                      ...a.slice(0, -1),
                      [...a.at(-1)!, x / size[0], y / size[1]],
                    ]
                  : a,
              );
            }}
            onPointerCancel={() => (drawing.current = false)}
            onPointerUp={() => (drawing.current = false)}
            onPointerLeave={() => (drawing.current = false)}
          >
            <Layer>
              {smart && (
                <MaskImage image={smart} width={size[0]} height={size[1]} />
              )}
              {lines.map(([w, ...points], i) => (
                <Line
                  key={i}
                  points={points.map((v, j) => v * size[j % 2])}
                  stroke="#7664ff"
                  opacity={1}
                  globalCompositeOperation={
                    w < 0 ? "destination-out" : "source-over"
                  }
                  strokeWidth={Math.abs(w) * size[0]}
                  lineCap="round"
                  lineJoin="round"
                />
              ))}
            </Layer>
          </Stage>
          {compare && before && (
            <section className="comparator">
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "#e6e6e6",
                  clipPath: "inset(0 " + (100 - fraction) + "% 0 0)",
                }}
              >
                <img
                  src={url(before)}
                  alt={tr("Before")}
                  style={
                    margins
                      ? {
                          left: (margins.left / naturalW) * 100 + "%",
                          top: (margins.top / naturalH) * 100 + "%",
                          width:
                            (1 - (margins.left + margins.right) / naturalW) *
                              100 +
                            "%",
                          height:
                            (1 - (margins.top + margins.bottom) / naturalH) *
                              100 +
                            "%",
                        }
                      : { objectFit: "contain" }
                  }
                />
              </div>
              <span style={{ left: fraction + "%" }} />
              <b>{tr("Before")}</b>
              <b>{tr("After")}</b>
              <input
                type="range"
                aria-label={tr("Compare before and after")}
                min={0}
                max={100}
                value={fraction}
                onChange={(e) => move(+e.target.value)}
              />
            </section>
          )}
        </div>
        {working && (
          <div className="editProgress">
            <RenderMeter percent={stepPercent(job?.step,job?.steps)}
              label={
                saving
                  ? tr("Preparing…")
                  : job?.status === "running"
                    ? job.steps && job.step!=null
                      ? tr("Step") +
                        " " +
                        job.step +
                        " " +
                        tr("of") +
                        " " +
                        job.steps
                      : tr("Editing image")
                    : tr("Queued")
              }
            />
            {jobId && !saving && (
              <button
                onClick={async () => {
                  try {
                    await post("/cancel/" + jobId, {});
                    await refresh();
                  } catch (e) {
                    void showError(e);
                  }
                }}
              >
                {tr("Cancel")}
              </button>
            )}
          </div>
        )}
      </div>
        <ImageLab
          shown={!compare}
          plane={plane} frameView={viewport.frame}
          panel={panel}
          tab={next=>{viewport.hand(false);if(next==="expand"||panel==="expand")viewport.fit();setPanel(next)}}
          brushControls={<>
            <button title={tr("Brush")} aria-label={tr("Brush")} aria-pressed={!viewport.pan&&!panel&&!eraser} onClick={()=>{setPanel(undefined);viewport.hand(false);erase(false)}}><Brush/></button>
            <button title={tr("Eraser")} aria-label={tr("Eraser")} disabled={!selected} aria-pressed={!viewport.pan&&!panel&&eraser} onClick={()=>{setPanel(undefined);viewport.hand(false);erase(true)}}><Eraser/></button>
          </>}
          applyStyle={temporary?undefined:(value)=>describe(prev=>[prev,value].filter(Boolean).join("\n"))}
          chat={row.chat}
          image={row.image!}
          recipe={recipe}
          disabled={working || !size[0] || compare}
          dimensions={() => [
            img.current?.naturalWidth || 1,
            img.current?.naturalHeight || 1,
          ]}
          upload={upload}
          mask={async () => {
            if (!selected) return;
            const blob: Blob = await stage.current.toBlob({
              pixelRatio: Math.min(
                4,
                (img.current?.naturalWidth || size[0]) / size[0],
              ),
            });
            return blob;
          }}
          clearSelection={()=>{setSmart(undefined);set([]);restore([]);erase(false)}}
          hasSelection={selected}
          acceptMask={(bitmap) => {
            setSmart(bitmap);
            set([]);
            restore([]);
            erase(false);
          }}
          run={async (body) => {
            const result = await post("/studio/run", {
              chat: row.chat,
              image: row.image,
              ...body,
            });
            track(result.id);
            await refresh();
          }}
        />
      </div>
      {!compare && !panel && (
        <footer className="brushBar" inert={working}>
          <input
            aria-label={tr("Brush")}
            type="range"
            min="4"
            max="110"
            value={brush}
            onChange={(e) => width(+e.target.value)}
          />
          <button
            aria-label={tr("Undo")}
            title={tr("Undo")}
            disabled={!lines.length}
            onClick={() => {
              restore([...redo, lines.at(-1)!]);
              set(lines.slice(0, -1));
              if (lines.length === 1) erase(false);
            }}
          >
            <Undo2 />
          </button>
          <button
            aria-label={tr("Redo")}
            title={tr("Redo")}
            disabled={!redo.length}
            onClick={() => {
              set([...lines, redo.at(-1)!]);
              restore(redo.slice(0, -1));
            }}
          >
            <Redo2 />
          </button>
          <button
            aria-label={tr("Clear selection")}
            title={tr("Clear selection")}
            disabled={!selected}
            onClick={() => {
              restore([]);
              setSmart(undefined);
              set([]);
              erase(false);
            }}
          >
            <Trash2 />
          </button>
          <button
            aria-label={tr("Hide selection")}
            title={tr("Press and hold to hide the selection")}
            disabled={!selected}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              peek(true);
            }}
            onLostPointerCapture={() => peek(false)}
            onKeyDown={(e) => {
              if (e.key === " ") peek(true);
            }}
            onKeyUp={() => peek(false)}
            onBlur={() => peek(false)}
          >
            <Eye />
          </button>
        </footer>
      )}
      {versions.length > 1 && (
        <footer className="imageVersions">
          <Layers />
          {versions.map((v, i) => (
            <button
              key={v.id}
              aria-label={tr("Image") + " " + (i + 1)}
              title={
                v.parent
                  ? tr("Based on image") +
                    " " +
                    (versions.findIndex((x) => x.image === v.parent) + 1)
                  : tr("Image") + " " + (i + 1)
              }
              aria-pressed={v.image === row.image}
              disabled={working}
              {...contextActions(()=>[
                ...(v.image!==row.image||before?[{id:"compare",label:tr("Compare"),run:()=>{setBaseline(v.image===row.image?before:v.image);split(true);move(50);viewport.hand(false)}}]:[]),
                {id:"delete",label:tr("Delete version"),run:()=>removeVersion(v.image!)}
              ])}
              data-comparing={compare&&v.image===before}
              onClick={() => open(v)}
            >
              <img src={url(v.image!)} alt="" loading="lazy" />
            </button>
          ))}
        </footer>
      )}
      {job?.status === "failed" && (
        <p className="editFailure" role="alert">
          {job.body}
        </p>
      )}
      {job?.status === "cancelled" && (
        <p role="status">{tr("Edit canceled. Your selection was kept.")}</p>
      )}
      {!compare && !panel && (
        <div className="editField">
          <textarea
            disabled={working}
            maxLength={30000}
            aria-label={tr("Editing instructions")}
            placeholder={
              selected
                ? tr("What should change in the selection?")
                : tr("Describe a change or select an area…")
            }
            value={instruction}
            onChange={(e) => describe(e.target.value)}
            onKeyDown={(e) => {
              if (
                (e.ctrlKey || e.metaKey) &&
                e.key === "Enter" &&
                instruction.trim()
              )
                void apply();
            }}
          />
          <footer>
            <button
              className="useChat"
              title={tr("Bring this reference into the chat")}
              disabled={working || !size[0]}
              onClick={() => apply(true)}
            >
              <MessageSquare />
              {tr("Use in chat")}
            </button>
            <button
              className="dark"
              disabled={working || !instruction.trim() || !size[0]}
              onClick={() => apply()}
            >
              {working
                ? tr("Editing…")
                : selected
                  ? tr("Edit selection")
                  : tr("Edit image")}
              <SendHorizontal />
            </button>
          </footer>
        </div>
      )}
    </ArtifactBody>
  );
}
function App({
  user:initialUser,
  access,
  owner,
  ttl,
  preferredModel,
  efforts = {},
}: {
  user?: User;
  access: Access;
  owner: string;
  ttl: number;
  preferredModel?: string;
  efforts?: Record<string, Effort>;
}) {
  const quiet = useQuiet();
  const online = useNetwork();
  const [user,setUser]=state(initialUser);
  const [settings, configureUser] = state<SettingsTab>(),
    [learned, notifyMemory] = state("");
  useEffect(() => {
    if (!learned) return;
    const timer = setTimeout(() => notifyMemory(""), 5000);
    return () => clearTimeout(timer);
  }, [learned]);
  async function setModel(next: string) {
    try {
      await post("/preferences", { model: next });
      pick(next);
    } catch (e) {
      void showError(e);
    }
  }
  const [mediaEdit,setMediaEdit]=state<{id:string;version?:number}>();
  function openMedia(id:string,version?:number){
    setMediaEdit({id,version});
  }
  const [styleDraft,editStyle]=state<StyleDraft>();
  const [knowledgeId,editKnowledge]=state<{id:string;version?:number}>();
  const [personaEditor, editPersona] = state<{id?:string;version?:number}>();
  const [driveFolder, visitFolder] = state<string | null>(null);
  const [personas,setPersonas] = state<PersonaChoice[]>([]);
  const [mention,setMention] = state<PersonaChoice>();
  const [highlight,highlightPersona] = state(0);
  const [threads, threadsSet] = state<Chat[]>([]),
    [projects, projectsSet] = state<Project[]>([]),
    [project, projectSet] = state<string>(),
    [form, configure] = state<Partial<Project>>(),
    [temporary, temp] = state(false),
    [documentId, link] = state<string>(),
    [editor, setEditor] = state<Revision[]>(),
    [editorKey, nextEditor] = state(0),
    [version, versionSet] = state(0),
    [liveActivity, trackActivity] = state<LiveActivity>(),
    [explanation, explain] = state(""),
    [expandedActivity, inspectActivity] = state<string>();

  const [pendingFiles, queueFiles] = state<File[]>([]),
    [files, setFiles] = state<FileInfo[]>([]),
    [dragging, drag] = state(false),
    [uploadProgress, setUploadProgress] = state(""),
    [uploading, sendingFiles] = state(false);
  const chatRef = useRef("");
  const tableView=useRef<{chat:string;state:string}|null>(null);
  const [historyLimit, setHistoryLimit] = state(0);
  const [rows, set] = state<Row[]>([]),
    [chat, select] = state<string>(() => v7()),
    [models, list] = state<string[]>([]),
    [model, pick] = state(""),
    [view, page] = state("chat"),
    [side, toggle] = state(!matchMedia(mobileQuery).matches),
    [draft, type] = state(""),
    [creation, createImage] = state<ImageOptions>(),
    [image, attach] = state<string>(),
    [mask, mark] = state<string>(),
    [canvas, setCanvas] = state<Row>(),
    [panel, setPanel] = state(false),
    [titleHost, setTitleHost] = state<HTMLDivElement | null>(null),
    [expanded, expand] = state(false),
    [busy, wait] = state(""),
    [liveUI, showUI] = state<UIResponse>(),
    [stream, write] = state("");
  const [choices, setChoices] = state(efforts);
  const effort = Object.hasOwn(choices, model) ? choices[model] : "auto";
  async function setEffort(next: Effort) {
    await post("/preferences", { model, effort: next });
    setChoices((prev) => ({ ...prev, [model]: next }));
  }
  chatRef.current = chat;
  const draftKey=(id:string)=>"forma.composer."+owner+"."+id;
  useEffect(()=>{
    if(temporary)return;
    try{if(draft)localStorage.setItem(draftKey(chat),draft);else localStorage.removeItem(draftKey(chat))}catch{}
  },[draft,chat,temporary]);
  const sendGesture=useSendGesture(()=>void send());
  const area = useRef<HTMLTextAreaElement>(null),
    timeline = useRef<HTMLElement | null>(null);
  const trackScroller = React.useCallback(
    (node: HTMLElement | Window | null) => {
      timeline.current = node instanceof HTMLElement ? node : null;
    },
    [],
  );
  const [atEnd, markEnd] = state(true);
  const following = useRef(true);
  useEffect(() => {
    following.current = true;
    markEnd(true);
  }, [chat]);
  const followSize = React.useCallback(() => {
    if (following.current)
      requestAnimationFrame(() => {
        if (following.current) jumpToEnd();
      });
  }, []);
  const onBottom = React.useCallback((bottom: boolean) => {
    if (bottom) following.current = true;
    markEnd(bottom);
  }, []);
  function jumpToEnd() {
    const node = timeline.current;
    if (node) node.scrollTop = node.scrollHeight;
  }
  const [compact, setCompact] = state(matchMedia(mobileQuery).matches);
  useEffect(() => {
    const query = matchMedia(mobileQuery);
    const viewport = window.visualViewport;
    const root = document.documentElement;
    let frame = 0,
      timer = 0;
    const updateViewport = () => {
      const normalZoom = !viewport || Math.abs(viewport.scale - 1) < 0.03;
      const height = normalZoom && viewport ? viewport.height : innerHeight;
      const top = normalZoom && viewport ? Math.max(0, viewport.offsetTop) : 0;
      const keyboard =
        query.matches && normalZoom && innerHeight - height > 110;
      root.style.setProperty("--screen-height", height + "px");
      root.style.setProperty("--screen-top", top + "px");
      root.classList.toggle("short-screen", height < 540);
      root.classList.toggle("keyboard-open", keyboard);
    };
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateViewport);
    };
    const settle = () => {
      resize();
      clearTimeout(timer);
      timer = window.setTimeout(updateViewport, 400);
    };
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("pageshow", settle);
    document.addEventListener("focusin", settle);
    document.addEventListener("focusout", settle);
    const breakpoint = () => {
      setCompact(query.matches);
      toggle(!query.matches);
    };
    resize();
    query.addEventListener("change", breakpoint);
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      query.removeEventListener("change", breakpoint);
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      window.removeEventListener("pageshow", settle);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", settle);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    if (!compact || !side) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        toggle(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [compact, side]);
  React.useLayoutEffect(() => {
    const field = area.current;
    if (!field) return;
    field.style.height = "";
    if (draft) {
      field.style.height = "auto";
      field.style.height =
        Math.max(compact ? 46 : 54, field.scrollHeight) + "px";
    }
  }, [draft, compact, view, chat]);
  const dirty = useRef(false);
  const showingChat = useRef(true);
  showingChat.current = view === "chat";
  const inConversation = view==="chat" && rows.some(r=>r.chat===chat);
  const standalone = view === "artifacts" && !!(editor || canvas);
  const panelActive = panel && (standalone || (view === "chat" && !!(inConversation || editor || canvas)));
  const fullPanel = standalone || expanded;
  const [artifactSearch,searchArtifacts]=state("");
  useEffect(()=>{searchArtifacts("")},[chat,panelActive]);
  const [panelSize, setPanelSize] = state(48);
  const openingDoc = useRef<AbortController | null>(null);
  const restoreSidebar = useRef(false);
  function expose() {
    if (innerWidth < 1460) {
      if (!compact && side) restoreSidebar.current = true;
      toggle(false);
    }
    setPanel(true);
  }
  async function discard() {
    if (!dirty.current) return true;
    const ok = await modal({
      title: tr("Discard changes?"),
      message: tr("Your changes have not been saved."),
      action: tr("Discard"),
      danger: true,
    });
    if (ok) dirty.current = false;
    return !!ok;
  }
  function clearPanel() {
    if (restoreSidebar.current && !compact) toggle(true);
    restoreSidebar.current = false;
    dirty.current = false;
    edit(undefined);
    setCanvas(undefined);
    setPanel(false);
    expand(false);
  }
  async function closePanel() {
    if (!(await discard())) return;
    if (
      !temporary &&
      navigation.backIf(
        (prev) =>
          prev.startsWith("/workspace/artifacts") || prev === "/chat/" + chat,
      )
    )
      return;
    clearPanel();
  }
  async function browse() {
    if (!(await discard())) return;
    edit(undefined);
    setCanvas(undefined);
    expose();
  }
  async function open(row?: Row) {
    if (!row) {
      await closePanel();
      return;
    }
    if (!(await discard())) return;
    if (view !== "artifacts" && (row.chat !== chat || view !== "chat")) go(row.chat);
    edit(undefined);
    setCanvas(row);
    expose();
  }
  useEffect(() => {
    if (!panelActive) return;
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector("dialog[open],.bn-suggestion-menu")
      ) {
        if (expanded && !standalone) expand(false);
        else void closePanel();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [panelActive, expanded, standalone]);
  useVideoNotifications(owner);
  const [outbox, changeOutbox] = state(() => restoreOutbox(owner));
  const [attempt, retrying] = state(0);
  const [retryId, setRetryId] = state<string>();
  const [sendIssue, issue] = state<{
    chat: string;
    error: string;
    reply?: string;
  }>();
  useEffect(() => storeOutbox(owner, outbox), [outbox, owner]);
  const privateId = useRef<string | undefined>(undefined);
  privateId.current = temporary ? chat : undefined;
  async function refresh(): Promise<Row[]> {
    const requested = privateId.current;
    const r = await fetch("/workspace", {
      signal: AbortSignal.timeout(15000),
      headers: requested ? { "X-Temporary-Chat": requested } : {},
    });
    if (r.status === 401) {
      location.reload();
      return [];
    }
    if (!r.ok) throw Error(tr("Session unavailable"));
    const data = await r.json();
    if (requested !== privateId.current) return refresh();
    const ids = new Set(data.events.map((r: Row) => r.id));
    changeOutbox((prev) =>
      prev
        .filter(
          (x) =>
            !ids.has(x.turn.messageId) &&
            data.chats.some((c: Chat) => c.id === x.turn.chat),
        )
        .map((x) => ({ ...x, missing: true })),
    );
    const events = (data.events as Row[])
      .map((r) => {
        if (r.status !== "response_failed") return r;
        const log = JSON.parse(r.activity || "{}");
        if (log.failure) return r;
        const legacy = legacyFailure(r.body, log.elapsed ?? 0);
        return {
          ...r,
          body: legacy.text,
          activity: JSON.stringify({
            ...log,
            failed: true,
            failure: legacy.code,
          }),
        };
      })
      .filter(
        (r, i, list) =>
          r.status !== "response_failed" ||
          list.slice(i + 1).find((next) => next.chat === r.chat)?.role !==
            "assistant",
      );
    setPersonas(data.personas ?? []);
    setHistoryLimit(data.historyTokens);
    set(events);
    setFiles(data.files ?? []);
    threadsSet(
      data.chats.map((c: Chat) =>
        c.progress ? { ...c, receivedAt: performance.now() } : c,
      ),
    );
    projectsSet(data.projects);
    return events;
  }
  useEffect(() => {
    if (!online) return;
    void refresh()
      .then(() => loadedSet(true))
      .catch(showError);
    if (model) return;
    fetch("/models")
      .then((r) => r.json())
      .then((m) => {
        list(m);
        pick(
          preferredModel && m.includes(preferredModel)
            ? preferredModel
            : m[0] || "",
        );
      })
      .catch(() => {});
  }, [online]);
  useEffect(() => {
    if (
      online &&
      (rows.some(pending) || rows.some(r=>(r.id===expandedActivity || r.chat===chat || view==="artifacts") && r.mediaState && !["failed","done"].includes(r.mediaState)) || threads.some((t) => t.responding && busy !== t.id))
    ) {
      const timer = setInterval(() => void refresh().catch(() => {}), 1700);
      return () => clearInterval(timer);
    }
  }, [rows, online, threads, busy,expandedActivity,chat,view]);
  const waitingTitles = threads
    .filter((c) => c.titlePending)
    .map((c) => c.id)
    .join(",");
  useEffect(() => {
    if (!waitingTitles) return;
    const controller = new AbortController();
    for (const id of waitingTitles.split(",")) {
      fetch("/chats/" + id + "/title", { signal: controller.signal })
        .then(async (r) => {
          if (!r.ok) return;
          const { title } = await r.json();
          threadsSet((prev) =>
            prev.map((c) =>
              c.id === id ? { ...c, title, titlePending: false } : c,
            ),
          );
        })
        .catch(() => {});
    }
    return () => controller.abort();
  }, [waitingTitles]);
  const localRows = React.useMemo(
    () =>
      outbox
        .filter((x) => !rows.some((r) => r.id === x.turn.messageId))
        .map(({ turn }): Row => ({
          id: turn.messageId,
          chat: turn.chat,
          body: turn.text,
          image: turn.image,
          role: "user",
          status: "unsent",
        })),
    [rows, outbox],
  );
  const [imageSelection, selectImageVersion] = state<Record<string,string>>({});
  const imageGroups = React.useMemo(() => {
    const groups = new Map<string,Row[]>();
    const originals = new Map(rows.filter(r => r.chat === chat && r.status !== "artifact" && r.image).map(r => [r.id,r]));
    for (const row of rows) {
      if (row.chat !== chat || row.status === "artifact" || !row.variationRoot) continue;
      const root = originals.get(row.variationRoot);
      if (!root) continue;
      const group = groups.get(root.id) ?? [root];
      group.push(row);
      groups.set(root.id, group);
    }
    return groups;
  }, [rows, chat]);
  const current = React.useMemo(() => {
    const messages = [...rows, ...localRows].filter((r) => r.chat === chat && r.status!=="superseded" && r.status!=="artifact" &&
      !(r.variationRoot && imageGroups.has(r.variationRoot))).map(row => {
        const group = imageGroups.get(row.id);
        if (!group) return row;
        return group.find(item => item.id === imageSelection[row.id]) ?? group.at(-1)!;
      });
    const tail = messages.at(-1);
    if (
      (tail?.status === "response_failed" || (retryId && tail?.id===retryId)) &&
      (tail.id === retryId ||
        threads.some((t) => t.id === chat && t.responding))
    )
      messages.pop();
    return messages;
  }, [rows, localRows, chat, retryId, threads, imageSelection, imageGroups]);

  const [citationTarget, targetMessage] = state(() =>
    location.hash.startsWith("#message-") ? location.hash.slice(9) : "",
  );
  const citedIndex = citationTarget
    ? current.findIndex((r) => r.id === citationTarget)
    : -1;
  useEffect(() => {
    if (citedIndex >= 0) following.current = false;
    else followSize();
  }, [citedIndex, current.at(-1)?.id, busy, followSize]);
  const active = threads.find((c) => c.id === chat);
  useEffect(()=>{setMention(undefined)},[chat]);
  const [musicMode,setMusicMode]=state(false);
  function startMusic(prompt?:string){
    setWeb(false);
    createImage(undefined);
    setMusicMode(true);
    if(prompt)type(prev=>[prev,prompt].filter(Boolean).join("\n"));
    area.current?.focus({preventScroll:true});
    requestAnimationFrame(()=>area.current?.focus({preventScroll:true}));
  }
  const composerPrompt=musicMode&&!wantsMusic(draft)?tr("Create music")+": "+draft.trim():draft;
  const [caret,setCaret]=state(-1);
  const linkedMentions=mentionRanges(draft,creation?.bindings??[]);
  const token=caret<0||linkedMentions.some(r=>caret>r.start&&caret<=r.end)?undefined:mentionAt(draft,caret,creation?.bindings?.flatMap(b=>b.alias?[b.alias]:[])??[]);
  const canBrowseRefs=!musicMode&&!!token&&!mask&&!image&&!pendingFiles.length;
  const canMentionImage = canBrowseRefs && busy!==chat && !active?.responding && (creation?.references?.length??0)<5;
  const {items:mentionImages,status:mentionStatus,assets}=useArtifactImages(canBrowseRefs);
  const canMentionPersona=!musicMode&&!creation&&!mention&&token?.start===0;
  const matching:Choice[] = [
    ...(canMentionPersona && token ? personas.filter(p=>foldName(p.name).includes(foldName(token.query))).slice(0,6) : []),
    ...(canBrowseRefs && !creation && token ? assets.filter(a=>foldName(a.name).includes(foldName(token.query))).slice(0,6).map(a=>({...a,kind:"reference" as const})):[]),
    ...(canMentionImage && token ? findImages(mentionImages,token.query,creation?.references??[]).slice(0,12):[])
  ];
  const menuVisible=!!token&&(canMentionImage||canMentionPersona||(canBrowseRefs&&!creation))&&(matching.length>0||!token.query.includes(" "));
  const activeMention=highlight<matching.length?highlight:0;
  useEffect(()=>{
    if(!menuVisible)return;
    const outside=(e:PointerEvent)=>{
      if(e.target!==area.current&&!(e.target as Element).closest(".mentionList"))setCaret(-1);
    };
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[menuVisible]);
  function mentionOnce(p:Choice) {
    if(!token)return;
    let selected:string|undefined;
    if("kind" in p && p.kind==="reference"){
      selected="["+p.name.replace(/[\[\]@\n]/g," ").slice(0,80)+"]("+p.id+")";
    }else if("kind" in p){
      const references=[...(creation?.references??[]),p.id];
      const bindings=bindingsFor(references,creation?.bindings);
      const name=p.name.replace(/[@\n]/g," ").trim().slice(0,40).trim()||tr("Image");
      let alias=name;
      for(let n=2;bindings.some(b=>b.alias===alias);n++)alias=name+" "+n;
      bindings[bindings.length-1].alias=alias;
      createImage({aspectRatio:"1:1",style:"auto",...creation,references,bindings});
      selected=alias;
    }else setMention(p);
    const next=insertMention(draft,token,selected);
    type(next.text);
    setCaret(-1);
    highlightPersona(0);
    area.current?.focus({preventScroll:true});
    requestAnimationFrame(()=>area.current?.setSelectionRange(next.caret,next.caret));
  }
  async function choosePersona() {
    try {
      const choice=await modal({
        title:tr("Start a persona chat"),
        message:tr("For one reply, type @ at the start of a message."),
        choices:[{value:"group",label:tr("Configure persona chat")},...personas.map(p=>({value:p.id,label:(p.starred?"★ ":"")+p.name+" · "+(p.mode==="expert"?tr("Expert"):tr("Character"))})),{value:"manage",label:tr("Manage personas")}],
        action:tr("Cancel")
      });
      if(!choice || !(await discard()))return;
      if(choice==="group"){
        const selected=personas.length?await modal({title:tr("Choose the first participant"),choices:personas.map(p=>({value:p.id,label:p.name})),action:tr("Cancel")}):undefined;
        if(selected||!personas.length)editPersona({id:selected||undefined});
        return;
      }
      const p=personas.find(p=>p.id===choice);
      if(!p){visitFolder(null);changeDrive({...emptyDrive,kind:"persona"});await browseDrive();return}
      if((draft.trim()||pendingFiles.length||image) && !await modal({title:tr("Start a persona chat"),message:tr("Your current draft will be discarded."),action:tr("Start chat")}))return;
      const created=await post("/personas/"+p.id+"/chat",{version:p.version});
      await refresh();projectSet(undefined);go(created.id);
    }catch(e){void showError(e)}
  }
  const streaming = busy === chat;
  const progress = streaming
    ? liveActivity
    : active?.progress
      ? { log: active.progress, since: active.receivedAt! }
      : undefined;
  const responding = streaming || !!active?.responding;
  const [stopping, setStopping] = state(false);
  const [steerNext, setSteerNext] = state(false);
  useEffect(() => setSteerNext(false), [chat, responding]);
  type Command = {
    mention?: PersonaChoice;
    priority?: boolean;
    doc?:string;
    id: string;
    chat: string;
    text: string;
    temporary: boolean;
  };
  const queueKey = "commands:" + owner;
  const [commands, setCommands] = state<Command[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(queueKey) || "[]");
    } catch {
      return [];
    }
  });
  const [paused, setPaused] = state<string[]>(() =>
    commands.map((c) => c.chat),
  );
  const queued = commands.filter((c) => c.chat === chat);
  const tail = current.at(-1);
  const target = current.findLast((r) => r.role === "user")?.id;
  const canQueue =
    !!draft.trim() &&
    !uploading &&
    !creation &&
    !image &&
    !mask &&
    !pendingFiles.length &&
    draft.length <= 30000;
  const canSteer = !!target && online;
  function submitDuringGeneration() {
    if (!canQueue || stopping) return;
    if (!steerNext) return enqueue();
    if (canSteer) void interrupt(true);
  }
  function pauseQueue(value: boolean) {
    setPaused((prev) =>
      value ? [...new Set([...prev, chat])] : prev.filter((id) => id !== chat),
    );
  }
  useEffect(() => {
    try {
      sessionStorage.setItem(
        queueKey,
        JSON.stringify(
          commands
            .filter((c) => !c.temporary)
            .map((c) => ({ ...c, priority: false })),
        ),
      );
    } catch {}
  }, [commands, queueKey]);
  function enqueue(priority = false) {
    if (!canQueue || (stopping && !priority)) return;
    const command = {
      mention,
      doc:documentId,
      priority,
      chat,
      id: v7(),
      text:
        web && !draft.trim().startsWith("/")
          ? "/" + web + " " + draft.trim()
          : composerPrompt.trim(),
      temporary,
    };
    setCommands((prev) => (priority ? [command, ...prev] : [...prev, command]));
    type("");
    setMusicMode(false);
    setWeb(false);
    setMention(undefined);
    if (!queued.length) pauseQueue(false);
  }
  async function interrupt(steer = false) {
    if (!target || stopping) return;
    setStopping(true);
    try {
      await checkedFetch("/chat/" + chat + "/stop/" + target, {
        method: "POST",
      });
      if (steer) {
        if (chatRef.current === chat) enqueue(true);
      } else if (queued.length) pauseQueue(true);
      await refresh();
    } catch (error) {
      void showError(error as Error);
    } finally {
      setStopping(false);
    }
  }
  useEffect(() => {
    if (
      tail?.status === "response_failed" ||
      tail?.status === "unsent" ||
      tail?.status === "choices"
    ) {
      if (!responding && queued.length) pauseQueue(true);
    }
  }, [tail?.id, responding]);
  useEffect(() => {
    const next = queued[0];
    if (
      !next ||
      (paused.includes(chat) && !next.priority) ||
      !active ||
      !tail ||
      tail.role === "user" ||
      responding ||
      busy ||
      stopping ||
      uploading ||
      !online ||
      !model ||
      view !== "chat" ||
      sendIssue?.chat === chat
    )
      return;
    const timer = setTimeout(() => {
      setCommands((prev) => prev.filter((c) => c.id !== next.id));
      void send(next.text, undefined, next.id, undefined, next.mention);
    }, 300);
    return () => clearTimeout(timer);
  }, [
    commands,
    paused,
    chat,
    active?.id,
    tail?.id,
    responding,
    busy,
    stopping,
    uploading,
    online,
    model,
    view,
    sendIssue,
  ]);
  const [publicationRevision, publicationChanged] = state(0);
  const [finding, find] = state(false);
  const [webEnabled, enableWeb] = state(access?.web);
  const [web, setWeb] = state<false|"search"|"research">(false);
  const musicRequest=musicMode||(!mask&&!web&&wantsMusic(draft));
  async function selectSearch(mode:typeof web){
    if(mode&&!webEnabled){
      const setup=await modal({title:tr("Web search is disabled."),message:tr("Enable web search in instance settings."),action:user?.admin?tr("Settings"):tr("Close")});
      if(setup&&user?.admin)configureUser("retrieval");
      return;
    }
    setWeb(mode);
    area.current?.focus();
  }
  useEffect(() => setWeb(false), [chat, creation]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "k" ||
        e.altKey ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      find(true);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const hits = React.useMemo(() => {
    if (!finding) return [];
    const results: Hit[] = [];
    const saved = new Set(threads.filter((t) => !t.expires).map((t) => t.id));
    const text = new Map<string, string[]>(),
      assets = new Map<string, Hit>();
    for (const r of rows) {
      if (!saved.has(r.chat)) continue;
      if (!text.has(r.chat)) text.set(r.chat, []);
      if (r.status === "done" || r.status === "ui")
        text
          .get(r.chat)!
          .push(r.status === "ui" ? responseText(JSON.parse(r.body)) : r.body);
      if (r.doc)
        assets.set(r.doc, {
          kind: "artifact",
          id: r.doc,
          title: r.body.replace(/ · v\d+$/, ""),
        });
      if (r.image && !assets.has(r.image))
        assets.set(r.image, {
          kind: "artifact",
          id: r.image,
          title: r.body || tr("Image"),
        });
    }
    for (const t of threads)
      if (text.has(t.id))
        results.push({
          kind: "chat",
          id: t.id,
          title: t.title || text.get(t.id)?.[0] || tr("Chat"),
          detail: text.get(t.id)!.join(" "),
        });
    for (const p of projects)
      results.push({
        id: p.id,
        title: p.name,
        detail: p.description,
        kind: "project",
      });
    for (const f of files)
      if (saved.has(f.chat))
        assets.set(f.id, { kind: "artifact", id: f.id, title: f.name });
    return results.concat(Array.from(assets.values()).reverse());
  }, [finding, threads, rows, projects, files]);
  async function pickHit(hit: Hit) {
    if (!(await discard())) return;
    if (hit.kind === "project") {
      await enterProject(hit.id);
      return;
    }
    if (hit.kind === "chat") {
      go(hit.id);
      targetMessage(hit.event ?? "");
      return;
    }
    const row = rows.findLast((r) => r.doc === hit.id || r.image === hit.id);
    if (row?.doc) await showDocument(row);
    else if (row?.image) await open(row);
    else share({ id: hit.id, file: hit.title });
  }
  const [sharing, share] = state<Target>();
  const [loaded, loadedSet] = state(false);
  const [webView, changeWebView] = state(preview);
  const [driveProject, filterDriveProject] = state<string>();
  const [driveFilters, changeDrive] = state(emptyDrive);
  const [projectQuery, searchProjects] = state("");
  const artifact = panelActive ? editor?.[0]?.doc || canvas?.image : undefined;
  const html = editor?.find((v) => v.version === version)?.blocks?.[0];
  const isPage =
    html?.type === "codeBlock" && ["html", "htm"].includes(html.props.language);
  function currentPage(): WorkspacePage {
    if(mediaEdit)return {type:"artifact",...mediaEdit,expanded:false,web:preview};
    if (temporary) return { type: "home" };
    if (sharing?.file)
      return {
        type: "artifact",
        id: sharing.id,
        expanded: false,
        web: preview,
      };
    if (artifact)
      return {
        type: "artifact",
        id: artifact,
        version: editor ? version : undefined,
        expanded,
        web: isPage ? webView : preview,
      };
    if (view === "projects") return { type: "projects", query: projectQuery };
    if (view === "artifacts")
      return {
        type: "drive",
        project: driveProject,
        folder: driveFolder,
        filters: driveFilters,
      };
    if (active)
      return {
        type: "chat",
        id: chat,
        panel: panelActive && !editor && !canvas,
        expanded,
      };
    if (project) return { type: "project", id: project };
    return { type: "home" };
  }
  const screen = currentPage();
  const path = address(screen, temporary ? undefined : settings);
  const navigation = useWorkspaceHistory(loaded, path, async (url, signal) => {
    openingDoc.current?.abort();
    const { page: next, settings: tab } = parseAddress(url, !!user?.admin);
    const same = address(next) === address(screen);
    if (same && !temporary) {
      configureUser(tab);
      find(false);
      return true;
    }
    const sameRevision =
      next.type === "artifact" &&
      artifact === next.id &&
      (!next.version || version === next.version);
    if (!sameRevision && (!(await discard()) || signal.aborted)) return false;
    const unavailable = () => {
      throw Error(
        tr("This item does not exist or belongs to another workspace."),
      );
    };
    if (next.type === "artifact") {
      const id = next.id;
      const row = rows.findLast(
        (r) =>
          (r.doc === id && (!next.version || r.version === next.version)) ||
          (!next.version && r.image === id),
      );
      const file = !next.version && files.find((f) => f.id === id);
      const ownerChat = row?.chat || (file && file.chat);
      if(!ownerChat){
        const response=await fetch("/media-artifacts/"+id,{signal});
        if(!response.ok)return unavailable();
        if(signal.aborted)return false;
        if(temporary)go(v7());
        clearPanel();page("artifacts");openMedia(id,next.version);configureUser(tab);return true;
      }
      setMediaEdit(undefined);
      if (!ownerChat || !threads.some((t) => t.id === ownerChat && !t.expires))
        return unavailable();
      if (row?.doc) {
        if (artifact !== id || version !== row.version) {
          const res = await fetch("/docs/" + id, { signal });
          if (!res.ok) return unavailable();
          const versions: Revision[] = await res.json();
          if (signal.aborted) return false;
          if (!versions.some((v) => v.version === row.version))
            return unavailable();
          if (temporary) go(v7());
          page("artifacts");
          versionSet(row.version!);
          edit(versions);
        }
        changeWebView(next.web);
        expand(next.expanded);
      } else if (row?.image) {
        if (temporary) go(v7());
        page("artifacts");
        edit(undefined);
        setCanvas(row);
        expose();
        expand(next.expanded);
      } else if (file) {
        if (temporary) go(v7());
        page("artifacts");
        clearPanel();
        share({ id, file: file.name });
      } else return unavailable();
      if (!file) share(undefined);
    } else {
      setMediaEdit(undefined);
      if (next.type === "chat") {
        if (!threads.some((t) => t.id === next.id && !t.expires))
          return unavailable();
        if (chat !== next.id || view !== "chat") go(next.id);
        else clearPanel();
        if (next.panel && rows.some(r=>r.chat===next.id)) {
          expose();
          expand(next.expanded);
        }
      } else if (next.type === "drive") {
        if (next.project && !projects.some((p) => p.id === next.project))
          return unavailable();
        if (temporary) go(v7());
        clearPanel();
        filterDriveProject(next.project);
        visitFolder(next.folder);
        changeDrive(next.filters);
        page("artifacts");
      } else if (next.type === "projects") {
        if (view !== "projects") await enterProject(undefined, true);
        searchProjects(next.query);
      } else if (next.type === "project") {
        if (!projects.some((p) => p.id === next.id)) return unavailable();
        await enterProject(next.id);
      } else await enterProject();
      share(undefined);
    }
    if (signal.aborted) return false;
    if (compact) toggle(false);
    configureUser(tab);
    find(false);

    return true;
  });
  useEffect(() => {
    const projectName = projects.find((p) => p.id === project)?.name;
    const section =
      view === "chat"
        ? active?.title || projectName
        : view === "projects"
          ? tr("Projects")
          : tr("Artifacts");
    document.title =
      (temporary
        ? tr("Temporary chat")
        : settings
          ? tr("Settings")
          : sharing?.file ||
            editor?.find((v) => v.version === version)?.title ||
            section ||
            tr("Local studio")) + " · Forma";
  }, [
    temporary,
    settings,
    sharing,
    version,
    active?.title,
    view,
    editor,
    projects,
    project,
  ]);
  async function ensure() {
    if (temporary && deadline && Date.now() >= deadline)
      throw Error(tr("This temporary chat has expired."));
    const c = await retryTransport(
      async () =>
        (
          await checkedFetch("/chats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: chat, project, temporary }),
            signal: AbortSignal.timeout(15000),
          })
        ).json(),
      retrying,
    );
    threadsSet((prev) =>
      prev.some((t) => t.id === c.id) ? prev : [c, ...prev],
    );
  }
  const [deadline, setDeadline] = state<number>();
  useEffect(() => {
    if (active?.expires) setDeadline(active.expires);
  }, [active?.expires]);
  useEffect(() => {
    if (!temporary || !deadline) return;
    const expiresAt = deadline;
    function expire() {
      if (privateId.current !== chat || Date.now() < expiresAt) return;
      clearPanel();
      go(v7(), true);
      void refresh();
      void modal({
        title: tr("Temporary chat ended"),
        message: tr(
          "Time is up. This is a new temporary chat without previous messages.",
        ),
        action: tr("Got it"),
      });
    }
    const timer = setTimeout(expire, Math.max(0, deadline - Date.now() + 50));
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [deadline, temporary, chat]);
  async function toggleTemporary() {
    if (!temporary) {
      if (
        !active &&
        !current.length &&
        !scope &&
        !busy &&
        !uploading &&
        !panelActive &&
        view === "chat"
      ) {
        temp(true);
        if (compact) toggle(false);
        return;
      }
      go(v7(), true);
      return;
    }
    if (active || draft.trim() || pendingFiles.length || dirty.current) {
      const ok = await modal({
        title: tr("End temporary chat?"),
        message: tr(
          "Messages, attachments and artifacts in this chat will be deleted now. You will return to a regular chat.",
        ),
        action: tr("End and delete"),
        danger: true,
      });
      if (!ok || chatRef.current !== chat) return;
      if (active) {
        try {
          const result = await fetch("/chats/" + chat, { method: "DELETE" });
          if (!result.ok && result.status !== 404)
            throw Error(tr("Could not delete the chat. Try again."));
        } catch (e) {
          void showError(e);
          return;
        }
      }
    }
    clearPanel();
    go(v7());
  }
  function edit(versions?: Revision[]) {
    openingDoc.current?.abort();
    changeWebView(preview);
    if (versions) {
      nextEditor((key) => key + 1);
      setCanvas(undefined);
      expose();
      dirty.current = false;
    }
    setEditor(versions);
  }
  async function openPage(source: string) {
    if (!(await discard())) return;
    try {
      await ensure();
      const title = source.startsWith(projectPrefix)
        ? tr("Website")
        : source.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
          tr("Website");
      edit([
        {
          title: title.slice(0, 180),
          version: 0,
          chat,
          blocks: [pageBlock(source)],
        },
      ]);
      versionSet(0);
    } catch (e) {
      void showError(e);
    }
  }
  const tableActions:TableActions={
    async diagram(kind,title,result){
      if(!(await discard()))return
      const name=title.slice(0,160)
      async function asBoard() {
        if (result.drawing) return boardFromDrawing(result.drawing,name)
        const id=v7()
        const image=new Image()
        image.src=result.src
        await image.decode()
        const scale=Math.min(850/image.naturalWidth,550/image.naturalHeight)
        return boardSchema.parse({
          background:"#ffffff",files:{[id]:{id,mimeType:"image/png",created:Date.now(),dataURL:await diagramPNG(result)}},
          elements:[{id:v7(),type:"image",x:0,y:0,width:image.naturalWidth*scale,height:image.naturalHeight*scale,link:null,fileId:id,status:"saved",scale:[1,1]}]
        })
      }
      const block=kind==="board"?boardBlock(await asBoard()):deckBlock(composeDeck({title:name,action:"create",slides:[{title:name,body:"",diagram:result.code}]}))
      const saved=await post("/docs",{chat,title:name,blocks:[block],base:0})
      const latest=(await refresh()).find(r=>r.doc===saved.doc)
      if(latest&&chatRef.current===chat)await showDocument(latest)
    },
    view(state){tableView.current={chat,state}},
    async sheet(data){
      if(data.rows.length>999||data.columns.length>52)throw Error(tr("Sheet limit exceeded. Filter to 999 records and 52 columns."))
      if(!(await discard())) return
      const result=await post("/docs",{chat,title:data.title.slice(0,180),blocks:[sheetBlock(sheetValues(data))],base:0})
      const latest=(await refresh()).find(r=>r.doc===result.doc)
      if(latest&&chatRef.current===chat)await showDocument(latest)
    },
    draft(text){
      setWeb(false)
      type(draft?draft+"\n"+text:text)
      requestAnimationFrame(()=>area.current?.focus())
    }
  }
  async function showDocument(r?: Row, kind?:"todo"|"sheet"|"whiteboard"|"slides") {
    if (!(await discard())) return;
    try {
      if (!r) {
        await ensure();
        edit([{ title: "", version: 0, chat, blocks:kind==="todo"?[todoBlock()]:kind==="slides"?[deckBlock()]:kind==="whiteboard"?[boardBlock()]:kind==="sheet"?[sheetBlock()]:undefined }]);
        versionSet(0);
        return;
      }
      openingDoc.current?.abort();
      const controller = new AbortController();
      openingDoc.current = controller;
      const res = await fetch("/docs/" + r.doc, { signal: controller.signal });
      if (!res.ok) throw Error(tr("Could not open the document."));
      const versions: Revision[] = await res.json();
      if (!versions.length)
        throw Error(tr("Document unavailable or chat expired."));
      if (view !== "artifacts") {
        if (view !== "chat" || r.chat !== chat) go(r.chat);
        link(r.doc);
      }
      versionSet(r.version!);
      edit(versions);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      void showError(e);
    }
  }
  function startSiteChat(prompt: string) {
    const doc = editor?.[0];
    if (!doc?.chat) return;
    go(doc.chat);
    link(doc.doc);
    setWeb(false);
    type("/edit-site " + prompt);
    requestAnimationFrame(() => area.current?.focus());
  }
  function go(id: string, privateChat = false) {
    if (dirty.current) {
      void discard().then((ok) => {
        if (ok) go(id, privateChat);
      });
      return;
    }
    if (
      citationTarget &&
      !rows.some((r) => r.chat === id && r.id === citationTarget)
    )
      targetMessage("");
    const item = threads.find((t) => t.id === id);
    if (temporary && chat !== id) {
      issue(undefined);
      changeOutbox((items) => items.filter((x) => x.turn.chat !== chat));
      set((prev) => prev.filter((r) => r.chat !== chat));
      setFiles((prev) => prev.filter((f) => f.chat !== chat));
      threadsSet((prev) => prev.filter((t) => t.id !== chat));
      write("");
      showUI(undefined);
    }
    privateId.current = privateChat || item?.expires ? id : undefined;
    setDeadline(item?.expires);
    if (item || privateChat) projectSet(item?.project || undefined);
    temp(privateChat || !!item?.expires);

    link(undefined);
    clearPanel();

    queueFiles([]);
    transferSet(undefined);
    drag(false);
    createImage(undefined);
    setMusicMode(false);
    select(id);
    page("chat");
    attach(undefined);
    mark(undefined);
    let restored="";
    try{if(!privateId.current) restored=localStorage.getItem(draftKey(id))||""}catch{}
    type(id===chat?draft:restored);
    if (compact) toggle(false);
  }
  async function erase(id: string) {
    if (
      !(await modal({
        title: tr("Delete chat?"),
        message: tr(
          "All files and document versions in this chat will also be deleted. This is permanent.",
        ),
        action: tr("Delete chat permanently"),
        danger: true,
      }))
    )
      return;
    try {
      const result = await fetch("/chats/" + id, { method: "DELETE" });
      if (!result.ok) throw Error(tr("Could not delete the chat."));
      if (chat === id) {
        navigation.replaceNext();
        go(v7());
      }
      await refresh();
    } catch (e) {
      void showError(e);
    }
  }
  const readyFiles = useRef(new WeakMap<File, FileInfo>());
  const [transfer, transferSet] = state<{
    file: File;
    controller: AbortController;
    ratio: number;
    seconds?: number;
    error?: string;
  }>();
  async function attachFiles(incoming: File[]) {
    if (!incoming.length || uploading || busy) return;
    const pictures = incoming.filter((f) =>
      ["image/png", "image/jpeg", "image/webp"].includes(f.type),
    );
    const docs = incoming.filter((f) => !pictures.includes(f));
    try {
      if (creation && pictures.length && !docs.length) {
        const existing = creation.references ?? [];
        if (existing.length + pictures.length > 5)
          throw Error(tr("Choose up to five references."));
        sendingFiles(true);
        await ensure();
        const added = await Promise.all(pictures.map((f) => upload(f, chat)));
        if (chatRef.current === chat)
          createImage({ ...creation, references: [...existing, ...added] });
        return;
      }
      const invalid = docs.find(
        (f) =>
          !/[.](pdf|docx|odt|pptx|txt|md|csv|tsv|xlsx|json|jsonl)$/i.test(
            f.name,
          ),
      );
      if (invalid) throw Error(tr("Unsupported format:") + " " + invalid.name);
      if (
        pictures.length + Number(!!image) > 1 ||
        docs.length + pendingFiles.length > 6
      )
        throw Error(tr("Select up to 6 documents and 1 image per message."));
      if (incoming.some((f) => !validUpload(f)))
        throw Error(
          tr("Choose nonempty documents up to 50 MB or images up to 14 MB."),
        );
      if (pictures.length) {
        sendingFiles(true);
        await ensure();
        const id = await upload(pictures[0], chat);
        if (chatRef.current !== chat) return;
        attach(id);
        mark(undefined);
      }
      queueFiles((prev) => [...prev, ...docs]);
    } catch (e) {
      void showError(e);
    } finally {
      sendingFiles(false);
    }
  }
  async function send(
    reply?: string,
    retry?: Turn,
    commandId?: string,
    continueFrom?: string,
    queuedMention?: PersonaChoice,
    decision?: string,
  ) {
    if (responding && !reply && !retry) {
      submitDuringGeneration();
      return;
    }
    if (
      !online ||
      active?.responding ||
      (!retry &&
        !reply &&
        !draft.trim() &&
        (musicMode || creation || !pendingFiles.length)) ||
      busy ||
      !model ||
      uploading
    )
      return;
    if (!commandId && reply && /^\/mcp(?:\s|$)/i.test(reply.trim())) {
      type(reply);
      area.current?.focus();
      return;
    }
    if (
      !reply &&
      !retry &&
      /^\/mcp(?:\s|$)/i.test(draft.trim()) &&
      (!user || !/^\/mcp\s+(?:me:)?[\w-]+\/[\w.-]+/i.test(draft.trim()))
    ) {
      void showError(
        Error(
          user
            ? tr(
                "Use /mcp server/tool followed by a request or JSON arguments.",
              )
            : tr("Access denied."),
        ),
      );
      return;
    }
    issue(undefined);
    retrying(0);
    setRetryId(retry?.regenerate ?? retry?.retryFailure);
    const messageId = retry?.messageId ?? commandId ?? v7();
    const message =
      retry?.text ??
      reply ??
      (web && !creation && draft.trim() && !draft.trim().startsWith("/")
        ? "/" + web + " " + draft.trim()
        : draft.trim()
          ? composerPrompt
          : tr("Summarize the attached documents."));
    const uploaded: FileInfo[] = [];
    explain("");
    trackActivity({
      log: {
        model,
        effort,
        steps: [
          {
            phase: "context",
            at: 0,
            label:
              pendingFiles.length && !reply
                ? tr("Processing attachments")
                : undefined,
          },
        ],
        elapsed: 0,
      },
      since: performance.now(),
    });
    wait(chat);
    try {
      if (!retry && !commandId) await ensure();
      for (const f of reply || retry ? [] : pendingFiles) {
        sendingFiles(true);
        const saved = readyFiles.current.get(f);
        if (saved?.chat === chat) {
          uploaded.push({ ...saved, event: messageId });
          continue;
        }
        const controller = new AbortController();
        const form = new FormData();
        form.append("chat", chat);
        form.append("file", f);
        const update = (ratio: number, seconds?: number) =>
          transferSet({ file: f, controller, ratio, seconds });
        update(0);
        try {
          const result = await retryTransport(
            () =>
              trackedUpload(f, form, setUploadProgress, async (options) =>
                checkResponse(
                  await uploadBytes(options, controller.signal, update),
                ),
              ),
            retrying,
          );
          const info = { ...(await result.json()), chat, event: messageId };
          readyFiles.current.set(f, info);
          uploaded.push(info);
          transferSet(undefined);
        } catch (e) {
          transferSet({
            file: f,
            controller,
            ratio: 0,
            error: controller.signal.aborted
              ? tr("Canceled")
              : (e as Error).message,
          });
          throw e;
        }
      }
      sendingFiles(false);
      if (chatRef.current !== chat) {
        wait("");
        return;
      }
      if (!reply && !retry) queueFiles([]);
      if (uploaded.length)
        trackActivity({
          since: performance.now(),
          log: {
            model,
            effort,
            elapsed: 0,
            steps: [
              {
                phase: "context",
                at: 0,
                label: temporary
                  ? tr("Processing attachments")
                  : tr("Indexing documents"),
              },
            ],
          },
        });
      setFiles((prev) => [...prev, ...uploaded]);
    } catch (e) {
      sendingFiles(false);
      wait("");
      retrying(0);
      if ((e as Error).name !== "AbortError")
        issue({ chat, error: (e as Error).message, reply });
      return;
    }
    if (citationTarget) {
      targetMessage("");
      if (location.hash.startsWith("#message-"))
        history.replaceState(
          history.state,
          "",
          location.pathname + location.search,
        );
    }
    following.current = true;
    markEnd(true);
    write("");
    showUI(undefined);
    if (!reply && !retry) {
      createImage(undefined);
      setMusicMode(false);
      setWeb(false);
      type("");
      attach(undefined);
      mark(undefined);
    }
    const chosenPersona = commandId ? queuedMention : reply ? undefined : mention;
    if(!reply && !retry) setMention(undefined);
    const turn: Turn = retry
      ? { ...retry, model }
      : {
          messageId,
          tableView:tableView.current?.chat===chat?tableView.current.state:undefined,
          chat,
          text: message,
          decision,
          mention: chosenPersona && {id:chosenPersona.id,version:chosenPersona.version},
          continueFrom,
          creation: reply ? undefined : creation,
          files: uploaded.map((f) => f.id),
          model,
          image: reply ? undefined : image,
          mask: reply ? undefined : mask,
          doc: commandId?commands.find(c=>c.id===commandId)?.doc:documentId,
        };
    if (!retry)
      changeOutbox((items) => [
        ...items,
        { turn, temporary, names: uploaded.map((f) => f.name) },
      ]);
    retrying(0);
    try {
      await retryTransport(
        () =>
          transmit(turn, (packet) => {
            retrying(0);
            if (packet.memoryUpdated && chatRef.current === chat)
              notifyMemory(chat);
            if (packet.activity)
              trackActivity({ log: packet.activity, since: performance.now() });
            if (packet.explanation) explain(packet.explanation);
            if (packet.ui) showUI(packet.ui);
            if (packet.text !== undefined) {
              write(packet.text);
              showUI(undefined);
            }
          }),
        retrying,
      );
    } catch {
      // A transport error alone cannot tell whether the server accepted the turn.
      changeOutbox((items) =>
        items.map((x) =>
          x.turn.messageId === messageId ? { ...x, missing: false } : x,
        ),
      );
    } finally {
      retrying(0);
      const updated = await (
        navigator.onLine
          ? retryTransport(refresh, retrying)
          : Promise.resolve([] as Row[])
      ).catch(() => [] as Row[]);
      retrying(0);
      const last = updated.filter((r) => r.chat === chat && r.status!=="superseded" && r.status!=="artifact").at(-1);
      if (
        showingChat.current &&
        chatRef.current === chat &&
        last?.doc &&
        !dirty.current &&
        last.id !== current.at(-1)?.id
      ) {
        link(last.doc);
        if (!compact) await showDocument(last);
      }
      inspectActivity((id) => (id === "live" ? last?.id : id));
      setRetryId(undefined);
      wait("");
      write("");
      showUI(undefined);
    }
  }
  const runtime = useExternalStoreRuntime<Row>({
    messages: current,
    isRunning: responding,
    convertMessage: (r) => ({
      id: r.id,
      role: r.role,
      content: [{ type: "text", text: r.body }],
    }),
    onNew: async () => send(),
  });
  const versionGroups=React.useMemo(()=>{
    const groups=new Map<string,Row[]>()
    for(const row of rows){
      if(row.chat!==chat||!row.variantGroup)continue
      const group=groups.get(row.variantGroup)??[]
      group.push(row)
      groups.set(row.variantGroup,group)
    }
    return groups
  },[rows,chat])
  async function deleteItem(kind: "message" | "revision" | "image", id: string) {
    const revision = editor?.find(v => v.id === id);
    const message = kind === "message";
    const picture = kind === "image";
    if (!(await modal({
      title: message ? tr("Delete message?") : picture ? tr("Delete image?") :
        tr("Delete version") + " " + revision?.version + "?",
      message: message ? tr("This permanently removes the message and its variations from the conversation. Artifacts stay in your library.") :
        picture ? tr("This permanently deletes the image from this chat and the library. Later edits keep their images, but those that depend on this version lose regeneration and editable layers.") :
        tr("This permanently deletes this version and its comments. Other versions are kept."),
      action: tr("Delete"), danger: true,
    }))) return;
    try {
      const response = await fetch("/items/" + kind + "/" + id, {method: "DELETE"});
      if (!response.ok) throw Error(await response.text());
      const result = await response.json();
      if (revision && editor) {
        dirty.current = false;
        edit(editor.filter(v => v.id !== id));
        versionSet(result.version);
        try { sessionStorage.removeItem("forma.draft." + revision.doc + "." + revision.version); } catch {}
      }
      if (picture && image === id) { attach(undefined); mark(undefined); }
      if (picture && canvas?.image === id) clearPanel();
      if (message) changeOutbox(items => items.filter(x => x.turn.messageId !== id));
      await refresh();
    } catch (error) { void showError(error); }
  }
  const [editingMessage,editMessage]=state("");
  useEffect(()=>editMessage(""),[chat]);
  function renderMessage(r: Row) {
    const editable=r.role==="user" && !!r.body && r.status==="done" && !/^\s*\/mcp\b/i.test(r.body);
    const editing=editable && editingMessage===r.id;
    const id = r.id;
    const cited = r.sources
      ? Array.from(
          new Set(
            Array.from(
              r.body
                .replace(/```[\s\S]*?```|`[^`]*`/g, "")
                .matchAll(/\[(\d{1,4})\](?!\()/g),
              (m) => Number(m[1]),
            ),
          ),
        )
      : [];
    const local = outbox.find((x) => x.turn.messageId === id);
    const last = current.at(-1)?.id === id;
    const failure =
      r.status === "response_failed"
        ? (JSON.parse(r.activity || "{}").failure ?? "unknown")
        : undefined;
    const failed = last && !!failure;
    const unanswered = last && r.role === "user" && busy !== chat;
    const original = failed
      ? current.findLast((row) => row.role === "user")
      : unanswered
        ? r
        : undefined;
    const root = r.variationRoot ?? id;
    const images = imageGroups.get(root);
    const imageIndex = images?.findIndex(item => item.id === id) ?? -1;
    const pickImage = (item: Row) => selectImageVersion(old => ({...old, [root]: item.id}));
    const versions=r.variantGroup?versionGroups.get(r.variantGroup)??[]:[]
    const position=versions.findIndex(item=>item.id===id)
    async function selectVersion(index:number){
      try{await post("/responses/"+versions[index].id+"/select",{});await refresh()}catch(e){void showError(e)}
    }
    const question = last && r.role === "assistant" && current.at(-2)?.role === "user" ? current.at(-2) : undefined
    const retryTurn: Turn | undefined =
      local?.turn ??
      (original && {
        ...JSON.parse(original.delivery || "{}"),
        chat,
        model,
        text: original.body,
        messageId: original.id,
        image: original.image ?? undefined,
        files: files.filter((f) => f.event === original.id).map((f) => f.id),
        retryFailure: failed ? id : undefined,
      });
    const recipe: import("./images").Task | undefined = r.recipe ? JSON.parse(r.recipe) : undefined;
    let traceLog: LiveActivity["log"] | undefined = r.activity ? JSON.parse(r.activity) : undefined;
    if (traceLog && last && r.status==="choices") traceLog.waiting=true;
    if (recipe && !traceLog?.tools?.some(call => call.name === recipe.op)) {
      traceLog ??= { model: "ComfyUI", effort: "auto", elapsed: recipe.renderMs ?? 0, steps: [] };
      (traceLog.tools ??= []).push({
        name: recipe.op, start: 0, state: pending(r) ? undefined : "done", duration: recipe.renderMs,
        args: toolPreview({ prompt: recipe.prompt, aspectRatio: recipe.aspectRatio, imageId: recipe.imageId,
          maskId: recipe.maskId, references: recipe.references, presets:recipe.presets,intensity:recipe.intensity,loras: recipe.profile?.loras }),
      });
    }
    const mediaCall=traceLog?.tools?.findLast(call=>/^(render_video|render_timeline|generate_music|generate_image|edit_image|upscale_image|inpaint_image|outpaint_image)$/.test(call.name))
    if(mediaCall&&(r.mediaState||r.image||["queued","running","failed"].includes(r.status))){
      mediaCall.job={model:recipe?.executedModel??recipe?.profile?.model,seed:recipe?.op === "upscale_image" ? undefined : recipe?.seed,renderMs:recipe?.renderMs,status:r.mediaState??r.status,progress:r.mediaProgress??(r.steps&&r.step!=null?Math.floor(100*r.step/r.steps):undefined)}
    }
    const deletedArtifact = r.status==="artifact_deleted" ||
      (r.role==="assistant" && r.status==="done" && !r.doc && !r.image &&
       ["Image deleted", "Document deleted", "Artifact deleted", "Imagem excluída",
        "Documento excluído", "Artefato excluído"].includes(r.body.trim()));
    const compactActivity = !deletedArtifact && r.role === "assistant" && !!traceLog && (pending(r) || (r.status === "done" && (!!r.image || !!r.body.trim())));
    const activityShortcut = compactActivity && (
      <ActivityShortcut iconOnly={pending(r)} activity={{
        time: pending(r) ? "" : duration(traceLog?.elapsed ?? 0),
        tools: traceLog?.tools?.length,
        sources: traceLog?.references?.length,
        expanded: expandedActivity === id,
        toggle: () => inspectActivity(v => v === id ? undefined : id),
      }} />
    );
    const activityPanel = r.role === "assistant" && (
            <Sources
              retryTool={
                failed &&
                retryTurn &&
                online &&
                !busy &&
                model &&
                !JSON.parse(original?.delivery || "{}").mcpAttempted
                  ? () => void send(undefined, retryTurn)
                  : undefined
              }
              openPage={openPage}
              sources={
                r.sources && cited.length
                  ? JSON.stringify(
                      JSON.parse(r.sources).filter((_: unknown, i: number) =>
                        cited.includes(i + 1),
                      ),
                    )
                  : undefined
              }
              summary={r.summary}
              activity={mediaCall?.job||traceLog?.waiting?JSON.stringify(traceLog):r.activity}
              expanded={expandedActivity === id}
              toggle={() => inspectActivity((v) => (v === id ? undefined : id))}
            />
          );
    return (
      <motion.div
        {...(!editing && contextActions(() => [
          ...(editable?[{id:"revise",label:tr("Edit message"),run:()=>editMessage(id)}]:[]),
          ...(!deletedArtifact ? [{ id: "copy", label: tr("Copy"), run: () => copyValue(r.body) }] : []),
          {
            id: "link",
            label: tr("Copy link"),
            run: () =>
              copyValue(location.origin + "/chat/" + chat + "#message-" + id),
          },
          ...(r.role === "user"
            ? [
                {
                  id: "edit",
                  label: tr("Use as draft"),
                  run: () => {
                    type((prev) => [prev, r.body].filter(Boolean).join("\n"));
                    area.current?.focus();
                  },
                },
              ]
            : []),
          ...(rows.some(item => item.id === id) && !pending(r) ? [{
            id: "delete", label: tr("Delete message"), run: () => deleteItem("message", id),
          }] : []),
        ]))}
        tabIndex={0}
        data-cited={id === citationTarget || undefined}
        className={r.role}
        initial={!quiet && id === "temp" ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
      >
        {r.role === "assistant" && (r.speaker ? <PersonaMark name={r.speaker} id={r.speakerId} version={r.speakerVersion}/> : active?.personaName ? <PersonaMark name={active.personaName} id={active.personaId} version={active.personaVersion}/> : <Logo />)}
        {editing?<MessageEdit key={id} original={r.body} blocked={!online||!!busy||responding||!model||uploading} attached={!!r.image||files.some(f=>f.event===id)}
          cancel={()=>editMessage("")} send={value=>{if(/^\s*\/mcp\b/i.test(value)){void showError(Error(tr("Access denied.")));return}editMessage("");void send(value)}}/>:
        <div className={failure ? "responseFailure" : undefined}>
          {editable&&<MessageTools text={r.body} edit={()=>editMessage(id)}/>}
          {r.speaker&&((active?.groupSize??0)>1||r.speaker!==active?.personaName)&&<strong className="mentionName">{r.speaker}</strong>}
          {r.role==="user" && r.delivery && JSON.parse(r.delivery)?.mention?.name && <strong className="mentionName">@{JSON.parse(r.delivery).mention.name}</strong>}
          {files
            .filter((f) => f.event === id)
            .map((f) => (
              <FileLink key={f.id} item={f} />
            ))}
          {!deletedArtifact && !compactActivity && activityPanel}
          {r.doc && (
            <button
              className="doc artifactLink"
              onClick={() => showDocument(r)}
            >
              <span className="artifactIcon">
                {r.todo?<ListChecks/>:r.slides?<GalleryHorizontal/>:r.whiteboard?<Presentation/>:r.sheet ? <SheetIcon/> : r.html ? <CodeXml /> : <FileText />}
              </span>
              <span className="artifactMeta">
                <strong>{r.body.replace(/ · v\d+$/, "")}</strong>
                <small>
                  {r.todo?tr("List"):r.slides?tr("Presentation"):r.whiteboard?tr("Whiteboard"):r.sheet ? tr("Spreadsheet") : r.html ? tr("Website") : tr("Document")} {tr("· Version")}{" "}
                  {r.version}
                </small>
              </span>
              <ChevronRight />
            </button>
          )}
          {r.image && (
            <Picture
              saveStyle={temporary?undefined:()=>editStyle({image:r.image,recipe})}
              imageId={r.image}
              activity={activityShortcut}
              edit={() => open(r)}
              prompt={r.role === "assistant" ? r.body : undefined}
              recipe={recipe}
              regenerate={async (seed, choice) => {
                const result = await post("/studio/run", {
                  chat: r.chat, image: r.image, action: "repeat", seed, ...choice, variation: true,
                });
                selectImageVersion(old => ({...old, [root]: result.id}));
                await refresh();
              }}
            />
          )}
          {images && (
            <div className="responseVersions">
              <button disabled={imageIndex <= 0} aria-label={tr("Previous image")} onClick={() => pickImage(images[imageIndex-1])}><ChevronLeft /></button>
              <span aria-live="polite">{imageIndex+1} / {images.length}</span>
              <button disabled={imageIndex >= images.length-1} aria-label={tr("Next image")} onClick={() => pickImage(images[imageIndex+1])}><ChevronRight /></button>
              {r.image && <button aria-label={tr("Delete version")} title={tr("Delete version")} onClick={() => deleteItem("image",r.image!)}><Trash2 /></button>}
            </div>
          )}
          {r.music && <MusicStudio id={r.music} open={openMedia} />}
          {r.video && <VideoMessage id={r.video} open={openMedia} />}
          <CitationScope event={id} sources={r.sources} cited={cited}>
            {failure ? (
              <>
                {r.body && (
                  <>
                    <small>{tr("Partial response")}</small>
                    <ResponseUI text={r.body} actions={tableActions} open={openPage} />
                  </>
                )}
                <div className="deliveryIssue" role="status">
                  <span>{failureHint(failure)}</span>
                  {original?.body&&<button onClick={()=>{type(prev=>[prev,original.body].filter(Boolean).join("\n"));area.current?.focus()}}>{tr("Use as draft")}</button>}
                  {failed &&
                    retryTurn &&
                    !JSON.parse(original?.delivery || "{}").mcpAttempted && (
                      <button
                        disabled={!online || !!busy || !model}
                        onClick={() => send(undefined, retryTurn)}
                      >
                        <RotateCcw size={15} aria-hidden />
                        {tr("Retry response")}
                      </button>
                    )}
                </div>
              </>
            ) : r.status === "persona" ? (() => {
              const saved = JSON.parse(r.body);
              return <button className="personaResult" disabled={!personas.some(p=>p.id===saved.id)}
                onClick={()=>editPersona({id:saved.id,version:saved.version})}>
                <PersonaMark name={saved.name} id={saved.id} version={saved.version}/><span>{saved.name}<small>{tr("Persona")} · v{saved.version}</small></span><ChevronRight size={16}/>
              </button>
            })() : r.doc ? null : r.status === "choices" ? (
              <Choices
                key={id}
                body={r.body}
                active={current.at(-1)?.id === id}
                disabled={!online || !!busy || uploading || !model}
                id={id}
                saved={r.questionState}
                upload={file=>upload(file,chat)}
                submit={(answer,value)=>send(answer,undefined,undefined,undefined,undefined,value?JSON.stringify(value):undefined)}
              />
            ) : r.status === "ui" ? (
              <ResponseUI
                key={r.id}
                event={r.id} actions={tableActions}
                ui={JSON.parse(r.body)}
                open={openPage}
                send={
                  online &&
                  !busy &&
                  !uploading &&
                  model &&
                  current.at(-1)?.id === id
                    ? (reply) => void send(reply)
                    : undefined
                }
                save={
                  online
                    ? async (block, item, checked) => {
                        const updated = await post(
                          "/responses/" + id + "/check",
                          { block, item, checked },
                        );
                        set((rows) =>
                          rows.map((row) =>
                            row.id === id
                              ? { ...row, body: JSON.stringify(updated) }
                              : row,
                          ),
                        );
                      }
                    : undefined
                }
              />
            ) : r.status === "data" ? (
              <DataView event={r.id} actions={tableActions} key={r.id} body={r.body} />
            ) : pending(r) ? (
              <RenderProgress
                activity={activityShortcut}
                label={r.status==="running" ? r.parent ? tr("Editing image") : tr("Generating image") : tr("Queued for generation")}
                percent={stepPercent(r.step,r.steps)}
                cancel={async () => {
                  const result = await fetch("/cancel/" + id, {
                    method: "POST",
                  });
                  if (!result.ok) throw Error(tr("Could not cancel."));
                  await refresh();
                }}
              />
            ) : r.status === "cancelled" ? (
              tr("Canceled")
            ) : deletedArtifact ? (
              <div className="deletedArtifact">
                <span className="deletedArtifactMark" aria-hidden="true">
                  <Layers size={22} strokeWidth={1.6}/>
                  <Trash2 size={15} strokeWidth={1.9}/>
                </span>
                <span>
                  <strong>{tr("Artifact deleted")}</strong>
                  <small>{tr("This item is no longer in your library.")}</small>
                </span>
              </div>
            ) : r.role === "user" || !r.image ? (
              r.role === "assistant" ? (
                <ResponseUI text={r.body} actions={tableActions} open={openPage} />
              ) : (
                r.body.replace(/^\/(?:search|research)\s+/i, "")
              )
            ) : null}
          </CitationScope>
          {r.status === "stopped" && (
            <small className="stopLabel">{tr("Stopped")}</small>
          )}
          {last &&
            !responding &&
            (r.status === "stopped" ||
              (failure &&
                !!r.body &&
                !JSON.parse(original?.delivery || "{}").mcpAttempted)) && (
              <button
                className="continueRun"
                disabled={!!busy || !online || !model || uploading}
                onClick={() =>
                  send(
                    tr(
                      "Continue from where you stopped, without repeating the previous response.",
                    ),
                    undefined,
                    undefined,
                    failure ? id : undefined,
                  )
                }
              >
                {tr("Continue")}
              </button>
            )}
          {local &&
            local.names.length > 0 &&
            !files.some((f) => f.event === id) && (
              <small className="unsentFiles">{local.names.join(" · ")}</small>
            )}
          {!responding && (local || unanswered) && retryTurn && (
            <div className="deliveryIssue" role="status">
              <span>
                {local
                  ? local.missing
                    ? tr("Not sent")
                    : tr("Delivery unconfirmed")
                  : tr("Message sent, no response")}
              </span>
              <button
                disabled={!online || !!busy || !model}
                onClick={() => send(undefined, retryTurn)}
              >
                {local ? tr("Resend") : tr("Retry response")}
              </button>
              {local && (
                <button
                  onClick={() =>
                    changeOutbox((items) =>
                      items.filter((x) => x.turn.messageId !== id),
                    )
                  }
                >
                  {tr("Dismiss")}
                </button>
              )}
            </div>
          )}
          {!deletedArtifact && r.role === "assistant" &&
            r.status === "done" &&
            !r.image &&
            r.body.trim() && (
              <>
              <MessageActions
              versions={versions.length>1&&<div className="responseVersions">
                <button disabled={!!busy||responding||position===0} aria-label={tr("Previous response")} onClick={()=>selectVersion(position-1)}><ChevronLeft/></button>
                <motion.span key={id} initial={quiet?false:{opacity:0,y:3}} animate={{opacity:1,y:0}} aria-live="polite">{position+1} / {versions.length}</motion.span>
                <button disabled={!!busy||responding||position===versions.length-1} aria-label={tr("Next response")} onClick={()=>selectVersion(position+1)}><ChevronRight/></button>
              </div>}
                key={id}
                activity={activityShortcut}
                text={r.body}
                url={location.origin + "/chat/" + chat + "#message-" + id}
                artifact={!!r.doc}
                rating={r.rating}
                reason={r.ratingReason}
                rate={async (rating, reason) => {
                  await post("/responses/" + id + "/rating", {
                    rating,
                    reason,
                  });
                  set((rows) =>
                    rows.map((row) =>
                      row.id === id
                        ? { ...row, rating, ratingReason: reason }
                        : row,
                    ),
                  );
                }}
                again={
                  !r.doc && !r.video && !r.music && question && !/^\s*\/mcp\b/i.test(question.body) &&
                  !responding && !busy && online && model && !uploading && !creation && !pendingFiles.length
                    ? () => send(undefined,{
                      ...JSON.parse(question.delivery||"{}"),chat,model,text:question.body,messageId:question.id,image:question.image??undefined,
                      files:files.filter(file=>file.event===question.id).map(file=>file.id),regenerate:id
                    })
                    : undefined
                }
              />
              </>
            )}
              <AnimatePresence initial={false}>
                {compactActivity && expandedActivity===id && (
                  <motion.div key={id} className="activityDetails"
                    initial={quiet?false:{opacity:0,y:-5,scale:.985}}
                    animate={{opacity:1,y:0,scale:1}}
                    exit={{opacity:0,y:-4,scale:.99}}
                    transition={{duration:quiet?0:.17,ease:"easeOut"}}>
                    {activityPanel}
                  </motion.div>
                )}
              </AnimatePresence>
        </div>}
      </motion.div>
    );
  }
  const titles = new Map(
    [...rows, ...localRows]
      .slice()
      .reverse()
      .map((r) => [r.chat, r.body]),
  );
  for (const c of threads)
    if (c.personaName) titles.set(c.id, c.title || c.participantNames || c.personaName);
    else if (c.title && titles.has(c.id)) titles.set(c.id,c.title);
  const chats = threads
    .filter(
      (c) =>
        !c.expires && (!project || project === c.project) && titles.has(c.id),
    )
    .map((c) => c.id);
  const docs = rows.filter(r => r.chat === chat)
    .filter((r) => r.doc)
    .reverse()
    .filter((r, i, a) => a.findIndex((v) => v.doc === r.doc) === i);
  const allHistories = React.useMemo(() => imageHistories(rows), [rows]);
  const histories = allHistories.filter(group=>group[0].chat===chat);
  const pictures=histories.map(group=>group.at(-1)!);
  const chosenImage = image && histories.some(group=>group.some(p=>p.image===image));
  const uploads = files.filter((f) => f.chat === chat);
  const mediaRows=Array.from(new Map(current.filter(r=>r.mediaState==="done"&&(r.music||r.video)).map(r=>[r.mediaRoot??r.music??r.video,r])).values());
  const count = docs.length + pictures.length + uploads.length+mediaRows.length;
  const matchesArtifact=(name:string)=>name.toLowerCase().includes(artifactSearch.trim().toLowerCase());
  const matchingMedia=mediaRows.filter(r=>matchesArtifact(r.body));
  const matchingDocs=docs.filter(r=>matchesArtifact(r.body));
  const matchingImages=pictures.filter(r=>matchesArtifact(r.body??"")).reverse();
  const matchingFiles=uploads.filter(f=>matchesArtifact(f.name));
  const visibleIds = new Set(chats);
  const visible = rows.filter((r) => visibleIds.has(r.chat));

  const artifactTotal =
    allHistories.filter(group=>visibleIds.has(group[0].chat)).length + new Set(visible.map(r=>r.doc).filter(Boolean)).size +
    files.filter((f) => visibleIds.has(f.chat)).length+new Set(visible.map(r=>r.mediaRoot).filter(Boolean)).size;
  async function browseDrive() {
    if (!(await discard())) return;
    if (temporary) go(v7());
    clearPanel();
    filterDriveProject(undefined);
    page("artifacts");
    if (compact) toggle(false);
  }
  const scope = projects.find((p) => p.id === project);
  const home = scope && view === "chat" && !current.length && !temporary;
  const chatSurface = useScreenTransition<HTMLDivElement>(
    [view, project, chat, temporary, current.length ? "thread" : "home"].join(
      "/",
    ),
  );
  const counts = new Map<string, number>();
  for (const c of threads)
    if (c.project && titles.has(c.id))
      counts.set(c.project, (counts.get(c.project) || 0) + 1);
  async function enterProject(id?: string, index = false) {
    if (!(await discard())) return;
    projectSet(id);
    visitFolder(null);
    filterDriveProject(undefined);
    changeDrive(emptyDrive);
    searchProjects("");
    go(v7());
    if (index) page("projects");
  }
  function dropFiles(destination:{project?:string,chat?:string}){
    return {
      onDragOver:(e:React.DragEvent)=>{if(e.dataTransfer.types.some(t=>t==="Files"||t==="application/x-forma-file")){e.preventDefault();e.dataTransfer.dropEffect="copy"}},
      onDrop:async(e:React.DragEvent)=>{
        e.preventDefault();
        const id=e.dataTransfer.getData("application/x-forma-file"), incoming=Array.from(e.dataTransfer.files);
        try{
          if(id){
            const src=files.find(f=>f.id===id);
            if(!src||src.chat===destination.chat||threads.find(t=>t.id===src.chat)?.expires)return;
            const blob=await (await checkedFetch("/files/"+id,{})).blob();
            incoming.push(new File([blob],src.name,{type:blob.type}))
          }
          if(!incoming.length)return;
          if(!incoming.every(validUpload))throw Error(tr("Choose nonempty documents up to 50 MB or images up to 14 MB."));
          const target=destination.chat||v7();
          if(!destination.chat)await checkedFetch("/chats",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:target,temporary:false,project:destination.project})});
          for(const f of incoming){
            const data=new FormData();data.append("chat",target);data.append("file",f);
            await checkedFetch("/drive/upload",{method:"POST",body:data})
          }
          await refresh();
          void modal({title:tr("File copied"),message:incoming.map(f=>f.name).join(", "),action:tr("Close")})
        }catch(error){await refresh();void showError(error instanceof Error?error:Error(tr("Copy file failed")))}
      }
    }
  }
  function chatActions(id: string) {
    return [
      {
        id: "link",
        label: tr("Copy link"),
        run: () => copyValue(location.origin + "/chat/" + id),
      },
      ...(projects.length
        ? [
            {
              id: "move",
              label: tr("Move chat"),
              children: [{ id: "", name: tr("No project") }, ...projects].map(
                (p) => ({
                  id: p.id,
                  label: p.name,
                  checked:
                    (threads.find((c) => c.id === id)?.project || "") === p.id,
                  run: () => moveChat(id, p.id),
                }),
              ),
            },
          ]
        : []),
      { id: "delete", label: tr("Delete chat"), run: () => erase(id) },
    ];
  }
  async function moveChat(id: string, dest: string) {
    const currentProject = threads.find((c) => c.id === id)?.project || "";
    if (dest === null || dest === currentProject) return;
    try {
      await post("/chats/" + id + "/project", { project: dest || null });

      if (id === chat) projectSet(dest || undefined);
      await refresh();
    } catch (e) {
      void showError(e);
    }
  }
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {mediaEdit&&<MediaEditor key={mediaEdit.id} {...mediaEdit} select={version=>{navigation.replaceNext();openMedia(mediaEdit.id,version)}} close={()=>{
        publicationChanged(n=>n+1);void refresh();
        if(!navigation.backIf(prev=>prev.startsWith("/workspace/artifacts")||prev.startsWith("/chat/")))setMediaEdit(undefined);
      }}/>}
      {styleDraft&&<StyleEditor draft={styleDraft} close={()=>{editStyle(undefined);publicationChanged(n=>n+1)}}/>}
      {knowledgeId!==undefined&&<KnowledgeEditor {...knowledgeId} model={model} parent={driveFolder} groups={[
        {title:tr("Projects"),items:projects},
        {title:tr("Personas"),items:personas},
        {title:tr("Chats"),items:threads.filter(c=>!c.expires).map(c=>({id:c.id,name:titles.get(c.id)||c.title||c.id.slice(-6)}))}
      ]} close={()=>editKnowledge(undefined)} saved={()=>publicationChanged(n=>n+1)}/>}
      {personaEditor && <PersonaEditor model={model} personas={personas} {...personaEditor} parent={driveFolder}
        close={()=>editPersona(undefined)}
        saved={()=>{publicationChanged(n=>n+1);void refresh()}}
        start={async id=>{await refresh();projectSet(undefined);go(id)}} />}
      {settings && (
        <Settings
          projects={projects}
          project={project}
          access={access}
          user={user}
          renamed={name=>setUser(previous=>previous&&{...previous,name})}
          saved={async (enabled) => {
            enableWeb(enabled);
            if (!enabled) setWeb(false);
            const r = await fetch("/models");
            if (r.ok) {
              const m = (await r.json()) as string[];
              list(m);
              if (!m.includes(model)) pick(m[0] || "");
            }
          }}
          owner={owner}
          ttl={ttl}
          model={model}
          models={models}
          effort={effort}
          setEffort={setEffort}
          setModel={setModel}
          active={settings}
          tab={configureUser}
          close={() => {
            if (
              temporary ||
              !navigation.backIf((prev) => prev === address(screen))
            )
              configureUser(undefined);
          }}
        />
      )}
      {learned === chat && !temporary && !settings && view === "chat" && (
        <motion.button
          {...rise}
          className="memoryNotice"
          onClick={() => {
            notifyMemory("");
            configureUser("memory");
          }}
        >
          <Brain />
          {tr("Memory updated")}
          <ChevronRight />
        </motion.button>
      )}
      {form && (
        <ProjectForm
          item={form}
          close={() => configure(undefined)}
          save={async (values) => {
            if (!form.id && !(await discard())) return;
            const saved = await post(
              form.id ? "/projects/" + form.id : "/projects",
              values,
            );
            await refresh();
            if (!form.id) await enterProject(saved.id);
          }}
          remove={async () => {
            const res = await fetch("/projects/" + form.id, {
              method: "DELETE",
            });
            if (!res.ok) throw Error(tr("Could not delete project"));
            await refresh();
            await enterProject(undefined, true);
          }}
        />
      )}
      {finding && (
        <Find snapshot={!temporary&&editor?.find(v=>v.version===version&&v.doc)||undefined}
        duplicate={async template=>{
          if(!(await discard()))return;
          try{await ensure();link(undefined);versionSet(0);edit([{chat,title:template.title,blocks:structuredClone(template.blocks),version:0}])}catch(e){void showError(e)}
        }} owner={owner} draft={temporary?"":draft} apply={s=>{type(prev=>[prev,s].filter(Boolean).join("\n"));area.current?.focus()}} commands={[
        {title:tr("New chat"),run:()=>enterProject(project)},
        {title:tr("Artifacts"),run:()=>browseDrive()},
        {title:tr("Create project"),run:()=>configure({})},
        {title:tr("New document"),run:()=>showDocument()},
        {title:tr("Whiteboard"),run:()=>showDocument(undefined,"whiteboard")},
        {title:tr("Presentation"),run:()=>showDocument(undefined,"slides")},
        {title:tr("Spreadsheet"),run:()=>showDocument(undefined,"sheet")}
      ]} items={hits} close={() => find(false)} pick={pickHit} />
      )}
      {sharing && (
        <Share
          page={screen}
          key={sharing.id}
          changed={() => publicationChanged((n) => n + 1)}
          target={sharing}
          close={() => {
            if (
              sharing.file &&
              navigation.backIf((prev) =>
                prev.startsWith("/workspace/artifacts"),
              )
            )
              return;
            share(undefined);
          }}
        />
      )}
      <div inert={!!mediaEdit} className={"layout" + (panelActive ? " hasArtifacts" : "")}>
        <AnimatePresence initial={false}>
          {compact && side && (
            <motion.button
              key="veil"
              {...fade}
              exit={{ opacity: 0, pointerEvents: "none" }}
              className="scrim"
              aria-label={tr("Close menu")}
              onClick={() => toggle(false)}
            />
          )}
          {side && (
            <motion.aside
              key="drawer"
              aria-label={tr("Navigation")}
              initial={
                quiet
                  ? false
                  : {
                      opacity: 0,
                      x: compact ? "-100%" : 0,
                      marginLeft: compact ? 0 : -252,
                    }
              }
              animate={{
                opacity: 1,
                x: 0,
                marginLeft: 0,
                pointerEvents: "auto",
              }}
              exit={{
                opacity: 0,
                x: !quiet && compact ? "-100%" : 0,
                marginLeft: !compact && !quiet ? -252 : 0,
                pointerEvents: "none",
              }}
              transition={{
                ...transition,
                duration: quiet ? 0 : compact ? 0.22 : 0.15,
              }}
            >
              <header>
                <Logo />
                Forma
                <button
                  aria-label={tr("Collapse")}
                  onClick={() => toggle(false)}
                >
                  {compact ? <X /> : <PanelLeft />}
                </button>
              </header>
              <button className="new" onClick={() => enterProject(project)}>
                <SquarePen />
                {tr("New chat")}
              </button>
              <button className="findOpen" onClick={() => find(true)}>
                <Search />
                {tr("Search")}
                {!compact && (
                  <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
                )}
              </button>
              <button
                className={view === "artifacts" ? "selected" : ""}
                onClick={browseDrive}
              >
                {view === "artifacts" && <Selection group="sidebar" />}
                <Layers />
                {tr("Artifacts")}
              </button>
              <div className="projectsNav">
                <button
                  className={view === "projects" ? "selected" : ""}
                  onClick={() => enterProject(undefined, true)}
                >
                  <Folders />
                  {tr("Projects")}
                </button>
                <button
                  title={tr("Create project")}
                  aria-label={tr("Create project")}
                  onClick={() => configure({})}
                >
                  <Plus />
                </button>
              </div>
              <div className="projectLinks">
                {projects.slice(0, 4).map((p) => (
                  <button
                    key={p.id} {...dropFiles({project:p.id})}
                    className={project === p.id ? "selected" : ""}
                    {...contextActions(() => [
                      {
                        id: "edit",
                        label: tr("Edit project"),
                        run: () => configure(p),
                      },
                      {
                        id: "open",
                        label: tr("Open"),
                        run: () => enterProject(p.id),
                      },
                    ])}
                    onClick={() => enterProject(p.id)}
                  >
                    <Folder />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
              {scope && (
                <button className="allThreads" onClick={() => enterProject()}>
                  <ChevronLeft />
                  {tr("All chats")}
                </button>
              )}
              <small>{tr("Recent")}</small>
              <nav>
                {chats.map((id) => (
                  <div
                    className="chatline" {...dropFiles({chat:id})}
                    key={id}
                    {...contextActions(() => chatActions(id))}
                  >
                    <button
                      key={id}
                      className={
                        chat === id && view === "chat" ? "selected" : ""
                      }
                      onClick={() => go(id)}
                    >
                      {chat === id && view === "chat" && (
                        <Selection group="sidebar" />
                      )}
                      <MessageSquare />
                      <span>{titles.get(id)}</span>
                    </button>
                    <button
                      aria-label={tr("Chat options")}
                      onClick={(e) => openActions(e, chatActions(id))}
                    >
                      <Ellipsis />
                    </button>
                  </div>
                ))}
                {!chats.length && <p>{tr("Your chats will appear here.")}</p>}
              </nav>
              <AppControls sidebar />
              <footer>
                <Box />
                <button
                  aria-label={tr("Copy local ID")}
                  onClick={async () => {
                    try {
                      if (!(await copyValue(owner))) return;
                      await modal({
                        title: tr("Local ID copied"),
                        action: "OK",
                      });
                    } catch (e) {
                      void showError(e);
                    }
                  }}
                >
                  {user
                    ? user.admin
                      ? tr("Administrator")
                      : tr("My account")
                    : tr("Guest ·") + " " + owner.slice(-6)}
                </button>

                <button
                  className="settingsOpen"
                  aria-label={tr("Settings")}
                  title={tr("Settings")}
                  onClick={() => configureUser("general")}
                >
                  <SettingsIcon />
                </button>
              </footer>
            </motion.aside>
          )}
        </AnimatePresence>
        <main
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              if (view === "chat" && !busy) drag(true);
            }
          }}
          onDragLeave={(e) => {
            if (
              !(e.relatedTarget instanceof Node) ||
              !e.currentTarget.contains(e.relatedTarget)
            )
              drag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            drag(false);
            if (view === "chat")
              void attachFiles(Array.from(e.dataTransfer.files));
          }}
          inert={(compact && side) || (panelActive && (compact || fullPanel))}
        >
          <AnimatePresence>
            {dragging && (
              <motion.div {...fade} className="dropOverlay">
                <FileFan />
                {tr("Drop to attach to chat")}
              </motion.div>
            )}
          </AnimatePresence>
          <header>
            {!side && (
              <button aria-label="Menu" onClick={() => toggle(true)}>
                {compact ? <Menu /> : <PanelLeft />}
              </button>
            )}
            <ModelSelect
              label={tr("Model")}
              compact
              value={model}
              models={models}
              onChange={setModel}
            />
            {view==="chat" && !temporary && <button className="personaBadge" aria-label={tr("Start a persona chat")} title={active?.personaName ? active.personaName+" · v"+active.personaVersion : tr("Start a persona chat")} onClick={choosePersona}>
              {active?.personaName ? <PersonaMark name={active.personaName} id={active.personaId} version={active.personaVersion}/> : <ContactRound/>}
              {active?.personaName && <span>{active.participantNames||active.personaName} · v{active.personaVersion}</span>}
            </button>}
            {scope && !home && (
              <button
                className="scopeLink"
                onClick={() => enterProject(scope.id)}
              >
                <Folder />
                <span>{scope.name}</span>
              </button>
            )}
            {compact && (
              <button
                className="mobileNew"
                aria-label={tr("New chat")}
                onClick={() => go(v7())}
              >
                <SquarePen />
              </button>
            )}
            {view === "chat" && (
              <>
                {!scope && (
                  <button
                    className={"tempSwitch" + (temporary ? " expiry" : "")}
                    aria-label={
                      temporary
                        ? tr("End temporary chat")
                        : tr("Start temporary chat")
                    }
                    aria-pressed={temporary}
                    title={
                      temporary
                        ? tr("End temporary chat")
                        : tr("Start temporary chat")
                    }
                    onClick={toggleTemporary}
                  >
                    <MessageCircleDashed />
                    {temporary && (
                      <>
                        <span>{tr("Temporary")}</span>
                        <X />
                      </>
                    )}
                  </button>
                )}
                {inConversation && <button
                  className="artifactTrigger"
                  aria-label={tr("Chat artifacts")}
                  aria-expanded={panelActive}
                  onClick={() =>
                    panelActive
                      ? canvas || editor
                        ? browse()
                        : closePanel()
                      : browse()
                  }
                >
                  <PanelRight />
                  <span>{tr("Artifacts")}</span>
                  {!!count && <small>{count}</small>}
                </button>}
              </>
            )}
          </header>
          {chosenImage && view === "chat" && (
            <button
              className="selectedImage"
              onClick={() => {
                attach(undefined);
                mark(undefined);
              }}
            >
              <img width="28" src={url(image!)} />
              {mask ? tr("Selected area") : tr("Image in context")}
              <X />
            </button>
          )}
          {view === "projects" ? (
            <ProjectIndex
              query={projectQuery}
              search={searchProjects}
              projects={projects}
              counts={counts}
              open={enterProject}
              edit={configure}
              create={() => configure({})}
            />
          ) : view === "artifacts" ? (
            <Drive
              useReference={id=>{
                go(v7());
                projectSet(driveProject);
                createImage({aspectRatio:"1:1",style:"auto",references:[id],bindings:bindingsFor([id])});
                requestAnimationFrame(()=>area.current?.focus());
              }}
              createDocument={(kind) => {
                const source = kind === "website" ? reactStarter : undefined;
                edit([{
                  chat: v7(),
                  library: { project: driveProject, parent: driveFolder },
                  version: 0,
                  title: source ? tr("Website") : "",
                  blocks: kind==="todo"?[todoBlock()]:kind==="slides"?[deckBlock()]:kind==="whiteboard"?[boardBlock()]:kind==="sheet"?[sheetBlock()]:source ? [pageBlock(source)] : undefined,
                }]);
                versionSet(0);
              }}
              createStyle={()=>editStyle({parent:driveFolder})}
              createKnowledge={()=>editKnowledge({id:""})}
              createPersona={()=>editPersona({})}
              media={
                <MediaButton
                  createMusic={prompt=>{go(v7());startMusic(prompt)}}
                  apply={(v) => {
                    go(chat);
                    type((prev) => [prev, v].filter(Boolean).join("\n"));
                  }}
                />
              }
              filters={driveFilters}
              changeFilters={(patch) =>
                changeDrive((prev) => ({ ...prev, ...patch }))
              }
              invalidFolder={() => {
                navigation.replaceNext();
                visitFolder(null);
              }}
              share={(id, version) =>
                share({
                  id,
                  version,
                  file: files.find((f) => f.id === id)?.name,
                })
              }
              project={driveProject}
              projects={projects}
              filterProject={filterDriveProject}
              titles={titles}
              folder={driveFolder}
              navigate={visitFolder}
              origin={go}
              refresh={refresh}
              revision={
                rows.length +
                rows.filter(pending).length * 2 + rows.filter(r=>r.mediaState==="done").length +
                publicationRevision
              }
              open={(entry, version) => {
                if(entry.mediaId)return openMedia(entry.id,version);
                if(entry.kind==="style")return editStyle({refId:{id:entry.id,version:version??entry.version}});
                if(entry.kind==="knowledge")return editKnowledge({id:entry.id,version});
                if(entry.kind==="persona") return editPersona({id:entry.id,version});
                const row = entry.kind==="image"&&version
                  ? rows.find(r=>r.id===entry.imageEvents?.[version-1])
                  : version
                  ? rows.find(
                      (r) => r.doc === entry.id && r.version === version,
                    )
                  : rows.find((r) => r.id === entry.event);
                if (!row) {
                  void showError(
                    new Error(tr("Refresh the library to open this item.")),
                  );
                  return;
                }
                if (row.image) void open(row);
                else void showDocument(row);
              }}
            />
          ) : (
            <div
              ref={chatSurface}
              className={
                (current.length ? "thread" : home ? "projectHome" : "welcome") +
                (temporary ? " temporaryChat" : "")
              }
            >
              {current.length ? (
                <article
                  key={chat}
                  onWheel={(e) => {
                    if (e.deltaY < 0) following.current = false;
                  }}
                  onTouchMove={() => {
                    following.current = false;
                  }}
                  onPointerDown={(e) => {
                    if (
                      e.target === e.currentTarget ||
                      (e.target instanceof HTMLElement &&
                        e.target.dataset.virtuosoScroller)
                    )
                      following.current = false;
                  }}
                  onKeyDown={(e) => {
                    if (["Home", "PageUp", "ArrowUp"].includes(e.key))
                      following.current = false;
                  }}
                >
                  <ThreadPrimitive.Root style={{ height: "100%" }}>
                    <Virtuoso
                      key={chat + "/" + citationTarget}
                      scrollerRef={trackScroller}
                      atBottomThreshold={20}
                      atBottomStateChange={onBottom}
                      totalListHeightChanged={followSize}
                      initialTopMostItemIndex={{
                        index:
                          citedIndex >= 0
                            ? citedIndex
                            : responding
                              ? current.length
                              : current.length - 1,
                        align: "end",
                      }}
                      followOutput={(atBottom) =>
                        atBottom && following.current ? "auto" : false
                      }
                      totalCount={current.length + (responding ? 1 : 0)}
                      itemContent={(i) =>
                        i === current.length ? (
                          <motion.div {...rise} className="assistant liveReply">
                            <Logo />
                            <div>
                              {progress && (
                                <AnswerActivity
                                  openPage={openPage}
                                  log={progress.log}
                                  live={progress.since}
                                  summary={streaming ? explanation : undefined}
                                  expanded={expandedActivity === "live"}
                                  toggle={() =>
                                    inspectActivity((v) =>
                                      v === "live" ? undefined : "live",
                                    )
                                  }
                                />
                              )}
                              {streaming && (stream || liveUI) ? (
                                <ResponseUI
                                  text={stream}
                                  ui={liveUI}
                                  open={openPage}
                                  live
                                />
                              ) : null}
                            </div>
                          </motion.div>
                        ) : current[i] ? (
                          renderMessage(current[i])
                        ) : null
                      }
                    />
                  </ThreadPrimitive.Root>
                </article>
              ) : temporary ? (
                <motion.div key={chat} className="tempIntro">
                  <MessageCircleDashed />
                  <h1>{tr("Temporary chat")}</h1>
                  <p>
                    {tr(
                      "This chat stays out of history and does not use project context.",
                    )}
                  </p>
                  <p>
                    {tr(
                      "Messages, attachments and artifacts are automatically deleted after",
                    )}{" "}
                    {ttl / 60000} min.
                  </p>
                </motion.div>
              ) : active?.personaName ? (
                <motion.div key={chat} className="personaIntro" {...rise}>
                  <PersonaMark name={active.personaName} id={active.personaId} version={active.personaVersion}/>
                  <h1>{active.participantNames||active.personaName}</h1>
                  <p>{active.personaGreeting}</p>
                  <small>{tr("Personal memory is off for this chat.")}</small>
                </motion.div>
              ) : home ? (
                <motion.div className="projectIntro">
                  <button onClick={() => enterProject(undefined, true)}>
                    <ChevronLeft />
                    {tr("Projects")}
                  </button>
                  <div className="projectHeading">
                    <h1>{scope.name}</h1>
                    <button
                      aria-label={tr("Edit project")}
                      onClick={() => configure(scope)}
                    >
                      <Settings2 />
                    </button>
                  </div>
                  {scope.description && <p>{scope.description}</p>}
                </motion.div>
              ) : (
                <motion.div key={chat} className="intro">
                  <Logo />
                  <h1>
                    {tr("What would you like to")} <em>{tr("explore?")}</em>
                  </h1>
                </motion.div>
              )}
              <motion.div className="composer">
                {!atEnd && !!current.length && (
                  <button
                    className="jumpEnd"
                    aria-label={tr("Jump to latest message")}
                    onClick={() => {
                      following.current = true;
                      jumpToEnd();
                    }}
                  >
                    <ArrowDown />
                  </button>
                )}
                {image && !chosenImage && (
                  <div className="attachedPhoto">
                    <button
                      onClick={() =>
                        open({
                          id: image,
                          chat,
                          image,
                          body: tr("Attached image"),
                          status: "done",
                          role: "user",
                        })
                      }
                    >
                      <img
                        width="44"
                        height="44"
                        src={url(image)}
                        alt={tr("Attached image")}
                      />
                      <Brush />
                      {tr("Edit image")}
                    </button>
                    <button
                      aria-label={tr("Remove image")}
                      onClick={() => {
                        attach(undefined);
                        mark(undefined);
                      }}
                    >
                      <X />
                    </button>
                  </div>
                )}
                {!!pendingFiles.length && (
                  <div className="pendingFiles">
                    {pendingFiles.map((f, i) => {
                      const active =
                        transfer?.file === f ? transfer : undefined;
                      const ready = readyFiles.current.get(f)?.chat === chat;
                      const ext = f.name.split(".").pop()?.toUpperCase();
                      return (
                        <motion.div
                          key={f.name + f.lastModified + i}
                          {...rise}
                          className="uploadRow"
                          data-error={!!active?.error}
                        >
                          <span className="fileBadge" data-ext={ext}>
                            {ext}
                          </span>
                          <div>
                            <strong>{f.name}</strong>
                            <small>
                              {ready
                                ? tr("Ready")
                                : active
                                  ? active.error ||
                                    (active.ratio === 1
                                      ? uploadProgress.includes(" · ")
                                        ? uploadProgress.split(" · ").at(-1)
                                        : tr("Extracting text")
                                      : Math.floor(active.ratio * 100) +
                                        "%" +
                                        (active.seconds
                                          ? " · ≈ " + active.seconds + " s"
                                          : ""))
                                  : f.size > 1048576
                                    ? (f.size / 1048576).toFixed(1) + " MB"
                                    : Math.ceil(f.size / 1024) + " KB"}
                            </small>
                            {active && !active.error && (
                              <progress
                                value={
                                  active.ratio === 1 ? undefined : active.ratio
                                }
                                max={1}
                              />
                            )}
                          </div>
                          {active?.error && (
                            <button
                              disabled={!!busy || !online}
                              aria-label={tr("Retry") + " " + f.name}
                              onClick={() => send()}
                            >
                              <RotateCcw />
                            </button>
                          )}
                          <button
                            aria-label={
                              (uploading ? tr("Cancel") : tr("Remove")) +
                              " " +
                              f.name
                            }
                            disabled={uploading && !active}
                            onClick={() => {
                              if (uploading) {
                                active?.controller.abort();
                                return;
                              }
                              if (active) {
                                transferSet(undefined);
                                issue(undefined);
                              }
                              queueFiles((prev) =>
                                prev.filter((_, j) => i !== j),
                              );
                            }}
                          >
                            <X />
                          </button>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
                {!online && <Offline />}
                {attempt > 0 && busy === chat && (
                  <Activity
                    label={tr("Reconnecting") + " · " + attempt + "/2"}
                  />
                )}
                {sendIssue?.chat === chat && !busy && (
                  <div className="deliveryIssue" role="alert">
                    <span>
                      {tr("Not sent")} · {sendIssue.error}
                    </span>
                    <button
                      disabled={!online}
                      onClick={() => send(sendIssue.reply)}
                    >
                      {tr("Resend")}
                    </button>
                    <button onClick={() => issue(undefined)}>
                      {tr("Dismiss")}
                    </button>
                  </div>
                )}
                {uploading && !transfer && (
                  <Activity
                    label={uploadProgress || tr("Processing attachments")}
                  />
                )}
                <AnimatePresence>
                  {creation && (
                    <ImageOptionsBar
                      video={wantsVideo(draft)}
                      upload={async (files) => {
                        await ensure();
                        return Promise.all(files.map((f) => upload(f, chat)));
                      }}
                      value={creation}
                      change={(next) => {
                        const remaining=next?.bindings??[];
                        const removed=linkedMentions.filter(r=>!remaining.some(b=>b.alias===creation.bindings?.[r.number-1].alias));
                        if(removed.length)type(removed.reverse().reduce((s,r)=>s.slice(0,r.start)+s.slice(r.end).replace(/^ /,""),draft));
                        createImage(next);
                        if (!document.activeElement?.closest(".creationPopover")) area.current?.focus();
                      }}
                    />
                  )}
                </AnimatePresence>
                {user &&
                  !creation &&
                  !mask &&
                  /^\/mcp(?:\s+[^\s]*)?$/i.test(draft) && (
                    <McpMenu
                      draft={draft}
                      choose={(name) => {
                        setWeb(false);
                        type("/mcp " + name + " ");
                        area.current?.focus();
                      }}
                    />
                  )}
                {!creation &&
                  !mask &&
                  /^(?:\/skill(?: +[\w-]*)?|\$[\w-]*)$/i.test(draft) && (
                    <SkillMenu
                      draft={draft}
                      manage={() => configureUser("skills")}
                      choose={(name) => {
                        type("/skill " + name + " ");
                        area.current?.focus();
                      }}
                    />
                  )}
                {!!queued.length && (
                  <MessageQueue
                    progress={responding ? progress : undefined}
                    key={chat}
                    items={queued}
                    paused={paused.includes(chat)}
                    toggle={() => pauseQueue(!paused.includes(chat))}
                    edit={(id,text)=>setCommands(prev=>prev.map(c=>c.id===id?{...c,text}:c))}
                    promote={(id) =>
                      setCommands((prev) => {
                        const item = prev.find((c) => c.id === id);
                        return item
                          ? [item, ...prev.filter((c) => c.id !== id)]
                          : prev;
                      })
                    }
                    remove={(id) =>
                      setCommands((prev) => prev.filter((c) => c.id !== id))
                    }
                  />
                )}
                {menuVisible&&<MentionList matches={matching} active={activeMention} choose={mentionOnce} status={mentionStatus}/>}
                <div className="composeField">
                  {musicMode&&<button type="button" className="mentionChip" aria-label={tr("Exit music mode")} onClick={()=>{setMusicMode(false);area.current?.focus()}}><Music2 size={16}/>{tr("Create music")}<X size={14}/></button>}
                  {web&&!creation&&<button className="mentionChip researchChip" onClick={()=>selectSearch(false)} aria-label={tr("Remove search mode")}>
                    {web==="research"?tr("Deep research"):tr("Web search")} <X size={14}/>
                  </button>}
                  {mention && <button className="mentionChip" aria-label={tr("Remove mention")} onClick={()=>{setMention(undefined);area.current?.focus()}}>@{mention.name} <X size={14}/></button>}
                  <div className="mentionField">
                  {linkedMentions.length>0&&<MentionHighlights key="highlights" text={draft} ranges={linkedMentions}/>}
                  <textarea key="message"
                    aria-label={tr("Message")}
                    onPaste={(e) => {
                      if (e.clipboardData.files.length) {
                        e.preventDefault();
                        void attachFiles(Array.from(e.clipboardData.files));
                      }
                    }}
                    ref={area}
                    rows={1}
                    value={draft}
                    aria-autocomplete="list"
                    aria-controls={menuVisible?"composer-mentions":undefined}
                    aria-activedescendant={menuVisible&&matching.length?"mention-"+activeMention:undefined}
                    onSelect={e=>setCaret(e.currentTarget.selectionStart===e.currentTarget.selectionEnd?e.currentTarget.selectionStart:-1)}
                    onChange={(e) => {
                      const field=e.currentTarget;
                      const edit=editMentions(draft,field.value,field.selectionStart,creation?.bindings??[]);
                      if(creation&&edit.removed.length){
                        const references=creation.references?.filter(id=>!edit.removed.includes(id))??[];
                        createImage({...creation,references,bindings:bindingsFor(references,creation.bindings)});
                      }
                      if(edit.text!==field.value){
                        field.value=edit.text;
                        field.setSelectionRange(edit.caret,edit.caret);
                      }
                      type(edit.text);
                      setCaret(edit.caret);
                      highlightPersona(0);
                    }}
                    onKeyDown={(e) => {
                      if(menuVisible&&e.key==="Escape"){e.preventDefault();e.stopPropagation();setCaret(-1);return}
                      if(menuVisible&&matching.length&&!e.nativeEvent.isComposing){
                        if(e.key==="ArrowDown"||e.key==="ArrowUp"){
                          e.preventDefault();highlightPersona((activeMention+(e.key==="ArrowDown"?1:-1)+matching.length)%matching.length);return;
                        }
                        if(!e.shiftKey&&(e.key==="Tab"||e.key==="Enter")){
                          e.preventDefault();mentionOnce(matching[highlight]??matching[0]);return;
                        }
                      }
                      if(e.key==="Backspace"&&!draft&&mention)setMention(undefined);
                      if (
                        (!compact || e.ctrlKey || e.metaKey) &&
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    readOnly={stopping}
                    placeholder={
                      responding
                        ? tr("Steer or queue a message…")
                        : musicMode ? tr("Describe the music, mood and duration…")
                        : web && !creation
                          ? web==="research"?tr("What should I research?"):tr("Search the web…")
                          : creation
                            ? compact
                              ? tr("Describe the image…")
                              : tr("Describe the image you want to create…")
                            : pendingFiles.length
                              ? tr("Ask about your files…")
                              : temporary && !mask
                                ? compact
                                  ? tr("Message…")
                                  : tr("Send a temporary message…")
                                : mask
                                  ? tr(
                                      "Describe what to change in the selection…",
                                    )
                                  : compact
                                    ? home
                                      ? tr("Message…")
                                      : tr("Write a message…")
                                    : home
                                      ? tr("Start a chat in this project…")
                                      : tr(
                                          "Ask a question or describe an image…",
                                        )
                    }
                  />
                  </div>
                  {responding ? (
                    <footer className="runActions">
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        disabled={!target || stopping || uploading || !online}
                        onClick={() => interrupt()}
                        aria-label={tr("Stop generation")}
                        title={tr("Stop generation")}
                      >
                        <Square fill="currentColor" />
                      </motion.button>
                      <DeliveryButton
                        key={chat}
                        steer={steerNext}
                        stopping={stopping}
                        enabled={canQueue && (!steerNext || canSteer)}
                        submit={submitDuringGeneration}
                        choose={(value) => {
                          setSteerNext(value);
                          area.current?.focus({preventScroll:true});
                        }}
                      />
                    </footer>
                  ) : (
                    <footer>
                      <Attachment onFiles={attachFiles} />
                      {!musicMode && !creation && !mask && !temporary && (
                        <MediaButton
                          createMusic={startMusic}
                          composer
                          createImage={()=>{
                            setWeb(false);
                            createImage({aspectRatio:"1:1",style:"auto"});
                            area.current?.focus();
                          }}
                          apply={(v) => {
                            type((prev) =>
                              [prev, v].filter(Boolean).join("\n"),
                            );
                            area.current?.focus();
                          }}
                        />
                      )}
                      {!musicMode && !creation && !mask && (
                        <WebMode
                          active={web}
                          enabled={!!webEnabled}
                          choose={selectSearch}
                        />
                      )}

                      {temporary && !creation && !mask && (
                        <button
                          className="pill imagePrompt"
                          aria-label={tr("Create image")}
                          onClick={() => {
                            createImage({ aspectRatio: "1:1", style: "auto" });
                            area.current?.focus();
                          }}
                        >
                          <ImagePlus />
                          <span>{tr("Create image")}</span>
                        </button>
                      )}
                      <EffortControl
                        model={model}
                        value={effort}
                        change={setEffort}
                      />
                      {historyLimit > 0 && (
                        <ContextMeter
                          chat={chat}
                          model={model}
                          refresh={refresh}
                          key={chat}
                          rows={current}
                          limit={historyLimit}
                          through={active?.throughEvent}
                          summaryBytes={active?.summaryBytes ?? 0}
                          draft={draft}
                        />
                      )}
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        className="send"
                        type="button"
                        {...sendGesture}
                        onMouseDown={(event) => {
                          if (event.button === 0 && document.activeElement === area.current)
                            event.preventDefault();
                        }}
                        aria-label={
                          musicRequest ? tr("Generate music") : !mask && wantsVideo(draft) ? tr("Create video") : creation ? tr("Generate image") : tr("Send")
                        }
                        disabled={
                          !online ||
                          !!busy ||
                          !!active?.responding ||
                          uploading ||
                          !model ||
                          (!draft.trim() &&
                            (musicMode || !!creation || !pendingFiles.length))
                        }
                      >
                        {musicRequest ? <Music2/> : !mask && wantsVideo(draft) ? <VideoIcon/> : creation ? <ImagePlus /> : <ArrowUp />}
                      </motion.button>
                    </footer>
                  )}
                </div>
              </motion.div>
              {temporary ? (
                <button
                  className="tempNote"
                  onClick={() =>
                    modal({
                      title: tr("How temporary chat works"),
                      message:
                        tr("The server keeps this chat for") +
                        " " +
                        ttl / 60000 +
                        " " +
                        tr(
                          "min after the first message, saved attachment or artifact. Leaving the page does not pause the timer. To delete sooner, select End temporary chat. AI providers may have their own retention policies.",
                        ),
                      action: tr("Got it"),
                    })
                  }
                >
                  <Timer />
                  {deadline
                    ? tr("Expires at") +
                      " " +
                      new Date(deadline).toLocaleTimeString(language, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : tr("How it works")}
                </button>
              ) : home ? (
                <>
                  <section className="projectHistory">
                    <h3>
                      {tr("Chats")} <small>{chats.length}</small>
                    </h3>
                    {!chats.length && (
                      <p>
                        {tr(
                          "Send the first message to start a chat in this project.",
                        )}
                      </p>
                    )}
                    {chats.map((id) => (
                      <button key={id} onClick={() => go(id)}>
                        <MessageSquare />
                        <span>{titles.get(id)}</span>
                        <ChevronRight />
                      </button>
                    ))}
                  </section>
                  <section className="projectContext">
                    <button onClick={() => configure(scope)}>
                      <NotebookText />
                      {tr("Instructions")}
                      <ChevronRight />
                    </button>
                    <p>
                      {scope.instructions ||
                        tr(
                          "Define how the model should respond in this project.",
                        )}
                    </p>
                    <button onClick={browseDrive}>
                      <Layers />
                      {tr("Artifacts")}
                      <small>{artifactTotal}</small>
                    </button>
                  </section>
                </>
              ) : (
                !current.length &&
                !creation &&
                !draft &&
                !pendingFiles.length &&
                !image && (
                  <Starters
                    key={String(temporary) + String(settings)}
                    personalized={!temporary && !settings}
                    resume={go}
                    use={(prompt) => {
                      type(prompt);
                      area.current?.focus();
                    }}
                  />
                )
              )}
            </div>
          )}
        </main>
        <AnimatePresence>
          {panelActive && (
            <motion.div
              key="artifacts"
              role="complementary"
              aria-label={tr("Artifacts")}
              className={
                "artifacts" +
                (fullPanel ? " expanded" : "") +
                (editor || canvas ? " editing" : "")
              }
              style={
                { "--panelWidth": panelSize + "vw" } as React.CSSProperties
              }
              initial={quiet ? false : { opacity: 0, x: compact ? 0 : 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, pointerEvents: "none" }}
            >
              {!compact && !fullPanel && (editor || canvas) && (
                <div
                  className="splitter"
                  role="separator"
                  tabIndex={0}
                  aria-label={tr("Panel width")}
                  aria-orientation="vertical"
                  aria-valuenow={panelSize}
                  aria-valuemin={32}
                  aria-valuemax={68}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
                      setPanelSize((x) =>
                        Math.max(
                          32,
                          Math.min(68, x + (e.key === "ArrowLeft" ? 2 : -2)),
                        ),
                      );
                  }}
                  onPointerDown={(e) =>
                    e.currentTarget.setPointerCapture(e.pointerId)
                  }
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      setPanelSize(
                        Math.max(
                          32,
                          Math.min(
                            68,
                            Math.round((1 - e.clientX / innerWidth) * 100),
                          ),
                        ),
                      );
                  }}
                />
              )}
              {compact && (editor || canvas) && (
                <FocusPreview
                  key={
                    editorKey +
                    "/" +
                    version +
                    "/" +
                    canvas?.id +
                    "/" +
                    webView.mode
                  }
                />
              )}
              <header className="artifactHead">
                {standalone ? null : editor || canvas ? (
                  <button onClick={browse} aria-label={tr("All artifacts")}>
                    <ChevronLeft />
                  </button>
                ) : (
                  <strong>
                    <Layers />
                    {tr("Artifacts")}
                  </strong>
                )}
                <div
                  className="artifactCaption"
                  ref={editor ? setTitleHost : undefined}
                >
                  {canvas && (
                    <strong>
                      {canvas.parent ? tr("New version") : tr("Edit image")}
                    </strong>
                  )}
                </div>
                {(canvas?.image || (editor && editor.length > 1)) && (
                  <button className="deleteVersion" aria-label={tr("Delete version")} title={tr("Delete version")}
                    onClick={() => {
                      if (canvas?.image) void deleteItem("image",canvas.image);
                      else {
                        const selected = editor?.find(v => v.version === version);
                        if (selected?.id) void deleteItem("revision",selected.id);
                      }
                    }}>
                    <Trash2 />
                  </button>
                )}
                {artifact && !temporary && (
                  <button
                    className="shareArtifact"
                    aria-label={tr("Share artifact")}
                    title={tr("Share and publish")}
                    onClick={() =>
                      share({
                        id: artifact,
                        version: editor ? version : undefined,
                      })
                    }
                  >
                    <Share2 />
                  </button>
                )}
                {!compact && !standalone && (
                  <button
                    aria-label={
                      expanded ? tr("Shrink panel") : tr("Expand panel")
                    }
                    onClick={() => expand(!expanded)}
                  >
                    {expanded ? <Minimize2 /> : <Maximize2 />}
                  </button>
                )}
                <button aria-label={tr("Close")} onClick={closePanel}>
                  <X />
                </button>
              </header>
              {editor ? (
                <WebNavigation.Provider
                  value={{
                    view: webView,
                    change: changeWebView,
                    ask: (prompt) => {
                      expand(false);
                      if (standalone) {
                        if (!editor[0]?.doc) return void modal({ title: tr("Save your first version"), action: tr("Close"), message: tr("Save this artifact before editing it in chat.") });
                        if (dirty.current) return void discard().then(ok => {
                          if (ok) startSiteChat(prompt);
                        });
                        return startSiteChat(prompt);
                      }
                      if (compact) clearPanel();
                      setWeb(false);
                      createImage(undefined);
                      type((current) => "/edit-site " + prompt + current);
                      requestAnimationFrame(() => area.current?.focus());
                    },
                  }}
                >
                  <DocumentPanel
                    model={model}
                    temporary={!!temporary}
                    titleHost={titleHost}
                    key={editorKey}
                    versions={editor}
                    initial={version}
                    select={versionSet}
                    dirty={dirty}
                    saved={async (id) => {
                      dirty.current = false;
                      if (!standalone) link(id);
                      const updated = await refresh();
                      const latest = updated.filter((r) => r.doc === id).at(-1);
                      if (latest && chatRef.current === chat)
                        await showDocument(latest);
                    }}
                  />
                </WebNavigation.Provider>
              ) : canvas ? (
                <Canvas
                  removeVersion={id=>deleteItem("image",id)}
                  temporary={!!temporary}
                  key={canvas.id}
                  row={rows.find(r => r.id === canvas.id) ?? canvas}
                  rows={rows}
                  open={async (r) => {
                    if (image === canvas.image && r?.parent === canvas.image) {
                      attach(undefined);
                      mark(undefined);
                    }
                    await open(r);
                  }}
                  refresh={refresh}
                  choose={(m) => {
                    if (standalone) go(canvas.chat);
                    else if (chatRef.current !== canvas.chat) return;
                    else clearPanel();
                    attach(canvas.image);
                    createImage(undefined);
                    mark(m);
                    setTimeout(() => area.current?.focus());
                  }}
                />
              ) : (
                <div className="artifactList">
                  <div className="chatArtifactTools">
                    {count>0 && <label><Search/><input type="search" value={artifactSearch}
                      aria-label={tr("Search artifacts")} placeholder={tr("Search artifacts")}
                      onChange={e=>searchArtifacts(e.target.value)}/></label>}
                    <button className="newChatArtifact" onClick={(e)=>openActions(e,[
                      {id:"slides",label:tr("Presentation"),run:()=>showDocument(undefined,"slides")},
                      {id:"whiteboard",label:tr("Whiteboard"),run:()=>showDocument(undefined,"whiteboard")},
                      {id:"todo",label:tr("List"),run:()=>showDocument(undefined,"todo")},
                      {id:"sheet",label:tr("Spreadsheet"),run:()=>showDocument(undefined,"sheet")},
                      {id:"document",label:tr("New document"),run:()=>showDocument()},
                      {id:"site",label:tr("Create website with AI"),run:()=>{
                        clearPanel();setWeb(false);createImage(undefined);mark(undefined);
                        type(current=>"/site "+current.replace(/^\/site\s+/i,""));
                        requestAnimationFrame(()=>area.current?.focus());
                      }},
                      {id:"react",label:tr("Website"),run:()=>openPage(reactStarter)}
                    ])}><Plus/>{tr("New")}</button>
                  </div>
                  {!!count && !(matchingMedia.length+matchingDocs.length+matchingImages.length+matchingFiles.length) && <p role="status">{tr("No results. Try another word.")}</p>}
                  {!count && (
                    <div className="artifactEmpty">
                      <Layers />
                      <h3>{tr("Create your first artifact")}</h3>
                      <p>
                        {tr(
                          "Ask for a document, website or image in chat. Your creations and versions will appear here.",
                        )}
                      </p>
                    </div>
                  )}
                  {!!matchingMedia.length&&<><h3>{tr("Music and videos")} <small>{matchingMedia.length}</small></h3>{matchingMedia.map(r=><button key={r.id} className="artifactLink" onClick={()=>openMedia(r.mediaRoot??r.music??r.video!)}><span className="artifactIcon">{r.music?<Music2/>:<MediaFilm/>}</span><span className="artifactMeta"><strong>{r.body}</strong><small>{r.music?"MP3":"MP4"}</small></span><ChevronRight/></button>)}</>}
                  {!!matchingDocs.length && (
                    <>
                      <h3>{tr("Documents and pages")} <small>{matchingDocs.length}</small></h3>
                      {matchingDocs.map((r) => (
                        <button
                          className="artifactLink"
                          key={r.doc}
                          onClick={() => showDocument(r)}
                        >
                          <span className="artifactIcon">
                            {r.todo?<ListChecks/>:r.slides?<GalleryHorizontal/>:r.whiteboard?<Presentation/>:r.sheet ? <SheetIcon/> : r.html ? <><CodeXml/><img loading="lazy" src={"/site-cover/"+r.id} alt="" onError={e=>e.currentTarget.hidden=true}/></> : <FileText />}
                          </span>
                          <span className="artifactMeta">
                            <strong>{r.body.replace(/ · v\d+$/, "")}</strong>
                            <small>
                              {r.todo?tr("List"):r.slides?tr("Presentation"):r.whiteboard?tr("Whiteboard"):r.sheet ? tr("Spreadsheet") : r.html ? tr("Website") : tr("Document")} ·{" "}
                              {tr("Version")} {r.version}
                              {(documentId || docs[0].doc) === r.doc
                                ? " " + tr("· In context")
                                : ""}
                            </small>
                          </span>
                          <ChevronRight />
                        </button>
                      ))}
                    </>
                  )}
                  {!!matchingImages.length && (
                    <>
                      <h3>{tr("Images")} <small>{matchingImages.length}</small></h3>
                      <div className="artifactImages">
                        {matchingImages.map((r, i) => (
                          <button key={r.id} onClick={() => open(r)}>
                            <img
                              loading="lazy"
                              src={url(r.image!)}
                              alt={tr("Image") + " " + (i + 1)}
                            />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {!!matchingFiles.length && (
                    <>
                      <h3>{tr("Uploaded files")} <small>{matchingFiles.length}</small></h3>
                      {matchingFiles.map((f) => (
                        <FileLink key={f.id} item={f} />
                      ))}
                    </>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AssistantRuntimeProvider>
  );
}
if(location.pathname==="/collaborate")createRoot(document.getElementById("root")!).render(<Collaboration/>);
else session()
  .then((s) =>
    createRoot(document.getElementById("root")!).render(
      <MotionRoot>
        {s.owner ? (
          <App {...s} />
        ) : (
          <div className="accessScreen">
            <div>
              <div className="accessBrand">
                <Logo />
                Forma
              </div>
              <AccessForm access={s.access} />
            </div>
          </div>
        )}
      </MotionRoot>,
    ),
  )
  .catch(() => (window as Window & { retryBoot?: () => void }).retryBoot?.());
