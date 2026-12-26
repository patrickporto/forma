import {useCodeAI,type Assistance} from "./site-code";
import { copyValue } from "./clipboard";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { mobileNavigation } from "./mobile-navigation";
import { language, tr } from "./i18n";
import { Studio } from "./studio";
import { markElements, describe, picker } from "./site-visual";
import {
  Sparkles,
  SlidersHorizontal,
  MousePointer2,
  ListChecks,
  Undo2,
  Redo2,
} from "lucide-react";
import { useMemo, createContext, useContext } from "react";
import type { WebView } from "./routes";
import { v7 } from "uuid";
import { Selection, useScreenTransition } from "./motion";
import { useEffect, useRef, useState } from "react";
import { EditorView, basicSetup } from "codemirror";
import { html } from "@codemirror/lang-html";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Eye,
  CodeXml,
  Columns2,
  Copy,
  Check,
  Monitor,
  Smartphone,
  Download,
  RefreshCw,
  Play,
} from "lucide-react";
import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import { showError } from "./dialog";
import type { Block } from "@blocknote/core";

export const starter = `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${tr("My page")}</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
           font: 18px system-ui; color: #24231e; background: #faf5eb; }
    main { padding: 2rem; text-align: center; }
    h1 { font: 3em Georgia; letter-spacing: -.05em; }
    button { background: #c64723; color: white; border: 0; border-radius: 2em;
             padding: 1em 2em; cursor: pointer; font: inherit; }
  </style>
</head>
<body>
  <main>
    <h1>${tr("Hello, world!")}</h1>
    <button>${tr("Try it")}</button>
  </main>
  <script>
    document.querySelector('button').onclick = () => {
      document.querySelector('h1').textContent = '${tr("It worked!")}';
    };
  </script>
</body>
</html>`;
export function pageBlock(source: string, id = v7() as string): Block {
  return {
    id,
    type: "codeBlock",
    props: { language: "html" },
    content: [{ type: "text", text: source, styles: {} }],
    children: [],
  };
}
export function pageSource(blocks?: Block[]) {
  const b = blocks?.[0];
  if (
    blocks?.length !== 1 ||
    b?.type !== "codeBlock" ||
    !["html", "htm"].includes(b.props.language.toLowerCase())
  )
    return;
  return b.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}
export function CopyButton({ code, label }: { code: string; label?: string }) {
  const [done, set] = useState(false);
  return (
    <button
      aria-label={done ? tr("Copied") : label || tr("Copy code")}
      onClick={async () => {
        try {
          if (!(await copyValue(code))) return;
          set(true);
          setTimeout(() => set(false), 1600);
        } catch (e) {
          void showError(e);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {label && (done ? tr("Copied") : tr("Copy"))}
    </button>
  );
}
export function CodeSnippet({
  streaming = false,
  code,
  language,
  open,
}: {
  streaming?: boolean;
  code: string;
  language: string;
  open: (code: string) => void;
}) {
  const isHtml =
    /^(html|htm)$/i.test(language) ||
    /^\s*<(?:!doctype html|html\b)/i.test(code);
  const lang = isHtml ? "html" : language.toLowerCase();
  const [tokens, setTokens] = useState<{
    code: string;
    lang: string;
    lines: Awaited<ReturnType<typeof import("./highlight").highlight>>;
  }>();
  useEffect(() => {
    if (streaming || !lang || code.length > 60000) return;
    let active = true;
    const path = "/assets/highlight.js";
    void import(path)
      .then((api: typeof import("./highlight")) => api.highlight(code, lang))
      .then((lines) => {
        if (active && lines) setTokens({ code, lang, lines });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [streaming, lang, code]);
  const lines =
    tokens?.code === code && tokens.lang === lang ? tokens.lines : undefined;
  const highlighted =
    !lines &&
    !streaming &&
    code.length <= 60000 &&
    lang &&
    hljs.getLanguage(lang)
      ? hljs.highlight(code, { language: lang, ignoreIllegals: true })
      : undefined;
  return (
    <div className="snippet">
      <div>
        <span>{lang || tr("Code")}</span>
        {isHtml && (
          <button onClick={() => open(code)}>
            <Play />
            {tr("Preview HTML")}
          </button>
        )}
        <CopyButton code={code} />
      </div>
      <pre>
        {lines ? (
          <code className="shiki">
            {lines.map((line, i) => (
              <span key={i}>
                {line.map((t, j) => (
                  <span key={j} style={{ color: t.color }}>
                    {t.content}
                  </span>
                ))}
                {i < lines.length - 1 ? "\n" : ""}
              </span>
            ))}
          </code>
        ) : highlighted ? (
          <code
            className="hljs"
            dangerouslySetInnerHTML={{ __html: highlighted.value }}
          />
        ) : (
          <code>{code}</code>
        )}
      </pre>
    </div>
  );
}
const threeURL = new URL("/assets/three-r128.min.js", location.origin).href;
const policy = `default-src 'none'; script-src 'unsafe-inline' ${threeURL}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; base-uri 'none'; form-action 'none'; frame-src 'none'; connect-src 'none'`;
const diagnostics = `<script>
(()=>{
  let scheduled=false;
  addEventListener("scroll",()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;parent.postMessage({formaScroll:scrollY},"*")});
  },{passive:true});
  addEventListener("message",e=>{
    if(e.source===parent && Number.isFinite(e.data?.restoreScroll))scrollTo({top:e.data.restoreScroll,behavior:"instant"});
  });
  // srcdoc inherits the workspace base URL. Resolve fragments inside this document.
  addEventListener("click",event=>{
    const link=event.target.closest?.("a[href],area[href]");
    if(!link || event.defaultPrevented)return;
    const raw=link.getAttribute("href").trim();
    if(/^(https?:)?[/][/]/i.test(raw)){
      event.preventDefault();
      try {parent.postMessage({formaExternal:new URL(raw,document.baseURI).href},"*")} catch {}
      return;
    }
    if(/^(mailto|tel|data|blob):/i.test(raw))return;
    event.preventDefault();
    const hash=raw.indexOf("#");
    if(hash<0){report("${tr("Page unavailable in this preview")}");return}
    let id=raw.slice(hash+1);
    try{id=decodeURIComponent(id)}catch{}
    const target=document.getElementById(id)||Array.from(document.getElementsByName(id)).find(el=>el.tagName==="A");
    if(!target){
      if(!id || id.toLowerCase()==="top")scrollTo(0,0);
      else report("${tr("Section not found")}");
      return;
    }
    requestAnimationFrame(()=>{
      const header=document.querySelector("header");
      const sticky=header && ["sticky","fixed"].includes(getComputedStyle(header).position);
      const inset=sticky && !header.contains(target)?header.getBoundingClientRect().height:0;
      const margin=parseFloat(getComputedStyle(target).scrollMarginTop)||0;
      scrollTo({top:scrollY+target.getBoundingClientRect().top-Math.max(inset,margin),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
  });
  let reported = false;
  function report(message) {
    if (reported) return;
    reported = true;
    const show = () => {
      const box = document.createElement("div");
      box.setAttribute("role","alert");
      box.style.cssText="position:fixed;bottom:10px;left:10px;right:10px;z-index:2147483647;background:#fff4e5;color:#682f12;padding:12px;border:1px solid #eac79e;border-radius:10px;font:13px/1.5 system-ui;overflow-wrap:anywhere";
      const dismiss = document.createElement("button");
      dismiss.textContent="${tr("Close")}";
      dismiss.style.cssText="all:unset;float:right;cursor:pointer;font-weight:bold;margin-left:12px";
      dismiss.onclick=()=>box.remove();
      box.append(dismiss,document.createTextNode("${tr("HTML preview")} · "+String(message).slice(0,220)));
      document.body.append(box);
    };
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",show,{once:true});
    else show();
  }
  addEventListener("error",e=>{
    if(e.target instanceof HTMLScriptElement) report("${tr("Could not load script")} "+e.target.getAttribute("src")+". ${tr("Use a local library or inline JavaScript.")}");
    else if(e.message) report(e.message);
  },true);
  addEventListener("unhandledrejection",e=>report(e.reason?.message || e.reason));
})();
</script>`;
function previewSource(code: string) {
  return (
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '"><meta name="referrer" content="no-referrer">' +
    diagnostics +
    (code.includes("data-forma-base") && !code.includes("data-forma-navigation")
      ? mobileNavigation
      : "") +
    code
      .replace(/^\s*<!doctype html>/i, "")
      .replace(
        /(<script\b[^>]*?\ssrc\s*=\s*["'])(?:https?:)?\/\/(?:cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128|(?:cdn\.jsdelivr\.net\/npm\/|unpkg\.com\/)three@0\.128\.0\/build)\/three(?:\.min)?\.js(["'])/gi,
        (_, start, end) => start + threeURL + end,
      )
  );
}
export function Editor({
  assistance,
  file,
  source,
  update,
}: {
  assistance:Assistance;
  file?: string;
  source: string;
  update: (s: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<EditorView | null>(null);
  const ai=useCodeAI(instance,file??"index.html",assistance);
  useEffect(() => {
    const v = instance.current;
    if (v && v.state.doc.toString() !== source)
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: source },
      });
  }, [source]);
  const callback = useRef(update);
  callback.current = update;
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: source,
      extensions: [
        basicSetup,...ai.extensions,
        file
          ? file.endsWith(".css")
            ? css()
            : javascript({ typescript: true, jsx: true })
          : html(),
        oneDark,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({
          "aria-label": file ?? tr("HTML code"),
        }),
        EditorView.updateListener.of((e) => {
          if (e.docChanged) callback.current(e.state.doc.toString());
        }),
      ],
    });
    instance.current = view;
    return () => view.destroy();
  }, []);
  return <div className="webCode">{ai.ui}<div className="codeHost" ref={host}/></div>;
}
export const WebNavigation = createContext<{
  ask: (prompt: string) => void;
  view: WebView;
  change: (v: WebView) => void;
} | null>(null);
export function WebEditor({
  model,
  versionControl,
  canAsk,
  source,
  update,
  title,
}: {
  source: string;
  update: (s: string) => void;
  title: string;
  canAsk: boolean;
  model:string;
  versionControl?: React.ReactNode;
}) {
  const {
    ask,
    view: { mode, mobile },
    change,
  } = useContext(WebNavigation)!;
  const panes = useScreenTransition<HTMLDivElement>(mode + "/" + mobile);
  const offset = useRef(0);
  useEffect(() => {
    const query = matchMedia(
      "(max-width:760px), (pointer:coarse) and (max-height:500px)",
    );
    function adapt() {
      if (query.matches && (mode === "split" || mobile))
        change({ mode: mode === "split" ? "preview" : mode, mobile: false });
    }
    adapt();
    query.addEventListener("change", adapt);
    return () => query.removeEventListener("change", adapt);
  }, [mode, mobile]);
  const [external, setExternal] = useState("");
  const [tool, choose] = useState<"pick" | "review">();
  const [id, pick] = useState<number>();
  const marked = useMemo(
    () =>
      tool === "pick" && mode !== "code" ? markElements(source) : undefined,
    [tool, source, mode],
  );
  const element = id !== undefined ? marked?.elements.get(id) : undefined;
  const [past, undo] = useState<string[]>([]),
    [future, redo] = useState<string[]>([]);
  function close() {
    choose(undefined);
    pick(undefined);
  }
  function apply(next: string) {
    close();
    render(next);
    update(next);
  }
  useEffect(() => {
    pick(undefined);

    function receive(event: MessageEvent) {
      if (event.source !== iframe.current?.contentWindow) return;
      const href = event.data?.formaExternal;
      if (typeof href === "string" && href.length < 4096) {
        try {
          const url = new URL(href);
          if (
            ["https:", "http:"].includes(url.protocol) &&
            !url.username &&
            !url.password
          )
            setExternal(url.href);
        } catch {}
      }
      if (
        event.source === iframe.current?.contentWindow &&
        Number.isFinite(event.data?.formaScroll)
      )
        offset.current = event.data.formaScroll;
      if (
        event.source === iframe.current?.contentWindow &&
        marked?.elements.has(event.data?.formaPick)
      )
        pick(event.data.formaPick);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [marked]);
  const [revision, reload] = useState(0),
    [preview, render] = useState(source);
  const [editing, mountEditor] = useState(mode !== "preview");
  useEffect(() => {
    if (mode !== "preview") mountEditor(true);
  }, [mode]);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [width, measure] = useState(0);
  const iframe = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      measure(Math.round(entry.contentRect.width)),
    );
    observer.observe(iframe.current!);
    return () => observer.disconnect();
  }, [revision]);
  useEffect(() => {
    if (mode === "code") return;
    const timer = setTimeout(() => render(source), 450);
    return () => clearTimeout(timer);
  }, [source, mode]);
  function download() {
    const url = URL.createObjectURL(
      new Blob([source], { type: "text/html;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = (title.trim() || "index").replace(/\.html?$/i, "") + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <div className="webTools">
        <div className="webModes" role="group" aria-label={tr("View mode")}>
          {(["preview", "code", "split"] as const).map((m, i) => {
            const Icon = [Eye, CodeXml, Columns2][i];
            const label = [tr("Preview"), tr("Code"), tr("Split")][i];
            return (
              <button
                key={m}
                aria-label={label}
                aria-pressed={mode === m}
                onClick={() => {
                  if (m !== "preview") mountEditor(true);
                  if (m !== "code") render(source);
                  change({ mode: m, mobile });
                }}
              >
                {mode === m && <Selection group="webMode" />}
                <Icon />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="webActions">
          {versionControl}
          {mode !== "code" && (
            <>
              <button
                className="simulateDevice"
                aria-label={mobile ? tr("Full width") : tr("Simulate mobile")}
                aria-pressed={mobile}
                onClick={() => change({ mode, mobile: !mobile })}
              >
                {mobile ? <Monitor /> : <Smartphone />}
              </button>
              <button
                aria-label={tr("Reload preview")}
                onClick={() => {
                  render(source);
                  reload(revision + 1);
                }}
              >
                <RefreshCw key={revision} />
              </button>
            </>
          )}
          <div className="webExports">
            <CopyButton code={source} />
            <button aria-label={tr("Download HTML")} onClick={download}>
              <Download />
            </button>
          </div>
          <button
            className="studioToggle"
            aria-label={tr("Editing tools")}
            aria-expanded={toolsOpen}
            onClick={() => setToolsOpen(!toolsOpen)}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </div>
      <div className="studioBar" data-open={toolsOpen}>
        {mode !== "code" && (
          <button
            aria-pressed={!!marked}
            onClick={() => {
              pick(undefined);
              choose(marked ? undefined : "pick");
            }}
          >
            <MousePointer2 />
            {tr("Edit visually")}
          </button>
        )}
        <button
          aria-pressed={tool === "review"}
          onClick={() => {
            pick(undefined);
            choose(tool === "review" ? undefined : "review");
          }}
        >
          <ListChecks />
          {tr("Review")}
        </button>
        <div className="compactExports">
          <CopyButton code={source} />
          <button aria-label={tr("Download HTML")} onClick={download}>
            <Download />
          </button>
        </div>
        <button
          aria-label={tr("Undo visual edit")}
          disabled={!past.length}
          onClick={() => {
            redo([...future, source]);
            undo(past.slice(0, -1));
            apply(past.at(-1)!);
          }}
        >
          <Undo2 />
        </button>
        <button
          aria-label={tr("Redo visual edit")}
          disabled={!future.length}
          onClick={() => {
            undo([...past, source]);
            redo(future.slice(0, -1));
            apply(future.at(-1)!);
          }}
        >
          <Redo2 />
        </button>
      </div>
      <div ref={panes} className="webPanes" data-mode={mode}>
        {mode === "preview" && !tool && canAsk && (
          <button
            className="quickAsk"
            aria-label={tr("Edit with AI")}
            onClick={() => choose("pick")}
          >
            <Sparkles size={19} />
          </button>
        )}
        {marked && !element && (
          <button className="pickHint" onClick={close}>
            {tr("Select an element in the preview")} · {tr("Cancel")}
          </button>
        )}
        {(element || tool === "review") && (
          <Studio
            key={id ?? source}
            source={source}
            item={element ? describe(element) : undefined}
            close={close}
            ask={
              canAsk
                ? (prompt) => {
                    close();
                    ask(prompt);
                  }
                : undefined
            }
            apply={(next) => {
              undo([...past.slice(-19), source]);
              redo([]);
              apply(next);
            }}
          />
        )}
        {editing && (
          <Editor assistance={{model}}
            source={source}
            update={(s) => {
              if (s !== source) {
                undo([]);
                redo([]);
                update(s);
              }
            }}
          />
        )}
        {external && (
          <div
            className="previewLink"
            role="group"
            aria-label={tr("Open link")}
          >
            <span dir="ltr">{new URL(external).host}</span>
            <a
              href={external}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setExternal("")}
            >
              {tr("Open link")}
            </a>
            <button onClick={() => setExternal("")}>{tr("Cancel")}</button>
          </div>
        )}
        <div className="webPreview" data-mobile={mobile}>
          <iframe
            ref={iframe}
            onLoad={(e) =>
              e.currentTarget.contentWindow?.postMessage(
                { restoreScroll: offset.current },
                "*",
              )
            }
            title={tr("HTML preview")}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts"
            key={revision}
            srcDoc={
              marked
                ? previewSource(marked.html).replace(
                    diagnostics,
                    diagnostics + picker,
                  )
                : previewSource(preview)
            }
            style={{ maxWidth: mobile ? 390 : "100%" }}
          />
        </div>
      </div>
      <span className="pageMetrics">
        {mode === "code"
          ? source.split("\n").length + " " + tr("lines")
          : width + " px"}
      </span>
    </>
  );
}
