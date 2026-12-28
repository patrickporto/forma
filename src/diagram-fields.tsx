import { parseFlow, mermaid } from "./diagram";
import { useState } from "react";
export function DiagramFields({
  code,
  change,
  pt,
  only,
}: {
  code: string;
  change: (code: string) => void;
  pt: boolean;
  only?: string;
}) {
  const graph = parseFlow(code);
  if (!graph) return null;
  return (
    <div className="diagramFields">
      {!only && (
        <label>
          {pt ? "Direção" : "Direction"}
          <select
            value={graph.direction}
            onChange={(e) =>
              change(
                mermaid({
                  ...graph,
                  direction: e.target.value as typeof graph.direction,
                }),
              )
            }
          >
            {Object.entries(
              pt
                ? { LR: "Direita", TD: "Baixo", RL: "Esquerda", BT: "Cima" }
                : { LR: "Right", TD: "Down", RL: "Left", BT: "Up" },
            ).map(([v, k]) => (
              <option key={v} value={v}>
                {k}
              </option>
            ))}
          </select>
        </label>
      )}
      {graph.nodes
        .filter((n) => !only || n.id === only)
        .map((n) => (
          <NodeField
            key={n.id + n.label}
            id={n.id}
            label={n.label}
            apply={(value) => {
              n.label = value;
              change(mermaid(graph));
            }}
          />
        ))}
    </div>
  );
}
function NodeField({
  id,
  label,
  apply,
}: {
  id: string;
  label: string;
  apply: (v: string) => void;
}) {
  const [value, set] = useState(label);
  return (
    <label>
      {id}
      <input
        maxLength={180}
        value={value}
        onChange={(e) => set(e.target.value)}
        onBlur={() => {
          if (value.trim() && value !== label) apply(value.trim());
          else set(label);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") set(label);
        }}
      />
    </label>
  );
}
