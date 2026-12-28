import type { Failure } from "./response-failure";
export type Phase =
  | "music"
  | "video"
  | "memory"
  | "retrieval"
  | "mcp"
  | "context"
  | "search"
  | "model"
  | "reasoning"
  | "writing"
  | "site"
  | "document"
  | "slides"
  | "whiteboard"
  | "todo"
  | "sheet"
  | "persona"
  | "image"
  | "chart"
  | "interactive"
  | "choices";
export type Step = { phase: Phase; at: number; label?: string };
export type ActivityLog = {
  waiting?: boolean;
  tools?: {
    name: string;
    memories?: { id: string; updated: number }[];
    start: number;
    duration?: number;
    job?: { status: string; progress?: number; seed?: number; model?: string; renderMs?: number };
    args?: string;
    result?: string;
    mcp?: { stdio?:boolean; method?: string; http?: number; timeout?: boolean; rejected?: boolean; rpc?: number };
    state?: "done" | "error";
  }[];

  references?: { title: string; url?: string }[];
  model: string;
  effort?: string;
  steps: Step[];
  elapsed: number;
  inputTokens?: number;
  diagnostics?: {
    stage: string;
    schema?: string;
    details: string[];
    calls: {
      stage: string;
      model: string;
      budget: number;
      timeoutMs: number;
      finish?: string;
      tokens?: number;
      textChars?: number;
      reasoningTokens?: number;
      elapsedMs?: number;
    }[];
  };
  failed?: boolean;
  failure?: Failure;
};

export function activityLog(model: string, now = () => performance.now()) {
  const start = now();
  const log: ActivityLog = {
    model,
    steps: [{ phase: "context", at: 0 }],
    elapsed: 0,
  };
  function snapshot() {
    return {
      ...log,
      steps: [...log.steps],
      ...(log.tools ? { tools: log.tools.map((t) => ({ ...t })) } : {}),
      elapsed: Math.round(now() - start),
    };
  }
  function enter(phase: Phase, label?: string) {
    const previous = log.steps.at(-1);
    if (previous?.phase === phase && previous.label === label) return;
    if (log.steps.length >= 48) return;
    log.steps.push({ phase, label, at: Math.round(now() - start) });
    return snapshot();
  }
  return { log, enter, snapshot };
}

export function toolPhase(name: string): Phase {
  if (name.includes("/")) return "mcp";
  switch (name) {
    case "web_search":
      return "search";
    case "memory_lookup":
    case "memory_saved":
      return "memory";
    case "retrieve_sources":
      return "retrieval";
    case "generate_music":
      return "music";
    case "render_timeline":
    case "generate_storyboard":
    case "extract_frame":
    case "render_video":
      return "video";
    case "save_page":
      return "site";
    case "save_persona": return "persona";
    case "save_presentation": return "slides";
    case "save_whiteboard": return "whiteboard";
    case "save_tasks":return "todo";
    case "save_spreadsheet":
      return "sheet";
    case "save_document":
      return "document";
    case "show_data":
      return "chart";
    case "ask_user":
    case "ask_choices":
      return "choices";
    case "render_ui":
      return "interactive";
    default:
      return "image";
  }
}

// Only accept a leading, explicitly public explanation. Do not treat HTML details in the answer as metadata.
export function publicAnswer(input: string) {
  let text = input.trimStart(),
    summary = "";
  while (text.startsWith("<")) {
    const tag = /^<(think|thinking|reasoning|summary)>/i.exec(text);
    if (!tag) {
      if (
        /^<\w*$/i.test(text) &&
        ["<think>", "<thinking>", "<reasoning>", "<summary>"].some((prefix) =>
          prefix.startsWith(text.toLowerCase()),
        )
      )
        return { text: "", summary };
      break;
    }
    const name = tag[1].toLowerCase();
    const end = text.toLowerCase().indexOf("</" + name + ">");
    if (end < 0) return { text: "", summary };
    if (name === "summary") {
      const value = text.slice(tag[0].length, end).trim();
      if (value.length <= 1000 && !/[<>]/.test(value)) summary = value;
    }
    text = text.slice(end + name.length + 3).trimStart();
  }
  return { text, summary };
}

export function toolPreview(input: unknown) {
  const json = JSON.stringify(
    input,
    (key, value) => {
      if (
        /password|authorization|token|secret|api.?key|cookie|credential/i.test(
          key,
        )
      )
        return "[redacted]";
      if (typeof value === "string")
        return value
          .replace(/Bearer [^\s"]+/gi, "Bearer [redacted]")
          .slice(0, 900);
      return value;
    },
    2,
  );
  if (!json) return;
  return json.length > 3500
    ? JSON.stringify({ preview: json.slice(0, 3200) + "…" }, null, 2)
    : json;
}

export type TraceCall = NonNullable<ActivityLog["tools"]>[number];
export function executionTimeline(log: ActivityLog) {
  const calls = log.tools ?? [];
  const phases = log.steps.flatMap((step, index) => {
    // A tool transition immediately following its call is one event, not two.
    if (
      calls.some(
        (call) =>
          step.at >= call.start &&
          step.at - call.start < 100 &&
          step.phase === toolPhase(call.name) &&
          (!step.label || step.phase === "mcp"),
      )
    )
      return [];
    return [{ kind: "step" as const, at: step.at, index, step }];
  });
  return [
    ...phases,
    ...calls.map((call, index) => ({
      kind: "tool" as const,
      at: call.start,
      index,
      call,
    })),
  ].sort((a, b) => a.at - b.at);
}
