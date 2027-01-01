import { tr } from "./i18n";

const guidance = [
  "Could not load ComfyUI models.",
  "Model or LoRA unavailable. Review your image settings.",
  "Image tool unavailable",
  "This MCP tool is not enabled. Check the server and tool in Settings.",
  "Provide the exact MCP arguments as a JSON object. Use {} for no arguments.",
  "This action was already attempted. Check the MCP server before sending a new request.",
  "The MCP tool rejected the request. Check its arguments.",
  "Use /mcp server/tool followed by a request or JSON arguments.",
  "Select a page to update.",
  "Select an HTML page.",
  "Open the site you want to edit.",
  "Describe the site or the change you want.",
  "No web results found.",
  "Select a document",
  "Select an image",
  "Mark an area on the canvas",
  "Outdated version. Open the latest version.",
] as const;

export type Failure =
  | "site"
  | "document"
  | "mcp"
  | "timeout"
  | "empty"
  | "capacity"
  | "credentials"
  | "length"
  | "context"
  | "tool"
  | "unavailable"
  | "unknown"
  | (typeof guidance)[number];

export function classifyFailure(error: unknown, timedOut = false): Failure {
  const e = error as {
    statusCode?: number;
    message?: string;
    name?: string;
    lastError?: unknown;
  } | null;
  const message = String(e?.message ?? error);
  if (
    timedOut ||
    e?.name === "TimeoutError" ||
    [408, 504].includes(e?.statusCode ?? 0) ||
    /timed? ?out|timeout/i.test(message)
  )
    return "timeout";
  if (e?.lastError && e.lastError !== error)
    return classifyFailure(e.lastError);
  const action = guidance.find((key) => message === tr(key));
  if (action) return action;
  if (e?.statusCode === 429) return "capacity";
  if (e?.statusCode === 401 || e?.statusCode === 403) return "credentials";
  if (
    /context[_ ]length|context window|too many input tokens|maximum context/i.test(
      message,
    )
  )
    return "context";
  if (
    /returned no content|não retornou conteúdo|no output generated/i.test(
      message,
    )
  )
    return "empty";
  if (
    message === tr("Invalid tool arguments") ||
    message === tr("Incomplete data")
  )
    return "tool";
  if (
    (e?.statusCode ?? 0) >= 500 ||
    /ECONN|fetch failed|connection refused/i.test(message)
  )
    return "unavailable";
  return "unknown";
}

export function failureHint(code: Failure) {
  switch (code) {
    case "Could not load ComfyUI models.":
      return tr("ComfyUI did not return the model list. Wait a moment and retry the response.");
    case "site":
      return tr(
        "The page still has validation errors. No version was saved. Open the activity for details.",
      );
    case "document":
      return tr(
        "The document could not be validated. Check the activity and retry with a smaller edit.",
      );
    case "mcp":
      return tr(
        "MCP request failed. See response activity for details.",
      );
    case "timeout":
      return tr(
        "The model ran out of time. Try a smaller change or choose another model.",
      );
    case "empty":
      return tr(
        "The model sent an empty response. Try again or choose another model.",
      );
    case "capacity":
      return tr("The model is busy. Wait a moment before trying again.");
    case "credentials":
      return tr(
        "The provider refused access. Ask the administrator to check the model settings.",
      );
    case "context":
      return tr(
        "This conversation exceeds the model’s context window. Start a new chat or choose a model with a larger context.",
      );
    case "length":
      return tr(
        "The response reached the output limit. Ask for one section at a time.",
      );
    case "tool":
      return tr(
        "The model returned incomplete instructions. Try asking for one change at a time.",
      );
    case "unavailable":
      return tr(
        "The model is unavailable. Try again shortly or choose another model.",
      );
    case "unknown":
      return tr(
        "The response could not be completed. Try again or rephrase your request.",
      );
    default:
      return guidance.includes(code) ? tr(code) : tr("Response interrupted");
  }
}

// Older turns appended the provider exception directly to the visible answer.
export function legacyFailure(body: string, elapsed: number) {
  const marker = /(?:Chat failed\.|Falha na conversa\.)\s*/.exec(body);
  const reason = marker ? body.slice(marker.index) : body;
  const code = classifyFailure(reason);
  return {
    text: marker ? body.slice(0, marker.index).trimEnd() : "",
    code: code === "empty" && elapsed >= 240000 ? ("timeout" as const) : code,
  };
}
