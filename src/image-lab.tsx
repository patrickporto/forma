import { palette } from "./palette";
import { createPortal } from "react-dom";
import {
  MousePointer2,
  ScanSearch,
  ArrowRight,
  Square,
  CopyPlus,
  Check,
  Eraser,
  Eye,
  EyeOff,
  Lock,
  Palette,
  Pipette,
} from "lucide-react";
import { copyValue } from "./clipboard";
import { CreationPopover, useCreationPopover } from "./creation-popover";
import { useRef, useState, useEffect } from "react";
import {
  Layers,
  Scan,
  Expand,
  Images,
  SlidersHorizontal,
  X,
  LoaderCircle,
} from "lucide-react";
import { tr } from "./i18n";
import { showError } from "./dialog";
import type { ImageCatalog, ImageOptions } from "./image-options";
import type { Task } from "./images";
import "./image-lab.css";
type Upload = (files: File[]) => Promise<string[]>;
const url = (id: string) => "/image/" + id;
function References({
  ids,
  change,
  upload,
}: {
  ids: string[];
  change: (ids: string[]) => void;
  upload: Upload;
}) {
  const [busy, wait] = useState(false);
  return (
    <div className="labRefs">
      {ids.map((id) => (
        <button
          key={id}
          aria-label={tr("Remove")}
          onClick={() => change(ids.filter((v) => v !== id))}
        >
          <img src={url(id)} alt="" />
          <X />
        </button>
      ))}
      <label>
        {busy
          ? tr("Preparing…")
          : tr("Add references") + " · " + ids.length + "/5"}
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          disabled={busy || ids.length >= 5}
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []).slice(
              0,
              5 - ids.length,
            );
            e.target.value = "";
            if (!files.length) return;
            wait(true);
            try {
              change([...ids, ...(await upload(files))]);
            } catch (e) {
              void showError(e);
            } finally {
              wait(false);
            }
          }}
        />
      </label>
    </div>
  );
}
function Parameters({
  value,
  change,
}: {
  value: ImageOptions;
  change: (value: ImageOptions) => void;
}) {
  return (
    <div className="labParams">
      <label>
        {tr("Batch size")}
        <select
          value={value.count ?? 1}
          onChange={(e) => change({ ...value, count: +e.target.value })}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Seed
        <input
          inputMode="numeric"
          placeholder={tr("Random")}
          value={value.seed ?? ""}
          onChange={(e) => {
            if (/^\d{0,12}$/.test(e.target.value))
              change({
                ...value,
                seed: e.target.value ? +e.target.value : undefined,
              });
          }}
        />
      </label>
    </div>
  );
}
export function BatchOptions({
  value,
  change,
  upload,
}: {
  value: ImageOptions;
  change: (v: ImageOptions) => void;
  upload: Upload;
}) {
  const pop = useCreationPopover();
  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-expanded={!!pop.anchor}
        onClick={(e) => pop.toggle(e.currentTarget)}
      >
        <Images />
        {tr("Batch")} · {value.count ?? 1}
        {value.references?.length ? " + " + value.references.length : ""}
      </button>
      <CreationPopover
        {...pop}
        className="labDialog"
        label={tr("Generation settings")}
      >
        <div>
          <strong>{tr("Generation settings")}</strong>
          <button
            className="labClose"
            aria-label={tr("Close")}
            onClick={() => pop.hide()}
          >
            <X />
          </button>
          <Parameters value={value} change={change} />
          <References
            ids={value.references ?? []}
            upload={upload}
            change={(references) => change({ ...value, references })}
          />
          <small>
            {tr(
              "References use Qwen Image 2.1. Each image increments the seed.",
            )}
          </small>
          <button className="dark" onClick={() => pop.hide()}>
            {tr("Done")}
          </button>
        </div>
      </CreationPopover>
    </>
  );
}
export type ImagePanel =
  | undefined
  | "colors"
  | "select"
  | "expand"
  | "layers"
  | "references"
  | "repeat";
type Edge = "left" | "top" | "right" | "bottom";
const empty = { left: 0, right: 0, top: 0, bottom: 0 };
export function ImageLab({
  plane,
  frameView,
  panel,
  tab,
  brushControls,
  shown,
  applyStyle,
  chat,
  image,
  recipe,
  disabled,
  upload,
  run,
  mask,
  clearSelection,
  hasSelection,
  acceptMask,
  dimensions,
}: {
  chat: string;
  image: string;
  recipe?: string;
  disabled: boolean;
  upload: (file: Blob, chat: string) => Promise<string>;
  run: (body: object) => Promise<void>;
  mask: () => Promise<Blob | undefined>;
  clearSelection: () => void;
  hasSelection: boolean;
  acceptMask: (bitmap: HTMLImageElement | HTMLCanvasElement) => void;
  dimensions: () => number[];
  plane: HTMLDivElement | null;
  frameView: (x: number, y: number, z: number) => void;
  panel: ImagePanel;
  tab: (panel: ImagePanel) => void;
  brushControls: React.ReactNode;
  shown: boolean;
  applyStyle?: (brief: string) => void;
}) {
  const task: Task | undefined = recipe ? JSON.parse(recipe) : undefined;
  const [hidden, hide] = useState(false),
    [color, chooseColor] = useState(""),
    [copied, copy] = useState("");
  const [caps, cap] = useState<ImageCatalog["studio"]>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [margins, pad] = useState(empty),
    [refs, reference] = useState<string[]>([]),
    [guide, mode] = useState("references"),
    [strength, weight] = useState(0.7);
  const [confidence, threshold] = useState(35),
    [add, combine] = useState(true);
  const [label, name] = useState(""),
    [drafts, setDrafts] = useState<Record<string, string>>({}),
    [repeat, edit] = useState(task?.prompt ?? "");
  const prompt = panel ? (drafts[panel] ?? "") : "";
  const describe = (text: string) => {
    if (panel) setDrafts((prev) => ({ ...prev, [panel]: text }));
  };
  const [params, change] = useState<ImageOptions>({
    aspectRatio: "1:1",
    style: "auto",
    seed: task?.seed,
  });
  const [layer, transform] = useState(
    task?.composite ?? {
      foreground: task?.imageId ?? "",
      scale: 1,
      x: 0,
      y: 0,
      opacity: 1,
      hideBackground: false,
    },
  );
  const pixels = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{
    edge: Edge | "move";
    x: number;
    y: number;
    w: number;
    h: number;
    m: typeof empty;
    l: typeof layer;
  } | null>(null);
  const [w, h] = dimensions();
  const layered = !!(task?.plate || task?.composite);
  const background = task?.composite ? task.imageId! : image;
  const W = w + margins.left + margins.right,
    H = h + margins.top + margins.bottom;
  const [adjusting, adjust] = useState(false);
  useEffect(() => {
    if (panel !== "expand" || !shown || !plane || adjusting) return;
    const z = Math.min(w / W, h / H);
    frameView(
      ((margins.left - margins.right) * plane.offsetWidth * z) / (2 * w),
      ((margins.top - margins.bottom) * plane.offsetHeight * z) / (2 * h),
      z,
    );
  }, [panel, shown, plane, adjusting, margins, w, h]);
  const [colors, analyze] = useState<ReturnType<typeof palette>>();

  useEffect(() => {
    if (!shown || panel !== "colors") return;
    const source = new Image();
    source.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(source, 0, 0, 128, 128);
      pixels.current = source;
      analyze(palette(ctx.getImageData(0, 0, 128, 128).data));
    };
    source.src = url(image);
    return () => {
      source.onload = null;
    };
  }, [shown, panel, image]);
  const brief = colors ? [...colors.tags, ...colors.hex].join(", ") : "";
  useEffect(() => {
    if (shown)
      fetch("/image-models")
        .then((r) => r.json())
        .then((r) => cap(r.studio))
        .catch(() => fail(tr("Could not load ComfyUI models.")));
  }, [shown]);
  async function act(work: () => Promise<void>, keepOpen = false) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await work();
      if (!keepOpen) tab(undefined);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function segment(selection: object) {
    const r = await fetch("/studio/mask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat, image, ...selection }),
    });
    if (!r.ok) throw Error(await r.text());
    return r.blob();
  }
  function pick(selection: object) {
    void act(async () => {
      const blob = await segment({ threshold: confidence / 100, ...selection });
      const bitmap = new Image();
      bitmap.src = URL.createObjectURL(blob);
      try {
        await bitmap.decode();
        if (add && hasSelection) {
          const previous = await mask();
          if (previous) {
            const prior = await createImageBitmap(previous);
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.naturalWidth;
            canvas.height = bitmap.naturalHeight;
            const ctx = canvas.getContext("2d")!;
            ctx.drawImage(prior, 0, 0, canvas.width, canvas.height);
            prior.close();
            ctx.drawImage(bitmap, 0, 0);
            acceptMask(canvas);
            return;
          }
        }
        acceptMask(bitmap);
      } finally {
        URL.revokeObjectURL(bitmap.src);
      }
    }, true);
  }
  function separate(action: "layers" | "cutout") {
    void act(async () => {
      const blob = (await mask()) ?? (await segment({ mode: "foreground" }));
      const id = await upload(blob, chat);
      await run({
        action,
        mask: id,
        prompt: action === "layers" ? prompt : "",
      });
    });
  }
  const options = [
    ["select", Scan, tr("Select object")],
    ["layers", Layers, tr("Layers")],
    ["expand", Expand, tr("Expand")],
    ["references", Images, tr("Generate with references")],
    ["repeat", SlidersHorizontal, tr("Generation settings")],
    ["colors", Palette, tr("Palette")],
  ] as const;
  const activeColor = color || colors?.hex[0] || "";
  return (
    <>
      {shown && (
        <>
          <div
            className="paintRail"
            role="group"
            aria-label={tr("Image tools")}
          >
            {brushControls}
            {options
              .filter(([id]) => id !== "references" && id !== "repeat")
              .map(([id, Icon, title]) => (
                <button
                  key={id}
                  title={title}
                  aria-label={title}
                  aria-pressed={panel === id}
                  disabled={busy}
                  onClick={() => {
                    tab(panel === id ? undefined : id);
                    fail("");
                  }}
                >
                  <Icon />
                </button>
              ))}
          </div>
          {plane &&
            panel &&
            createPortal(
              <div className="canvasInteraction" inert={busy || disabled}>
                {(panel === "select" || panel === "colors") && (
                  <div
                    className="sampleTarget"
                    onClick={(e) => {
                      const box = e.currentTarget.getBoundingClientRect();
                      const x = (e.clientX - box.left) / box.width,
                        y = (e.clientY - box.top) / box.height;
                      if (panel === "select") {
                        if (caps && !caps.sam)
                          return fail(tr("Image tool unavailable"));
                        pick({ mode: "object", x, y });
                      } else if (pixels.current) {
                        const source = pixels.current;
                        const ctx = document
                          .createElement("canvas")
                          .getContext("2d")!;
                        ctx.drawImage(
                          source,
                          Math.min(
                            source.width - 1,
                            Math.floor(x * source.width),
                          ),
                          Math.min(
                            source.height - 1,
                            Math.floor(y * source.height),
                          ),
                          1,
                          1,
                          0,
                          0,
                          1,
                          1,
                        );
                        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
                        chooseColor(
                          "#" +
                            [r, g, b]
                              .map((v) => v.toString(16).padStart(2, "0"))
                              .join("")
                              .toUpperCase(),
                        );
                      }
                    }}
                  />
                )}
                {panel === "expand" && (
                  <div
                    className="extendFrame"
                    style={{
                      left: (-100 * margins.left) / w + "%",
                      top: (-100 * margins.top) / h + "%",
                      width: (100 * W) / w + "%",
                      height: (100 * H) / h + "%",
                    }}
                  >
                    {(Object.keys(empty) as Edge[]).map((edge) => (
                      <button
                        key={edge}
                        className={"labEdge " + edge}
                        aria-label={edge}
                        onLostPointerCapture={() => adjust(false)}
                        onPointerDown={(e) => {
                          adjust(true);
                          e.currentTarget.setPointerCapture(e.pointerId);
                          const b = plane!.getBoundingClientRect();
                          drag.current = {
                            edge,
                            x: e.clientX,
                            y: e.clientY,
                            w: b.width,
                            h: b.height,
                            m: margins,
                            l: layer,
                          };
                        }}
                        onPointerMove={(e) => {
                          const d = drag.current;
                          if (
                            !d ||
                            !e.currentTarget.hasPointerCapture(e.pointerId)
                          )
                            return;
                          const diff =
                            edge === "left" || edge === "right"
                              ? ((e.clientX - d.x) * w) / d.w
                              : ((e.clientY - d.y) * h) / d.h;
                          pad({
                            ...d.m,
                            [edge]: Math.min(
                              8192,
                              Math.max(
                                0,
                                Math.round(
                                  (d.m[edge] +
                                    diff *
                                      (edge === "left" || edge === "top"
                                        ? -1
                                        : 1)) /
                                    8,
                                ) * 8,
                              ),
                            ),
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key.startsWith("Arrow")) {
                            e.preventDefault();
                            pad({
                              ...margins,
                              [edge]: Math.min(
                                8192,
                                Math.max(
                                  0,
                                  margins[edge] +
                                    (["ArrowUp", "ArrowRight"].includes(e.key)
                                      ? 32
                                      : -32),
                                ),
                              ),
                            });
                          }
                        }}
                      />
                    ))}
                  </div>
                )}
                {panel === "layers" && layered && (
                  <div
                    className="labBounds labStack"
                    onPointerDown={(e) => {
                      if (hidden || busy || disabled) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const b = e.currentTarget.getBoundingClientRect();
                      drag.current = {
                        edge: "move",
                        x: e.clientX,
                        y: e.clientY,
                        w: b.width,
                        h: b.height,
                        m: margins,
                        l: layer,
                      };
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      if (!d || !e.currentTarget.hasPointerCapture(e.pointerId))
                        return;
                      const clamp = (n: number) => Math.max(-1, Math.min(1, n));
                      transform({
                        ...d.l,
                        x: clamp(d.l.x + (e.clientX - d.x) / d.w),
                        y: clamp(d.l.y + (e.clientY - d.y) / d.h),
                      });
                    }}
                  >
                    {!layer.hideBackground && (
                      <img draggable={false} src={url(background)} alt="" />
                    )}
                    <img
                      draggable={false}
                      src={url(layer.foreground)}
                      alt=""
                      style={{
                        maskImage: "url(" + url(task!.maskId!) + ")",
                        maskSize: "100% 100%",
                        opacity: hidden ? 0 : layer.opacity,
                        transform:
                          "translate(" +
                          layer.x * 100 +
                          "%," +
                          layer.y * 100 +
                          "%) scale(" +
                          layer.scale +
                          ")",
                      }}
                    />
                  </div>
                )}
              </div>,
              plane,
            )}
        </>
      )}
      <div
        className="labDialog labDock"
        data-active={!!panel}
        hidden={!shown || !panel}
        role="region"
        aria-label={tr("Image tools")}
      >
        {shown && panel && (
          <div key={panel}>
            <div className="labHeading">
              {panel === "select" && <Scan />}
              <strong>{options.find(([id]) => id === panel)?.[2]}</strong>
              {panel === "select" && hasSelection ? (
                <button
                  className="finishMask"
                  disabled={busy}
                  onClick={() => {
                    fail("");
                    tab(undefined);
                  }}
                >
                  <Check />
                  {tr("Done")}
                </button>
              ) : (
                <button
                  aria-label={tr("Close")}
                  disabled={busy}
                  onClick={() => {
                    tab(undefined);
                    fail("");
                  }}
                >
                  <X />
                </button>
              )}
            </div>
            <fieldset hidden={!panel} disabled={busy || disabled}>
              {panel === "colors" && colors && (
                <div className="labColors">
                  <small>
                    <Pipette /> {tr("Pick a color directly from the image.")}
                  </small>
                  {activeColor && (
                    <button
                      className="pickedColor"
                      onClick={async () => {
                        if (await copyValue(activeColor)) copy(activeColor);
                      }}
                    >
                      <i style={{ background: activeColor }} />
                      {copied === activeColor ? tr("Copied") : activeColor}
                    </button>
                  )}
                  <strong>{tr("Colors from this image")}</strong>
                  <div className="paletteStrip">
                    {colors.hex.map((hex) => (
                      <button
                        key={hex}
                        aria-label={hex}
                        title={hex}
                        aria-pressed={hex === activeColor}
                        onClick={() => chooseColor(hex)}
                      >
                        <i style={{ background: hex }} />
                      </button>
                    ))}
                  </div>
                  <p>{colors.tags.map((t) => tr(t)).join(" · ")}</p>
                  <button onClick={() => copyValue(brief)}>
                    {tr("Copy style")}
                  </button>
                  {applyStyle && (
                    <button
                      className="dark"
                      onClick={() => {
                        applyStyle(color || brief);
                        tab(undefined);
                      }}
                    >
                      {color ? tr("Use selected color") : tr("Use in edit")}
                    </button>
                  )}
                </div>
              )}
              {panel === "select" && (
                <div className="objectProperties">
                  {hasSelection ? (
                    <div
                      className="maskActions"
                      role="group"
                      aria-label={tr("Selection mode")}
                    >
                      <button aria-pressed={add} onClick={() => combine(true)}>
                        <CopyPlus />
                        {tr("Add")}
                      </button>
                      <button
                        aria-pressed={!add}
                        onClick={() => combine(false)}
                      >
                        <Square />
                        {tr("Replace")}
                      </button>
                      <button
                        title={tr("Clear selection")}
                        aria-label={tr("Clear selection")}
                        onClick={() => {
                          clearSelection();
                          combine(true);
                          fail("");
                        }}
                      >
                        <Eraser />
                      </button>
                    </div>
                  ) : (
                    <div className="pickHintText">
                      <MousePointer2 />
                      {tr("Tap the image or search by object name.")}
                    </div>
                  )}
                  <form
                    className="objectQuery"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!busy && caps?.sam && label.trim()) {
                        e.currentTarget.querySelector("input")?.blur();
                        pick({ mode: "object", label: label.trim() });
                      }
                    }}
                  >
                    <ScanSearch />
                    <input
                      type="search"
                      maxLength={200}
                      aria-label={tr("Object name")}
                      placeholder={tr("Hands, shoes, trees…")}
                      value={label}
                      onChange={(e) => name(e.target.value)}
                      disabled={!!caps && !caps.sam}
                    />
                    <button
                      type="submit"
                      aria-label={tr("Select all matches")}
                      title={tr("Select all matches")}
                      disabled={!caps?.sam || !label.trim()}
                    >
                      <ArrowRight />
                    </button>
                  </form>
                  {busy ? (
                    <div role="status">
                      <LoaderCircle />
                      {tr("Selecting…")}
                    </div>
                  ) : error ? (
                    <div role="alert">{error}</div>
                  ) : caps && !caps.sam ? (
                    <div role="status">
                      {tr("Object selection requires SAM3.")}
                    </div>
                  ) : null}
                  <div className="pickOptions">
                    <button
                      disabled={!caps?.background}
                      onClick={() => pick({ mode: "foreground" })}
                    >
                      <Scan />
                      {tr("Select subject")}
                    </button>
                    <details>
                      <summary>
                        <SlidersHorizontal />
                        {tr("Confidence")}
                        <span>{confidence}%</span>
                      </summary>
                      <div>
                        <label>
                          {tr("Minimum confidence")}
                          <input
                            type="range"
                            min="5"
                            max="90"
                            value={confidence}
                            onChange={(e) => threshold(+e.target.value)}
                          />
                        </label>
                        <small>
                          {tr(
                            "Lower the threshold to include more objects in the next search.",
                          )}
                        </small>
                        <button
                          disabled={confidence === 35}
                          onClick={() => threshold(35)}
                        >
                          {tr("Reset")}
                        </button>
                      </div>
                    </details>
                  </div>
                </div>
              )}
              {panel === "expand" && (
                <>
                  <small>{tr("Drag an edge to extend the canvas.")}</small>
                  <button onClick={() => pad(empty)}>{tr("Reset")}</button> {W}{" "}
                  × {H}
                  <textarea
                    placeholder={tr("Describe the new surroundings")}
                    value={prompt}
                    onChange={(e) => describe(e.target.value)}
                  />
                  <button
                    className="dark"
                    disabled={
                      W * H === w * h ||
                      W * H > 33554432 ||
                      Math.max(W, H) > 16384
                    }
                    onClick={() =>
                      act(() => run({ action: "expand", margins, prompt }))
                    }
                  >
                    {tr("Expand")}
                  </button>
                </>
              )}
              {panel === "layers" &&
                (layered ? (
                  <>
                    <small>{tr("Drag the foreground to reposition it.")}</small>
                    <div className="layerList">
                      <button
                        aria-pressed={!hidden}
                        onClick={() => hide(!hidden)}
                      >
                        {hidden ? <EyeOff /> : <Eye />}
                        <img
                          src={url(layer.foreground)}
                          alt=""
                          style={{
                            maskImage: "url(" + url(task!.maskId!) + ")",
                            maskSize: "100% 100%",
                          }}
                        />
                        {tr("Foreground")}
                      </button>
                      <button
                        aria-pressed={!layer.hideBackground}
                        onClick={() =>
                          transform({
                            ...layer,
                            hideBackground: !layer.hideBackground,
                          })
                        }
                      >
                        {layer.hideBackground ? <EyeOff /> : <Eye />}
                        <img src={url(background)} alt="" />
                        {tr("Background")}
                        <Lock />
                      </button>
                    </div>
                    <label>
                      {tr("Opacity")} · {Math.round(layer.opacity * 100)}%
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step=".01"
                        value={layer.opacity}
                        onChange={(e) =>
                          transform({ ...layer, opacity: +e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {tr("Scale")} · {Math.round(layer.scale * 100)}%
                      <input
                        type="range"
                        min=".1"
                        max="2"
                        step=".01"
                        value={layer.scale}
                        onChange={(e) =>
                          transform({ ...layer, scale: +e.target.value })
                        }
                      />
                    </label>
                    <button
                      className="dark"
                      onClick={() =>
                        act(() =>
                          run({
                            action: "compose",
                            image: background,
                            mask: task!.maskId,
                            composite: hidden
                              ? { ...layer, opacity: 0 }
                              : layer,
                          }),
                        )
                      }
                    >
                      {tr("Save version")}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="layerList">
                      <button disabled>
                        <Eye />
                        <img src={url(image)} alt="" />
                        {tr("Background")}
                        <Lock />
                      </button>
                    </div>
                    <small>
                      {tr(
                        "Separate the selected subject and reconstruct its background with Ideogram 4.6.",
                      )}
                    </small>
                    <textarea
                      value={prompt}
                      placeholder={tr("Describe what to remove (optional)")}
                      onChange={(e) => describe(e.target.value)}
                    />
                    <button
                      disabled={!caps?.ideogram}
                      className="dark"
                      onClick={() => separate("layers")}
                    >
                      {tr("Separate layers")}
                    </button>
                    {!caps?.ideogram && (
                      <small>
                        Ideogram 4.6 · {tr("Image tool unavailable")}
                      </small>
                    )}
                  </>
                ))}
              {panel === "layers" && (
                <>
                  {" "}
                  <button className="dark" onClick={() => separate("cutout")}>
                    {tr("Remove background")}
                  </button>
                  <small>
                    {tr(
                      "Uses your mask if present, otherwise detects the subject.",
                    )}
                  </small>
                </>
              )}
              {panel === "references" && (
                <>
                  <small>
                    {tr(
                      "Combine this image with others, or use its outlines or style to guide a new image.",
                    )}
                  </small>
                  <select value={guide} onChange={(e) => mode(e.target.value)}>
                    <option value="references">
                      {tr("Combine references")} · Qwen
                    </option>
                    <option value="structure">
                      {tr("Follow edges")} ·{" "}
                      {caps?.control ? "ControlNet" : "Qwen"}
                    </option>
                    <option value="style">
                      {tr("Match style")} ·{" "}
                      {caps?.adapter ? "IP-Adapter" : "Qwen"}
                    </option>
                  </select>
                  {guide === "references" ? (
                    <References
                      ids={refs}
                      change={reference}
                      upload={(files) =>
                        Promise.all(files.map((f) => upload(f, chat)))
                      }
                    />
                  ) : (
                    <label>
                      {tr("Strength")} {Math.round(strength * 100)}%
                      <input
                        type="range"
                        min=".05"
                        max="1"
                        step=".05"
                        value={strength}
                        onChange={(e) => weight(+e.target.value)}
                      />
                    </label>
                  )}
                  {(!caps?.adapter || !caps?.control) && (
                    <small>
                      {tr(
                        "Qwen uses visual references. Native ControlNet and IP-Adapter require compatible SDXL weights and nodes.",
                      )}
                    </small>
                  )}
                  <textarea
                    placeholder={tr("Describe the result")}
                    value={prompt}
                    onChange={(e) => describe(e.target.value)}
                  />
                  <Parameters value={params} change={change} />
                  <button
                    className="dark"
                    disabled={
                      !prompt.trim() || (guide === "references" && !refs.length)
                    }
                    onClick={() =>
                      act(() =>
                        run({
                          action: guide,
                          references: refs,
                          prompt,
                          strength,
                          count: params.count,
                          seed: params.seed,
                        }),
                      )
                    }
                  >
                    {tr("Generate image")}
                  </button>
                </>
              )}
              {panel === "repeat" &&
                (task && !task.cutout && !task.composite && !task.upscale ? (
                  <>
                    <small>
                      {tr(
                        "Generate another image using the original prompt and settings.",
                      )}
                      <br />
                      {task.profile?.model ??
                        (task.plate ? "Ideogram 4.6" : task.op)}{" "}
                      · {task.aspectRatio ?? w + " × " + h}{" "}
                      {task.profile?.loras
                        .map((l) => l.name + " × " + l.strength)
                        .join(", ")}
                    </small>
                    <textarea
                      value={repeat}
                      onChange={(e) => edit(e.target.value)}
                    />
                    <Parameters value={params} change={change} />
                    <button
                      onClick={() => change({ ...params, seed: undefined })}
                    >
                      {tr("Random")}
                    </button>
                    <button
                      className="dark"
                      onClick={() =>
                        act(() =>
                          run({
                            action: "repeat",
                            prompt: repeat,
                            count: params.count,
                            seed: params.seed,
                          }),
                        )
                      }
                    >
                      {tr("Generate image")}
                    </button>
                  </>
                ) : (
                  <p>{tr("No generation parameters for this image.")}</p>
                ))}
            </fieldset>
            {busy && panel !== "select" && (
              <p role="status">
                <LoaderCircle />
                {tr("Preparing…")}
              </p>
            )}
            {error && panel !== "select" && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
    </>
  );
}
