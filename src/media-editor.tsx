import {VideoPlayer} from "./media-player";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  Download,
  Film,
  Music2,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Plus,
  SlidersHorizontal,
  LoaderCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { tr } from "./i18n";
import { modal } from "./dialog";
import { videoApi } from "./video-studio";
import "./media-editor.css";

type Version = {
  id: string;
  artifact: string;
  kind: "video" | "music";
  settings: {
    shots?: Shot[];
    size?: string;
    music?: string;
    musicGain?: number;
    lyrics?: string;
    seconds?: number;
    renderer?: string;
  };
  status: string;
  error?: string;
  progress?: number;
  frames: number;
  portrait: number;
  seed: number;
  prompt: string;
  parent?: string;
};
type Props = {
  id: string;
  version?: number;
  select: (n?: number) => void;
  close: () => void;
};
const url = (v: Version) =>
  (v.kind === "video" ? "/videos/" : "/music/") + v.id;
const clock = (time: number) =>
  Math.floor(time / 60) + ":" + (time % 60).toFixed(1).padStart(4, "0");
const clip = (v: Version) => ({
  id: v.id,
  start: 0,
  end: v.frames / 24 || v.settings.seconds || 30,
  speed: 1,
  gain: 1,
  caption: "",
  brightness: 0,
  saturation: 1,
  zoom: 1,
  fade: 0,
});
type Shot = ReturnType<typeof clip>;
const length = (s: Shot) => (s.end - s.start) / s.speed;
export function MediaEditor(props: Props) {
  const [rows, set] = useState<Version[]>([]),
    [error, fail] = useState(""),
    [revision, reload] = useState(0),
    [waiting, wait] = useState("");
  const [name, title] = useState("");
  const dirty = useRef(false);
  async function mayLeave() {
    if (!dirty.current) return true;
    if (
      !(await modal({
        title: tr("Discard changes?"),
        message: tr("Your changes have not been saved."),
        action: tr("Discard"),
        danger: true,
      }))
    )
      return false;
    dirty.current = false;
    return true;
  }
  const versions = rows.filter((v) => v.status === "done");
  const v = versions[(props.version ?? versions.length) - 1] ?? versions.at(-1);
  const pending = rows.find(
    (r) => r.status !== "done" && r.status !== "failed",
  );
  useEffect(() => {
    let closed = false,
      timer: number;
    async function load() {
      try {
        const list: Version[] = await videoApi("/media-artifacts/" + props.id);
        if (closed) return;
        set(list);
        const job = list.find((t) => t.id === waiting);
        if (job?.status === "done") {
          wait("");
          props.select(undefined);
        }
        if (job?.status === "failed") {
          wait("");
          fail(job.error || tr("Unavailable"));
        }
        if (list.some((t) => !["done", "failed"].includes(t.status)))
          timer = window.setTimeout(load, 2200);
      } catch (e) {
        if (!closed) fail((e as Error).message);
      }
    }
    void load();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [props.id, revision, waiting]);
  useEffect(() => {
    if (!v) return;
    let stale = false;
    videoApi("/drive")
      .then((list) => {
        if (!stale)
          title(list.find((r: any) => r.id === v.artifact)?.name || "");
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [v?.artifact]);
  async function remove() {
    if (
      !v ||
      !(await modal({
        title: tr("Delete version"),
        message: tr("This cannot be undone."),
        danger: true,
        action: tr("Delete"),
      }))
    )
      return;
    const res = await fetch(url(v), { method: "DELETE" });
    if (!res.ok) return fail((await res.text()) || tr("Unavailable"));
    if (versions.length === 1) return props.close();
    props.select(undefined);
    reload((n) => n + 1);
  }
  const audio = v?.kind === "music";
  return (
    <motion.div
      className="cutRoom"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="region"
      aria-label={tr("Media editor")}
    >
      <div className="cutTop">
        <button
          aria-label={tr("Back")}
          onClick={async () => {
            if (await mayLeave()) props.close();
          }}
        >
          <ChevronLeft />
        </button>
        {audio ? <Music2 /> : <Film />}
        <strong>{name || v?.prompt || tr("Media editor")}</strong>
        {!!versions.length && (
          <select
            aria-label={tr("Version history")}
            value={props.version ?? versions.length}
            onChange={async (e) => {
              const n = Number(e.target.value);
              if (!(await mayLeave())) return;
              fail("");
              props.select(n);
            }}
          >
            {versions
              .map((item, i) => (
                <option key={item.id} value={i + 1}>
                  v{i + 1}
                  {i === versions.length - 1 ? " " + tr("· Current") : ""}
                </option>
              ))
              .reverse()}
          </select>
        )}
        {v && (
          <>
            <a
              href={url(v)}
              aria-label={tr("Download")}
              download={(name || "Forma") + (audio ? ".mp3" : ".mp4")}
            >
              <Download />
            </a>
            <button
              disabled={!!pending}
              aria-label={tr("Delete version")}
              onClick={remove}
            >
              <Trash2 />
            </button>
          </>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
      {pending && (
        <div className="cutProgress" role="status">
          <LoaderCircle />
          {tr("Creating version")}{" "}
          {pending.progress != null ? pending.progress + "%" : ""}
          <button
            onClick={async () => {
              try {
                await videoApi("/videos/" + pending.id + "/manage/cancel", {});
                reload((n) => n + 1);
              } catch (e) {
                fail((e as Error).message);
              }
            }}
          >
            {tr("Cancel")}
          </button>
        </div>
      )}
      {v ? (
        <Workspace
          key={v.id}
          source={v}
          changed={() => {
            dirty.current = true;
          }}
          disabled={!!pending || !!waiting}
          submit={async (path, body) => {
            wait("sending");
            fail("");
            try {
              const job = await videoApi(path, body);
              dirty.current = false;
              wait(job.id);
            } catch (e) {
              wait("");
              fail((e as Error).message);
            }
          }}
        />
      ) : (
        <p>{rows.length ? tr("Unavailable") : tr("Loading…")}</p>
      )}
    </motion.div>
  );
}
function Range({
  label,
  min,
  max,
  step = 0.05,
  value,
  change,
  unit = "",
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  change: (n: number) => void;
  unit?: string;
}) {
  return (
    <label className="cutRange">
      {label}
      <output>
        {Number(value.toFixed(2))}
        {unit}
      </output>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        step={step}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
function Wave({ src }: { src: string }) {
  const [bars, set] = useState<number[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const ctx = new AudioContext({ sampleRate: 8000 });
      try {
        const data = await (
          await fetch(src, { signal: controller.signal })
        ).arrayBuffer();
        const samples = (await ctx.decodeAudioData(data)).getChannelData(0);
        const width = Math.max(1, Math.floor(samples.length / 128));
        set(
          Array.from({ length: 128 }, (_, i) => {
            let peak = 0;
            for (let j = 0; j < width; j += 4)
              peak = Math.max(peak, Math.abs(samples[i * width + j] || 0));
            return peak;
          }),
        );
      } finally {
        void ctx.close();
      }
    }
    void load().catch(() => {});
    return () => controller.abort();
  }, [src]);
  return (
    <div className="cutWave" aria-hidden>
      {bars.map((n, i) => (
        <i key={i} style={{ height: Math.max(3, n * 100) + "%" }} />
      ))}
    </div>
  );
}
function Workspace({
  source: v,
  changed,
  disabled,
  submit,
}: {
  source: Version;
  changed: () => void;
  disabled: boolean;
  submit: (path: string, data: unknown) => void;
}) {
  const audio = v.kind === "music",
    base = "/media-artifacts/" + v.id;
  const [shots, set] = useState(
      v.settings.shots?.map((x) => ({
        ...clip(v),
        ...x,
        end: x.end ?? (x.id === v.id ? clip(v).end : 3600),
      })) ?? [clip(v)],
    ),
    [index, focus] = useState(0),
    [undo, stack] = useState<Shot[][]>([]);
  const [tab, show] = useState<"cut" | "mix" | "ai">("cut"),
    [catalog, load] = useState<Version[]>([]);
  const [position, seek] = useState(0),
    [duration, time] = useState(clip(v).end),
    [portrait, vertical] = useState(!!v.portrait),
    [size, resolution] = useState(v.settings.size ?? "1080");
  const [track, choose] = useState(v.settings.music ?? ""),
    [gain, volume] = useState(v.settings.musicGain ?? 0.4);
  const [operation, mode] = useState("remix");
  const [recording, listen] = useState(false);
  const [newPart, partLyrics] = useState("");
  const [prompt, write] = useState(audio ? v.prompt : ""),
    [lyrics, sing] = useState(v.settings.lyrics || ""),
    [seconds, durationTo] = useState(
      Math.max(10, Math.min(240, Math.round(v.settings.seconds || 30))),
    ),
    [extend, append] = useState(false);
  const player = useRef<HTMLMediaElement | null>(null),
    music = useRef<HTMLAudioElement>(null),
    advance = useRef(false);
  const s = shots[index],
    src = (audio ? "/music/" : "/videos/") + s.id;
  const total = shots.reduce((sum, x) => sum + length(x), 0);
  const offset = shots.slice(0, index).reduce((a, x) => a + length(x), 0);
  useEffect(() => {
    if (audio) return;
    Promise.all([videoApi("/media"), videoApi("/music")])
      .then(([m, t]) =>
        load(
          [
            ...m.videos.map((x: any) => ({
              ...x,
              kind: "video",
              settings: {},
            })),
            ...t.map((x: any) => ({ ...x, kind: "music" })),
          ].filter((x) => x.status === "done"),
        ),
      )
      .catch(() => {});
  }, []);
  function jump(n: number) {
    if (player.current) player.current.currentTime = n;
    seek(n);
  }
  function replace(next: Shot[], i = index) {
    changed();
    stack((prev) => [...prev.slice(-39), shots]);
    set(next);
    focus(i);
  }
  function change(patch: Partial<Shot>) {
    replace(shots.map((x, i) => (i === index ? { ...x, ...patch } : x)));
  }
  function split() {
    replace(
      [
        ...shots.slice(0, index),
        { ...s, end: position },
        { ...s, start: position },
        ...shots.slice(index + 1),
      ],
      index + 1,
    );
  }
  function move(d: number) {
    const next = shots.slice();
    next.splice(index, 1);
    next.splice(index + d, 0, s);
    replace(next, index + d);
  }
  function sync() {
    const a = music.current,
      p = player.current;
    if (!a || !p || !a.duration) return;
    const at =
      (offset + Math.max(0, p.currentTime - s.start) / s.speed) % a.duration;
    if (Math.abs(a.currentTime - at) > 0.25) a.currentTime = at;
    a.volume = gain;
    if (!p.paused && a.paused) void a.play().catch(() => {});
  }
  function next() {
    const p = player.current;
    if (!p) return;
    p.pause();
    music.current?.pause();
    if (index + 1 < shots.length) {
      advance.current = true;
      focus(index + 1);
    } else jump(s.start);
  }
  useEffect(() => {
    const p = player.current;
    if (p) {
      p.playbackRate = s.speed;
      p.volume = s.gain;
    }
    sync();
  }, [s, index, gain]);
  const events = {
    src,
    controls: true,
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const p = e.currentTarget;
      time(p.duration);
      p.playbackRate = s.speed;
      p.volume = s.gain;
      if (audio || s.end > p.duration)
        set((prev) =>
          prev.map((x, i) =>
            i === index
              ? {
                  ...x,
                  end:
                    audio && !undo.length
                      ? p.duration
                      : Math.min(x.end, p.duration),
                }
              : x,
          ),
        );
      jump(s.start);
      if (advance.current) {
        advance.current = false;
        void p.play().catch(() => {});
      }
    },
    onPlay: () => {
      if (
        player.current &&
        (player.current.currentTime < s.start ||
          player.current.currentTime >= s.end)
      )
        jump(s.start);
      sync();
    },
    onPause: () => music.current?.pause(),
    onEnded: next,
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const p = e.currentTarget;
      seek(p.currentTime);
      sync();
      if (!p.paused && p.currentTime >= s.end) next();
    },
  };
  const isAI = tab === "ai";
  function save() {
    if (isAI) {
      if (audio)
        submit(base + "/remix", {
          prompt,
          lyrics: operation === "remix" ? lyrics : newPart,
          seconds:
            operation === "replace"
              ? Math.min(240, Math.max(10, Math.ceil(s.end - s.start + 1)))
              : seconds,
          splice:
            operation === "remix"
              ? undefined
              : { mode: operation, start: s.start, end: s.end },
        });
      else
        submit("/videos", {
          prompt,
          parent: v.id,
          frames: 124,
          portrait: portrait ? "1" : "0",
          options: { mode: extend ? "extend" : "reference", audio: true },
        });
    } else if (audio)
      submit(base + "/trim", {
        start: s.start,
        end: s.end,
        speed: s.speed,
        gain: s.gain,
        fade: s.fade,
      });
    else
      submit(base + "/timeline", {
        shots,
        portrait,
        size,
        music: track || undefined,
        musicGain: gain,
      });
  }
  return (
    <div className="cutSpace">
      <section className="cutView">
        <div className="cutStage">
          {!audio && v.settings.shots && (
            <button
              className="cutPreviewToggle"
              aria-pressed={recording}
              onClick={() => {
                music.current?.pause();
                listen(!recording);
              }}
            >
              {recording ? tr("Return to timeline") : tr("Play saved video")}
            </button>
          )}
          {recording ? (
            <VideoPlayer src={url(v)}/>
          ) : audio ? (
            <div className="cutSong">
              <Music2 />
              <small>
                {v.settings.renderer === "yue2"
                  ? "ACE Music Flash → YuE2"
                  : "ACE Music Flash"}{" "}
                · Seed {v.seed}
              </small>
              <p>{v.prompt}</p>
              <Wave src={src} />
              <audio
                {...events}
                ref={(n) => {
                  player.current = n;
                }}
              />
            </div>
          ) : (
            <div className={"cutFrame" + (portrait ? " vertical" : "")}>
              <video
                key={s.id + index}
                ref={(n) => {
                  player.current = n;
                }}
                {...events}
                playsInline
                style={{
                  filter: `brightness(${1 + s.brightness}) saturate(${s.saturation})`,
                }}
              />
              {s.caption && <b>{s.caption}</b>}
            </div>
          )}
          {!recording && track && (
            <audio
              ref={music}
              loop
              src={"/music/" + track}
              onLoadedMetadata={sync}
            />
          )}
        </div>
        <div className="cutTimeline" inert={recording}>
          <div className="cutTools">
            <button
              title={tr("Undo")}
              disabled={!undo.length}
              onClick={() => {
                const prev = undo.at(-1)!;
                set(prev);
                focus(Math.min(prev.length - 1, index));
                stack(undo.slice(0, -1));
              }}
            >
              <Undo2 />
            </button>
            {!audio && (
              <>
                <button
                  disabled={
                    shots.length >= 24 ||
                    position <= s.start + 0.1 ||
                    position >= s.end - 0.1
                  }
                  onClick={split}
                >
                  <Scissors />
                  {tr("Split")}
                </button>
                <button
                  aria-label={tr("Move left")}
                  disabled={!index}
                  onClick={() => move(-1)}
                >
                  <ArrowLeft />
                </button>
                <button
                  aria-label={tr("Move right")}
                  disabled={index === shots.length - 1}
                  onClick={() => move(1)}
                >
                  <ArrowRight />
                </button>
                <button
                  aria-label={tr("Remove clip")}
                  disabled={shots.length === 1}
                  onClick={() =>
                    replace(
                      shots.filter((_, i) => i !== index),
                      Math.max(0, index - 1),
                    )
                  }
                >
                  <Trash2 />
                </button>
              </>
            )}
            <small>
              {clock(offset + Math.max(0, position - s.start) / s.speed)} /{" "}
              {clock(total)}
            </small>
          </div>
          <input
            className="cutScrub"
            aria-label={tr("Playhead")}
            type="range"
            min={s.start}
            max={s.end}
            step=".01"
            value={position}
            onChange={(e) => jump(+e.target.value)}
          />
          <div className="cutStrip">
            {shots.map((x, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                style={{ flexGrow: length(x) }}
                onClick={() => {
                  if (index === i) jump(x.start);
                  else focus(i);
                }}
              >
                {!audio && (
                  <video
                    muted
                    playsInline
                    preload="metadata"
                    src={"/videos/" + x.id + "#t=" + (x.start + 0.01)}
                  />
                )}
                <span>
                  {i + 1} · {length(x).toFixed(1)}s
                </span>
              </button>
            ))}
            {!audio && (
              <label>
                <Plus />
                <select
                  value=""
                  aria-label={tr("Add clip")}
                  disabled={shots.length >= 24}
                  onChange={(e) => {
                    const item = catalog.find((x) => x.id === e.target.value);
                    if (item) replace([...shots, clip(item)], shots.length);
                  }}
                >
                  <option value="">{tr("Add clip")}</option>
                  {catalog
                    .filter((x) => x.kind === "video")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.prompt.slice(0, 70)}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          {track && (
            <div className="cutTrack">
              <Music2 />
              {catalog.find((x) => x.id === track)?.prompt}
            </div>
          )}
        </div>
      </section>
      <section className="cutPanel" inert={recording}>
        <nav>
          {(["cut", "mix", "ai"] as const).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
              {t === "cut" ? (
                <Scissors />
              ) : t === "mix" ? (
                <SlidersHorizontal />
              ) : (
                <Sparkles />
              )}
              {t === "cut"
                ? tr("Trim")
                : t === "mix"
                  ? tr("Adjust")
                  : audio
                    ? tr("Remix")
                    : tr("Edit with AI")}
            </button>
          ))}
        </nav>
        <motion.div
          className="cutFields"
          onChangeCapture={changed}
          key={tab}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {tab === "cut" ? (
            <>
              <h3>
                {audio ? tr("Trim recording") : tr("Clip") + " " + (index + 1)}
              </h3>
              <Range
                label={tr("Start")}
                min={0}
                max={Math.max(0, s.end - 0.1)}
                value={s.start}
                unit="s"
                change={(start) => {
                  change({ start });
                  jump(start);
                }}
              />
              <Range
                label={tr("End")}
                min={s.start + 0.1}
                max={Math.max(duration, s.start + 0.1)}
                value={s.end}
                unit="s"
                change={(end) => {
                  change({ end });
                  jump(Math.max(s.start, end - 0.7));
                }}
              />
              <Range
                label={tr("Speed")}
                min={0.5}
                max={2}
                unit="×"
                value={s.speed}
                change={(speed) => change({ speed })}
              />
              {!audio && (
                <label>
                  {tr("Caption")}
                  <input
                    value={s.caption}
                    maxLength={250}
                    onChange={(e) => change({ caption: e.target.value })}
                  />
                </label>
              )}
            </>
          ) : tab === "mix" ? (
            <>
              <Range
                label={tr("Volume")}
                min={0}
                max={1}
                value={s.gain}
                change={(gain) => change({ gain })}
              />
              <Range
                label={audio ? tr("Fade in and out") : tr("Fade to black")}
                min={0}
                max={Math.min(3, length(s) / 2)}
                unit="s"
                value={s.fade}
                change={(fade) => change({ fade })}
              />
              {!audio && (
                <>
                  <Range
                    label={tr("Brightness")}
                    min={-0.8}
                    max={0.8}
                    value={s.brightness}
                    change={(brightness) => change({ brightness })}
                  />
                  <Range
                    label={tr("Saturation")}
                    min={0}
                    max={2}
                    value={s.saturation}
                    change={(saturation) => change({ saturation })}
                  />
                  <label>
                    {tr("Soundtrack")}
                    <select
                      value={track}
                      onChange={(e) => choose(e.target.value)}
                    >
                      <option value="">{tr("No soundtrack")}</option>
                      {catalog
                        .filter((x) => x.kind === "music")
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.prompt.slice(0, 80)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {track && (
                    <Range
                      label={tr("Music volume")}
                      min={0}
                      max={1}
                      value={gain}
                      change={volume}
                    />
                  )}
                  <label>
                    {tr("Format")}
                    <select
                      value={String(+portrait)}
                      onChange={(e) => vertical(!!+e.target.value)}
                    >
                      <option value="0">16:9</option>
                      <option value="1">9:16</option>
                    </select>
                  </label>
                  <label>
                    {tr("Resolution")}
                    <select
                      value={size}
                      onChange={(e) => resolution(e.target.value)}
                    >
                      {["720", "1080", "2160"].map((n) => (
                        <option key={n} value={n}>
                          {n}p
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </>
          ) : (
            <>
              <p>
                {audio
                  ? tr(
                      "A new performance using your style and lyrics. The melody may change.",
                    )
                  : tr(
                      "AI works from the saved video. Save timeline edits first.",
                    )}
              </p>
              {audio && (
                <>
                  <select
                    aria-label={tr("Remix")}
                    value={operation}
                    onChange={(e) => mode(e.target.value)}
                  >
                    <option value="remix">{tr("New performance")}</option>
                    <option value="extend">{tr("Extend track")}</option>
                    <option value="replace">{tr("Replace selection")}</option>
                  </select>
                  {operation === "replace" && (
                    <p>
                      {clock(s.start)} – {clock(s.end)} ·{" "}
                      {tr("Select 1–240 seconds in Trim.")}
                    </p>
                  )}
                  {operation !== "remix" && (
                    <p>
                      {tr(
                        "A new recording will be joined with a short crossfade. Enter lyrics for the new part only.",
                      )}
                    </p>
                  )}
                </>
              )}
              {!audio && (
                <select
                  value={+extend}
                  onChange={(e) => append(!!+e.target.value)}
                >
                  <option value="0">{tr("Reimagine")}</option>
                  <option value="1">{tr("Extend video")}</option>
                </select>
              )}
              <label>
                {audio ? tr("Musical direction") : tr("Describe your changes")}
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={prompt}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              {audio && (
                <>
                  <label>
                    {tr("Lyrics")}
                    <textarea
                      rows={7}
                      placeholder={tr("Leave blank for instrumental")}
                      maxLength={5000}
                      value={operation === "remix" ? lyrics : newPart}
                      onChange={(e) =>
                        (operation === "remix" ? sing : partLyrics)(
                          e.target.value,
                        )
                      }
                    />
                  </label>
                  {operation !== "replace" && (
                    <Range
                      label={tr("Duration")}
                      min={10}
                      max={240}
                      step={1}
                      unit="s"
                      value={seconds}
                      change={durationTo}
                    />
                  )}
                </>
              )}
            </>
          )}
        </motion.div>
        {!isAI && total > 600 && (
          <small role="alert">{tr("Trim to 10 minutes or less.")}</small>
        )}
        <button
          className="cutSave"
          disabled={
            disabled ||
            (isAI
              ? !prompt.trim() ||
                (audio &&
                  operation === "replace" &&
                  (s.end - s.start < 1 || s.end - s.start > 240))
              : total > 600)
          }
          onClick={save}
        >
          {isAI ? <Sparkles /> : <Check />}
          {isAI ? tr("Generate version") : tr("Save version")}
        </button>
      </section>
    </div>
  );
}
