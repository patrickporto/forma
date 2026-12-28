import {MemoryActivity} from "./memory-activity";
import {
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  LoaderCircle,
  Clock3,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { type TraceCall } from "./answer-activity";
import { tr } from "./i18n";


export function toolTitle(name: string) {
  switch (name) {
    case "generate_image":return tr("Create image")
    case "edit_image":return tr("Edit image")
    case "upscale_image":return tr("Upscale")
    case "extract_frame":return tr("Save frame")
    case "web_search":
      return tr("Web search");
    case "retrieve_sources":
      return tr("Retrieved sources");
    case "memory_lookup":
      return tr("Memory consulted");
    case "memory_saved":
      return tr("Memory updated");
    case "render_video":
      return tr("Video generation");
    case "generate_music":
      return tr("Generate music");
    case "save_page":
      return tr("Website");
    case "save_persona": return tr("Persona");
    case "save_presentation": return tr("Presentation");
    case "save_whiteboard": return tr("Whiteboard");
    case "save_tasks":return tr("List");
    case "save_spreadsheet": return tr("Spreadsheet");
    case "save_document":
      return tr("Document");
    case "generate_storyboard":
      return tr("Storyboard");
    case "render_timeline":
      return tr("Timeline");
    case "render_ui":
      return tr("Interactive response");
    case "ask_user":
    case "ask_choices":
      return tr("Choices");
    case "show_data":
      return tr("Data visualization");
    default:
      return name.includes("/")
        ? "MCP · " + name.replace("/", " / ")
        : name.replaceAll("_", " ");
  }
}
function preview(json?: string) {
  try {
    return JSON.parse(json || "{}") ?? {};
  } catch {
    return {};
  }
}
export function ToolCall({
  call,
  running,
  retry,
  time,
  icon,
}: {
  call: TraceCall;
  running: boolean;
  retry?: () => void;
  time: ReactNode;
  icon: ReactNode;
}) {
  const [open, set] = useState(false);
  const result = preview(call.result);
  const job = call.job;
  const failed =
    job?.status === "failed" ||
    call.state === "error" ||
    (!running && !call.state);
  const progress = job?.progress;
  running =
    running ||
    !!(job && ["running", "rendering", "export"].includes(job.status));
  const queued = ["queued", "text", "rendering", "export"].includes(
    job?.status ?? result.status,
  );
  const Status = running
    ? LoaderCircle
    : failed
      ? AlertCircle
      : queued
        ? Clock3
        : CheckCircle2;
  const count = call.memories?.length ?? result.sources?.length ?? result.matches;
  return (
    <li className="traceCall" data-running={running}>
      {icon}
      <details
        onToggle={(e) => set(e.currentTarget.open)}
        data-state={running ? "running" : failed ? "error" : "done"}
      >
        <summary>
          <Status
            size={15}
            aria-label={tr(
              running
                ? "Running"
                : failed
                  ? "Failed"
                  : queued
                    ? "Queued"
                    : "Completed",
            )}
          />
          <span>
            {toolTitle(call.name)}
            {call.mcp?.method && <small className="traceModel">{[
              call.mcp.method,
              call.mcp.stdio ? "stdio" : call.mcp.http ? "HTTP " + call.mcp.http : running ? null : tr("No HTTP response"),
              call.mcp.timeout ? tr("Timed out") : call.mcp.rejected ? tr("Tool rejected request") : call.mcp.rpc ? "JSON-RPC " + call.mcp.rpc : null,
            ].filter(Boolean).join(" · ")}</small>}
            {job?.model && <small className="traceModel">{job.model.replace(/\.safetensors$/i, "")}</small>}
            {typeof count === "number" ? " · " + count : ""}
          </span>
          <small>{running && progress != null ? progress + "%" : time}</small>
          <ChevronRight size={14} />
        </summary>
        {open && (
          <div className="traceDetails">
            {call.name==="memory_lookup" && <MemoryActivity refs={call.memories}/>}
            {job?.model && <><small>{tr("Image model")}</small><code>{job.model}</code></>}
            {job?.seed != null && <small>{tr("Seed")} · {job.seed}</small>}
            {job?.renderMs != null && <small>{tr("Rendering")} · {(job.renderMs / 1000).toFixed(1)} s</small>}
              {call.args && (
                <>
                  <small>{tr("Arguments")}</small>
                  <pre><code>{call.args}</code></pre>
                </>
              )}
            {Array.isArray(result.sources)&&<ul>{result.sources.slice(0,8).map((title:unknown,i:number)=>typeof title==="string"&&<li key={i}>{title}</li>)}</ul>}
            {Array.isArray(result.titles)&&<ul>{result.titles.slice(0,8).map((title:unknown,i:number)=>typeof title==="string"&&<li key={i}>{title}</li>)}</ul>}
            {running && job && (
              <progress
                aria-label={tr("Rendering")}
                value={progress}
                max={100}
              />
            )}
            {!running && queued && <small>{tr("Queued")}</small>}
            {job?.status === "done" && <small>{tr("Completed")}</small>}
            {failed && <p>{tr("Response interrupted")}</p>}
            {failed && retry && (
              <button className="pill" onClick={retry}>
                {tr("Retry response")}
              </button>
            )}
            <details>
              <summary>{tr("Technical details")}</summary>
              <code>{call.name}</code>
              {call.result && (
                <>
                  <small>{tr("Result")}</small>
                  <pre><code>{call.result}</code></pre>
                </>
              )}
            </details>
          </div>
        )}
      </details>
    </li>
  );
}
