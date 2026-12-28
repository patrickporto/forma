import {TodoEditor} from "./todo-editor";
import { useEffect, useRef, useState } from "react";
import { v4 } from "uuid";
import { Users, LockKeyhole } from "lucide-react";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { pt, en } from "@blocknote/core/locales";
import { SheetEditor } from "./sheet-editor";
import { combine, same } from "./live-merge";
import { language } from "./i18n";
import "./live.css";
export const l = (en: string, pt: string) => (language === "pt-BR" ? pt : en);
export async function livePost(path: string, body: object) {
  const r = await fetch("/live/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw r.status;
  return r.json();
}
type Info = {
  kind: string;
  permission: string;
  title: string;
  online: number;
  seq: number;
  html?: string;
  content?: any[];
  version: number;
};
type Options = {
  token?: string;
  doc?: string;
  version?: number;
  initial?: any[];
  read: () => any[] | undefined;
  apply: (data: any[],kind:string) => void;
};
export function useLive(opt: Options) {
  const latest = useRef(opt);
  latest.current = opt;
  const [info, show] = useState<Info>(),
    [error, fail] = useState(0),
    [phase, status] = useState(""),
    [conflict, decide] = useState<{ choose: (mine: boolean) => void }>();
  const { doc, token } = opt;
  useEffect(() => {
    if (!doc || !("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("live-links");
    channel.onmessage = (e) => {
      if (e.data === doc) window.dispatchEvent(new Event("live-links"));
    };
    return () => channel.close();
  }, [doc]);
  useEffect(() => {
    if (!doc && !token) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>,
      seq = 0,
      base = opt.initial,
      active = false,
      inflight = false;
    const client = v4();
    let writing = false;
    function flush() {
      if (!seq || writing || !base) return;
      const content = latest.current.read();
      if (!content || same(content, base)) return;
      const payload = new Blob(
        [
          JSON.stringify({
            doc,
            token,
            client,
            seq,
            content,
            version: opt.version,
          }),
        ],
        { type: "application/json" },
      );
      if (payload.size <= 60000) navigator.sendBeacon?.("/live/sync", payload);
    }
    function visibility() {
      if (document.hidden) flush();
    }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", visibility);
    async function tick() {
      if (disposed || inflight) return;
      inflight = true;
      const sent = latest.current.read();
      const content = seq && sent && !same(sent, base) ? sent : undefined;
      try {
        writing = !!content;
        if (content) status(l("Saving…", "Salvando…"));
        const next: Info = await livePost("sync", {
          doc,
          token,
          client,
          seq,
          content,
          version: opt.version,
        });
        if (disposed) return;
        if (doc && next.version !== latest.current.version) {
          show(undefined);
          return;
        }
        active = true;
        fail(0);
        if (next.content) {
          let data = next.content;
          const local = latest.current.read();
          if (local && base && !same(local, base) && !same(local, data)) {
            const merged = combine(next.kind, base, local, data);
            if (merged) data = merged;
            else {
              const mine = await new Promise<boolean>((choose) =>
                decide({ choose }),
              );
              if (disposed) return;
              decide(undefined);
              if (mine) data = latest.current.read() ?? local;
            }
          }
          base = next.content;
          if (!same(data, latest.current.read())) latest.current.apply(data,next.kind);
        } else if (content) base = sent;
        seq = next.seq;
        show((old) =>
          old &&
          old.online === next.online &&
          old.title === next.title &&
          old.seq === next.seq &&
          old.version === next.version
            ? old
            : { ...old, ...next },
        );
        status("");
      } catch (e) {
        if (disposed) return;
        if (e === 401 || e === 404 || e === 409) {
          if (token) fail(e);
          show(undefined);
          return;
        }
        status(
          e === 413 || e === 422
            ? l(
                "Not saved · check content or size",
                "Não salvo · verifique conteúdo ou tamanho",
              )
            : l("Reconnecting…", "Reconectando…"),
        );
      } finally {
        inflight = false;
        writing = false;
      }
      if (!disposed) timer = setTimeout(tick, active ? 1100 : 4000);
    }
    function refresh() {
      clearTimeout(timer);
      void tick();
    }
    void tick();
    window.addEventListener("live-links", refresh);
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener("live-links", refresh);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [doc, token]);
  const badge = (
    <>
      {info && (
        <span className="liveBadge" role="status">
          <Users size={15} />
          {info.online} ·{" "}
          {phase ||
            (info.permission === "view"
              ? l("View only", "Somente leitura")
              : l("Live draft", "Rascunho ao vivo"))}
        </span>
      )}
      {conflict && (
        <div className="liveConflict" role="alert">
          <b>{l("Conflicting changes", "Alterações em conflito")}</b>
          <span>
            {l(
              "Choose which entire draft to keep.",
              "Escolha qual rascunho completo manter.",
            )}
          </span>
          <button onClick={() => conflict.choose(false)}>
            {l("Use shared draft", "Usar compartilhado")}
          </button>
          <button onClick={() => conflict.choose(true)}>
            {l("Replace with mine", "Substituir pelo meu")}
          </button>
        </div>
      )}
    </>
  );
  return { info, badge, error, phase };
}
export function Collaboration() {
  const token = location.hash.slice(1);
  const current = useRef<any[]>(undefined),
    heading = useRef<HTMLTextAreaElement>(null);
  const [rows, set] = useState<any[]>([]);
  const editor = useCreateBlockNote({
    dictionary: language === "pt-BR" ? pt : en,
  });
  const { info, badge, error, phase } = useLive({
    token,
    read: () => current.current,
    apply: (data,kind) => {
      current.current = data;
      set(data);
      if (kind==="document") editor.replaceBlocks(editor.document, data);
    },
  });
  if (!info || error)
    return (
      <div className="liveGate">
        <LockKeyhole />
        <strong>
          {error === 401
            ? l("Sign in to open this link", "Entre para abrir este link")
            : error || !token
              ? l("Link expired or revoked", "Link expirado ou revogado")
              : phase || l("Connecting…", "Conectando…")}
        </strong>
        <a href="/" target="_blank" rel="noopener">
          Forma ↗
        </a>
        {error === 401 && (
          <button onClick={() => location.reload()}>
            {l("Try again", "Tentar novamente")}
          </button>
        )}
      </div>
    );
  const view = info.permission === "view";
  return (
    <div className="livePage">
      <div className="liveTop">
        <strong>{info.title}</strong>
        {badge}
      </div>
      {info.kind==="todo"?<TodoEditor title={info.title} rows={rows} readOnly={view} change={data=>{current.current=data;set(data)}}/>:info.kind === "document" ? (
        <div className="livePaper">
          <BlockNoteView
            editor={editor}
            theme="light"
            editable={!view}
            onChange={() => {
              if (!view) current.current = editor.document;
            }}
          />
        </div>
      ) : info.kind === "sheet" ? (
        <SheetEditor
          readOnly={view}
          rows={rows}
          change={(data) => {
            current.current = data;
            set(data);
          }}
          title={info.title}
          rename={() => {}}
          heading={heading}
        />
      ) : view ? (
        <iframe title={info.title} srcDoc={info.html} allow="fullscreen" />
      ) : (
        <iframe
          title={info.title}
          src={
            (info.kind === "slides" ? "/slides" : "/whiteboard") +
            "#join=" +
            token
          }
          allow="fullscreen; clipboard-write"
        />
      )}
    </div>
  );
}
