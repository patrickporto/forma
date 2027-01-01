import { boardFlow } from "./diagram";
import {
  exportToSvg,
  serializeAsJSON,
  viewportCoordsToSceneCoords,
  CaptureUpdateAction,
  Excalidraw,
  exportToBlob,
  restoreElements,
  hashElementsVersion,
} from "@excalidraw/excalidraw";
import type {
  ExcalidrawImperativeAPI as API,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Scan,
  Sparkles,
  Users,
  Maximize,
  AlignVerticalSpaceAround,
  Download,
  Mic,
  Send,
  X,
  StickyNote,
  LoaderCircle,
} from "lucide-react";
import {
  tidyBoard,
  applyBoard,
  boardSchema,
  emptyBoard,
  type Board,
} from "./whiteboard";
import type { BoardProps } from "./board-editor";
import { v4 } from "uuid";
import "./board-canvas.css";

const pt =
  document.cookie.includes("forma_language=pt-BR") ||
  location.search.includes("pt-BR");
const t = (en: string, br: string) => (pt ? br : en);
const root = createRoot(document.getElementById("board")!);
const published = document.getElementById("snapshot")?.textContent;
const invite = published
  ? null
  : new URLSearchParams(location.hash.slice(1)).get("join");
const restore = (b: Board) =>
  restoreElements(
    b.elements as unknown as Parameters<typeof restoreElements>[0],
    null,
    { repairBindings: true },
  );
async function post(path: string, body: unknown) {
  const res = await fetch("/boards/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
type Peer = { id: string; x: number; y: number; zoom: number };
function Canvas({
  board,
  change,
  doc,
  model,
  title,
  status = () => {},
}: BoardProps) {
  const [output, created] = useState("");
  const [invalid, flag] = useState(false);
  const [connected, connect] = useState(false);
  const [api, set] = useState<API>(),
    [panel, open] = useState(""),
    [ask, type] = useState(""),
    [busy, wait] = useState(false),
    [message, notify] = useState(""),
    [selected, count] = useState(0);
  const [token, join] = useState(invite),
    [peers, list] = useState<Peer[]>([]),
    [follow, watch] = useState("");
  const [area, region] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  }>();
  const [box, draw] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  }>();
  const camera = useRef(""),
    live = useRef(board),
    last = useRef(""),
    first = useRef(true),
    dragging = useRef(false);
  const [listening, listen] = useState(false);
  const mic = useRef<{ stop: () => void } | null>(null);
  const recognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  const [initial] = useState(() => ({
    elements: restore(board),
    appState: {
      viewBackgroundColor: board.background,
      currentItemFontFamily: 2,
      currentItemRoughness: 0,
    },
    files: board.files as unknown as BinaryFiles,
    scrollToContent: true,
  }));
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(""), 5500);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!doc) return;
    const initial = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail.doc === doc) detail.initial = live.current;
    };
    const refresh = () =>
      post(doc + "/room", { action: "status" })
        .then((r) => join(r.token))
        .catch(() => {});
    void refresh();
    parent.addEventListener("live-links", refresh);
    parent.addEventListener("live-initial", initial);
    return () => {
      parent.removeEventListener("live-links", refresh);
      parent.removeEventListener("live-initial", initial);
      mic.current?.stop();
    };
  }, [doc]);
  function update(scene: Board, local = true) {
    if (!api) return;
    const elements = restore(scene);
    if (!local) last.current = hashElementsVersion(elements) + scene.background;
    api.addFiles(Object.values(scene.files as unknown as BinaryFiles));
    api.updateScene({
      elements,
      appState: { viewBackgroundColor: scene.background },
      captureUpdate: local
        ? CaptureUpdateAction.IMMEDIATELY
        : CaptureUpdateAction.NEVER,
    });
    if (!local) {
      live.current = scene;
      status(true);
      flag(false);
      change(scene);
    }
  }
  useEffect(() => {
    if (!api || !token) return;
    let disposed = false,
      seq = 0,
      baseline = live.current;
    const client = v4();
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      if (disposed || !api) return;
      const current = live.current;
      const prior = new Map(baseline.elements.map((e) => [e.id, e.version]));
      const elements = current.elements.filter(
        (e) => prior.get(e.id) !== e.version,
      );
      const ids = new Set(current.elements.map((e) => e.id));
      const deleted = baseline.elements
        .filter((e) => !ids.has(e.id))
        .map((e) => e.id);
      const files = Object.fromEntries(
        Object.entries(current.files).filter(([k]) => !baseline.files[k]),
      );
      const patch =
        seq &&
        (elements.length ||
          deleted.length ||
          baseline.background !== current.background)
          ? { elements, files, background: current.background }
          : undefined;
      const state = api.getAppState();
      try {
        const data = await post("sync", {
          client,
          token,
          seq,
          patch,
          deleted,
          camera: {
            x: state.scrollX,
            y: state.scrollY,
            zoom: state.zoom.value,
          },
        });
        if (disposed) return;
        connect(true);
        list(data.others);
        if (
          data.scene &&
          !dragging.current &&
          !api.getAppState().editingTextElement &&
          current === live.current
        ) {
          if (!seq || data.seq !== seq + 1 || !patch) {
            if (JSON.stringify(data.scene) !== JSON.stringify(current))
              update(data.scene, false);
            if (!seq) api.scrollToContent(undefined, { fitToContent: true });
          }
          seq = data.seq;
          baseline = live.current;
        }
        const peer = data.others.find((p: Peer) => p.id === camera.current);
        if (peer)
          api.updateScene({
            appState: {
              scrollX: peer.x,
              scrollY: peer.y,
              zoom: { value: peer.zoom },
            },
          });
      } catch (e) {
        if (disposed) return;
        if (String(e).includes("401")) {
          notify(
            t(
              "Open Forma and sign in, then reload this link.",
              "Entre no Forma e recarregue este link.",
            ),
          );
          return;
        }
        if (String(e).includes("404")) {
          notify(t("Editing link closed", "Link de edição encerrado"));
          join(null);
          return;
        }
        notify(t("Could not sync changes", "Não foi possível sincronizar"));
      }
      if (!disposed) timer = setTimeout(tick, 1100);
    }
    void tick();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [api, token]);
  async function assist(format?: "slides" | "document") {
    if (!api || busy || (!format && !ask.trim())) return;
    wait(true);
    try {
      const selected = area
        ? live.current.elements
            .filter(
              (e) =>
                e.x < area.x + area.w &&
                e.y < area.y + area.h &&
                e.x + e.width > area.x &&
                e.y + e.height > area.y,
            )
            .map((e) => e.id)
        : Object.keys(api.getAppState().selectedElementIds);
      let snapshot: string | undefined;
      if (
        live.current.elements.some((e) =>
          ["image", "freedraw"].includes(e.type),
        )
      ) {
        try {
          const blob = await exportToBlob({
            elements: api.getSceneElements(),
            files: api.getFiles(),
            appState: { ...api.getAppState(), exportBackground: true },
            maxWidthOrHeight: 1200,
            mimeType: "image/png",
          });
          if (blob.size < 1400000)
            snapshot = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
        } catch {}
      }
      const patch = await post("assist", {
        format,
        doc,
        snapshot,
        instruction:
          format ||
          (area
            ? "Focus only on this region in scene coordinates " +
              JSON.stringify(area) +
              "\n" +
              ask
            : ask),
        model,
        board: live.current,
        selected,
      });
      if (format) {
        created(patch.doc);
        return;
      }
      const next = applyBoard(patch, live.current);
      update(next);
      type("");
      region(undefined);
      open("");
      requestAnimationFrame(() =>
        api.scrollToContent(undefined, { fitToContent: true, animate: true }),
      );
    } catch {
      notify(
        t(
          "Could not edit the board. Try again.",
          "Não foi possível editar. Tente novamente.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  function dictate() {
    if (listening) {
      mic.current?.stop();
      return;
    }
    const speech = new recognition();
    mic.current = speech;
    speech.lang = pt ? "pt-BR" : "en-US";
    speech.onresult = (e: any) =>
      type((v) => (v + " " + e.results[0][0].transcript).trim());
    speech.onend = () => listen(false);
    speech.onerror = () =>
      notify(t("Dictation unavailable", "Ditado indisponível"));
    speech.start();
    listen(true);
  }
  async function download(format: "mmd" | "png" | "svg" | "excalidraw") {
    if (!api) return;
    try {
      const options = {
        elements: api.getSceneElements(),
        files: api.getFiles(),
        appState: { ...api.getAppState(), exportBackground: true },
      };
      const blob =
        format === "mmd"
          ? new Blob([boardFlow(live.current)], { type: "text/plain" })
          : format === "excalidraw"
            ? new Blob(
                [
                  serializeAsJSON(
                    options.elements,
                    options.appState,
                    options.files,
                    "local",
                  ),
                ],
                { type: "application/json" },
              )
            : format === "svg"
              ? new Blob([(await exportToSvg(options)).outerHTML], {
                  type: "image/svg+xml",
                })
              : await exportToBlob({ ...options, mimeType: "image/png" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (title || "Whiteboard") + "." + format;
      a.click();
      open("");
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch {
      notify(
        t(
          "Add content before exporting",
          "Adicione conteúdo antes de exportar",
        ),
      );
    }
  }

  const tool = (
    name: string,
    icon: React.ReactNode,
    fn: () => void,
    active = false,
  ) => (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={active}
      onClick={fn}
    >
      {icon}
    </button>
  );
  const viewer = !!published || (!!invite && (!token || !connected));
  return (
    <>
      <div className="surface">
        <Excalidraw
          initialData={initial}
          excalidrawAPI={set}
          langCode={pt ? "pt-BR" : "en"}
          viewModeEnabled={viewer}
          validateEmbeddable={[
            /^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//i,
          ]}
          onPointerDown={() => (dragging.current = true)}
          onPointerUp={() => (dragging.current = false)}
          onChange={(all, state, files) => {
            if (viewer) return;
            count(Object.keys(state.selectedElementIds).length);
            const key = hashElementsVersion(all) + state.viewBackgroundColor;
            if (key === last.current) return;
            last.current = key;
            const elements = all.filter((e) => !e.isDeleted);
            const used = new Set<string | null>(
              elements.map((e) => ("fileId" in e ? e.fileId : "")),
            );
            const parsed = boardSchema.safeParse({
              elements,
              background: state.viewBackgroundColor,
              files: Object.fromEntries(
                Object.entries(files).filter(([k]) => used.has(k)),
              ),
            });
            if (!parsed.success) {
              status(false);
              flag(true);
              notify(
                t(
                  "Unsupported object or board too large (3.5 MB). Undo the last change.",
                  "Objeto incompatível ou quadro acima de 3,5 MB. Desfaça a última mudança.",
                ),
              );
              return;
            }
            status(true);
            flag(false);
            live.current = parsed.data;
            if (first.current) {
              first.current = false;
              return;
            }
            change(parsed.data);
          }}
        />
      </div>
      <footer>
        {!viewer &&
          !invite &&
          tool(
            t("Ask Forma", "Pedir ao Forma"),
            <>
              <Sparkles />
              <span>{t("Ask Forma", "Pedir ao Forma")}</span>
            </>,
            () => open(panel === "ask" ? "" : "ask"),
            panel === "ask",
          )}
        {!viewer &&
          tool(t("Sticky note", "Nota adesiva"), <StickyNote />, () => {
            if (!api) return;
            const s = api.getAppState();
            let x = s.width / 2 / s.zoom.value - s.scrollX - 110,
              y = s.height / 2 / s.zoom.value - s.scrollY - 60;
            for (
              let i = 0;
              i < 9 &&
              live.current.elements.some(
                (e) => Math.abs(x - e.x) < 20 && Math.abs(y - e.y) < 20,
              );
              i++
            ) {
              x += 26;
              y += 26;
            }
            const id = v4();
            update(
              applyBoard(
                {
                  title: "Board",
                  action: "update",
                  nodes: [
                    {
                      id,
                      type: "note",
                      text: t(
                        "Double-click to edit",
                        "Toque duas vezes para editar",
                      ),
                      x,
                      y,
                    },
                  ],
                },
                live.current,
              ),
            );
            api.updateScene({
              appState: { selectedElementIds: { [id]: true } },
            });
          })}
        {!viewer &&
          tool(
            t("Remove overlaps", "Eliminar sobreposições"),
            <AlignVerticalSpaceAround />,
            () => {
              update(tidyBoard(live.current));
              requestAnimationFrame(() =>
                api?.scrollToContent(undefined, {
                  fitToContent: true,
                  animate: true,
                }),
              );
            },
          )}
        {tool(t("Fit to screen", "Ajustar à tela"), <Maximize />, () =>
          api?.scrollToContent(undefined, {
            fitToContent: true,
            animate: true,
          }),
        )}
        {tool(
          t("Export", "Exportar"),
          <Download />,
          () => open(panel === "export" ? "" : "export"),
          panel === "export",
        )}
        {!viewer &&
          (doc || invite) &&
          tool(
            t("Live editing", "Edição ao vivo"),
            <>
              <Users />
              {token && peers.length + 1}
            </>,
            () => open(panel === "share" ? "" : "share"),
            panel === "share",
          )}
      </footer>
      {panel === "region" && (
        <div
          className="boardRegion"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draw({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (box)
              draw({ ...box, w: e.clientX - box.x, h: e.clientY - box.y });
          }}
          onPointerUp={(e) => {
            if (!api || !box) return;
            const state = api.getAppState(),
              start = viewportCoordsToSceneCoords(
                {
                  clientX: Math.min(box.x, e.clientX),
                  clientY: Math.min(box.y, e.clientY),
                },
                state,
              );
            region({
              ...start,
              w: Math.abs(e.clientX - box.x) / state.zoom.value,
              h: Math.abs(e.clientY - box.y) / state.zoom.value,
            });
            draw(undefined);
            open("ask");
          }}
          onPointerCancel={() => {
            draw(undefined);
            open("ask");
          }}
        >
          {box && (
            <div
              style={{
                left: Math.min(box.x, box.x + box.w),
                top: Math.min(box.y, box.y + box.h),
                width: Math.abs(box.w),
                height: Math.abs(box.h),
              }}
            />
          )}
        </div>
      )}
      {panel === "ask" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void assist();
          }}
        >
          <strong>
            {area
              ? t("Selected area", "Área selecionada")
              : selected
                ? selected + t(" selected", " selecionados")
                : t("Entire board", "Quadro inteiro")}
          </strong>
          {tool(t("Close", "Fechar"), <X />, () => open(""))}
          {tool(
            t("Drag to select an area", "Arraste para selecionar uma área"),
            <Scan />,
            () => {
              region(undefined);
              if (!area) {
                open("region");
                notify(
                  t(
                    "Drag across the area to discuss",
                    "Arraste sobre a área desejada",
                  ),
                );
              }
            },
            !!area,
          )}
          <input
            autoFocus
            maxLength={4000}
            placeholder={t(
              "Group by theme, add steps…",
              "Agrupe por tema, adicione etapas…",
            )}
            value={ask}
            onChange={(e) => type(e.target.value)}
          />
          {recognition &&
            tool(t("Dictate", "Ditar"), <Mic />, dictate, listening)}
          <button
            disabled={busy || !ask.trim()}
            aria-label={t("Send", "Enviar")}
          >
            {busy ? <LoaderCircle /> : <Send />}
          </button>
        </form>
      )}
      {panel === "export" && (
        <section>
          <strong>{t("Export board", "Exportar quadro")}</strong>
          {tool(t("Close", "Fechar"), <X />, () => open(""))}
          {doc && (
            <div className="boardOutputs">
              <button disabled={busy} onClick={() => assist("document")}>
                {t("Create document", "Criar documento")}
              </button>
              <button disabled={busy} onClick={() => assist("slides")}>
                {t("Create slides", "Criar slides")}
              </button>
            </div>
          )}
          {busy ? (
            <LoaderCircle />
          ) : (
            output && (
              <a href={"/artifact/" + output} target="_blank" rel="noopener">
                {t("Open artifact", "Abrir artefato")} ↗
              </a>
            )
          )}
          {(["png", "svg", "excalidraw", "mmd"] as const).map((format) => (
            <button key={format} onClick={() => download(format)}>
              <Download />
              {format === "mmd"
                ? "Mermaid"
                : format === "excalidraw"
                  ? "Excalidraw"
                  : format.toUpperCase()}
            </button>
          ))}
        </section>
      )}
      {panel === "share" && (
        <section>
          <strong>{t("Live editing", "Edição ao vivo")}</strong>
          {tool(t("Close", "Fechar"), <X />, () => open(""))}
          {!invite && (
            <button
              onClick={() => {
                open("");
                parent.document
                  .querySelector<HTMLButtonElement>(".shareArtifact")
                  ?.click();
              }}
            >
              {t("Manage links", "Gerenciar links")}
            </button>
          )}
          {peers.map((peer) => (
            <button
              key={peer.id}
              aria-pressed={follow === peer.id}
              onClick={() => {
                camera.current = follow === peer.id ? "" : peer.id;
                watch(camera.current);
              }}
            >
              {follow === peer.id
                ? t("Stop following", "Parar de seguir")
                : t("Follow", "Seguir")}{" "}
              · {peer.id.slice(0, 5)}
            </button>
          ))}
        </section>
      )}
      {(invalid || message) && (
        <aside role="alert">
          {message ||
            t(
              "Changes cannot be saved. Undo or remove large files.",
              "Não é possível salvar. Desfaça ou remova arquivos grandes.",
            )}
        </aside>
      )}
    </>
  );
}
function start(props: BoardProps) {
  root.render(<Canvas {...props} />);
}
if (published || invite)
  start({
    board: published ? JSON.parse(published) : emptyBoard,
    model: "",
    title: "",
    change: () => {},
  });
else Object.assign(window, { startBoard: start });
