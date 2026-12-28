import {readForm} from "./questions";
import { responseText } from "./response-text";
export const messageLimit = 30;
export const messageOverhead = 24;
export const bytesPerToken = 3;
export function choiceContext(body: string) {
  return readForm(body).questions.map(q=>[q.title,...(q.options??[]).map((o,i)=>i+1+". "+o.label)].join("\n")).join("\n");
}
export type ContextRow = {
  id: string;
  body: string;
  status: string;
  image?: string | null;
  activity?: string;
  role?: string;
  doc?: string;
};
export function historyText(r: ContextRow) {
  if((r.status==="ui"||r.status==="data")&&r.body.length>1800){
    const item=JSON.parse(r.body)
    const preview=r.status==="ui"?responseText(item).slice(0,450):JSON.stringify({title:item.title,columns:item.columns,firstRows:item.rows?.slice(0,2)}).slice(0,450)
    return "[Partial preview, use inspect_response id="+r.id+"] "+preview
  }
  return (
    (r.status === "ui"
      ? responseText(JSON.parse(r.body))
      : r.status === "choices"
        ? choiceContext(r.body)
        : r.body) + (r.image ? " [imageId=" + r.image + "]" : "")
  );
}
const encoder = new TextEncoder();
export function estimateHistory(
  rows: ContextRow[],
  through: string | null | undefined,
  summaryBytes: number,
  limit: number,
) {
  const entries: {
    id: string;
    label: string;
    content?: string;
    kind: "user" | "assistant" | "tool" | "summary";
    tokens: number;
  }[] = [];
  let bytes = summaryBytes,
    count = 0,
    lastInput: number | undefined;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.id === through) break;
    if (
      !["done", "data", "choices", "ui", "stopped"].includes(row.status) ||
      (row.status === "stopped" && !row.body)
    )
      continue;
    if (lastInput === undefined && row.activity) {
      try {
        const n = JSON.parse(row.activity).inputTokens;
        if (Number.isFinite(n)) lastInput = n;
      } catch {}
    }
    let text = row.body;
    try {
      text = historyText(row);
    } catch {}
    const prior = Math.ceil(bytes / bytesPerToken);
    bytes += encoder.encode(text).length + messageOverhead;
    entries.push({
      id: row.id,
      label: text.slice(0, 180),
      content: text,
      kind:
        row.role === "user"
          ? "user"
          : row.doc ||
              row.image ||
              ["ui", "choices", "data"].includes(row.status)
            ? "tool"
            : "assistant",
      tokens: Math.ceil(bytes / bytesPerToken) - prior,
    });
    count++;
  }
  const used = Math.ceil(bytes / bytesPerToken);
  return {
    entries: entries.reverse(),
    used,
    count,
    lastInput,
    pending: count > messageLimit || used > limit,
    summary: Math.ceil(summaryBytes / bytesPerToken),
  };
}
