import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChevronDown, Download, LoaderCircle, X } from "lucide-react";
import { downloadSizes } from "./image-options";
import { tr } from "./i18n";
import "./image-download.css";

export function ImageDownload({ id }: { id: string }) {
  return (
    <button
      type="button"
      className="imageDownload"
      aria-haspopup="dialog"
      title={tr("Download image")}
      aria-label={tr("Download image")}
      onClick={(e) => showDownloads(id, e.currentTarget)}
    >
      <Download />
      <ChevronDown />
    </button>
  );
}

export function showDownloads(
  id: string,
  button?: HTMLElement,
  name = "forma",
) {
  const dialog = document.createElement("dialog");
  dialog.className = "downloadOptions";
  dialog.setAttribute("aria-label", tr("Download image"));
  document.body.append(dialog);
  const root = createRoot(dialog);
  const close = () => dialog.close();
  dialog.onclose = () => {
    root.unmount();
    dialog.remove();
    button?.focus({ preventScroll: true });
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) close();
  };
  const anchor = button?.getBoundingClientRect();
  function position() {
    if (!anchor || window.innerWidth < 600) return;
    dialog.style.margin = "0";
    dialog.style.left =
      Math.max(
        10,
        Math.min(
          innerWidth - dialog.offsetWidth - 10,
          anchor.right - dialog.offsetWidth,
        ),
      ) + "px";
    const top =
      anchor.bottom + dialog.offsetHeight + 16 < innerHeight
        ? anchor.bottom + 6
        : anchor.top - dialog.offsetHeight - 6;
    dialog.style.top =
      Math.max(10, Math.min(innerHeight - dialog.offsetHeight - 10, top)) +
      "px";
  }
  const observer = new ResizeObserver(position);
  observer.observe(dialog);
  dialog.addEventListener("close", () => observer.disconnect(), { once: true });
  root.render(<Options id={id} name={name} close={close} />);
  dialog.showModal();
  position();
}
function Options({
  id,
  name,
  close,
}: {
  id: string;
  name: string;
  close: () => void;
}) {
  const [size, setSize] = useState<number[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [model, select] = useState("lanczos");
  const [pending, setPending] = useState("");
  const [ready, setReady] = useState("");
  const [error, report] = useState("");
  const job = useRef("");
  const alive = useRef(true);
  const src = "/image/" + id;
  useEffect(() => {
    const img = new Image();
    img.onload = () => setSize([img.naturalWidth, img.naturalHeight]);
    img.src = src;
    fetch("/image-models")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.upscalers?.length) {
          setModels(data.upscalers);
        }
      })
      .catch(() => {});
    return () => {
      alive.current = false;
      img.onload = null;
      if (job.current)
        void fetch(job.current, { method: "DELETE" }).catch(() => {});
    };
  }, []);
  async function download(scale: number, label: string) {
    if (pending) return;
    report("");
    setPending(label);
    setReady("");
    try {
      const r = await fetch("/image-exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: id, scale, model }),
      });
      if (!r.ok)
        throw Error(
          r.status === 429
            ? tr("Export queue is full. Try again shortly.")
            : tr("Could not prepare download."),
        );
      const path = "/image-exports/" + (await r.json()).id;
      if (!alive.current) {
        void fetch(path, { method: "DELETE" }).catch(() => {});
        return;
      }
      job.current = path;
      while (alive.current) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        if (!alive.current) return;
        const response = await fetch(path, { cache: "no-store" });
        if (!response.ok) throw Error();
        const { state } = await response.json();
        if (!alive.current) return;
        if (state === "failed") throw Error();
        if (state === "ready") {
          job.current = "";
          const a = document.createElement("a");
          a.href = path + "/download";
          a.download = name + "-" + label + ".png";
          setReady(a.href);
          document.body.append(a);
          a.click();
          a.remove();
          return;
        }
      }
    } catch (e) {
      report(
        e instanceof Error &&
          e.message === tr("Export queue is full. Try again shortly.")
          ? e.message
          : tr("Could not prepare download."),
      );
    } finally {
      setPending("");
    }
  }
  const sizes = size.length ? downloadSizes(size[0], size[1]) : [];
  return (
    <section>
      <header>
        <strong>{tr("Download image")}</strong>
        <button
          onClick={close}
          aria-label={pending ? tr("Cancel") : tr("Close")}
        >
          <X />
        </button>
      </header>
      <a href={src} download={name + ".png"} onClick={close}>
        <span>{tr("Original size")}</span>
        <small>{size.join(" × ")}</small>
        <Download />
      </a>
      {sizes.length > 0 && (
        <>
          <label>
            {tr("Upscale")}
            <select
              value={model}
              disabled={!!pending}
              onChange={(e) => select(e.target.value)}
            >
              {models.map((m) => (
                <option key={m} value={m}>
                  {m
                    .split("/")
                    .pop()
                    ?.replace(/\.[^.]+$/, "")}
                </option>
              ))}
              <option value="lanczos">Lanczos</option>
            </select>
          </label>
          {sizes.map((s) => (
            <button
              type="button"
              key={s.scale}
              disabled={!!pending}
              onClick={() => download(s.scale, s.label)}
            >
              <span>{s.label}</span>
              <small>
                {s.width} × {s.height}
              </small>
              {pending === s.label ? (
                <LoaderCircle className="exportSpin" />
              ) : (
                <Download />
              )}
            </button>
          ))}
        </>
      )}
      {pending && (
        <p role="status">
          {tr("Preparing download…")} {pending}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {ready && (
        <a className="exportReady" download href={ready} onClick={close}>
          {tr("Ready")} · {tr("Download")} <Download />
        </a>
      )}
    </section>
  );
}
