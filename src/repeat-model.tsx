import { useEffect, useState } from "react";
import { repeatModels, type ImageCatalog } from "./image-options";
import type { Task } from "./images";
import { tr } from "./i18n";

export type RepeatChoice = { model?: string; replacements?: string[] };

function styleKey(name: string) {
  return name
    .split(/[\\/]/)
    .pop()!
    .toLowerCase()
    .replace(/\.safetensors$/, "")
    .replace(
      /qwen[-_ ]?(?:image[-_ ]?)?2[._]1|krea[-_ ]?2(?:[-_ ]?turbo)?|sdxl/g,
      "",
    )
    .replace(/[_. -]/g, "");
}

export function RepeatModel({
  task,
  value,
  change,
  models,
}: {
  task: Task;
  value: RepeatChoice;
  change: (choice: RepeatChoice) => void;
  models?: ImageCatalog["models"];
}) {
  const [loaded, setLoaded] = useState<ImageCatalog["models"]>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (models) return;
    const controller = new AbortController();
    fetch("/image-models", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setLoaded((await r.json()).models);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [models]);
  const list = models ?? loaded ?? [];
  const original = task.profile?.model ?? task.executedModel;
  const name = list.find((m) => m.id === original)?.label ?? original;
  const source = task.profile?.loras ?? [];
  const available = list.find((m) => m.id === value.model)?.loras ?? [];
  const picks = value.replacements ?? [];
  return (
    <div className="repeatModel">
      <label className="repeatModel">
        {tr("Image model")}
        <select
          value={value.model ?? ""}
          onChange={(e) => {
            const model = e.target.value;
            const target = list.find((m) => m.id === model);
            change(
              target
                ? {
                    model,
                    replacements: source.map((l) =>
                      target.loras.includes(l.name) ? l.name : "",
                    ),
                  }
                : {},
            );
          }}
        >
          <option value="">
            {tr("Original model")}
            {name && " · " + name}
          </option>
          {repeatModels(task, list).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        {failed && (
          <small role="alert">{tr("Could not load ComfyUI models.")}</small>
        )}
      </label>
      {value.model && source.length > 0 && (
        <>
          <small>
            {tr(
              "Suggestions use filenames only. Check the style before replacing a LoRA.",
            )}
          </small>
          {source.map(({ name, strength }, i) => {
            const key = styleKey(name);
            return (
              <label key={name} className="repeatModel">
                <small>
                  {name} · {strength}×
                </small>
                <select
                  value={picks[i] ?? ""}
                  onChange={(e) =>
                    change({
                      ...value,
                      replacements: picks.map((v, j) =>
                        j === i ? e.target.value : v,
                      ),
                    })
                  }
                >
                  <option value="">{tr("Skip this LoRA")}</option>
                  {available.map((n) => (
                    <option
                      key={n}
                      value={n}
                      disabled={picks.includes(n) && picks[i] !== n}
                    >
                      {n !== name && key.length >= 3 && styleKey(n) === key
                        ? tr("Similar name") + " · "
                        : ""}
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </>
      )}
    </div>
  );
}
