import {CreationPopover,useCreationPopover} from "./creation-popover";
import { AnswerActivity } from "./answer-activity-ui";
import { dismissDialog } from "./dialog-motion";
import { tr } from "./i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Folder,
  MessageSquare,
  FileText,
  CornerDownLeft,
  SlidersHorizontal, BookOpenCheck, Check,
  X,
  Globe,
  CodeXml,
  PenLine,
  Lightbulb,
  ChartNoAxesColumn,
  ArrowUpRight,
} from "lucide-react";
import { motion } from "motion/react";
export type Hit = {
  id: string;
  title: string;
  kind: "chat" | "project" | "artifact";
  detail?: string;
  event?: string;
  excerpt?: string;
  semantic?: boolean;
};
const fold = (v: string) =>
  v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function Find({
  items,
  close: onDismiss,
  pick,
}: {
  items: Hit[];
  close: () => void;
  pick: (hit: Hit) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(ref.current, onDismiss);
  const [query, write] = useState(""),
    [index, choose] = useState(0);
  const term = query.trim().slice(0, 500);
  const [remote, setRemote] = useState<{
    term: string;
    semantic: boolean;
    hits: Hit[];
  }>();
  const searching = term.length >= 2 && remote?.term !== term;
  useEffect(() => {
    setRemote(undefined);
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/history/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: term }),
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) setRemote({ ...data, term });
      } catch {
        if (!controller.signal.aborted)
          setRemote({ term, semantic: false, hits: [] });
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);
  const hits = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return items.slice(0, 12);
    const matches: Hit[] = [],
      other: Hit[] = [];
    for (const item of items) {
      if (fold(item.title).includes(q)) matches.push(item);
      else if (item.detail && fold(item.detail).includes(q)) other.push(item);
    }
    const chats = new Map(
      items.filter((h) => h.kind === "chat").map((h) => [h.id, h]),
    );
    const ranked =
      remote?.term === term
        ? remote.hits.flatMap((hit) => {
            const chat = chats.get(hit.id);
            return chat
              ? [
                  {
                    ...chat,
                    event: hit.event,
                    excerpt: hit.excerpt,
                    semantic: hit.semantic,
                  },
                ]
              : [];
          })
        : [];
    const indexed = new Map(ranked.map((hit) => [hit.id, hit]));
    const exact = matches
      .concat(other)
      .map((hit) => (hit.kind === "chat" ? (indexed.get(hit.id) ?? hit) : hit));
    const seen = new Set(
      exact.filter((hit) => hit.kind === "chat").map((hit) => hit.id),
    );
    return exact.concat(ranked.filter((hit) => !seen.has(hit.id))).slice(0, 60);
  }, [items, query, term, remote]);
  useLayoutEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector("input")?.focus();
  }, []);
  useEffect(() => {
    ref.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  function open(hit: Hit) {
    dismissDialog(ref.current, () => {
      onDismiss();
      pick(hit);
    });
  }
  return (
    <dialog
      className="findDialog"
      aria-label={tr("Search workspace")}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="findField">
          <Search />
          <input
            role="combobox"
            aria-controls="results"
            aria-expanded="true"
            aria-activedescendant={hits[index] ? "hit" + index : undefined}
            aria-label={tr("Search workspace")}
            placeholder={tr("Search chats, projects and artifacts")}
            maxLength={500}
            value={query}
            onChange={(e) => {
              write(e.target.value);
              choose(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !hits.length) return;
              if (e.key === "Enter") {
                e.preventDefault();
                open(hits[index] ?? hits[0]);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                choose(
                  (i) =>
                    (i + (e.key === "ArrowDown" ? 1 : -1) + hits.length) %
                    hits.length,
                );
              }
            }}
          />
          <button onClick={close} aria-label={tr("Close search")}>
            <X />
          </button>
        </div>
        <div role="listbox" id="results" aria-label={tr("Search results")}>
          <small role="status">
            {!term
              ? tr("Quick access")
              : searching
                ? tr("Searching conversations…")
                : remote?.semantic
                  ? tr("Keyword and semantic matches")
                  : tr("Keyword matches")}
          </small>
          {hits.map((h, i) => (
            <button
              key={h.kind + h.id}
              role="option"
              id={"hit" + i}
              aria-selected={index === i}
              onClick={() => open(h)}
            >
              {h.kind === "chat" ? (
                <MessageSquare />
              ) : h.kind === "project" ? (
                <Folder />
              ) : (
                <FileText />
              )}
              <span>
                {h.title}
                {h.excerpt && <em>{h.excerpt}</em>}
              </span>
              <small>
                {
                  {
                    chat: h.semantic ? tr("Related") : tr("Chat"),
                    project: tr("Project"),
                    artifact: tr("Artifact"),
                  }[h.kind]
                }
              </small>
              {index === i && <CornerDownLeft />}
            </button>
          ))}
          {!hits.length && !searching && (
            <p>
              {query.trim()
                ? tr("No results. Try another word.")
                : tr("Your chats and projects will appear here.")}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
const starters = [
  {
    name: tr("Write"),
    icon: PenLine,
    examples: [
      tr("Outline a presentation for a business idea"),
      tr("Review the tone and clarity of this text:") + " ",
      tr("Write a short urban fantasy story"),
    ],
  },
  {
    name: tr("Explore"),
    icon: Lightbulb,
    examples: [
      tr("How do language models work?"),
      tr("Explain a famous paradox with examples"),
      tr("Suggest three themes for a creative project"),
    ],
  },
  {
    name: tr("Analyze"),
    icon: ChartNoAxesColumn,
    examples: [
      tr("Compare the pros and cons of these options:") + " ",
      tr("Identify the main patterns in this data:") + " ",
      tr("Build a decision matrix for choosing a supplier"),
    ],
  },
  {
    name: tr("Code"),
    icon: CodeXml,
    examples: [
      tr("Create an interactive website for my portfolio"),
      tr("Explain and review this code:") + " ",
      tr("Create an HTML dashboard with sample data"),
    ],
  },
];
export function Starters({
  use,
  personalized,
  resume,
}: {
  personalized: boolean;
  resume: (id: string) => void;
  use: (text: string) => void;
}) {
  const [active, select] = useState<number>();
  const [suggestion, suggest] = useState<{
    id: string;
    title: string;
    document: boolean;
    goal?: string;
  }>();
  useEffect(() => {
    if (!personalized) return;
    const abort = new AbortController();
    fetch("/memory/suggestion", { signal: abort.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if ((r?.id || r?.goal) && !abort.signal.aborted) suggest(r);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [personalized]);
  return (
    <div className="ideas starter">
      {suggestion && personalized && active === undefined && (
        <div className="resumeSuggestion">
          {suggestion.goal && (
            <button
              onClick={() =>
                use(
                  tr("Suggest a practical next step for this goal.") +
                    " " +
                    suggestion.goal,
                )
              }
            >
              <ArrowUpRight />
              <span>
                {tr("Next step")} · {suggestion.goal}
              </span>
            </button>
          )}
          {suggestion.id && (
            <button onClick={() => resume(suggestion.id)}>
              <ArrowUpRight />
              <span>
                {tr(
                  suggestion.document
                    ? "Continue editing"
                    : "Pick up where you left off",
                )}{" "}
                · {suggestion.title}
              </span>
            </button>
          )}
          <button aria-label={tr("Dismiss")} onClick={() => suggest(undefined)}>
            ×
          </button>
        </div>
      )}
      <div className="starterTabs">
        {starters.map(({ name, icon: Icon }, i) => (
          <button
            key={name}
            aria-pressed={active === i}
            onClick={() => select(i === active ? undefined : i)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {active !== undefined && (
        <motion.div
          key={active}
          className="examples"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {starters[active].examples.map((prompt) => (
            <button key={prompt} onClick={() => use(prompt)}>
              <ArrowUpRight />
              {prompt}
            </button>
          ))}
        </motion.div>
      )}
    </div>
  );
}
type SearchMode = false | "search" | "research";
export function WebMode({active,enabled,choose}:{
  active:SearchMode;
  enabled:boolean;
  choose:(mode:SearchMode)=>void;
}) {
  const pop=useCreationPopover();
  const options=[
    ["search",Globe,tr("Web search"),tr("Find current information on the web.")],
    ["research",BookOpenCheck,tr("Deep research"),tr("Compare sources and write a cited report.")],
  ] as const;
  return <>
    <button type="button" className="modePicker pill" title={tr("Tools")} aria-label={tr("Tools")} aria-haspopup="dialog" aria-expanded={!!pop.anchor} data-active={!!active} onClick={e=>pop.toggle(e.currentTarget)}>
      <SlidersHorizontal/><span>{tr("Tools")}</span>
    </button>
    <CreationPopover {...pop} label={tr("Tools")} className="searchTools">
      {options.map(([mode,Icon,title,hint])=>
        <button key={mode} type="button" aria-pressed={active===mode} onClick={()=>{pop.hide();choose(active===mode?false:mode)}}>
          <Icon/><span>{title}<small>{hint}</small></span>
          {active===mode&&<Check/>}
        </button>
      )}
      {!enabled&&<p>{tr("Enable web search in instance settings.")}</p>}
    </CreationPopover>
  </>;
}

type WebSource = { url: string; title: string; snippet: string };
export function Sources({
  retryTool,
  openPage,
  activity,
  expanded,
  toggle,
  sources,
  summary,
}: {
  retryTool?: () => void;
  sources?: string;
  activity?: string;
  openPage: (source: string) => void;
  expanded: boolean;
  toggle: () => void;
  summary?: string;
}) {
  const all: (WebSource | string)[] = JSON.parse(sources || "[]");
  const web = all.filter(
    (s): s is WebSource =>
      typeof s !== "string" &&
      /^https?:\/\//.test(s.url) &&
      URL.canParse(s.url),
  );
  const local = all.flatMap((s) =>
    typeof s === "string" ? [s] : !s.url && s.snippet ? [s.snippet] : [],
  );
  return (
    <>
      {web.length > 0 && (
        <div
          className="webSources"
          role="region"
          aria-label={tr("Web sources")}
        >
          <strong>
            <Globe />
            {tr("Sources ·")} {web.length}
          </strong>
          <div>
            {web.map((s, i) => (
              <a
                key={i}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                title={s.snippet}
              >
                <span>{s.title || s.url}</span>
                <small>
                  {new URL(s.url).hostname.replace(/^www\./, "")}
                  <ArrowUpRight />
                </small>
              </a>
            ))}
          </div>
        </div>
      )}
      <AnswerActivity
        retryTool={retryTool}
        openPage={openPage}
        log={activity ? JSON.parse(activity) : undefined}
        summary={summary}
        excerpts={local}
        expanded={expanded}
        toggle={toggle}
      />
    </>
  );
}
