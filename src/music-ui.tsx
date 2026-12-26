import { useEffect, useState } from "react";
import { Music, Download, Trash2 } from "lucide-react";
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
export function MusicStudio({ id }: { id?: string }) {
  const [tracks, set] = useState<Track[]>([]),
    [error, fail] = useState(""),
    [revision, refresh] = useState(0);
  const [vocals, sing] = useState(false);
  const [prompt, describe] = useState(""),
    [lyrics, write] = useState(""),
    [seconds, duration] = useState(30),
    [seed, choose] = useState(""),
    [busy, wait] = useState(false);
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
      {!id && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy)
              void act("/music", "POST", {
                prompt,
                lyrics: vocals ? lyrics : "",
                seconds,
                seed: seed ? Number(seed) : undefined,
              });
          }}
        >
          <strong>
            <Music size={17} /> ACE Music Flash
          </strong>
          <label>
            {tr("Musical direction")}
            <textarea
              required
              maxLength={1500}
              value={prompt}
              placeholder={tr("Genre, instruments, mood and tempo")}
              onChange={(e) => describe(e.target.value)}
            />
          </label>
          <div className="trackMode">
            <button
              type="button"
              aria-pressed={!vocals}
              onClick={() => sing(false)}
            >
              {tr("Instrumental")}
            </button>
            <button
              type="button"
              aria-pressed={vocals}
              onClick={() => sing(true)}
            >
              {tr("With lyrics")}
            </button>
          </div>
          {vocals && (
            <label>
              {tr("Lyrics")}
              <textarea
                required
                maxLength={5000}
                value={lyrics}
                placeholder={tr("Lyrics")}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          <div>
            <label>
              {tr("Max duration")} · {seconds} s
              <input
                type="range"
                min={10}
                max={240}
                value={seconds}
                onChange={(e) => duration(+e.target.value)}
              />
            </label>
            <label>
              Seed
              <input
                type="number"
                min={0}
                max={4294967295}
                value={seed}
                placeholder={tr("Random")}
                onChange={(e) => choose(e.target.value)}
              />
            </label>
          </div>
          <button
            className="renderVideo"
            disabled={busy || !prompt.trim() || (vocals && !lyrics.trim())}
          >
            {tr("Generate music")}
          </button>
        </form>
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
              {t.error || tr(t.status === "rendering" ? "Rendering" : "Queued")}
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
                  onClick={(e) => {
                    describe(t.prompt);
                    sing(!!t.lyrics);
                    write(t.lyrics || "");
                    duration(t.seconds);
                    choose(String(t.seed));
                    e.currentTarget.closest("section")?.scrollTo({ top: 0 });
                  }}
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
