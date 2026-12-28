import {MusicPlayer} from "./media-player";
import { RenderMeter } from "./render-progress";
import { useEffect, useState } from "react";
import { Download, Trash2, Square } from "lucide-react";
import { tr } from "./i18n";
import { modal } from "./dialog";

type Track = {
  id: string;
  prompt: string;
  lyrics: string;
  renderer?: "ace" | "yue2";
  checkpoint?: string;
  stage?: "codes" | "conditioning" | "sampling" | "encoding";
  seed: number;
  seconds: number;
  status: string;
  error?: string;
  progress?: number;
};
const pending = (track: Track) => !["done", "failed"].includes(track.status);
async function request(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  if (!r.ok)
    throw Error((await r.text()).slice(0, 120) || tr("Music unavailable"));
  return r.json();
}
export function MusicStudio({
  id,
  reuse,open,
}: {
  id?: string;
  open?:(id:string)=>void;
  reuse?: (prompt: string) => void;
}) {
  const [tracks, set] = useState<Track[]>([]),
    [error, fail] = useState(""),
    [revision, refresh] = useState(0);
  const [busy, wait] = useState(false);
  const [loaded, ready] = useState(false);
  useEffect(() => {
    let closed = false,
      timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const list: Track[] = await request(
          id ? "/music?id=" + encodeURIComponent(id) : "/music",
        );
        if (closed) return;
        set(list);
        ready(true);
        fail("");
        if (list.some(pending)) timer = setTimeout(load, 3500);
      } catch {
        if (!closed) {
          fail(tr("Music unavailable"));
          timer = setTimeout(load, 8000);
        }
      }
    }
    void load();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [id, revision]);
  async function act(url: string, method: string, body?: object) {
    wait(true);
    try {
      await request(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: JSON.stringify(body),
      });
      refresh((x) => x + 1);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="musicPanel">
      {!error && !tracks.length && (
        <small role="status">
          {loaded ? tr("No tracks yet.") : tr("Loading…")}
        </small>
      )}
      {error && <small role="alert">{error}</small>}
      {tracks.map((t) => (
        <article key={t.id}>
          {!id && <p>{t.prompt}</p>}
          <small title={t.checkpoint}>ACE Music Flash{t.renderer === "yue2" && " → YuE2"} · Seed {t.seed}</small>
          {t.lyrics ? <details className="trackLyrics"><summary>{tr("Lyrics")}</summary><p>{t.lyrics}</p></details> : <small>{tr("Instrumental")}</small>}
          {t.status === "done" ? (
            <MusicPlayer src={"/music/"+t.id}/>
          ) : pending(t) ? (
            <div
              className="musicRender"
              data-running={t.status === "rendering"}
            >
              <div className="musicWave" aria-hidden="true">
                {Array.from({ length: 48 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      height:
                        16 +
                        Math.abs(Math.sin(i * 0.39) * Math.cos(i * 0.17)) * 80 +
                        "%",
                      animationDelay: -((i * 0.13) % 1.8) + "s",
                    }}
                  />
                ))}
              </div>
              <RenderMeter
                label={
                  t.status !== "rendering" ? tr("Queued for generation")
                    : t.stage === "codes" ? tr("Composing with ACE Music Flash")
                    : t.stage === "conditioning" ? tr("Preparing YuE2 audio codes")
                    : t.stage === "sampling" ? (t.renderer === "yue2" ? tr("Rendering with YuE2") : tr("Rendering with ACE Music Flash"))
                    : t.stage === "encoding" ? tr("Encoding audio")
                    : tr("Generating music")
                }
                percent={t.progress ?? undefined}
              />
              <button
                type="button"
                disabled={busy}
                title={tr("Cancel generation")}
                aria-label={tr("Cancel generation")}
                onClick={() =>
                  act("/videos/" + t.id + "/manage/cancel", "POST")
                }
              >
                <Square size={14} fill="currentColor" />
              </button>
            </div>
          ) : (
            <div role="alert">{t.error || tr("Music unavailable")}</div>
          )}
          <div className="musicActions">
            {t.status === "done" && (
              <a download={"Forma-" + t.seed + ".mp3"} href={"/music/" + t.id}>
                <Download size={16} /> MP3
              </a>
            )}
            {open&&t.status==="done"&&<button onClick={()=>open(t.id)}>{tr("Edit track")}</button>}
            {!id && (
              <>
                <button
                  onClick={() =>
                    reuse?.(
                      [
                        t.prompt,
                        t.seconds + " s",
                        "Seed " + t.seed,
                        t.lyrics || tr("Instrumental"),
                      ].join("\n"),
                    )
                  }
                >
                  {tr("Reuse settings")}
                </button>
                {!pending(t) && (
                  <button
                    disabled={busy}
                    aria-label={tr("Delete")}
                    onClick={async () => {
                      if (
                        await modal({
                          title: tr("Delete track?"),
                          danger: true,
                          action: tr("Delete"),
                        })
                      )
                        await act("/music/" + t.id, "DELETE");
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
