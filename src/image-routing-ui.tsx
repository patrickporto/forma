import { useState } from "react";

import type { ImageRouting, ImageCatalog, ImageRule } from "./image-options";
import { tr } from "./i18n";

type Model = ImageCatalog["models"][number];
const empty = (model: string): ImageRule => ({ model, context: "", loras: [] });
function Adapters({
  model,
  rule,
  update,
}: {
  model: Model;
  rule: ImageRule;
  update: (rule: ImageRule) => void;
}) {
  const [query, search] = useState("");
  if (!model.loras.length)
    return <small>{tr("No matching LoRAs found.")}</small>;
  const set = (loras: ImageRule["loras"]) => update({ ...rule, loras });
  return (
    <div className="routeStyles">
      <strong>
        {tr("Automatic LoRAs")} · {rule.loras.length}
      </strong>
      <small>{tr("Up to four matching LoRAs can run together.")}</small>
      {model.loras.length > 6 && (
        <input
          type="search"
          placeholder={tr("Search LoRAs")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {model.loras
        .filter(
          (n) =>
            n.toLowerCase().includes(query.toLowerCase()) ||
            rule.loras.some((l) => l.name === n),
        )
        .map((name) => {
          const item = rule.loras.find((l) => l.name === name);
          const patch = (change: Partial<NonNullable<typeof item>>) =>
            set(rule.loras.map((l) => (l === item ? { ...l, ...change } : l)));
          return (
            <div key={name} className="routeAdapter">
              <label>
                <input
                  type="checkbox"
                  checked={!!item}
                  disabled={!item && rule.loras.length >= 32}
                  onChange={() =>
                    set(
                      item
                        ? rule.loras.filter((l) => l !== item)
                        : [...rule.loras, { name, strength: 0.8, context: "" }],
                    )
                  }
                />
                {name
                  .split("/")
                  .pop()
                  ?.replace(/\.safetensors$/i, "")}
              </label>
              {item && (
                <>
                  <textarea
                    required
                    maxLength={400}
                    aria-label={tr("When to use this LoRA") + " · " + name}
                    placeholder={tr("When to use this LoRA")}
                    value={item.context}
                    onChange={(e) => patch({ context: e.target.value })}
                  />
                  <label>
                    {tr("Strength")}
                    <input
                      type="range"
                      min="-2"
                      max="2"
                      step=".05"
                      value={item.strength}
                      onChange={(e) =>
                        patch({ strength: Number(e.target.value) })
                      }
                    />
                    <output>{item.strength.toFixed(2)}</output>
                  </label>
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}

export function RoutingSettings({
  data,
  panel,
  close,
}: {
  panel: "generate" | "edit";
  close: () => void;
  data: ImageCatalog & { routing: ImageRouting };
}) {
  const edit = panel === "edit";
  const [draft, set] = useState(data.routing);
  const [error, report] = useState("");
  const [saving, busy] = useState(false);
  const { generation, editing } = draft;
  const editor = data.models.find((m) => m.id === editing?.model);

  async function save() {
    busy(true);
    report("");
    try {
      const res = await fetch("/image-routing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) throw Error(await res.text());
      window.dispatchEvent(new Event("image-default"));
      close();
    } catch (e) {
      report((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <div className="routeDialog">
      <p>
        {edit
          ? tr(
              "Used when changing an existing image. Only compatible models are listed.",
            )
          : tr(
              "Choose models by request. For example, use Krea 2 for anime illustrations.",
            )}
      </p>

      <div className="imagePrefBody">
        <div className="imagePrefActions">
          <button disabled={saving} onClick={close}>
            {tr("Cancel")}
          </button>
          <button
            className="dark"
            disabled={
              saving ||
              (editing?.kreaEdit?.boost !== undefined &&
                (editing.kreaEdit.boost < 0 || editing.kreaEdit.boost > 8)) ||
              generation.some((r) => !r.context.trim()) ||
              [...generation, editing].some((r) =>
                r?.loras.some((l) => !l.context.trim()),
              )
            }
            onClick={save}
          >
            {tr("Save")}
          </button>
        </div>
        {edit ? (
          <>
            <select
              aria-label={tr("Editing model")}
              value={editing?.model ?? ""}
              onChange={(e) =>
                set({
                  ...draft,
                  editing: e.target.value ? empty(e.target.value) : null,
                })
              }
            >
              <option value="">{tr("Instance default")}</option>
              {data.models
                .filter((m) => m.family !== "krea2" || m.kreaEdit)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.id}
                  </option>
                ))}
            </select>
            {editor?.kreaEdit && editing && (
              <>
                <label>
                  {tr("Edit mode")}
                  <select
                    value={editing.kreaEdit?.mode ?? "auto"}
                    onChange={(e) =>
                      set({
                        ...draft,
                        editing: {
                          ...editing,
                          kreaEdit: {
                            ...editing.kreaEdit,
                            mode: e.target.value as
                              "auto" | "general" | "identity",
                          },
                        },
                      })
                    }
                  >
                    <option value="auto">{tr("Auto")}</option>
                    {editor.kreaEdit.general && (
                      <option value="general">General Edit V2</option>
                    )}
                    {editor.kreaEdit.identity && (
                      <option value="identity">Identity Edit V2</option>
                    )}
                  </select>
                </label>
                <label>
                  {tr("Reference fidelity")}
                  <input
                    type="number"
                    min={0}
                    max={8}
                    step={0.25}
                    placeholder={tr("Auto")}
                    value={editing.kreaEdit?.boost ?? ""}
                    onChange={(e) =>
                      set({
                        ...draft,
                        editing: {
                          ...editing,
                          kreaEdit: {
                            mode: editing.kreaEdit?.mode ?? "auto",
                            boost:
                              e.target.value === ""
                                ? undefined
                                : e.target.valueAsNumber,
                          },
                        },
                      })
                    }
                  />
                </label>
                <small>
                  {tr(
                    "Higher values preserve more detail. Defaults are 4 for General and 2 for Identity.",
                  )}
                </small>
              </>
            )}
            {editor && editing && (
              <Adapters
                key={editor.id}
                model={editor}
                rule={editing}
                update={(editing) => set({ ...draft, editing })}
              />
            )}
          </>
        ) : (
          <>
            <small>
              {tr(
                "Select a model and describe when to use it. Clear all selections to turn off rules.",
              )}
            </small>
            {data.models.map((m) => {
              const rule = generation.find((r) => r.model === m.id);
              const update = (next: ImageRule) =>
                set({
                  ...draft,
                  generation: generation.map((r) => (r === rule ? next : r)),
                });
              return (
                <div className="routeModel" key={m.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!rule}
                      disabled={!rule && generation.length >= 12}
                      onChange={() =>
                        set({
                          ...draft,
                          generation: rule
                            ? generation.filter((r) => r !== rule)
                            : [...generation, empty(m.id)],
                        })
                      }
                    />
                    <span>
                      {m.label}
                      {data.models.filter((x) => x.label === m.label).length >
                        1 && <small>{m.id}</small>}
                    </span>
                  </label>
                  {rule && (
                    <>
                      <textarea
                        required
                        maxLength={400}
                        value={rule.context}
                        placeholder={tr(
                          "Example: anime, manga and cel shading",
                        )}
                        aria-label={
                          tr("When to use this model") + " · " + m.label
                        }
                        onChange={(e) =>
                          update({ ...rule, context: e.target.value })
                        }
                      />
                      <Adapters model={m} rule={rule} update={update} />
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
        {error && <small role="alert">{error}</small>}
        {generation.some((r) => !r.context.trim()) ||
        [...generation, editing].some((r) =>
          r?.loras.some((l) => !l.context.trim()),
        ) ? (
          <small role="status">
            {tr(
              "Describe when to use each selected model and LoRA before saving.",
            )}
          </small>
        ) : null}
      </div>
    </div>
  );
}
