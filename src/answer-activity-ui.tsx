import {ListChecks} from "lucide-react";
import { executionTimeline, toolPhase } from "./answer-activity";
import { ToolCall, toolTitle } from "./tool-cards";
import { ResponseUI } from "./response-ui";
import { useEffect, useState, useId } from "react";
import {
  Music,
  Film,
  Check,
  ChevronRight,
  Brain,
  Globe,
  Layers,
  Sparkles,
  ChartColumn,
  Boxes,
  FileText,
  GalleryHorizontal, Presentation, Sheet,
  Image,
  CodeXml,
  MessageCircleQuestion,
  PenLine,
  CircleAlert,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { ActivityLog, Phase } from "./answer-activity";
import { language, tr } from "./i18n";
import { useQuiet } from "./motion";
import "./answer-activity.css";

const phases = {
  music: [Music, tr("Generate music")],
  video: [Film, tr("Video generation")],
  memory: [Brain, tr("Memory")],
  retrieval: [FileText, tr("Retrieved sources")],
  mcp: [Boxes, "MCP"],
  context: [Layers, tr("Preparing context")],
  search: [Globe, tr("Searching the web")],
  model: [Sparkles, tr("Preparing response")],
  reasoning: [Brain, tr("Thinking")],
  writing: [PenLine, tr("Writing response")],
  chart: [ChartColumn, tr("Preparing data")],
  site: [CodeXml, tr("Building page")],
  image: [Image, tr("Preparing image")],
  persona: [Sparkles, tr("Creating persona")],
  slides:[GalleryHorizontal,tr("Preparing presentation")],
  whiteboard:[Presentation,tr("Preparing whiteboard")],
  todo:[ListChecks,tr("Task list")],
  sheet: [Sheet, tr("Preparing spreadsheet")],
  document: [FileText, tr("Preparing document")],
  choices: [MessageCircleQuestion, tr("Preparing options")],
  interactive: [Boxes, tr("Building interactive response")],
} as const;
const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
export function duration(ms: number) {
  if (ms < 100) return "<" + number.format(0.1) + " s";
  if (ms < 60000) return number.format(ms / 1000) + " s";
  return (
    Math.floor(ms / 60000) + " min " + Math.floor((ms % 60000) / 1000) + " s"
  );
}
function Clock({ since, offset }: { since: number; offset: number }) {
  const [now, tick] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => tick(performance.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const ms = offset + Math.max(0, now - since);
  return <>{ms < 1000 ? "" : Math.floor(ms / 1000) + " s"}</>;
}
export type LiveActivity = { log: ActivityLog; since: number };
const shortNames: Partial<Record<Phase, string>> = {
  context: tr("Context"),
  model: tr("Model"),
  writing: tr("Writing"),
  interactive: tr("Interface"),
  persona: tr("Persona"),
  slides:tr("Presentation"),
  whiteboard:tr("Whiteboard"),
  todo:tr("Task list"),
  sheet: tr("Spreadsheet"),
  document: tr("Document"),
  search: tr("Search"),
};
const siteNames = new Map([
  [tr("Planning content and visual direction"), tr("Planning")],
  [tr("Building interface and interactions"), tr("Build")],
  [tr("Checking structure, accessibility, CSS and JavaScript"), tr("Review")],
  [tr("Fixing review issues"), tr("Repair")],
]);
const laneColors = [
  "var(--accent)",
  "#2878bb",
  "#098474",
  "#ad6229",
  "#7451bd",
  "#bf4775",
];
function lanesFor(log: ActivityLog) {
  const lanes: string[] = [];
  const entries = log.steps.map((step, i) => {
    const name = step.label || phases[step.phase][1];
    const key = step.phase === "site" ? name : step.phase;
    if (!lanes.includes(key)) lanes.push(key);
    return { ...step, name, row: lanes.indexOf(key), index: i };
  });
  return {
    entries,
    lanes: lanes.map((_, row) => entries.filter((step) => step.row === row)),
  };
}
export function QueueActivity({ progress }: { progress: LiveActivity }) {
  const step = progress.log.steps.at(-1);
  const [Icon, name] = phases[step?.phase ?? "context"];
  return (
    <div className="queueLive">
      <Icon />
      <span>{step?.label || name}</span>
      <small>
        <Clock since={progress.since} offset={progress.log.elapsed} />
      </small>
    </div>
  );
}
function Swimlanes({ log, live }: { log: ActivityLog; live?: number }) {
  const [now, tick] = useState(() => performance.now());
  const quiet = useQuiet();
  useEffect(() => {
    if (live === undefined) return;
    const id = setInterval(() => tick(performance.now()), quiet ? 1000 : 400);
    return () => clearInterval(id);
  }, [live !== undefined, quiet]);
  const total = Math.max(
    1,
    log.elapsed + (live === undefined ? 0 : Math.max(0, now - live)),
  );
  const { entries, lanes } = lanesFor(log);
  const end = (i: number) => entries[i + 1]?.at ?? total;
  const x = (at: number) => Math.min(100, (100 * at) / total) + "%";
  const last = entries.length - 1;
  return (
    <div className="swimChart">
      <div className="swimScale">
        <span>
          {tr("Steps")} · {entries.length}
        </span>
        <div>
          <span>0 s</span>
          <span>{duration(total)}</span>
        </div>
      </div>
      <ol>
        {lanes.map((group, row) => {
          const first = group[0],
            Icon = phases[first.phase][0];
          const running = live !== undefined && group.at(-1)?.index === last;
          return (
            <li
              key={row}
              data-current={running}
              style={{ color: laneColors[row % laneColors.length] }}
            >
              <div className="swimLabel" title={first.name}>
                <Icon />
                <span>
                  {siteNames.get(first.name) ??
                    shortNames[first.phase] ??
                    first.name}
                </span>
              </div>
              <div className="swimTrack">
                {group.map((step) => {
                  const i = step.index,
                    previous = entries[i - 1];
                  const delta = previous ? previous.row - row : 0;
                  const label = step.name + " · " + duration(end(i) - step.at);
                  return (
                    <div
                      key={i}
                      className="swimSegment"
                      style={{ left: x(step.at), width: x(end(i) - step.at) }}
                      title={label}
                      aria-label={label}
                    >
                      {delta !== 0 && (
                        <span
                          className="swimLink"
                          style={{
                            height: Math.abs(delta) * 36,
                            top: delta < 0 ? delta * 36 : 0,
                          }}
                        />
                      )}
                      <motion.div
                        className="swimBar"
                        data-active={running && i === last}
                        initial={quiet ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: quiet ? 0 : 0.24,
                          delay: quiet ? 0 : Math.min(i, 6) * 0.045,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function AnswerActivity({
  retryTool,
  log,
  live,
  summary,
  openPage,
  excerpts = [],
  expanded,
  toggle,
}: {
  retryTool?: () => void;
  log?: ActivityLog;
  live?: number;
  summary?: string;
  openPage: (source: string) => void;
  excerpts?: string[];
  expanded: boolean;
  toggle: () => void;
}) {
  const quiet = useQuiet();
  const panelId = useId();
  const steps = log?.steps ?? [];
  const active = live !== undefined;
  const [slow, setSlow] = useState(false);
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(
      () => setSlow(true),
      Math.max(0, 4000 - (log?.elapsed ?? 0)),
    );
    return () => clearTimeout(timer);
  }, [active]);
  const current = steps.at(-1);
  const elapsed = log?.elapsed ?? 0;
  const time = (i: number) => (steps[i + 1]?.at ?? elapsed) - steps[i].at;
  const thinking = steps.reduce(
    (total, s, i) => total + (s.phase === "reasoning" ? time(i) : 0),
    0,
  );
  const reasoned = steps.some((s) => s.phase === "reasoning");
  if (!active && !log && !summary && !excerpts.length) return null;
  const phase: Phase = current?.phase ?? "context";
  const [Icon, label] = phases[phase];
  const Mark = log?.failed
    ? CircleAlert
    : active
      ? Icon
      : reasoned
        ? Brain
        : Layers;
  const runningCall = active
    ? log?.tools?.findLast((c) => !c.state)
    : undefined;
  const title = log?.waiting ? tr("Awaiting your input") : active
    ? (current?.label ?? (runningCall ? toolTitle(runningCall.name) : label))
    : log?.failed
      ? log.failure === "timeout"
        ? tr("Response timed out")
        : log.failure === "empty"
          ? tr("No response received")
          : tr("Response interrupted")
      : reasoned
        ? tr("Reasoning")
        : summary
          ? tr("Response summary")
          : tr("Response activity");
  const effort = log?.effort;
  const lanes = log ? lanesFor(log).lanes : [];
  const complex =
    steps.some((s) => s.phase === "site" || s.phase === "mcp") ||
    lanes.length >= 5;
  const card =
    expanded ||
    !!log?.tools?.length ||
    complex ||
    !!runningCall ||
    (active && slow && phase !== "writing" && !folded);
  const peek = active && card && !expanded && !folded && phase !== "writing";
  const refs = log?.references ?? [];
  const sources = refs.length > 0 && (
    <div className="thinkingSources">
      {refs.slice(0, expanded ? 12 : 3).map((ref, i) =>
        ref.url ? (
          <a key={i} href={ref.url} target="_blank" rel="noopener noreferrer">
            <Globe />
            {ref.title}
          </a>
        ) : (
          <span key={i}>
            <FileText />
            {ref.title}
          </span>
        ),
      )}
      {!expanded && refs.length > 3 && (
        <button onClick={toggle}>+{refs.length - 3}</button>
      )}
    </div>
  );

  return (
    <>
      <div className="answerActivity" data-card={card} data-live={active}>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          onClick={() => {
            if (expanded) setFolded(true);
            toggle();
          }}
          className="activityTrigger"
        >
          {active ? (
            <svg className="thinkingRay" aria-hidden="true" viewBox="0 0 24 24">
              {Array.from({ length: 8 }, (_, i) => (
                <path
                  key={i}
                  transform={"rotate(" + i * 45 + " 12 12)"}
                  d="M12 3v4"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  opacity={(i + 1) / 8}
                />
              ))}
            </svg>
          ) : log?.waiting ? <MessageCircleQuestion aria-hidden size={16}/> : log?.failed ? (
            <Mark aria-hidden size={16} />
          ) : (
            <Check className="thinkingDone" aria-hidden />
          )}
          <motion.span
            initial={quiet ? false : { y: 5, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.18 }}
            aria-live="polite"
            className="activityName"
            title={title}
            key={title}
          >
            {title}
          </motion.span>
          {log && (
            <small>
              {active ? (
                <Clock since={live} offset={elapsed} />
              ) : (
                duration(elapsed)
              )}
            </small>
          )}
          <ChevronRight aria-hidden className="activityArrow" size={14} />
          {card && lanes.length > 0 && (
            <span className="swimSummary">
              <span>
                {lanes.slice(0, 6).map((group, i) => {
                  const Glyph = phases[group[0].phase][0];
                  return (
                    <Glyph
                      key={i}
                      aria-hidden
                      style={{ color: laneColors[i] }}
                    />
                  );
                })}
              </span>
              {log?.tools?.length ? tr("Tool calls") : tr("Steps")} ·{" "}
              {log?.tools?.length || steps.length}
            </span>
          )}
        </button>
        <AnimatePresence initial={false}>
          {peek && (
            <motion.div
              key="peek"
              className="thinkingPeek"
              initial={quiet ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              {sources}
              {steps
                .slice(0, -1)
                .filter((s, i) => time(i) >= 250)
                .slice(-3)
                .map((s) => (
                  <motion.div
                    key={s.at + s.phase}
                    initial={quiet ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Check />
                    {s.label || phases[s.phase][1]}
                  </motion.div>
                ))}
            </motion.div>
          )}
          {expanded && (
            <motion.div
              id={panelId}
              key="body"
              className="activityClip"
              initial={quiet ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              <div className="activityBody">
                {sources}
                {log && steps.length > 1 && <Swimlanes log={log} live={live} />}
                {summary && <ResponseUI text={summary} open={openPage} />}
                {log && (
                  <ol className="stepHistory">
                    {executionTimeline(log).map((entry) => {
                      if (entry.kind === "tool") {
                        const { call, index } = entry;
                        const running = active && !call.state;
                        const Glyph = phases[toolPhase(call.name)][0];
                        return (
                          <ToolCall
                            key={"tool-" + index}
                            call={call}
                            icon={<Glyph size={14} aria-hidden />}
                            running={running}
                            retry={
                              index === log.tools!.length - 1
                                ? retryTool
                                : undefined
                            }
                            time={
                              running ? (
                                <Clock
                                  since={live!}
                                  offset={elapsed - call.start}
                                />
                              ) : (
                                duration(call.duration ?? elapsed - call.start)
                              )
                            }
                          />
                        );
                      }
                      const { step, index: i } = entry;
                      const [Symbol, name] = phases[step.phase];
                      const running = active && i === steps.length - 1;
                      if (!running && step.phase === "model" && time(i) < 250)
                        return null;
                      return (
                        <li key={i} data-running={running}>
                          <Symbol aria-hidden size={14} />
                          <span>{step.label ?? name}</span>
                          <small>
                            {running ? (
                              <Clock since={live} offset={elapsed - step.at} />
                            ) : (
                              duration(time(i))
                            )}
                          </small>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {log?.diagnostics && (
                  <details>
                    <summary>{tr("Technical details")}</summary>
                    <p>
                      {log.diagnostics.stage} {log.diagnostics.schema}
                    </p>
                    {log.diagnostics.details.map((line, i) => (
                      <blockquote key={i}>{line}</blockquote>
                    ))}
                    {log.diagnostics.calls.map((call, i) => (
                      <p key={i}>
                        {call.stage} · {call.model} · {call.finish} ·{" "}
                        {duration(call.elapsedMs ?? 0)} /{" "}
                        {duration(call.timeoutMs)} · {call.tokens ?? "–"} /{" "}
                        {call.budget} tokens
                      </p>
                    ))}
                  </details>
                )}
                {excerpts.length > 0 && (
                  <details>
                    <summary>
                      {tr("Relevant excerpts")} · {excerpts.length}
                    </summary>
                    {excerpts.map((s, i) => (
                      <blockquote key={i}>{s}</blockquote>
                    ))}
                  </details>
                )}
                {log && (
                  <footer>
                    <span>{log.model}</span>
                    {effort && effort !== "auto" && (
                      <span>
                        {tr("Reasoning effort:")}{" "}
                        {effort === "high"
                          ? tr("High")
                          : effort === "medium"
                            ? tr("Medium")
                            : tr("Low")}
                      </span>
                    )}
                    {!active && (
                      <span>
                        {reasoned ? tr("Reasoning") : tr("Total")} ·{" "}
                        {duration(reasoned ? thinking : elapsed)}
                      </span>
                    )}
                  </footer>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
