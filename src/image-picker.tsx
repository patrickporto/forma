import {CreationPopover,useCreationPopover} from "./creation-popover";
import { RoutingSettings } from "./image-routing-ui";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Pencil,
  Workflow,
  Blocks,
  Check,
  ChevronDown,
  RefreshCw,
  X,
} from "lucide-react";
import { tr } from "./i18n";
import type { ImageCatalog, ImageProfile, ImageRouting } from "./image-options";
type Library = ImageCatalog & {
  profile: ImageProfile | null;
  routing?: ImageRouting;
  automatic: boolean;
};
const pretty = (file: string) =>
  file
    .split("/")
    .at(-1)!
    .replace(/\.(safetensors|pth|ckpt|pt)$/i, "")
    .replaceAll("_", " ");
async function library(): Promise<Library> {
  const r = await fetch("/image-models");
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
export function ImagePicker({
  presetFor,
  value,
  change,
}: {
  presetFor?: (model:string)=>ImageProfile|undefined;
  value?: ImageProfile;
  change?: (p?: ImageProfile) => void;
}) {
  const pop=useCreationPopover();
  const [data, setData] = useState<Library>(),
    [error, report] = useState(""),
    [saving, save] = useState(false);
  const [profile, select] = useState<ImageProfile>(),
    [query, search] = useState("");
  async function load() {
    report("");
    try {
      setData(await library());
    } catch (e) {
      report((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
    const sync = () => void load();
    window.addEventListener("image-default", sync);
    return () => window.removeEventListener("image-default", sync);
  }, []);
  const automatic = !!change && !value && !!data?.automatic;
  const current = automatic ? undefined : (value ?? data?.profile);
  const active =
    data?.models.find((m) => m.id === current?.model) ?? data?.models[0];
  const selected = data?.models.find((m) => m.id === profile?.model);
  const loras = profile?.loras ?? [];
  async function commit(reset = false) {
    if (!reset && !profile) return;
    if (change && profile) {
      change(profile);
      pop.hide();
      return;
    }
    save(true);
    try {
      const res = await fetch("/image-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? null : profile),
      });
      if (!res.ok) throw Error(await res.text());
      window.dispatchEvent(new Event("image-default"));
      pop.hide();
      navigate(undefined);
    } catch (e) {
      report((e as Error).message);
    } finally {
      save(false);
    }
  }
  const [page, navigate] = useState<"default" | "generate" | "edit">();
  const list = (
    <div className="modelList">
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>{tr("Loading…")}</p>}
      {data && !data.models.length && <p>{tr("No supported models found.")}</p>}
      {data?.models.map((m) => (
        <button
          key={m.id}
          disabled={!!presetFor && !presetFor(m.id)}
          aria-pressed={m.id === selected?.id}
          onClick={() => {
            if (m.id !== selected?.id) {
              select(presetFor?.(m.id) ?? { model: m.id, loras: [] });
              search("");
            }
          }}
        >
          <span>
            <b>{m.label}</b>
            <small>{m.id}</small>
          </span>
          {m.id === selected?.id && <Check />}
        </button>
      ))}
      {selected && (
        <>
          <strong>LoRAs · {loras.length}/4</strong>
          {selected.loras.length ? (
            <>
              <input
                type="search"
                aria-label={tr("Search LoRAs")}
                placeholder={tr("Search LoRAs")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {selected.loras
                .filter(
                  (n) =>
                    loras.some((l) => l.name === n) ||
                    pretty(n).toLowerCase().includes(query.toLowerCase()),
                )
                .map((name) => {
                  const item = loras.find((l) => l.name === name);
                  return (
                    <div className="adapterRow" key={name}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!item}
                          disabled={!item && loras.length >= 4}
                          onChange={() =>
                            select({
                              model: selected.id,
                              loras: item
                                ? loras.filter((l) => l !== item)
                                : [...loras, { name, strength: 0.8 }],
                            })
                          }
                        />
                        {pretty(name)}
                      </label>
                      {item && (
                        <div>
                          <input
                            type="range"
                            aria-label={tr("Strength") + " · " + pretty(name)}
                            min={-2}
                            max={2}
                            step={0.05}
                            value={item.strength}
                            onChange={(e) =>
                              select({
                                model: selected.id,
                                loras: loras.map((l) =>
                                  l === item
                                    ? { name, strength: +e.target.value }
                                    : l,
                                ),
                              })
                            }
                          />
                          <output>{item.strength.toFixed(2)}</output>
                        </div>
                      )}
                    </div>
                  );
                })}
            </>
          ) : (
            <p>{tr("No matching LoRAs found.")}</p>
          )}
        </>
      )}
    </div>
  );
  if (!change)
    return (
      <div className="imagePreferences">
        {!data ? (
          error ? (
            <div role="alert">
              <p>{error}</p>
              <button onClick={load}>
                <RefreshCw />
                {tr("Refresh")}
              </button>
            </div>
          ) : (
            <p>{tr("Loading…")}</p>
          )
        ) : (
          data.routing && (
            <div key={page ?? "overview"} className="imagePage">
              {!page ? (
                <>
                  <p>{tr("Models and LoRAs for everyone on this instance")}</p>
                  {(
                    [
                      [
                        "default",
                        Blocks,
                        tr("Default model"),
                        current
                          ? active?.id === current.model
                            ? active.label
                            : current.model
                          : tr("Instance default"),
                      ],
                      [
                        "generate",
                        Workflow,
                        tr("Automatic selection"),
                        data.routing.generation.length
                          ? data.routing.generation
                              .map(
                                (r) =>
                                  data.models.find((m) => m.id === r.model)
                                    ?.label ?? r.model,
                              )
                              .join(" · ")
                          : tr("Off"),
                      ],
                      [
                        "edit",
                        Pencil,
                        tr("Editing model"),
                        data.models.find(
                          (m) => m.id === data.routing?.editing?.model,
                        )?.label ??
                          data.routing.editing?.model ??
                          tr("Instance default"),
                      ],
                    ] as const
                  ).map(([key, Icon, label, description]) => (
                    <button
                      className="imageNav"
                      key={key}
                      onClick={() => {
                        report("");
                        search("");
                        select(
                          current ??
                            (active
                              ? { model: active.id, loras: [] }
                              : undefined),
                        );
                        navigate(key);
                      }}
                    >
                      <Icon />
                      <span>
                        {label}
                        <small>{description}</small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                  <p>
                    {tr(
                      "A model chosen in chat takes priority. Otherwise, rules are checked first, then the default model is used.",
                    )}
                  </p>
                </>
              ) : (
                <>
                  <button
                    className="imageBack"
                    disabled={saving}
                    onClick={() => navigate(undefined)}
                  >
                    <ArrowLeft />
                    {tr("Image generation")}
                  </button>
                  <h3>
                    {page === "default"
                      ? tr("Default model")
                      : page === "edit"
                        ? tr("Editing model")
                        : tr("Automatic selection")}
                  </h3>
                  {page === "default" ? (
                    <div className="imagePrefBody">
                      <div className="imagePrefActions">
                        <button
                          disabled={saving || !current}
                          onClick={() => commit(true)}
                        >
                          {tr("Use instance default")}
                        </button>
                        <button
                          className="dark"
                          disabled={!selected || saving}
                          onClick={() => commit()}
                        >
                          {tr("Save as default")}
                        </button>
                      </div>
                      <p>
                        {tr(
                          "Selected LoRAs always apply with this default. They adjust the style of the image.",
                        )}
                      </p>
                      {list}
                    </div>
                  ) : (
                    <RoutingSettings
                      data={{ ...data, routing: data.routing }}
                      panel={page}
                      close={() => navigate(undefined)}
                    />
                  )}
                </>
              )}
            </div>
          )
        )}
      </div>
    );
  return (
    <>
      <button
        type="button"
        className="imageModelTrigger"
        aria-label={tr("Image model and LoRAs")}
        aria-haspopup="dialog" aria-expanded={!!pop.anchor} onClick={(e) => {
          search("");
          select(
            current ?? (active ? { model: active.id, loras: [] } : undefined),
          );
          pop.toggle(e.currentTarget);
          void load();
        }}
      >
        <Blocks />
        <span>
          {automatic
            ? tr("Automatic selection")
            : (active?.label ?? tr("Image model"))}
          {current?.loras.length ? " + " + current.loras.length + " LoRA" : ""}
        </span>
        <ChevronDown />
      </button>

      <CreationPopover {...pop} className="modelLibrary" label={tr("Image model and LoRAs")}>
        <section>
          <header>
            <h2>{tr("Image model and LoRAs")}</h2>
            <button onClick={() => void load()} aria-label={tr("Refresh")}>
              <RefreshCw />
            </button>
            <button
              aria-label={tr("Close")}
              onClick={() => pop.hide()}
            >
              <X />
            </button>
          </header>
          {list}
          <footer>
            {!!data?.automatic && (
              <button
                onClick={() => {
                  change(undefined);
                  pop.hide();
                }}
              >
                {tr("Automatic selection")}
              </button>
            )}
            <button
              className="dark"
              disabled={!selected || saving}
              onClick={() => void commit()}
            >
              {tr("Apply")}
            </button>
          </footer>
        </section>
      </CreationPopover>
    </>
  );
}
