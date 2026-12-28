import {VideoPlayer} from "./media-player";
import {RenderProgress} from "./render-progress";
import { useState, useEffect, useRef } from "react";
import { videoOptions, moves, type VideoOptions } from "./video-options";
import type { Cut } from "./video-export";
import { tr } from "./i18n";
import { modal, showError } from "./dialog";
import "./video-studio.css";
export type Clip = {
  id: string;
  status?: string;
  prompt: string;
  frames: number;
  settings?: string;
  portrait: number;
  parent?: string;
  started?: number;
  progress?: number;
  preview?: boolean;
  eta?: number;
  priority?: number;
  error?: string;
  seed?: number;
};
type Scene = { prompt: string; frames: number; id?: string };
type Board = { brief: string; scenes: Scene[]; shots: Cut[] };
const initial: Board = { brief: "", scenes: [], shots: [] };
export async function videoApi(path: string, body?: unknown) {
  const r = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!r.ok) throw Error((await r.text()).slice(0, 300));
  return await r.json();
}
function VideoProgress({clip,cancel}:{clip:Clip;cancel:()=>Promise<void>}){
  return <RenderProgress video label={clip.started||clip.status==="rendering"?tr("Generating video"):tr("Queued for generation")}
    percent={clip.progress??undefined}
    preview={clip.preview?"/videos/"+clip.id+"/preview?t="+(clip.progress??0):undefined}
    cancel={cancel}/>;
}
export function VideoMessage({ id,open }: { id: string;open?:(id:string)=>void }) {
  const [clip, set] = useState<Clip>();
  const [revision,reload]=useState(0);
  useEffect(() => {
    let stop = false;
    let timer: number;
    async function refresh() {
      try {
        const result = await videoApi("/media");
        if (stop) return;
        const current = result.videos.find((v: Clip) => v.id === id);
        set(current??{id,status:"failed",error:tr("Unavailable")});
        if (!current || ["failed", "done"].includes(current.status)) return;
      } catch {}
      if (!stop) timer = window.setTimeout(refresh, 4000);
    }
    void refresh();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id,revision]);
  return (
    <div className="videoMessage">
      {clip?.status === "done" ? (
        <><VideoPlayer src={"/videos/"+id}/>{open&&<button onClick={()=>open(id)}>{tr("Edit video")}</button>}</>
      ) : (
        clip?.status==="failed" ? <span role="alert">{clip.error||tr("Unavailable")}</span> :
        <VideoProgress clip={clip??{id,frames:0,portrait:0,prompt:""}} cancel={async()=>{
          await videoApi("/videos/"+id+"/manage/cancel",{});
          reload(v=>v+1);
        }}/>
      )}
    </div>
  );
}
type Catalog = {
  models?: string[];
  loras?: string[];
  control?: string[];
  spatial?: string[];
  fast?: boolean;
  latent?: boolean;
  temporal?: boolean;
  sam?: boolean;
};
export function VideoControls({
  o,
  set,
  files,
  count,
  batch,
  existing,
}: {
  o: VideoOptions;
  set: (v: VideoOptions) => void;
  files: (v: File[]) => void;
  count: number;
  batch: (v: number) => void;
  existing: boolean;
}) {
  const [catalog, load] = useState<Catalog>({});
  const [stats, gpu] = useState<any>({});
  useEffect(() => {
    void videoApi("/media/capabilities")
      .then(load)
      .catch(() => {});
    const poll = () =>
      videoApi("/media/gpu")
        .then(gpu)
        .catch(() => {});
    void poll();
    const t = setInterval(poll, 12000);
    return () => clearInterval(t);
  }, []);
  function change(p: Partial<VideoOptions>) {
    set({ ...o, ...p });
  }
  return (
    <details className="movieSettings">
      <summary>
        {tr("Shot controls")} · {tr(o.quality)}{" "}
        {stats.total
          ? " · " + (stats.free / 1073741824).toFixed(1) + " GB " + tr("free")
          : ""}
      </summary>
      <div className="movieFields">
        <label>
          {tr("Mode")}
          <select
            value={o.mode}
            onChange={(e) =>
              change({
                mode: e.target.value as VideoOptions["mode"],
                object: "",
                start: 0,
              })
            }
          >
            <option value="reference">{tr("Reference")}</option>
            {!existing && (
              <option value="frames">{tr("First and last frame")}</option>
            )}
            {existing && (
              <>
                <option value="extend">{tr("Extend")}</option>
                <option value="segment">{tr("Replace segment")}</option>
                <option value="upscale">{tr("Export 1080p")}</option>
                {catalog.temporal && (
                  <option value="retime">{tr("Temporal upscale")}</option>
                )}
              </>
            )}
          </select>
        </label>
        <label>
          {tr("Quality")}
          <select
            value={o.quality}
            onChange={(e) =>
              change({ quality: e.target.value as VideoOptions["quality"] })
            }
          >
            {(["Draft", "Balanced", "Final"] as const).map((x) => (
              <option key={x} value={x}>
                {tr(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr("Seed")}
          <input
            type="number"
            min={0}
            max={4294967295}
            placeholder={tr("Random")}
            value={o.seed ?? ""}
            onChange={(e) =>
              change({ seed: e.target.value ? +e.target.value : undefined })
            }
          />
        </label>
        <label>
          {tr("Variations")}
          <select value={count} onChange={(e) => batch(+e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {(["width", "height"] as const).map((k) => (
          <label key={k}>
            {tr(k === "width" ? "Width" : "Height")}
            <input
              type="number"
              step={32}
              min={320}
              max={1536}
              placeholder="Auto"
              value={o[k] ?? ""}
              onChange={(e) =>
                change({ [k]: e.target.value ? +e.target.value : undefined })
              }
            />
          </label>
        ))}
        <label>
          {tr("Camera")}
          <select
            value={o.camera || ""}
            onChange={(e) =>
              change({
                camera: (e.target.value as VideoOptions["camera"]) || undefined,
              })
            }
          >
            <option value="">Auto</option>
            {moves.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          {tr("Direction")}
          <select
            value={o.direction || ""}
            onChange={(e) =>
              change({
                direction:
                  (e.target.value as VideoOptions["direction"]) || undefined,
              })
            }
          >
            <option value="">Auto</option>
            {["left", "right", "up", "down", "forward", "backward"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          {tr("Speed")}
          <select
            value={o.speed}
            onChange={(e) =>
              change({ speed: e.target.value as VideoOptions["speed"] })
            }
          >
            {["slow", "normal", "fast"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          {tr("Intensity")} · {o.intensity}%
          <input
            type="range"
            value={o.intensity}
            onChange={(e) => change({ intensity: +e.target.value })}
          />
        </label>
        {o.mode === "segment" && (
          <label>
            {tr("Start (s)")}
            <input
              type="number"
              min={0}
              value={o.start}
              onChange={(e) => change({ start: +e.target.value })}
            />
          </label>
        )}
        {catalog.sam && ["reference", "segment"].includes(o.mode) && (
          <label>
            {tr("Track object")} · SAM 3
            <input
              value={o.object}
              placeholder={tr("Object name")}
              onChange={(e) => change({ object: e.target.value })}
            />
          </label>
        )}
        {(["audio", "latent", "windows", "fast"] as const).map(
          (k, i) =>
            ((k !== "fast" && k !== "latent") || catalog[k]) && (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={o[k]}
                  onChange={(e) => change({ [k]: e.target.checked })}
                />
                {
                  [
                    tr("Sound"),
                    tr("Keep latent"),
                    tr("Context windows"),
                    "FastPatch",
                  ][i]
                }
              </label>
            ),
        )}
        {o.audio && (
          <label className="wide">
            {tr("Dialogue and ambience")}
            <input
              value={o.sound}
              onChange={(e) => change({ sound: e.target.value })}
            />
          </label>
        )}
        <label className="wide">
          {o.mode === "frames" ? tr("Last frame") : tr("More references")}
          <input
            type="file"
            accept={o.mode === "frames" ? "image/*" : "image/*,video/mp4"}
            multiple={o.mode !== "frames"}
            onChange={(e) =>
              files(Array.from(e.target.files || []).slice(0, 4))
            }
          />
        </label>
        {(["model", "control", "spatial"] as const).map((k) => {
          const list = catalog[k === "model" ? "models" : k];
          return (
            !!list?.length && (
              <label className="wide" key={k}>
                {k === "model"
                  ? "H3"
                  : k === "control"
                    ? "ControlNet"
                    : tr("Spatial upscale")}
                <select
                  value={o[k] || ""}
                  onChange={(e) => change({ [k]: e.target.value || undefined })}
                >
                  <option value="">{k === "model" ? "Auto" : "—"}</option>
                  {list.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )
          );
        })}
        {!!catalog.loras?.length && (
          <label className="wide">
            LoRA
            <select
              value=""
              disabled={o.loras.length >= 4}
              onChange={(e) =>
                change({
                  loras: [...o.loras, { name: e.target.value, strength: 1 }],
                })
              }
            >
              <option disabled value="">
                {tr("Add")}
              </option>
              {catalog.loras
                .filter((n) => !o.loras.some((l) => l.name === n))
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </label>
        )}
        {o.loras.map((l) => (
          <div key={l.name} className="wide">
            {l.name} · {l.strength}
            <input
              type="range"
              min="-2"
              max="2"
              step=".05"
              value={l.strength}
              onChange={(e) =>
                change({
                  loras: o.loras.map((x) =>
                    x === l ? { ...x, strength: +e.target.value } : x,
                  ),
                })
              }
            />
            <button
              onClick={() => change({ loras: o.loras.filter((x) => x !== l) })}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </details>
  );
}
export function JobTools({
  v,
  refresh,
  reuse,
}: {
  v: Clip;
  refresh: () => void;
  reuse: (v: Clip) => void;
}) {
  const [working, set] = useState(false);
  async function manage(action: string) {
    try {
      await videoApi("/videos/" + v.id + "/manage/" + action, {});
      refresh();
    } catch (e) {
      void showError(e);
    }
  }
  const eta =
    v.eta && v.started
      ? Math.max(0, Math.round((v.eta + v.started - Date.now()) / 1000))
      : 0;
  return (
    <div className="jobTools">
      {!["done", "failed"].includes(v.status!) ? (
        <>
          <VideoProgress clip={v} cancel={()=>manage("cancel")}/>
          {eta>0&&<small>~ {eta} s</small>}
          {!v.started && (
            <button onClick={() => manage("priority")}>
              {v.priority === 2 ? "↑" : tr("Prioritize")}
            </button>
          )}

        </>
      ) : (
        <>
          <button onClick={() => reuse(v)}>{tr("Reuse settings")}</button>
          {v.status === "done" && (
            <>
              <a
                href={"/videos/" + v.id + "/frame?at=0"}
                onClick={(e) => {
                  const t =
                    e.currentTarget.closest("article")?.querySelector("video")
                      ?.currentTime || 0;
                  e.currentTarget.href = "/videos/" + v.id + "/frame?at=" + t;
                }}
                download="frame.jpg"
              >
                {tr("Save frame")}
              </a>
              <button
                disabled={working}
                onClick={async () => {
                  set(true);
                  try {
                    const r = await videoApi("/media/direct", {
                      video: v.id,
                      brief: "",
                    });
                    await modal({
                      title: tr("Visual review"),
                      message: r.review,
                      action: tr("Close"),
                    });
                  } catch (e) {
                    void showError(e);
                  } finally {
                    set(false);
                  }
                }}
              >
                {working ? "…" : tr("Visual review")}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
export function EditBoard({
  tab,
  clips,
  refresh,
  back,
  options,
}: {
  tab: string;
  clips: Clip[];
  refresh: () => void;
  back: () => void;
  options: VideoOptions;
}) {
  const [state, set] = useState<Board>(initial),
    [ready, loaded] = useState(false),
    [busy, working] = useState(false),
    [undo, push] = useState<Board[]>([]),
    [redo, stash] = useState<Board[]>([]),
    [size, resize] = useState("1080"),
    [vertical, rotate] = useState(false);
  const drag = useRef(0);
  const save = useRef(Promise.resolve<any>(undefined));
  useEffect(() => {
    videoApi("/media/board")
      .then((v) => {
        if (v.shots && v.scenes) set(v);
        loaded(true);
      })
      .catch(showError);
  }, []);
  function update(next: Board, record = true) {
    if (record) {
      push([...undo.slice(-39), state]);
      stash([]);
    }
    set(next);
    save.current = save.current
      .then(() => videoApi("/media/board", next))
      .catch(showError);
  }
  async function run(task: () => Promise<void>) {
    working(true);
    try {
      await task();
    } catch (e) {
      void showError(e);
    } finally {
      working(false);
    }
  }
  function patch(i: number, p: Partial<Cut>) {
    update({
      ...state,
      shots: state.shots.map((s, j) => (j === i ? { ...s, ...p } : s)),
    });
  }
  function move(i: number, j: number) {
    const shots = state.shots.slice();
    shots.splice(j, 0, ...shots.splice(i, 1));
    update({ ...state, shots });
  }
  const choices = clips.filter((c) => c.status === "done");
  if (!ready) return <p>…</p>;
  return (
    <fieldset disabled={busy} className="cutBoard">
      <footer>
        <button
          disabled={!undo.length}
          onClick={() => {
            stash([state, ...redo]);
            push(undo.slice(0, -1));
            update(undo.at(-1)!, false);
          }}
        >
          {tr("Undo")}
        </button>
        <button
          disabled={!redo.length}
          onClick={() => {
            push([...undo, state]);
            stash(redo.slice(1));
            update(redo[0], false);
          }}
        >
          {tr("Redo")}
        </button>
      </footer>
      {tab === "Storyboard" ? (
        <>
          <textarea
            placeholder={tr("Describe the story and duration")}
            value={state.brief}
            onChange={(e) => update({ ...state, brief: e.target.value })}
          />
          <footer>
            <button
              disabled={!state.brief.trim()}
              onClick={() =>
                run(async () => {
                  const plan = await videoApi("/media/direct", {
                    brief: state.brief,
                  });
                  update({ ...state, scenes: plan.scenes });
                })
              }
            >
              {tr("Plan shots")}
            </button>
            <button
              onClick={() =>
                update({
                  ...state,
                  scenes: [...state.scenes, { prompt: "", frames: 124 }],
                })
              }
            >
              + {tr("Scene")}
            </button>
          </footer>
          {state.scenes.map((s, i) => {
            const change = (patch: Partial<Scene>) =>
              update({
                ...state,
                scenes: state.scenes.map((scene, j) =>
                  i === j ? { ...scene, ...patch } : scene,
                ),
              });
            const clip = clips.find((c) => c.id === s.id);
            return (
              <article key={i}>
                <strong>
                  {tr("Scene")} {i + 1}
                </strong>
                <textarea
                  value={s.prompt}
                  onChange={(e) => change({ prompt: e.target.value })}
                />
                {clip?.status === "done" && (
                  <video controls playsInline src={"/videos/" + s.id} />
                )}
                <footer>
                  <select
                    value={s.frames}
                    onChange={(e) => change({ frames: +e.target.value })}
                  >
                    {[124, 243, 362].map((n) => (
                      <option key={n} value={n}>
                        {Math.round(n / 24)}s
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={!s.prompt.trim()}
                    onClick={() =>
                      run(async () => {
                        const r = await videoApi("/videos", {
                          prompt: s.prompt,
                          frames: s.frames,
                          portrait: vertical ? "1" : "0",
                          options: JSON.stringify({
                            ...options,
                            mode: "reference",
                            object: "",
                          }),
                        });
                        change({ id: r.id });
                        refresh();
                      })
                    }
                  >
                    {clip?.status === "done" ? tr("Regenerate") : tr("Render")}
                  </button>
                  {clip?.status === "done" && (
                    <button
                      onClick={() =>
                        update({
                          ...state,
                          shots: [...state.shots, { id: clip.id }],
                        })
                      }
                    >
                      + {tr("Timeline")}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      update({
                        ...state,
                        scenes: state.scenes.filter((_, j) => i !== j),
                      })
                    }
                  >
                    {tr("Delete")}
                  </button>
                </footer>
              </article>
            );
          })}
        </>
      ) : (
        <>
          <select
            value=""
            onChange={(e) =>
              update({
                ...state,
                shots: [...state.shots, { id: e.target.value }],
              })
            }
          >
            <option disabled value="">
              + {tr("Add clip")}
            </option>
            {choices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.prompt.slice(0, 65)}
              </option>
            ))}
          </select>
          {state.shots.map((s, i) => {
            const clip = choices.find((c) => c.id === s.id),
              end = s.end ?? (clip?.frames || 0) / 24,
              start = s.start || 0;
            return (
              <article
                key={i + s.id}
                draggable
                onDragStart={() => (drag.current = i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => move(drag.current, i)}
              >
                <strong>
                  {i + 1} · {clip?.prompt.slice(0, 70) ?? tr("Missing clip")}
                </strong>
                {clip && (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={"/videos/" + s.id + "#t=" + start + "," + end}
                  />
                )}
                <div className="movieFields">
                  {(
                    [
                      "start",
                      "end",
                      "speed",
                      "gain",
                      "brightness",
                      "saturation",
                      "zoom",
                      "fade",
                    ] as const
                  ).map((k, n) => (
                    <label key={k}>
                      {
                        [
                          tr("Start (s)"),
                          tr("End (s)"),
                          tr("Speed"),
                          tr("Volume"),
                          tr("Brightness"),
                          tr("Saturation"),
                          tr("End zoom"),
                          tr("Fade (s)"),
                        ][n]
                      }
                      <input
                        type="number"
                        step=".05"
                        value={s[k] ?? [0, end, 1, 1, 0, 1, 1, 0][n]}
                        onChange={(e) => patch(i, { [k]: +e.target.value })}
                      />
                    </label>
                  ))}
                  {(["overlay", "voice"] as const).map((k) => (
                    <label key={k}>
                      {tr(k === "overlay" ? "Overlay" : "Voice track")}
                      <select
                        value={s[k] || ""}
                        onChange={(e) =>
                          patch(i, { [k]: e.target.value || undefined })
                        }
                      >
                        <option value="">—</option>
                        {choices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.prompt.slice(0, 40)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <input
                    className="wide"
                    placeholder={tr("Caption")}
                    value={s.caption || ""}
                    onChange={(e) => patch(i, { caption: e.target.value })}
                  />
                  {!s.caption &&
                    s.captions?.map((cue, n) => (
                      <label className="wide" key={n}>
                        {cue.start.toFixed(1)} – {cue.end.toFixed(1)} s
                        <input
                          value={cue.caption}
                          onChange={(e) =>
                            patch(i, {
                              captions: s.captions?.map((x, j) =>
                                n === j ? { ...x, caption: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                </div>
                <footer>
                  <button disabled={!i} onClick={() => move(i, i - 1)}>
                    ↑
                  </button>
                  <button
                    disabled={i === state.shots.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => {
                      const shots = state.shots.slice(),
                        mid = (start + end) / 2;
                      shots.splice(
                        i,
                        1,
                        { ...s, end: mid },
                        { ...s, start: mid },
                      );
                      update({ ...state, shots });
                    }}
                  >
                    {tr("Split")}
                  </button>
                  <button
                    onClick={() =>
                      run(async () => {
                        const captions = await videoApi(
                          "/videos/" + s.id + "/captions",
                          {},
                        );
                        if (!captions.length)
                          throw Error(tr("No speech detected"));
                        patch(i, { captions, caption: "" });
                      })
                    }
                  >
                    Whisper
                  </button>
                  <button
                    onClick={() =>
                      update({
                        ...state,
                        shots: state.shots.filter((_, j) => i !== j),
                      })
                    }
                  >
                    {tr("Delete")}
                  </button>
                </footer>
              </article>
            );
          })}
          <footer>
            <select value={size} onChange={(e) => resize(e.target.value)}>
              {[720, 1080, 2160].map((x) => (
                <option key={x} value={x}>
                  {x}p
                </option>
              ))}
            </select>
            <button
              disabled={!state.shots.length}
              onClick={() =>
                run(async () => {
                  await videoApi("/media/export", {
                    shots: state.shots,
                    portrait: vertical,
                    size,
                  });
                  refresh();
                  back();
                })
              }
            >
              {tr("Export")}
            </button>
          </footer>
        </>
      )}
      <label>
        <input
          type="checkbox"
          checked={vertical}
          onChange={(e) => rotate(e.target.checked)}
        />
        {tr("Portrait")}
      </label>
      {busy && <progress />}
    </fieldset>
  );
}
