import { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { tr } from "./i18n";
import { modal } from "./dialog";

type Track = {
  id: string;
  prompt: string;
  lyrics: string;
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
  reuse,
}: {
  id?: string;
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
          <small>ACE Music Flash · Seed {t.seed}</small>
          {t.status === "done" ? (
            <audio controls preload="metadata" src={"/music/" + t.id} />
          ) : (
            <div role="status">
              {t.error || tr(t.status === "rendering" ? "Generating music" : "Queued")}
              {pending(t) && (
                <progress max={100} value={t.progress ?? undefined} />
              )}
            </div>
          )}
          <div>
            {t.status === "done" && (
              <a download={"Forma-" + t.seed + ".mp3"} href={"/music/" + t.id}>
                <Download size={16} /> MP3
              </a>
            )}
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
                {pending(t) ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      act("/videos/" + t.id + "/manage/cancel", "POST")
                    }
                  >
                    {tr("Cancel")}
                  </button>
                ) : (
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
