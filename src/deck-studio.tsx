import { ornaments, fragments } from "./deck-design";
import { DiagramFields } from "./diagram-fields";
import { renderDiagram, diagramPNG } from "./diagram-render";
import { Workflow } from "lucide-react";
import {
  useEffect,
  useState,
  useRef,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { Rnd } from "react-rnd";
import { v7 } from "uuid";
import {
  Ellipsis,
  Plus,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  ImagePlus,
  Type,
  Square,
  Play,
  Pause,
  Maximize,
  Minimize,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Palette,
  LayoutTemplate,
  MessageSquare,
  Download,
  Users,
  X,
  Eye,
  EyeOff,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Check,
  NotebookPen,
  MonitorPlay,
  Layers,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  type Deck,
  type Slide,
  type Item,
  makeSlide,
  themes,
  layouts,
  fitSize,
  deckSchema,
  mergeDeck,
} from "./deck";
import type { DeckProps } from "./deck-editor";
import { powerPoint } from "./deck-export";
import "./deck-studio.css";

const pt =
  document.cookie.includes("forma_language=pt-BR") ||
  location.search.includes("pt-BR");
const t = (en: string, br: string) => (pt ? br : en);
const names = {
  steps: t("Steps", "Etapas"),
  metrics: t("Metrics", "Indicadores"),
  cover: t("Title", "Capa"),
  split: t("Two columns", "Duas colunas"),
  quote: t("Quote", "Citação"),
  list: t("Content", "Conteúdo"),
  blank: t("Blank", "Em branco"),
};
const snap = document.getElementById("snapshot")!.textContent;
const invite = new URLSearchParams(location.hash.slice(1)).get("join");
const root = createRoot(document.getElementById("root")!);
function btn(
  label: string,
  icon: ReactNode,
  click: () => void,
  active = false,
  disabled = false,
) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={click}
      disabled={disabled}
      aria-pressed={active}
    >
      {icon}
    </button>
  );
}
function look(d: Deck, s: Slide) {
  const p = themes[d.theme];
  return {
    background: s.background ?? p.background,
    color: p.ink,
    fontFamily: d.font ?? p.font,
    "--accent": d.accent ?? p.accent,
  } as CSSProperties;
}
function SlideDiagram({ code }: { code: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () =>
        renderDiagram(code).then(
          (r) => {
            if (active) set(r.src);
          },
          () => {
            if (active) set("error");
          },
        ),
      180,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code]);
  if (url === "error")
    return <span>{t("Check Mermaid syntax", "Revise a sintaxe Mermaid")}</span>;
  return url ? (
    <img
      style={{ objectFit: "contain", width: "100%", height: "100%" }}
      draggable={false}
      src={url}
      alt={t("Diagram", "Diagrama")}
    />
  ) : (
    <span>…</span>
  );
}
async function exportDiagrams(deck: Deck) {
  const copy = structuredClone(deck);
  for (const s of copy.slides)
    for (const e of s.items)
      if (e.type === "diagram") {
        const rendered = await renderDiagram(e.diagram!);
        const img = new Image();
        img.src = rendered.src;
        await img.decode();
        const ratio = Math.min(e.w / img.width, e.h / img.height);
        e.x += (e.w - img.width * ratio) / 2;
        e.y += (e.h - img.height * ratio) / 2;
        e.w = img.width * ratio;
        e.h = img.height * ratio;
        e.type = "image";
        e.image = await diagramPNG(rendered);
      }
  return copy;
}
function content(e: Item, hint = false) {
  if (e.type === "diagram") return <SlideDiagram code={e.diagram!} />;
  if (e.type === "image") return <img draggable={false} src={e.image} alt="" />;
  if (e.type === "shape")
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: e.color || "var(--accent)",
          borderRadius: e.round ? "50%" : 0,
        }}
      />
    );
  return (
    <div
      className="words"
      style={{
        fontSize: fitSize(e) / 9.6 + "cqw",
        fontWeight: e.bold ? 700 : 400,
        fontStyle: e.italic ? "italic" : "normal",
        textAlign: e.align,
        color: e.color,
        opacity: e.text ? 1 : 0.35,
      }}
    >
      {e.text ||
        (hint
          ? e.role === "title"
            ? t("Add a title", "Adicione um título")
            : t("Add text", "Adicione texto")
          : "")}
    </div>
  );
}
function layer(items: Item[], box = { x: 0, y: 0, w: 960, h: 540 }) {
  return items.map((e) => (
    <div
      key={e.id}
      style={{
        position: "absolute",
        pointerEvents: "none",
        left: ((e.x - box.x) / box.w) * 100 + "%",
        top: ((e.y - box.y) / box.h) * 100 + "%",
        width: (e.w / box.w) * 100 + "%",
        height: (e.h / box.h) * 100 + "%",
      }}
    >
      {content(e)}
    </div>
  ));
}
function bodyContent(deck: Deck, slide: Slide, e: Item, hint = false) {
  const parts = fragments(deck, slide, e);
  return parts.length === 1 ? content(e, hint) : layer(parts, e);
}
function Preview({ deck, slide }: { deck: Deck; slide: Slide }) {
  return (
    <div className={"page " + slide.layout} style={look(deck, slide)}>
      {layer(ornaments(deck, slide))}
      {slide.items.map((e) => (
        <div
          key={e.id}
          style={{
            position: "absolute",
            left: e.x / 9.6 + "%",
            top: e.y / 5.4 + "%",
            width: e.w / 9.6 + "%",
            height: e.h / 5.4 + "%",
          }}
        >
          {bodyContent(deck, slide, e)}
        </div>
      ))}
    </div>
  );
}
function Print({ deck }: { deck: Deck }) {
  return (
    <div className="print">
      {deck.slides
        .filter((s) => !s.hidden)
        .map((s) => (
          <Preview key={s.id} deck={deck} slide={s} />
        ))}
    </div>
  );
}
function Present({
  deck,
  initial = 0,
  exit,
}: {
  deck: Deck;
  initial?: number;
  exit?: (id: string) => void;
}) {
  const pages = deck.slides.filter((s) => !s.hidden);
  const [position, go] = useState(
      Math.max(0, pages.indexOf(deck.slides[initial])),
    ),
    [auto, start] = useState(false),
    [notes, show] = useState(false),
    [time, tick] = useState(0),
    [full, expand] = useState(!!document.fullscreenElement);
  const finger = useRef(0);
  const i = Math.min(position, pages.length - 1);
  const slide = pages[i];
  function move(n: number) {
    go(Math.min(pages.length - 1, Math.max(0, n)));
  }
  function close() {
    if (document.fullscreenElement) void document.exitFullscreen();
    exit?.(slide.id);
  }
  useEffect(() => {
    const timer = setInterval(() => tick((v) => v + 1), 1000);
    const fs = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      clearInterval(timer);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, []);
  useEffect(() => {
    if (auto) {
      const timer = setTimeout(() => go((i + 1) % pages.length), 6000);
      return () => clearTimeout(timer);
    }
  }, [auto, i, pages.length]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && exit) close();
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        move(i + 1);
      }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) move(i - 1);
      if (e.key === "Home") move(0);
      if (e.key === "End") move(pages.length - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!slide) return <p>{t("No visible slides", "Nenhum slide visível")}</p>;
  return (
    <div className="show">
      <div
        className="screen"
        onPointerDown={(e) => (finger.current = e.clientX)}
        onPointerUp={(e) =>
          move(i + (e.clientX - finger.current > 45 ? -1 : 1))
        }
      >
        <div key={slide.id} className="showPage">
          <Preview deck={deck} slide={slide} />
        </div>
      </div>
      {notes && (
        <div className="speaker">
          <b>
            {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
          </b>
          <p>{slide.notes || t("No speaker notes", "Sem notas")}</p>
          {pages[i + 1] && (
            <div>
              <Preview deck={deck} slide={pages[i + 1]} />
            </div>
          )}
        </div>
      )}
      <nav>
        {btn(
          t("Previous", "Anterior"),
          <ChevronLeft />,
          () => move(i - 1),
          false,
          i === 0,
        )}
        <span>
          {i + 1} / {pages.length}
        </span>
        {btn(
          t("Next", "Próximo"),
          <ChevronRight />,
          () => move(i + 1),
          false,
          i === pages.length - 1,
        )}
        {btn(
          t("Auto-play", "Reprodução automática"),
          auto ? <Pause /> : <Play />,
          () => start(!auto),
          auto,
        )}
        {exit &&
          btn(
            t("Speaker view", "Visão do apresentador"),
            <NotebookPen />,
            () => show(!notes),
            notes,
          )}
        {document.fullscreenEnabled &&
          btn(
            t("Fullscreen", "Tela cheia"),
            full ? <Minimize /> : <Maximize />,
            () => {
              if (full) void document.exitFullscreen();
              else
                void document.documentElement
                  .requestFullscreen()
                  .catch(() => {});
            },
          )}
        {exit && btn(t("Exit", "Sair"), <X />, close)}
      </nav>
    </div>
  );
}
async function post(url: string, body: object) {
  const r = await fetch("/slides/" + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
function Editor(props: DeckProps) {
  const [more, setMore] = useState(false);
  const [deck, display] = useState(props.deck),
    [id, choose] = useState(deck.slides[0].id),
    [selected, pick] = useState(""),
    [panel, open] = useState(""),
    [present, play] = useState(false),
    [msg, alert] = useState(""),
    [scale, zoom] = useState(0.6),
    [comment, type] = useState(""),
    [token, room] = useState(invite),
    [blocked, block] = useState(!!invite);
  const [conflict, resolve] = useState<{ choose: (shared: boolean) => void }>();
  const [past, undo] = useState<Deck[]>([]),
    [future, redo] = useState<Deck[]>([]);
  const current = useRef(deck),
    stage = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    drag = useRef(""),
    last = useRef({ field: "", at: 0 });
  const slides = deck.slides,
    index = Math.max(
      0,
      slides.findIndex((s) => s.id === id),
    ),
    slide = slides[index],
    item = slide.items.find((e) => e.id === selected);
  useEffect(() => {
    document
      .querySelector('.thumb[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [slide.id, present]);
  const activeTheme = themes[deck.theme];
  const report = (v: string) => alert(v);
  useEffect(() => {
    if (msg) {
      const h = setTimeout(() => alert(""), 4800);
      return () => clearTimeout(h);
    }
  }, [msg]);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    function size() {
      zoom(
        Math.max(0.05, Math.min(el!.clientWidth / 960, el!.clientHeight / 540)),
      );
    }
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
  }, [present, panel, blocked]);
  function set(d: Deck) {
    current.current = d;
    display(d);
    props.change(d);
  }
  function commit(d: Deck, field = "") {
    if (!deckSchema.safeParse(d).success)
      return report(
        t(
          "Limit reached. Use fewer slides or smaller images.",
          "Limite atingido. Use menos slides ou imagens menores.",
        ),
      );
    if (
      !field ||
      field !== last.current.field ||
      Date.now() - last.current.at > 1000
    )
      undo([...past.slice(-39), deck]);
    last.current = { field, at: Date.now() };
    redo([]);
    set(d);
  }
  const [rewriting,setRewriting]=useState(false);
  async function rewrite(){
    if(!item?.text || !props.model || rewriting)return;
    const instruction=prompt(t("Edit selected text","Editar texto selecionado"))?.trim();
    if(!instruction)return;
    setRewriting(true);
    try{
      const res=await fetch("/docs/rewrite",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:props.model,text:item.text,instruction})});
      if(!res.ok)throw Error();
      const {text}=await res.json();
      if(!text||text.length>6000)throw Error();
      const latest=current.current;
      const target=latest.slides.find(s=>s.id===slide.id)?.items.find(i=>i.id===item.id);
      if(!target||target.text!==item.text)return report(t("Selection changed. Retry.","A seleção mudou. Tente novamente."));
      commit({...latest,slides:latest.slides.map(s=>s.id!==slide.id?s:{...s,items:s.items.map(i=>i===target?{...i,text}:i)})});
    }catch{report(t("Rewrite failed. Select the text and retry.","Falha na edição. Selecione o texto e tente novamente."))}
    finally{setRewriting(false)}
  }
  function patch(s: Partial<Slide>, field = "") {
    commit(
      {
        ...deck,
        slides: slides.map((v) => (v === slide ? { ...slide, ...s } : v)),
      },
      field,
    );
  }
  function update(e: Partial<Item>, field = "") {
    patch(
      { items: slide.items.map((v) => (v === item ? { ...v, ...e } : v)) },
      field,
    );
  }
  function add(e: Item) {
    patch({ items: [...slide.items, e] });
    pick(e.id);
    open("edit");
  }
  function select(s: Slide) {
    choose(s.id);
    pick("");
    if (panel === "edit") open("");
  }
  function insert(s: Slide) {
    const next = slides.slice();
    next.splice(index + 1, 0, s);
    commit({ ...deck, slides: next });
    select(s);
  }
  function reorder(from: number, to: number) {
    if (from < 0 || to < 0 || to >= slides.length) return;
    const next = slides.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    commit({ ...deck, slides: next });
  }
  function toggle(name: string) {
    open(panel === name ? "" : name);
  }
  function backwards() {
    if (!past.length) return;
    redo([...future, deck]);
    set(past.at(-1)!);
    undo(past.slice(0, -1));
    last.current.field = "";
  }
  function forwards() {
    if (!future.length) return;
    undo([...past, deck]);
    set(future.at(-1)!);
    redo(future.slice(0, -1));
    last.current.field = "";
  }
  useEffect(() => {
    if (!props.doc) return;
    const initial = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail.doc === props.doc) detail.initial = current.current;
    };
    const refresh = () =>
      post(props.doc + "/room", { action: "status" })
        .then((r) => room(r.token))
        .catch(() => {});
    void refresh();
    parent.addEventListener("live-links", refresh);
    parent.addEventListener("live-initial", initial);
    return () => {
      parent.removeEventListener("live-links", refresh);
      parent.removeEventListener("live-initial", initial);
    };
  }, [props.doc]);
  useEffect(() => {
    if (!token) return;
    let seq = 0,
      baseline = current.current,
      disposed = false,
      timer: ReturnType<typeof setTimeout>;
    async function sync() {
      const sent = current.current;
      try {
        const res = await post("sync", {
          token,
          seq,
          deck: seq && sent !== baseline ? sent : undefined,
        });
        if (disposed) return;
        if (res.deck) {
          if (current.current !== baseline) {
            let merged = mergeDeck(baseline, current.current, res.deck);
            if (!merged) {
              const shared = await new Promise<boolean>((choose) =>
                resolve({ choose }),
              );
              if (disposed) return;
              resolve(undefined);
              merged = shared ? res.deck : current.current;
            }
            undo([]);
            redo([]);
            set(merged!);
          } else if (
            JSON.stringify(res.deck) !== JSON.stringify(current.current)
          ) {
            set(res.deck);
            undo([]);
            redo([]);
          }
          baseline =
            res.deck === current.current ||
            JSON.stringify(res.deck) === JSON.stringify(current.current)
              ? current.current
              : res.deck;
        } else baseline = sent;
        seq = res.seq;
        block(false);
      } catch (e) {
        if (disposed) return;
        if (/401|404/.test(String(e))) {
          block(!!invite);
          room(null);
          report(
            t(
              "Editing link unavailable. Check access.",
              "Link indisponível. Verifique o acesso.",
            ),
          );
          return;
        }
        report(t("Reconnecting…", "Reconectando…"));
      }
      if (!disposed) timer = setTimeout(sync, 1200);
    }
    void sync();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [token]);
  useEffect(() => {
    if (present || blocked || conflict) return;
    function key(e: KeyboardEvent) {
      if (
        (e.target as HTMLElement).matches(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (e.key === "Escape") {
        pick("");
        open("");
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        e.shiftKey ? forwards() : backwards();
      }
      if (item && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        patch({ items: slide.items.filter((v) => v !== item) });
        pick("");
        open("");
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight")
        select(slides[index + 1] || slide);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft")
        select(slides[index - 1] || slide);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function image(f?: File) {
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      const c = document.createElement("canvas");
      const ratio = Math.min(1, 1500 / Math.max(img.width, img.height));
      c.width = img.width * ratio;
      c.height = img.height * ratio;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      img.close();
      const k = Math.min(440 / c.width, 380 / c.height);
      if (deck !== current.current) return;
      add({
        id: v7(),
        type: "image",
        role: "extra",
        image: c.toDataURL(
          f.type === "image/png" ? "image/png" : "image/jpeg",
          0.88,
        ),
        x: 350,
        y: 80,
        w: c.width * k,
        h: c.height * k,
      });
    } catch {
      report(t("Cannot open image", "Não foi possível abrir a imagem"));
    }
  }
  if (blocked)
    return (
      <p>
        {msg ||
          t(
            "Opening shared presentation…",
            "Abrindo apresentação compartilhada…",
          )}
      </p>
    );
  if (present)
    return (
      <Present
        deck={deck}
        initial={index}
        exit={(s) => {
          choose(s);
          play(false);
        }}
      />
    );
  const title = t("Add slide", "Adicionar slide");
  return (
    <>
      {conflict && (
        <div className="collision" role="alert">
          <b>
            {t(
              "Two people edited the same content",
              "Duas pessoas editaram o mesmo conteúdo",
            )}
          </b>
          <button onClick={() => conflict.choose(true)}>
            {t("Use shared draft", "Usar rascunho compartilhado")}
          </button>
          <button onClick={() => conflict.choose(false)}>
            {t("Replace with my draft", "Substituir pelo meu rascunho")}
          </button>
        </div>
      )}
      {msg && (
        <div className="status" role="status">
          {msg}
        </div>
      )}
      <div className="editor" data-more={more}>
        <header>
          {btn(
            title,
            <>
              <Plus />
              <span>{t("Slide", "Slide")}</span>
            </>,
            () => insert(makeSlide("list")),
          )}
          {btn(
            t("Undo", "Desfazer"),
            <Undo2 />,
            backwards,
            false,
            !past.length,
          )}
          {btn(
            t("Redo", "Refazer"),
            <Redo2 />,
            forwards,
            false,
            !future.length,
          )}
          <i />
          {item?.type==="text" && props.model && btn(t("Rewrite selection","Reescrever seleção"),<span>{rewriting?"…":"✦ "+t("Rewrite","Reescrever")}</span>,rewrite,false,rewriting||!item.text)}
          {btn(t("Text box", "Caixa de texto"), <Type />, () =>
            add({
              type: "text",
              id: v7(),
              role: "extra",
              x: 190,
              y: 235,
              w: 580,
              h: 90,
              text: "",
              size: 32,
            }),
          )}
          {btn(t("Image", "Imagem"), <ImagePlus />, () =>
            file.current?.click(),
          )}
          <input
            ref={file}
            hidden
            type="file"
            accept="image/*"
            onChange={(e) => {
              void image(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            className="moreTools"
            aria-label={t("More tools", "Mais ferramentas")}
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            <Ellipsis />
          </button>
          <div
            className="extraTools"
            onClick={(e) => {
              if ((e.target as Element).closest("button")) setMore(false);
            }}
          >
            {btn(t("Diagram", "Diagrama"), <Workflow />, () =>
              add({
                id: v7(),
                type: "diagram",
                role: "extra",
                x: 70,
                y: 155,
                w: 820,
                h: 320,
                diagram: "flowchart LR\nA[Start] --> B[Process]\nB --> C[End]",
              }),
            )}
            {btn(t("Shape", "Forma"), <Square />, () =>
              add({
                type: "shape",
                role: "extra",
                id: v7(),
                x: 350,
                y: 170,
                w: 180,
                h: 160,
              }),
            )}
            {btn(
              "Layout",
              <LayoutTemplate />,
              () => toggle("layout"),
              panel === "layout",
            )}
            {btn(
              t("Theme", "Tema"),
              <>
                <Palette />
                <span>{t("Theme", "Tema")}</span>
              </>,
              () => toggle("theme"),
              panel === "theme",
            )}
            {btn(
              t("Comments", "Comentários"),
              <MessageSquare />,
              () => toggle("comments"),
              panel === "comments",
            )}
            {props.doc &&
              btn(
                t("Share editing", "Compartilhar edição"),
                <Users />,
                () =>
                  parent.document
                    .querySelector<HTMLButtonElement>(".shareArtifact")
                    ?.click(),
                !!token,
              )}
            {btn(
              t("Export", "Exportar"),
              <Download />,
              () => toggle("export"),
              panel === "export",
            )}
          </div>
        </header>
        <button
          className="present"
          aria-label={t("Present", "Apresentar")}
          disabled={slides.every((s) => s.hidden)}
          onClick={() => play(true)}
        >
          <MonitorPlay />
          <span>{t("Present", "Apresentar")}</span>
        </button>
        <div className="workspace">
          <aside>
            {slides.map((s, i) => (
              <button
                className="thumb"
                draggable
                key={s.id}
                onDragStart={() => (drag.current = s.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  reorder(
                    slides.findIndex((v) => v.id === drag.current),
                    i,
                  );
                  drag.current = "";
                }}
                aria-current={s === slide}
                onClick={() => select(s)}
              >
                <span>
                  {i + 1}
                  {s.hidden && <EyeOff />}
                </span>
                <Preview deck={deck} slide={s} />
              </button>
            ))}
          </aside>
          <main>
            <div className="bar">
              <span>
                {index + 1} / {slides.length}
              </span>
              {btn(
                t("Move up", "Mover para cima"),
                <ChevronUp />,
                () => reorder(index, index - 1),
                false,
                index === 0,
              )}
              {btn(
                t("Move down", "Mover para baixo"),
                <ChevronDown />,
                () => reorder(index, index + 1),
                false,
                index === slides.length - 1,
              )}
              {btn(t("Duplicate slide", "Duplicar slide"), <Copy />, () =>
                insert({
                  ...slide,
                  id: v7(),
                  items: slide.items.map((e) => ({ ...e, id: v7() })),
                  comments: [],
                }),
              )}
              {btn(
                t("Hide slide", "Ocultar slide"),
                slide.hidden ? <EyeOff /> : <Eye />,
                () => patch({ hidden: !slide.hidden }),
                !!slide.hidden,
                !slide.hidden && slides.filter((s) => !s.hidden).length === 1,
              )}
              {btn(
                t("Delete slide", "Excluir slide"),
                <Trash2 />,
                () => {
                  const rest = slides.filter((s) => s !== slide);
                  if (rest.every((s) => s.hidden))
                    rest[0] = { ...rest[0], hidden: false };
                  commit({ ...deck, slides: rest });
                  select(rest[Math.min(index, rest.length - 1)]);
                },
                false,
                slides.length === 1,
              )}
            </div>
            <div
              className="stage"
              ref={stage}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  pick("");
                  open("");
                }
              }}
            >
              <div style={{ width: 960 * scale, height: 540 * scale }}>
                <div
                  className={"page canvas " + slide.layout}
                  style={{
                    ...look(deck, slide),
                    transform: "scale(" + scale + ")",
                  }}
                >
                  {layer(ornaments(deck, slide))}
                  {slide.items.map((e) => (
                    <Rnd
                      key={e.id}
                      bounds="parent"
                      scale={scale}
                      minWidth={15}
                      minHeight={15}
                      position={{ x: e.x, y: e.y }}
                      size={{ width: e.w, height: e.h }}
                      lockAspectRatio={e.type === "image"}
                      enableResizing={e === item}
                      className={e === item ? "selected" : ""}
                      onMouseDown={() => pick(e.id)}
                      onTouchStart={() => pick(e.id)}
                      onDragStop={(_, v) => {
                        if (Math.abs(v.x - e.x) + Math.abs(v.y - e.y) < 2)
                          return;
                        patch({
                          items: slide.items.map((obj) =>
                            obj === e
                              ? {
                                  ...e,
                                  x: Math.max(0, v.x),
                                  y: Math.max(0, v.y),
                                }
                              : obj,
                          ),
                        });
                      }}
                      onResizeStop={(_, __, ref, ___, p) =>
                        patch({
                          items: slide.items.map((obj) =>
                            obj === e
                              ? {
                                  ...e,
                                  x: Math.max(0, p.x),
                                  y: Math.max(0, p.y),
                                  w: ref.offsetWidth,
                                  h: ref.offsetHeight,
                                }
                              : obj,
                          ),
                        })
                      }
                    >
                      <div
                        className="hit"
                        onClick={() => {
                          pick(e.id);
                          open("edit");
                        }}
                      >
                        {bodyContent(deck, slide, e, true)}
                      </div>
                    </Rnd>
                  ))}
                </div>
              </div>
            </div>
            <label className="notes">
              <NotebookPen />
              <textarea
                value={slide.notes}
                placeholder={t(
                  "Add speaker notes…",
                  "Adicionar notas do apresentador…",
                )}
                onChange={(e) => patch({ notes: e.target.value }, "notes" + id)}
                maxLength={6000}
              />
            </label>
          </main>
          {panel && (
            <section>
              <div className="panelTitle">
                <b>
                  {
                    {
                      theme: t("Theme", "Tema"),
                      edit: t("Edit", "Editar"),
                      layout: "Layout",
                      comments: t("Comments", "Comentários"),
                      share: t("Live editing", "Edição ao vivo"),
                      export: t("Export", "Exportar"),
                    }[panel]
                  }
                </b>
                {btn(t("Close", "Fechar"), <X />, () => open(""))}
              </div>
              {panel === "edit" && item && (
                <>
                  {item.type === "diagram" && (
                    <>
                      <DiagramFields
                        code={item.diagram!}
                        pt={pt}
                        change={(diagram) => update({ diagram }, item.id)}
                      />
                      <label>
                        Mermaid
                        <textarea
                          key={item.id}
                          className="copy"
                          style={{ fontFamily: "monospace", minHeight: 165 }}
                          maxLength={16000}
                          value={item.diagram}
                          onChange={(e) =>
                            update({ diagram: e.target.value || " " }, item.id)
                          }
                        />
                      </label>
                    </>
                  )}
                  {item.type === "text" && (
                    <>
                      <textarea
                        className="copy"
                        key={item.id}
                        autoFocus
                        value={item.text}
                        maxLength={6000}
                        placeholder={t("Write here…", "Escreva aqui…")}
                        onChange={(e) =>
                          update({ text: e.target.value }, item.id)
                        }
                      />
                      <div className="row">
                        <input
                          aria-label={t("Font size", "Tamanho da fonte")}
                          type="number"
                          min="8"
                          max="120"
                          key={item.id}
                          defaultValue={item.size}
                          onBlur={(e) =>
                            update({
                              size: Math.min(
                                120,
                                Math.max(8, Number(e.target.value)),
                              ),
                            })
                          }
                        />
                        {btn(
                          t("Bold", "Negrito"),
                          <Bold />,
                          () => update({ bold: !item.bold }),
                          !!item.bold,
                        )}
                        {btn(
                          t("Italic", "Itálico"),
                          <Italic />,
                          () => update({ italic: !item.italic }),
                          !!item.italic,
                        )}
                      </div>
                      <div className="row">
                        {(["left", "center", "right"] as const).map((a, i) => (
                          <button
                            key={a}
                            aria-label={a}
                            aria-pressed={(item.align ?? "left") === a}
                            onClick={() => update({ align: a })}
                          >
                            {
                              [<AlignLeft />, <AlignCenter />, <AlignRight />][
                                i
                              ]
                            }
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {item.type !== "image" && item.type !== "diagram" && (
                    <label>
                      {t("Color", "Cor")}
                      <input
                        type="color"
                        value={
                          item.color ??
                          (item.type === "text"
                            ? activeTheme.ink
                            : (deck.accent ?? activeTheme.accent))
                        }
                        onChange={(e) =>
                          update({ color: e.target.value }, "color")
                        }
                      />
                    </label>
                  )}
                  {item.type === "shape" && (
                    <button onClick={() => update({ round: !item.round })}>
                      {item.round
                        ? t("Rectangle", "Retângulo")
                        : t("Ellipse", "Elipse")}
                    </button>
                  )}
                  <div className="row">
                    {btn(
                      t("Bring forward", "Avançar camada"),
                      <ArrowUp />,
                      () =>
                        patch({
                          items: [
                            ...slide.items.filter((x) => x !== item),
                            item,
                          ],
                        }),
                    )}
                    {btn(t("Send back", "Enviar ao fundo"), <ArrowDown />, () =>
                      patch({
                        items: [item, ...slide.items.filter((x) => x !== item)],
                      }),
                    )}
                    {btn(t("Duplicate", "Duplicar"), <Copy />, () =>
                      add({
                        ...item,
                        id: v7(),
                        role: "extra",
                        x: Math.min(960 - item.w, item.x + 15),
                        y: Math.min(540 - item.h, item.y + 15),
                      }),
                    )}
                    {btn(t("Delete", "Excluir"), <Trash2 />, () => {
                      patch({ items: slide.items.filter((e) => e !== item) });
                      open("");
                    })}
                  </div>
                </>
              )}
              {panel === "theme" && (
                <>
                  <div className="themes">
                    {Object.entries(themes).map(([key, p]) => (
                      <button
                        key={key}
                        aria-pressed={deck.theme === key}
                        onClick={() =>
                          commit({
                            ...deck,
                            theme: key as Deck["theme"],
                            accent: undefined,
                            font: undefined,
                          })
                        }
                      >
                        <div
                          style={{
                            background: p.background,
                            color: p.ink,
                            fontFamily: p.font,
                          }}
                        >
                          Aa
                          <b style={{ background: p.accent }} />
                        </div>
                        {key}
                      </button>
                    ))}
                  </div>
                  <label>
                    {t("Accent", "Destaque")}
                    <input
                      type="color"
                      value={deck.accent ?? activeTheme.accent}
                      onChange={(e) =>
                        commit({ ...deck, accent: e.target.value }, "accent")
                      }
                    />
                  </label>
                  <label>
                    {t("Font", "Fonte")}
                    <select
                      value={deck.font ?? activeTheme.font}
                      onChange={(e) =>
                        commit({
                          ...deck,
                          font: e.target.value as Deck["font"],
                        })
                      }
                    >
                      {["Arial", "Georgia", "Courier New"].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Slide background", "Fundo do slide")}
                    <input
                      type="color"
                      value={slide.background ?? activeTheme.background}
                      onChange={(e) =>
                        patch({ background: e.target.value }, "background")
                      }
                    />
                  </label>
                  {slide.background && (
                    <button onClick={() => patch({ background: undefined })}>
                      {t("Reset background", "Restaurar fundo")}
                    </button>
                  )}
                </>
              )}
              {panel === "layout" &&
                layouts.map((l) => (
                  <button
                    key={l}
                    aria-pressed={slide.layout === l}
                    onClick={() => {
                      const next = makeSlide(l);
                      const items = slide.items.map((e) => {
                        const pos = next.items.find((n) => n.role === e.role);
                        return pos
                          ? { ...pos, id: e.id, text: e.text, color: e.color }
                          : e;
                      });
                      for (const p of next.items)
                        if (!items.some((i) => i.role === p.role))
                          items.push(p);
                      patch({ layout: l, items });
                      open("");
                    }}
                  >
                    <div className="mini">
                      <Preview
                        deck={deck}
                        slide={makeSlide(l, "Aa", "— — —")}
                      />
                    </div>
                    {names[l]}
                  </button>
                ))}
              {panel === "comments" && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (comment.trim()) {
                        patch({
                          comments: [
                            ...slide.comments,
                            { id: v7(), text: comment.trim(), resolved: false },
                          ],
                        });
                        type("");
                      }
                    }}
                  >
                    <textarea
                      placeholder={t(
                        "Comment on this slide…",
                        "Comente neste slide…",
                      )}
                      value={comment}
                      onChange={(e) => type(e.target.value)}
                      maxLength={1000}
                    />
                    <button>{t("Add comment", "Comentar")}</button>
                  </form>
                  {slide.comments.map((c) => (
                    <button
                      className="comment"
                      key={c.id}
                      aria-pressed={c.resolved}
                      onClick={() =>
                        patch({
                          comments: slide.comments.map((v) =>
                            v === c ? { ...v, resolved: !v.resolved } : v,
                          ),
                        })
                      }
                    >
                      <Check />
                      {c.text}
                    </button>
                  ))}
                </>
              )}
              {panel === "export" && (
                <>
                  <button
                    onClick={async () => {
                      try {
                        await powerPoint(
                          await exportDiagrams(deck),
                          props.title,
                        ).writeFile({
                          fileName: (props.title || "Presentation") + ".pptx",
                        });
                      } catch {
                        report(t("Export failed", "Falha ao exportar"));
                      }
                    }}
                  >
                    <Download /> PowerPoint (.pptx)
                  </button>
                  <button onClick={() => window.print()}>
                    {t("Print / Save PDF", "Imprimir / Salvar PDF")}
                  </button>
                </>
              )}
            </section>
          )}
        </div>
      </div>
      <Print deck={deck} />
    </>
  );
}
function start(p: DeckProps) {
  root.render(<Editor {...p} />);
}
if (snap) {
  const deck = JSON.parse(snap);
  root.render(
    <>
      <Present deck={deck} />
      <Print deck={deck} />
    </>,
  );
} else if (invite)
  start({
    deck: { theme: "Paper", slides: [makeSlide()] },
    title: "",
    change: () => {},
  });
else Object.assign(window, { startDeck: start });
