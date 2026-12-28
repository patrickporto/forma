import { MusicStudio } from "./music-ui";
import { VideoControls, JobTools, EditBoard, type Clip } from "./video-studio";
import { videoOptions } from "./video-options";
import { Activity, useRef, useState, useEffect } from "react";
import { CreationPopover, useCreationPopover } from "./creation-popover";
import {
  ChevronLeft,
  ImagePlus,
  Music2,
  WandSparkles,
  BookMarked,
  Film,
  Palette,
  Star,
  X,
  Download,
  Trash2,
  Copy,
} from "lucide-react";
import { tr } from "./i18n";
import { copyValue } from "./clipboard";
import { modal } from "./dialog";
import { palette } from "./palette";
import "./media.css";
type Item = Clip & {
  id: string;
  prompt: string;
  image?: string;
  model?: string;
  seed: number;
  status?: string;
  error?: string;
  frames: number;
  portrait: number;
  parent?: string;
};
type Library = { videos: Item[]; images: Item[]; stars: string[] };
type Creation = "Music" | "Video" | "Prompts" | "Style";
export function MediaButton({
  composer = false,
  image,
  apply,
  createImage,
  createMusic,
}: {
  composer?: boolean;
  image?: string;
  apply: (prompt: string) => void;
  createImage?: () => void;
  createMusic:(prompt?:string)=>void;
}) {
  const pop = useCreationPopover();
  const [mode, selectMode] = useState<Creation>();
  const [music, visitedMusic] = useState(false);
  const [studio, visitedStudio] = useState<Creation>();
  function choose(next?: Creation) {
    if (next === "Music") visitedMusic(true);
    else if (next) visitedStudio(next);
    selectMode(next);
  }
  const label = image ? tr("Style") : tr("Create");
  const back = () => choose(undefined);
  return (
    <>
      <button
        type="button"
        className={composer ? "pill imagePrompt createMedia" : undefined}
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={!!pop.anchor}
        onClick={(e) => {
          choose(image ? "Style" : undefined);
          pop.toggle(e.currentTarget);
        }}
      >
        {image ? <Palette /> : <WandSparkles />}
        {composer && <span>{label}</span>}
      </button>
      <CreationPopover
        keep={music || !!studio}
        {...pop}
        label={mode ? tr(mode) : label}
        className={mode ? "mediaStudio" : "createMenu"}
      >
        {!mode && (
          <>
            {createImage && (
              <button
                onClick={() => {
                  pop.hide();
                  createImage();
                }}
              >
                <ImagePlus />
                {tr("Create image")}
              </button>
            )}
            <button type="button" onClick={() => {pop.hide();createMusic()}}>
              <Music2 />
              {tr("Create music")}
            </button>
            <button onClick={() => choose("Video")}>
              <Film />
              {tr("Create video")}
            </button>
            <hr />
            <button type="button" onClick={()=>choose("Music")}><Music2/>{tr("Music library")}</button>
            <button onClick={() => choose("Style")}>
              <Palette />
              {tr("Style")}
            </button>
            <button onClick={() => choose("Prompts")}>
              <BookMarked />
              {tr("Prompts")}
            </button>
          </>
        )}
        {music && (
          <Activity mode={mode === "Music" ? "visible" : "hidden"}>
            <header>
              <button onClick={back} aria-label={tr("Back")}>
                <ChevronLeft />
              </button>
              <strong>{tr("Music library")}</strong>
              <button aria-label={tr("Close")} onClick={pop.hide}>
                <X />
              </button>
            </header>
            <section>
              <MusicStudio reuse={prompt=>{pop.hide();createMusic(prompt)}} />
            </section>
          </Activity>
        )}
        {studio && (
          <Activity mode={mode && mode !== "Music" ? "visible" : "hidden"}>
            <Studio
              initial={studio}
              back={back}
              image={image}
              apply={apply}
              close={pop.hide}
            />
          </Activity>
        )}
      </CreationPopover>
    </>
  );
}
async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, init);
  if (!response.ok) throw Error((await response.text()).slice(0, 180));
  return response.json();
}
function Studio({
  initial,
  back,
  image,
  apply,
  close,
}: {
  image?: string;
  apply: (prompt: string) => void;
  initial: Creation;
  back: () => void;
  close: () => void;
}) {
  const [options, configure] = useState(videoOptions.parse({})),
    [extras, files] = useState<File[]>([]),
    [count, batch] = useState(1);
  const content = useRef<HTMLElement>(null);
  const [tab, show] = useState<string>(initial),
    [prompt, write] = useState(""),
    [source, select] = useState<File>(),
    [parent, edit] = useState<Item>(),
    [data, set] = useState<Library>({ images: [], videos: [], stars: [] }),
    [error, fail] = useState(""),
    [pending, wait] = useState(false),
    [style, analyze] = useState<ReturnType<typeof palette>>(),
    [query, search] = useState(""),
    [favorites, filter] = useState(false),
    [portrait, rotate] = useState(false),
    [frames, length] = useState(124),
    [copied, mark] = useState("");
  useEffect(() => show(initial), [initial]);
  const refresh = () =>
    api("/media")
      .then(set)
      .catch((e) => fail(e.message));
  useEffect(() => {
    void refresh();
    if (image)
      fetch("/image/" + image)
        .then((r) => r.blob())
        .then((b) =>
          load(new File([b], "reference.png", { type: "image/png" })),
        )
        .catch((e) => fail(e.message));
  }, []);
  const active = data.videos.some(
    (v) => !["done", "failed"].includes(v.status!),
  );
  useEffect(() => {
    if (active) {
      const timer = setInterval(refresh, 5000);
      return () => clearInterval(timer);
    }
  }, [active]);
  async function load(file?: File) {
    edit(undefined);
    select(file);
    configure((prev) => ({
      ...prev,
      mode: prev.mode === "frames" ? "frames" : "reference",
      object: "",
    }));
    analyze(null);
    fail("");
    if (!file || file.type.startsWith("video/")) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, 128, 128);
      bitmap.close();
      analyze(palette(ctx.getImageData(0, 0, 128, 128).data));
    } catch {
      fail(tr("Could not read image"));
    }
  }
  async function copy(s: string) {
    if (await copyValue(s)) {
      mark(s);
      setTimeout(() => mark(""), 1500);
    }
  }
  function reuse(text: string) {
    close();
    apply(text);
  }
  async function submit() {
    wait(true);
    fail("");
    try {
      const body = new FormData();
      body.set("prompt", prompt || parent?.prompt || "");
      body.set("frames", String(frames));
      body.set("portrait", portrait ? "1" : "0");
      if (source) body.set("source", source);
      if (parent) body.set("parent", parent.id);
      for (const f of extras) body.append("extra", f);
      for (let i = 0; i < count; i++) {
        body.set(
          "options",
          JSON.stringify({
            ...options,
            seed: options.seed === undefined ? undefined : options.seed + i,
          }),
        );
        await api("/videos", { method: "POST", body });
      }
      files([]);
      batch(1);
      configure({ ...options, mode: "reference", object: "", start: 0 });
      await refresh();
      write("");
      edit(undefined);
      select(undefined);
      analyze(null);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const items = [
    ...data.images,
    ...data.videos.filter((v) => v.status === "done" && v.seed != null),
  ];
  const [semantic, rank] = useState<Record<string, number>>({});
  useEffect(() => {
    rank({});
    if (tab !== "Prompts" || query.trim().length < 3) return;
    let stale = false;
    const timer = setTimeout(
      () =>
        api("/media/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: query.slice(0, 300) }),
        })
          .then((scores) => {
            if (!stale) rank(scores);
          })
          .catch(() => {}),
      450,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, tab]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const score = (v: Item) =>
    (semantic[v.id] || 0) +
    words.filter((w) =>
      (v.prompt + " " + (v.model || (!v.image ? "MiniMax H3" : "")))
        .toLowerCase()
        .includes(w),
    ).length;
  const matches = items
    .filter(
      (v) =>
        (!favorites || data.stars.includes(v.id)) &&
        (!words.length || score(v)),
    )
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        Number(data.stars.includes(b.id)) - Number(data.stars.includes(a.id)),
    );
  function version(v: Item) {
    const chain = new Set<string>();
    let item: Item | undefined = v;
    while (item && !chain.has(item.id)) {
      chain.add(item.id);
      const parentId: string | undefined = item.parent;
      item = parentId ? data.videos.find((c) => c.id === parentId) : undefined;
    }
    return chain.size;
  }
  const brief = style ? [...style.tags, ...style.hex].join(", ") : "";
  return (
    <>
      <header>
        {!image && (
          <button aria-label={tr("Back")} onClick={back}>
            <ChevronLeft />
          </button>
        )}
        <strong>
          {tab === "Style"
            ? tr("Style")
            : tab === "Prompts"
              ? tr("Prompts")
              : tr("Create video")}
        </strong>
        {window.isSecureContext &&
          "Notification" in window &&
          Notification.permission === "default" && (
            <button onClick={() => Notification.requestPermission()}>
              {tr("Notify me")}
            </button>
          )}
        <button aria-label={tr("Close")} onClick={close}>
          <X />
        </button>
      </header>
      <nav>
        {(["Video", "Style", "Prompts", "Storyboard", "Timeline"] as const).map(
          (t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
              {tr(t)}
            </button>
          ),
        )}
      </nav>
      <section ref={content}>
        {error && <p role="alert">{error}</p>}

        {(tab === "Storyboard" || tab === "Timeline") && (
          <EditBoard
            tab={tab}
            clips={data.videos}
            options={options}
            refresh={refresh}
            back={() => show("Video")}
          />
        )}
        {(tab === "Video" || tab === "Style") && (
          <>
            <label className="mediaUpload">
              {parent
                ? tr("Editing video") + " · " + parent.prompt.slice(0, 55)
                : source?.name ||
                  tr(
                    tab === "Style"
                      ? "Choose an image"
                      : "Optional image or MP4 · 48 MB",
                  )}
              <input
                key={source?.name || "new"}
                type="file"
                accept={tab === "Style" ? "image/*" : "video/mp4,image/*"}
                onChange={(e) => void load(e.target.files?.[0])}
              />
            </label>
            {(parent || source) && (
              <button onClick={() => load()}>{tr("Remove reference")}</button>
            )}
          </>
        )}
        {tab === "Style" && style && (
          <>
            <div className="swatches">
              {style.hex.map((hex) => (
                <button key={hex} onClick={() => copy(hex)}>
                  <i style={{ background: hex }} />
                  {copied === hex ? "✓" : hex}
                </button>
              ))}
            </div>
            <p>{style.tags.map((t) => tr(t)).join(" · ")}</p>
            <footer>
              <button onClick={() => copy(brief)}>
                {copied === brief ? tr("Copied") : tr("Copy style")}
              </button>
              <button onClick={() => reuse(brief)}>
                {tr(image ? "Use in edit" : "Use in chat")}
              </button>
              <button
                onClick={() => {
                  write([prompt, brief].filter(Boolean).join("\n"));
                  show("Video");
                }}
              >
                {tr("Use in video")}
              </button>
            </footer>
          </>
        )}
        {tab === "Video" && (
          <>
            <strong>
              MiniMax H3 · {options.mode === "retime" ? 48 : 24} fps ·{" "}
              {tr(options.audio ? "Sound" : "Silent video")}
            </strong>
            {source?.type.startsWith("video/") && (
              <button
                disabled={pending}
                onClick={async () => {
                  wait(true);
                  try {
                    const form = new FormData();
                    form.set("source", source);
                    await api("/media/import", { method: "POST", body: form });
                    await load();
                    await refresh();
                  } catch (e) {
                    fail((e as Error).message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                {tr("Import MP4 for editing")}
              </button>
            )}
            <VideoControls
              o={options}
              set={configure}
              files={files}
              count={count}
              batch={batch}
              existing={!!parent}
            />
            <textarea
              maxLength={4000}
              value={prompt}
              onChange={(e) => write(e.target.value)}
              placeholder={tr(
                parent || source?.type.startsWith("video/")
                  ? "Describe what to change"
                  : "Describe the scene, motion and camera",
              )}
            />
            <footer>
              <select
                aria-label={tr("Orientation")}
                value={Number(portrait)}
                onChange={(e) => rotate(e.target.value === "1")}
              >
                <option value="0">832 × 480</option>
                <option value="1">480 × 832</option>
              </select>
              <select
                aria-label={tr("Duration")}
                value={frames}
                onChange={(e) => length(+e.target.value)}
              >
                {[124, 243, 362].map((f) => (
                  <option value={f} key={f}>
                    {(f / 24).toFixed(1)} s
                  </option>
                ))}
              </select>
              <button
                className="renderVideo"
                disabled={
                  (!prompt.trim() &&
                    !(
                      parent && ["upscale", "retime"].includes(options.mode)
                    )) ||
                  pending
                }
                onClick={submit}
              >
                {pending ? tr("Sending…") : tr("Render")}
              </button>
            </footer>
            {data.videos.map((v) => (
              <article key={v.id} id={"clip-" + v.id}>
                <small>
                  {tr("Version")} {version(v)} ·{" "}
                  {v.frames ? (v.frames / 24).toFixed(1) + " s" : ""}{" "}
                  {v.seed != null ? "· " + v.seed : ""}
                </small>
                {v.parent && data.videos.some((p) => p.id === v.parent) && (
                  <button
                    onClick={() =>
                      document
                        .getElementById("clip-" + v.parent)
                        ?.scrollIntoView({ block: "nearest" })
                    }
                  >
                    ↖ {tr("Previous version")}
                  </button>
                )}
                {v.status === "done" && (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={"/videos/" + v.id}
                  />
                )}
                <p>{v.prompt}</p>
                <JobTools
                  v={v}
                  refresh={refresh}
                  reuse={(v) => {
                    const saved = videoOptions.safeParse(
                      JSON.parse(v.settings || "{}"),
                    );
                    if (saved.success)
                      configure({
                        ...saved.data,
                        seed: v.seed ?? undefined,
                        mode: "reference",
                        object: "",
                      });
                    write(v.prompt);
                    rotate(!!v.portrait);
                    length([124, 243, 362].includes(v.frames) ? v.frames : 124);
                    content.current!.scrollTop = 0;
                  }}
                />
                <footer>
                  {v.status === "done" ? (
                    <>
                      <button
                        onClick={() => {
                          select(undefined);
                          analyze(null);
                          edit(v);
                          rotate(!!v.portrait);
                          configure(videoOptions.parse({}));
                          files([]);
                          length(
                            [124, 243, 362].includes(v.frames) ? v.frames : 124,
                          );
                          write("");
                          content.current!.scrollTop = 0;
                        }}
                      >
                        {tr("Edit video")}
                      </button>
                      <a
                        aria-label={tr("Download")}
                        href={"/videos/" + v.id}
                        download="forma.mp4"
                      >
                        <Download />
                      </a>
                    </>
                  ) : (
                    <small>
                      {v.error ||
                        tr(v.status === "rendering" ? "Rendering" : "Queued")}
                    </small>
                  )}
                  {["done", "failed"].includes(v.status!) && (
                    <button
                      aria-label={tr("Delete")}
                      onClick={async () => {
                        if (
                          await modal({
                            title: tr("Delete video?"),
                            danger: true,
                            action: tr("Delete"),
                          })
                        ) {
                          await api("/videos/" + v.id, { method: "DELETE" });
                          if (parent?.id === v.id) edit(undefined);
                          await refresh();
                        }
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                </footer>
              </article>
            ))}
          </>
        )}
        {tab === "Prompts" && (
          <>
            <footer>
              <input
                type="search"
                placeholder={tr("Search prompts")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <button
                aria-label={tr("Favorites")}
                aria-pressed={favorites}
                onClick={() => filter(!favorites)}
              >
                <Star />
              </button>
            </footer>
            {!matches.length && (
              <p>{tr("No matching prompts from completed generations.")}</p>
            )}
            {matches.map((v) => (
              <article key={v.id}>
                {v.image && (
                  <img
                    className="promptThumbnail"
                    alt=""
                    loading="lazy"
                    src={"/image/" + v.image}
                  />
                )}
                <small>
                  {v.model || (v.image ? tr("Image") : "MiniMax H3")} · {v.seed}
                </small>
                <p>{v.prompt}</p>
                <footer>
                  <button
                    aria-pressed={data.stars.includes(v.id)}
                    aria-label={tr("Favorites")}
                    onClick={async () => {
                      await api("/media/star/" + v.id, { method: "POST" });
                      await refresh();
                    }}
                  >
                    <Star />
                  </button>
                  <button
                    aria-label={tr("Copy")}
                    onClick={() => copy(v.prompt)}
                  >
                    {copied === v.prompt ? "✓" : <Copy />}
                  </button>
                  <button onClick={() => reuse(v.prompt)}>
                    {tr(image ? "Use in edit" : "Use in chat")}
                  </button>
                  <button
                    onClick={() => {
                      write(v.prompt);
                      show("Video");
                    }}
                  >
                    {tr("Use in video")}
                  </button>
                </footer>
              </article>
            ))}
          </>
        )}
      </section>
    </>
  );
}

export function useVideoNotifications(owner: string) {
  useEffect(() => {
    if (!("Notification" in window) || !window.isSecureContext) return;
    let seen = Date.now(),
      polling = false,
      stop = false;
    const t = setInterval(async () => {
      if (Notification.permission !== "granted" || polling) return;
      polling = true;
      try {
        const data = await api("/media");
        for (const item of data.videos)
          if (!stop && item.finished > seen && item.status === "done") {
            const title = tr("Video ready"),
              options = { tag: item.id };
            const worker = await navigator.serviceWorker?.getRegistration();
            if (worker) await worker.showNotification(title, options);
            else new Notification(title, options);
            seen = item.finished;
          }
      } catch {
      } finally {
        polling = false;
      }
    }, 15000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [owner]);
}
