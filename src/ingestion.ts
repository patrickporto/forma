import { v7 } from "uuid";
import { tr } from "./i18n";

export function validUpload(file: File) {
  const image = ["image/png", "image/jpeg", "image/webp"].includes(file.type);
  return file.size > 0 && file.size <= (image ? 14 : 50) * 1024 * 1024;
}

export async function trackedUpload(
  file: File,
  form: FormData,
  progress: (value: string) => void,
  send: (options: RequestInit) => Promise<Response>,
) {
  const id = v7();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function poll() {
    try {
      const res = await fetch("/ingestion/" + id, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) {
        const value = await res.text();
        if (value && !controller.signal.aborted)
          progress(file.name + " · " + value);
      }
    } catch {
      /* Progress is optional during a connection interruption. */
    }
    if (!controller.signal.aborted) timer = setTimeout(poll, 1200);
  }
  progress(tr("Uploading") + " " + file.name);
  timer = setTimeout(poll, 1200);
  try {
    return await send({
      method: "POST",
      body: form,
      headers: { "X-Ingestion": id },
      signal: AbortSignal.timeout(245000),
    });
  } finally {
    controller.abort();
    clearTimeout(timer);
    progress("");
  }
}

export function uploadBytes(
  options: RequestInit,
  signal: AbortSignal,
  report: (ratio: number, seconds?: number) => void,
) {
  return new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/files");
    new Headers(options.headers).forEach((value, name) =>
      xhr.setRequestHeader(name, value),
    );
    const start = performance.now();
    const abort = () => xhr.abort();
    const combined = AbortSignal.any([signal, options.signal ?? signal]);
    combined.throwIfAborted();
    combined.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => combined.removeEventListener("abort", abort);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable || !e.loaded) return;
      const ratio = e.loaded / e.total;
      const duration = (performance.now() - start) / 1000;
      report(
        ratio,
        duration > 1 && ratio < 1
          ? Math.ceil((duration * (1 - ratio)) / ratio)
          : undefined,
      );
    };
    xhr.upload.onload = () => report(1);
    xhr.onerror = () => reject(Error(tr("Connection lost")));
    xhr.onabort = () => reject(combined.reason);
    xhr.onload = () =>
      resolve(
        new Response(xhr.responseText, {
          status: xhr.status,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": xhr.getResponseHeader("Retry-After") || "",
          },
        }),
      );
    xhr.send(options.body as FormData);
  });
}
