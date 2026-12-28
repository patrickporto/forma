import { mermaid } from "./diagram";
import type { UIBlock } from "./ui-schema";
export type UIResponse = {
  intro?: string;
  blocks: UIBlock[];
  checked?: Record<string, boolean>;
};
export function responseText(ui: UIResponse, forIndex = false) {
  return [
    ui.intro,
    ...ui.blocks.map((b, i) => {
      switch (b.type) {
        case "markdown":
          return b.text;
        case "metrics":
          return b.items
            .map((m) => [m.label, m.value, m.note].filter(Boolean).join(" · "))
            .join("\n");
        case "comparison":
          return [
            b.title,
            ...b.criteria.map(
              (c) =>
                c.label +
                " — " +
                b.options
                  .map((name, i) => name + " (" + c.values[i] + ")")
                  .join(", "),
            ),
          ].join("\n");
        case "timeline":
        case "checklist":
          return [
            b.title,
            ...b.items.map((v, j) => {
              const item =
                typeof v === "string"
                  ? v
                  : [v.when, v.label, v.detail].filter(Boolean).join(" · ");
              return forIndex
                ? item
                : "- [" + (ui.checked?.[i + "-" + j] ? "x" : " ") + "] " + item;
            }),
          ].join("\n");
        case "details":
          return [b.title, ...b.items.map((m) => m.label + "\n" + m.text)].join(
            "\n",
          );
        case "flow":
          return b.title + "\n```mermaid\n" + mermaid(b.graph) + "\n```";
        case "diagram":
          return b.title + "\n```mermaid\n" + b.code + "\n```";
        case "data":
          return [
            b.data.title,
            b.data.columns.join(" | "),
            ...b.data.rows.map((r) => r.join(" | ")),
            b.data.unit,
            b.data.insight,
            b.data.source,
          ]
            .filter(Boolean)
            .join("\n");
        case "suggestions":
          return "";
      }
    }),
  ]
    .filter(Boolean)
    .join("\n\n");
}
