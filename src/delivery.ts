import type { ActivityLog } from "./answer-activity";
import type { UIResponse } from "./response-text";
import { tr } from "./i18n";
import type { ImageOptions } from "./image-options";
export type Turn = {
  tableView?:string;
  decision?:string;
  mention?: {id:string; version:number};
  messageId: string;
  chat: string;
  text: string;
  model: string;
  files: string[];
  image?: string;
  mask?: string;
  doc?: string;
  creation?: ImageOptions;
  regenerate?: string;
  retryFailure?: string;
  continueFrom?: string;
};
export type Unsent = {
  turn: Turn;
  temporary: boolean;
  names: string[];
  missing?: boolean;
};
export function restoreOutbox(owner: string): Unsent[] {
  try {
    return JSON.parse(sessionStorage.getItem("outbox:" + owner) ?? "[]").filter(
      (x: Unsent) => x?.turn?.messageId && !x.temporary,
    );
  } catch {
    return [];
  }
}
export function storeOutbox(owner: string, items: Unsent[]) {
  try {
    const saved = items.filter((item) => !item.temporary);
    if (saved.length)
      sessionStorage.setItem("outbox:" + owner, JSON.stringify(saved));
    else sessionStorage.removeItem("outbox:" + owner);
  } catch {
    /* Keep in memory when browser storage is unavailable. */
  }
}
class Rejected extends Error {}
class RetryLater extends Error {
  constructor(
    message: string,
    readonly delay: number,
  ) {
    super(message);
  }
}
async function reconnect() {
  if (navigator.onLine) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener("online", finish);
      resolve();
    };
    const timer = setTimeout(finish, 8000);
    window.addEventListener("online", finish, { once: true });
  });
}
export async function retryTransport<T>(
  work: () => Promise<T>,
  retrying: (attempt: number) => void,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (e) {
      if (
        (e instanceof DOMException && e.name === "AbortError") ||
        e instanceof Rejected ||
        attempt >= 2
      )
        throw e;
      const delay = Math.max(
        600 * 3 ** attempt + Math.random() * 200,
        e instanceof RetryLater ? e.delay : 0,
      );
      if (delay > 15000) throw e;
      retrying(attempt + 1);
      await Promise.all([
        reconnect(),
        new Promise((resolve) => setTimeout(resolve, delay)),
      ]);
      if (!navigator.onLine) throw e;
    }
  }
}
export async function checkedFetch(path: string, init: RequestInit) {
  return checkResponse(await fetch(path, init));
}
export async function checkResponse(res: Response) {
  if (!res.ok) {
    const message = (await res.text()).slice(0, 220);
    if ([408, 429, 500, 502, 503, 504].includes(res.status)) {
      const after = res.headers.get("Retry-After") ?? "";
      const ms = /^\d+$/.test(after)
        ? Number(after) * 1000
        : Date.parse(after) - Date.now();
      throw new RetryLater(message, Number.isFinite(ms) ? ms : 0);
    }
    throw new Rejected(message);
  }
  return res;
}
type Packet = {
  activity?: ActivityLog;
  explanation?: string;
  memoryUpdated?: boolean;
  ui?: UIResponse;
  text?: string;
  heartbeat?: boolean;
  complete?: boolean;
};
export async function transmit(turn: Turn, onPacket: (packet: Packet) => void) {
  const controller = new AbortController();
  const reset = () =>
    setTimeout(
      () => controller.abort(new DOMException("Stream idle", "TimeoutError")),
      90000,
    );
  let timer = reset();
  try {
    const res = await checkedFetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(turn),
      signal: controller.signal,
    });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      complete = false;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = reset();
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines.filter(Boolean)) {
        const packet = JSON.parse(line);
        if (packet.complete) complete = true;
        if (!packet.heartbeat) onPacket(packet);
      }
    }
    if (!complete) throw Error(tr("Connection interrupted"));
  } finally {
    clearTimeout(timer);
  }
}
