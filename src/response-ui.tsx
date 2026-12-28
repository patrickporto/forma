import { mermaid } from "./diagram";
import { Diagram, DiagramActions } from "./diagram-view";
import { useQuiet } from "./motion";
import { CitationLink, CitationContext } from "./citations";
import type { Root, Parent, PhrasingContent } from "mdast";
import type { UIBlock } from "./ui-schema";
import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import {
  Streamdown,
  defaultRemarkPlugins,
  type StreamdownProps,
} from "streamdown";
import { createMathPlugin } from "@streamdown/math";

import { ArrowUpRight, ListChecks } from "lucide-react";
import { DataView } from "./charts";
import { CodeSnippet, CopyButton } from "./web";
import { tr } from "./i18n";
import { showError } from "./dialog";
import { responseText, type UIResponse } from "./response-text";
import { toggleDisclosure } from "./dialog-motion";
import "./response-ui.css";

const plugins = { math: createMathPlugin({ singleDollarTextMath: true }) };
const Page = createContext<(source: string) => void>(() => {});
const Streaming = createContext(false);
function Fence({ children }: { children?: React.ReactNode }) {
  const open = useContext(Page);
  const live = useContext(Streaming);
  const child = React.Children.toArray(children)[0];
  if (!React.isValidElement<{ className?: string; children?: string }>(child))
    return <pre>{children}</pre>;
  const language =
    child.props.className?.match(/language-([\w+#.-]+)/)?.[1] ?? "";
  const code = String(child.props.children ?? "").replace(/\n$/, "");
  if (language === "mermaid" && !live && code.length <= 16000)
    return <Diagram key={code} code={code} />;
  return (
    <CodeSnippet language={language} code={code} open={open} streaming={live} />
  );
}
// Parse citations only in Markdown text nodes. Code and link labels stay literal.
function citationPlugin() {
  return (root: Root) => {
    function walk(parent: Parent) {
      for (let i = parent.children.length - 1; i >= 0; i--) {
        const node = parent.children[i];
        if (node.type === "link" || node.type === "linkReference") continue;
        if ("children" in node) {
          walk(node);
          continue;
        }
        if (node.type !== "text") continue;
        const parts: PhrasingContent[] = [];
        let cursor = 0;
        for (const match of node.value.matchAll(/\[(\d{1,4})\]/g)) {
          if (match.index > cursor)
            parts.push({
              type: "text",
              value: node.value.slice(cursor, match.index),
            });
          parts.push({
            type: "link",
            url: "https://citation.invalid/" + match[1],
            children: [{ type: "text", value: match[1] }],
          });
          cursor = match.index + match[0].length;
        }
        if (cursor) {
          parts.push({ type: "text", value: node.value.slice(cursor) });
          parent.children.splice(i, 1, ...parts);
        }
      }
    }
    walk(root);
  };
}
const citationPlugins = [
  ...Object.values(defaultRemarkPlugins),
  citationPlugin,
];
const components: StreamdownProps["components"] = {
  strong: ({ children }) => <strong>{children}</strong>,
  img: () => null,
  pre: ({ children }) => <Fence>{children}</Fence>,
  code: ({ children, className }) => (
    <code className={className}>{children}</code>
  ),
  a: ({ href, children }) =>
    href && /^https:\/\/citation\.invalid\/\d+$/.test(href) ? (
      <CitationLink n={Number(href.split("/").pop())} />
    ) : href && /^https?:\/\//i.test(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  table: ({ children }) => (
    <div className="responseTable">
      <table>{children}</table>
    </div>
  ),
};
export function Markdown({ text }: { text: string }) {
  const quiet = useQuiet();
  const citations = useContext(CitationContext);
  const live = useContext(Streaming);
  const open = useContext(Page);
  return (
    <div className="markdown">
      {/^\s*<(?:!doctype html|html\b)/i.test(text) ? (
        <CodeSnippet language="html" code={text} open={open} streaming={live} />
      ) : (
        <Streamdown
          mode={live ? "streaming" : "static"}
          animated={
            live && !quiet
              ? {
                  animation: "fadeIn",
                  duration: 170,
                  sep: "word",
                  stagger: 12,
                  maxBacklogMs: 100,
                }
              : false
          }
          isAnimating={live}
          skipHtml
          plugins={plugins}
          remarkPlugins={citations ? citationPlugins : undefined}
          controls={false}
          components={components}
        >
          {text}
        </Streamdown>
      )}
    </div>
  );
}
function Comparison({
  block,
}: {
  block: Extract<UIBlock, { type: "comparison" }>;
}) {
  const [selected, select] = useState(() => block.options.map((_, i) => i));
  const [differences, filter] = useState(false);
  const compact =
    selected.length <= 3 &&
    selected.every(
      (i) =>
        block.options[i].length <= 9 &&
        block.criteria.every((c) => c.values[i].length <= 9),
    ) &&
    block.criteria.every((c) => c.label.length <= 10);
  const criteria = block.criteria.filter(
    (c) =>
      !differences ||
      new Set(selected.map((i) => c.values[i].trim().toLowerCase())).size > 1,
  );
  return (
    <section className="uiCard uiCompare">
      <strong>{block.title}</strong>
      <div className="uiOptions">
        {block.options.length > 2 &&
          block.options.map((name, i) => {
            const active = selected.includes(i);
            return (
              <button
                key={i}
                aria-pressed={active}
                disabled={active && selected.length === 2}
                onClick={() =>
                  select(
                    active
                      ? selected.filter((n) => n !== i)
                      : [...selected, i].sort((a, b) => a - b),
                  )
                }
              >
                {name}
              </button>
            );
          })}
      </div>
      <label>
        <input
          type="checkbox"
          checked={differences}
          onChange={(e) => filter(e.target.checked)}
        />
        {tr("Only differences")}
      </label>
      <div className="uiMatrix" data-compact={compact} tabIndex={0}>
        <table aria-label={block.title}>
          <thead>
            <tr>
              <th scope="col">{tr("Criteria")}</th>
              {selected.map((i) => (
                <th key={i} scope="col">
                  {block.options[i]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {criteria.map((c, j) => (
              <tr key={j}>
                <th scope="row">{c.label}</th>
                {selected.map((i) => (
                  <td key={i} data-option={block.options[i]}>
                    {c.values[i]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!criteria.length && (
        <small role="status">{tr("No differences found.")}</small>
      )}
    </section>
  );
}
export function ResponseUI({
  event,
  text,
  ui,
  open,
  live = false,
  send,
  actions,
  save,
}: {
  text?: string;
  ui?: UIResponse;
  open: (source: string) => void;
  live?: boolean;
  event?: string;
  actions?: import("./table-data").TableActions;
  send?: (text: string) => void;
  save?: (block: number, item: number, checked: boolean) => Promise<void>;
}) {
  const [pending, set] = useState<Record<string, boolean>>();
  const checked = pending ?? ui?.checked;
  const blocks = useMemo(() => ui?.blocks ?? [], [ui]);
  const intro = ui?.intro ?? text;
  return (
    <DiagramActions.Provider value={actions}>
      <Page.Provider value={open}>
        <Streaming.Provider value={live}>
          <div className={"responseUI" + (live ? " streaming" : "")}>
            {intro && <Markdown text={intro} />}
            {blocks.map((b, i) => {
              switch (b.type) {
                case "markdown":
                  return <Markdown key={i} text={b.text} />;
                case "metrics":
                  return (
                    <div className="uiMetrics" key={i}>
                      {b.items.map((m, j) => (
                        <div key={j}>
                          <small>{m.label}</small>
                          <strong>{m.value}</strong>
                          {m.note && <small>{m.note}</small>}
                        </div>
                      ))}
                    </div>
                  );
                case "flow":
                  return (
                    <Diagram key={i} title={b.title} code={mermaid(b.graph)} />
                  );
                case "diagram":
                  return <Diagram key={i} title={b.title} code={b.code} />;
                case "data":
                  return (
                    <DataView
                      event={event}
                      block={i}
                      actions={actions}
                      key={i}
                      body={JSON.stringify(b.data)}
                    />
                  );
                case "details":
                  return (
                    <section className="uiCard" key={i}>
                      <strong>{b.title}</strong>
                      {b.items.map((m, j) => (
                        <details key={j}>
                          <summary onClick={toggleDisclosure}>
                            {m.label}
                          </summary>
                          <Markdown text={m.text} />
                        </details>
                      ))}
                    </section>
                  );
                case "comparison":
                  return <Comparison key={i} block={b} />;
                case "timeline":
                case "checklist": {
                  const count = b.items.filter(
                    (_, j) => checked?.[i + "-" + j],
                  ).length;
                  return (
                    <section
                      className={
                        b.type === "timeline" ? "uiCard uiTimeline" : "uiCard"
                      }
                      key={i}
                    >
                      <div className="uiProgress">
                        <ListChecks />
                        <strong>{b.title}</strong>
                        <small>
                          {count} / {b.items.length}
                        </small>
                      </div>
                      <progress
                        aria-label={b.title}
                        value={count}
                        max={b.items.length}
                      />
                      {b.items.map((item, j) => (
                        <label key={j}>
                          <input
                            type="checkbox"
                            disabled={!save || !!pending}
                            checked={!!checked?.[i + "-" + j]}
                            onChange={async (e) => {
                              if (!save) return;
                              set({
                                ...checked,
                                [i + "-" + j]: e.target.checked,
                              });
                              try {
                                await save(i, j, e.target.checked);
                              } catch (err) {
                                void showError(err);
                              } finally {
                                set(undefined);
                              }
                            }}
                          />
                          <span>
                            {typeof item === "string" ? (
                              item
                            ) : (
                              <>
                                <small>{item.when}</small>
                                <strong>{item.label}</strong>
                                {item.detail && <span>{item.detail}</span>}
                              </>
                            )}
                          </span>
                        </label>
                      ))}
                    </section>
                  );
                }
                case "suggestions":
                  return (
                    <div className="uiActions" key={i}>
                      {b.items.map((item, j) => (
                        <button
                          key={j}
                          disabled={!send}
                          onClick={() => send?.(item)}
                        >
                          {item}
                          <ArrowUpRight />
                        </button>
                      ))}
                    </div>
                  );
              }
            })}
            {!live && ui && (
              <div className="answerTools">
                <CopyButton
                  label={tr("Copy response")}
                  code={responseText(ui)}
                />
              </div>
            )}
          </div>
        </Streaming.Provider>
      </Page.Provider>
    </DiagramActions.Provider>
  );
}
