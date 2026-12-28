import { DiagramFields } from "./diagram-fields";
import { language } from "./i18n";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  Code2,
  Eye,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Scan,
  Download,
  Workflow,
  Presentation,
  Sparkles,
} from "lucide-react";
import { renderDiagram, diagramPNG, type Rendered } from "./diagram-render";
import { tr } from "./i18n";
import { showError } from "./dialog";
import type { TableActions } from "./table-data";
import "./diagram.css";
export const DiagramActions = createContext<TableActions | undefined>(
  undefined,
);
export function Diagram({
  code,
  title = tr("Diagram"),
}: {
  code: string;
  title?: string;
}) {
  const actions = useContext(DiagramActions);
  const [source, edit] = useState(code),
    [rendered, set] = useState<Rendered>(),
    [failed, fail] = useState(false),
    [codeMode, toggle] = useState(false),
    [full, expand] = useState(false),
    [zoom, scale] = useState(1),
    [node, select] = useState(""),
    [saving, save] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    let active = true;
    fail(false);
    set(undefined);
    select("");
    const timer = setTimeout(
      () =>
        renderDiagram(source).then(
          (r) => {
            if (active) set(r);
          },
          () => {
            if (active) fail(true);
          },
        ),
      180,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [source]);
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        expand(false);
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [full]);
  const graph = rendered?.drawing;
  const button = (
    label: string,
    icon: React.ReactNode,
    click: () => void,
    disabled = false,
  ) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={click}
    >
      {icon}
    </button>
  );
  async function run(fn: () => Promise<void>) {
    save(true);
    try {
      await fn();
    } catch (e) {
      void showError(e);
    } finally {
      save(false);
    }
  }
  function download(png: boolean) {
    if (!rendered) return;
    void run(async () => {
      const a = document.createElement("a");
      a.download = title + (png ? ".png" : ".svg");
      a.href = png ? await diagramPNG(rendered) : rendered.src;
      a.click();
    });
  }
  const ask = () => {
    expand(false);
    actions?.draft(
      (failed ? tr("Repair Mermaid syntax") : tr("Edit this diagram")) +
        (node ? " · " + node : "") +
        "\n" +
        (rendered?.code ?? source) +
        "\n",
    );
  };
  const body = (
    <section className={"flowView" + (full ? " flowFull" : "")}>
      <header>
        <strong>{title}</strong>
        {button(
          codeMode ? tr("Preview") : tr("Code"),
          codeMode ? <Eye /> : <Code2 />,
          () => toggle(!codeMode),
        )}
        {button(
          tr("Zoom out"),
          <Minus />,
          () => scale(Math.max(0.5, zoom - 0.25)),
          codeMode,
        )}
        {button(tr("Reset zoom"), <Scan />, () => scale(1))}
        {button(
          tr("Zoom in"),
          <Plus />,
          () => scale(Math.min(6, zoom + 0.25)),
          codeMode,
        )}
        {button(
          full ? tr("Close") : tr("Expand"),
          full ? <Minimize2 /> : <Maximize2 />,
          () => expand(!full),
        )}
      </header>
      {failed && (
        <small role="alert">
          {tr("Check the diagram syntax or ask AI to repair it.")}
        </small>
      )}
      {codeMode || failed ? (
        <textarea
          aria-label="Mermaid"
          spellCheck={false}
          maxLength={16000}
          value={source}
          onChange={(e) => edit(e.target.value)}
        />
      ) : (
        <div
          className="flowScroll"
          ref={box}
          onPointerDown={(e) => {
            if (
              e.pointerType === "mouse" &&
              e.target === e.currentTarget.querySelector("img")
            ) {
              drag.current = {
                x: e.clientX + e.currentTarget.scrollLeft,
                y: e.clientY + e.currentTarget.scrollTop,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerMove={(e) => {
            if (drag.current)
              e.currentTarget.scrollTo(
                drag.current.x - e.clientX,
                drag.current.y - e.clientY,
              );
          }}
        >
          {rendered ? (
            <div className="flowSheet" style={{ width: zoom * 100 + "%" }}>
              <img src={rendered.src} alt={title} draggable={false} />
              {graph?.nodes.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  title={n.label}
                  aria-label={n.label}
                  aria-pressed={node === n.id}
                  style={{
                    left: (n.x * 100) / graph.width + "%",
                    top: (n.y * 100) / graph.height + "%",
                    width: (n.width * 100) / graph.width + "%",
                    height: (n.height * 100) / graph.height + "%",
                  }}
                  onClick={() => select(node === n.id ? "" : n.id)}
                />
              ))}
            </div>
          ) : (
            <span role="status">…</span>
          )}
        </div>
      )}
      {node && graph && (
        <DiagramFields
          pt={language === "pt-BR"}
          only={node}
          code={source}
          change={edit}
        />
      )}
      <footer>
        {actions && (
          <button type="button" onClick={ask}>
            <Sparkles />
            {tr("Edit with AI")}
          </button>
        )}
        {actions?.diagram && rendered && (
          <>
            {button(
              tr("Whiteboard"),
              <Workflow />,
              () => {
                expand(false);
                void run(() => actions.diagram!("board", title, rendered));
              },
              saving,
            )}
            {button(
              tr("Presentation"),
              <Presentation />,
              () => {
                expand(false);
                void run(() => actions.diagram!("slides", title, rendered));
              },
              saving,
            )}
          </>
        )}
        <span />
        {button(
          "SVG",
          <>
            <Download /> SVG
          </>,
          () => download(false),
          !rendered,
        )}
        {button("PNG", <>PNG</>, () => download(true), !rendered)}
      </footer>
    </section>
  );
  return full ? createPortal(body, document.body) : body;
}
import { createPortal } from "react-dom";
