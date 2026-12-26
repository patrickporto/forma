import { useEffect, useRef, useState } from "react";
import { Palette, Plus, Trash2, Star, X, Check, Camera } from "lucide-react";
import { tr } from "./i18n";
import {
  ratios,
  styles,
  type ImageCatalog,
  type ImageOptions,
  type ImageProfile,
} from "./image-options";
import { blend, type StylePreset, type PresetRef } from "./style-presets";
import type { Task } from "./images";
import "./style-ui.css";

export const styleLabels: Record<ImageOptions["style"], string> = {
  auto: tr("Automatic selection"),
  photography: tr("Photography"),
  illustration: tr("Illustration"),
  watercolor: tr("Watercolor"),
  render3d: tr("3D art"),
  cinematic: tr("Cinematic"),
  pixelArt: "Pixel art",
};
const empty: StylePreset = {
  name: "",
  id: "",
  version: 0,
  shared: false,
  description: "",
  keywords: "",
  prompt: "",
  cover: "",
  profiles: [],
  ratio: "",
  baseStyle: "auto",
};
export type StyleDraft = {
  refId?: PresetRef;
  parent?: string | null;
  image?: string;
  recipe?: Task;
  shared?: boolean;
};
async function api(path: string, options?: RequestInit) {
  const res = await fetch(path, options);
  if (!res.ok) throw Error(await res.text());
  return res.json();
}
export function useStyles() {
  const [items, set] = useState<StylePreset[]>([]);
  useEffect(() => {
    let active = true;
    const load = () =>
      api("/image-styles")
        .then((list) => {
          if (active) set(list);
        })
        .catch(() => {});
    void load();
    window.addEventListener("styles-updated", load);
    return () => {
      active = false;
      window.removeEventListener("styles-updated", load);
    };
  }, []);
  return items;
}
async function thumbnail(blob: Blob) {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = 320;
  const scale = Math.max(420 / image.width, 320 / image.height);
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      (420 - image.width * scale) / 2,
      (320 - image.height * scale) / 2,
      image.width * scale,
      image.height * scale,
    );
  image.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}
export function StyleEditor({
  draft,
  close,
}: {
  draft: StyleDraft;
  close: () => void;
}) {
  const [item, set] = useState({ ...empty, shared: !!draft.shared });
  const [models, load] = useState<ImageCatalog["models"]>([]);
  const [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [preview, describe] = useState(""),
    [confirm, remove] = useState(false);
  const [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const patch = (value: Partial<StylePreset>) =>
    set((prev) => ({ ...prev, ...value }));
  const [revision, selectRevision] = useState(draft.refId?.version);
  const signal = useRef(new AbortController());
  useEffect(() => {
    dialog.current?.showModal();
    const ctrl = (signal.current = new AbortController());
    async function init() {
      const catalog: ImageCatalog = await api("/image-models");
      load(catalog.models);
      const ref = draft.refId;
      if (ref) {
        const selected = await api(
          "/image-styles/" + ref.id + "/" + ref.version,
        );
        const current: StylePreset[] = await api("/image-styles");
        set({
          ...selected,
          version: current.find((p) => p.id === ref.id)?.version ?? ref.version,
        });
      } else {
        const profile = draft.recipe?.profile;
        const model = catalog.models.find(
          (m) => m.id === draft.recipe?.executedModel,
        );
        patch({
          profiles: profile
            ? [profile]
            : model
              ? [{ model: model.id, loras: [] }]
              : [],
          ratio: ratios.find((r) => r === draft.recipe?.aspectRatio) ?? "",
        });
        if (draft.image)
          patch({
            cover: await thumbnail(
              await (await fetch("/image/" + draft.image)).blob(),
            ),
          });
      }
    }
    void init()
      .catch((e) => fail(e.message))
      .finally(() => wait(false));
    return () => ctrl.abort();
  }, []);
  async function run(action: "save" | "preview" | "delete") {
    wait(true);
    fail("");
    try {
      if (action === "preview") {
        const result = await api("/image-styles/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: signal.current.signal,
          body: JSON.stringify({
            profile: item.profiles[0],
            prompt: [preview, item.prompt].filter(Boolean).join(", "),
          }),
        });
        patch({ cover: result.cover });
        return;
      }
      if (action === "delete")
        await api("/image-styles/" + item.id, { method: "DELETE" });
      else
        await api("/image-styles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...item,
            id: item.id || undefined,
            parent: draft.parent,
          }),
        });
      window.dispatchEvent(new Event("styles-updated"));
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function update(profile: ImageProfile) {
    patch({
      profiles: item.profiles.map((p) =>
        p.model === profile.model ? profile : p,
      ),
    });
  }
  const body = (
    <div className="presetEditor">
      <div className="presetHead">
        <Palette size={18} />
        <strong>{item.id ? item.name : tr("New style")}</strong>
        {draft.refId &&
          (item.version > 1 ? (
            <select
              aria-label={tr("Version history")}
              disabled={busy}
              value={revision}
              onChange={async (e) => {
                const version = +e.target.value;
                wait(true);
                try {
                  const previous = await api(
                    "/image-styles/" + item.id + "/" + version,
                  );
                  set({ ...previous, version: item.version });
                  selectRevision(version);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            >
              {Array.from({ length: item.version }, (_, index) => (
                <option key={index} value={item.version - index}>
                  v{item.version - index}
                </option>
              ))}
            </select>
          ) : (
            <small>v{draft.refId.version}</small>
          ))}
        <button
          className="dark"
          disabled={busy || !item.profiles.length || !item.name.trim()}
          onClick={() => run("save")}
        >
          {tr("Save version")}
        </button>
        <button aria-label={tr("Close")} onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="presetBody">
        {error && <p role="alert">{error}</p>}
        {draft.shared && (
          <small>{tr("Visible to everyone on this instance")}</small>
        )}
        <div className="presetIntro">
          <label className="presetCover">
            {item.cover ? <img src={item.cover} alt="" /> : <Camera />}
            <span>{tr("Cover image")}</span>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file)
                  try {
                    patch({ cover: await thumbnail(file) });
                  } catch {
                    fail(tr("Could not read image"));
                  }
              }}
            />
          </label>
          <div>
            <input
              placeholder={tr("Name")}
              aria-label={tr("Name")}
              maxLength={100}
              value={item.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
            <textarea
              placeholder={tr("Description")}
              aria-label={tr("Description")}
              value={item.description}
              maxLength={500}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </div>
        </div>
        <label>
          {tr("Style instructions")}
          <textarea
            value={item.prompt}
            maxLength={1500}
            onChange={(e) => patch({ prompt: e.target.value })}
          />
        </label>
        <label>
          {tr("Automatic selection")}
          <input
            placeholder={tr("Keywords separated by commas")}
            value={item.keywords}
            maxLength={500}
            onChange={(e) => patch({ keywords: e.target.value })}
          />
        </label>
        <div className="presetPair">
          <label>
            {tr("Apply to built-in style")}
            <select
              value={item.baseStyle}
              onChange={(e) =>
                patch({ baseStyle: e.target.value as StylePreset["baseStyle"] })
              }
            >
              {Object.keys(styles).map((k) => (
                <option key={k} value={k}>
                  {k === "auto"
                    ? tr("None")
                    : styleLabels[k as ImageOptions["style"]]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr("Aspect ratio")}
            <select
              value={item.ratio}
              onChange={(e) =>
                patch({ ratio: e.target.value as StylePreset["ratio"] })
              }
            >
              <option value="">{tr("Keep current")}</option>
              {ratios.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <strong>{tr("Models and LoRAs")}</strong>
        {item.profiles.map((profile, i) => {
          const model = models.find((m) => m.id === profile.model);
          const rest = item.profiles.filter((p) => p !== profile);
          return (
            <details key={profile.model} open={i === 0}>
              <summary>
                {model?.label ?? profile.model} ·{" "}
                {i === 0 ? tr("Preferred model") : "LoRAs"} ·{" "}
                {profile.loras.length}/4
              </summary>
              <div className="presetPair">
                {i !== 0 && (
                  <button
                    onClick={() => patch({ profiles: [profile, ...rest] })}
                  >
                    <Star size={15} />
                    {tr("Preferred model")}
                  </button>
                )}
                <button onClick={() => patch({ profiles: rest })}>
                  <Trash2 size={15} />
                  {tr("Remove")}
                </button>
              </div>
              <input
                type="search"
                placeholder={tr("Search LoRAs")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="presetLoRAs">
                {[
                  ...new Set([
                    ...profile.loras.map((l) => l.name),
                    ...(model?.loras ?? []),
                  ]),
                ].map((name) => {
                  const l = profile.loras.find((v) => v.name === name);
                  if (!l && !name.toLowerCase().includes(query.toLowerCase()))
                    return null;
                  return (
                    <div key={name}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!l}
                          disabled={!l && profile.loras.length >= 4}
                          onChange={() =>
                            update({
                              ...profile,
                              loras: l
                                ? profile.loras.filter((v) => v !== l)
                                : [...profile.loras, { name, strength: 0.8 }],
                            })
                          }
                        />
                        {name}
                      </label>
                      {l && (
                        <div className="presetPair">
                          <input
                            aria-label={name}
                            type="range"
                            min="-2"
                            max="2"
                            step=".05"
                            value={l.strength}
                            onChange={(e) =>
                              update({
                                ...profile,
                                loras: profile.loras.map((v) =>
                                  v === l
                                    ? { name, strength: +e.target.value }
                                    : v,
                                ),
                              })
                            }
                          />
                          <output>{l.strength.toFixed(2)}</output>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
        <select
          aria-label={tr("Add model")}
          value=""
          onChange={(e) => {
            patch({
              profiles: [
                ...item.profiles,
                { model: e.target.value, loras: [] },
              ],
            });
            search("");
          }}
        >
          <option disabled value="">
            {tr("Add model")}
          </option>
          {models
            .filter((m) => !item.profiles.some((p) => p.model === m.id))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.id}
              </option>
            ))}
        </select>
        <div className="presetPair">
          <input
            placeholder={tr("Preview prompt")}
            value={preview}
            maxLength={900}
            onChange={(e) => describe(e.target.value)}
          />
          <button
            disabled={busy || !item.profiles.length || !preview.trim()}
            onClick={() => run("preview")}
          >
            {busy ? tr("Please wait…") : tr("Generate cover")}
          </button>
        </div>
        {item.id && draft.shared && (
          <button
            disabled={busy}
            onClick={() => (confirm ? run("delete") : remove(true))}
          >
            {confirm ? tr("Confirm deletion") : tr("Delete")}
          </button>
        )}
      </div>
    </div>
  );
  return draft.shared ? (
    body
  ) : (
    <dialog ref={dialog} className="presetDialog" onCancel={close}>
      {body}
    </dialog>
  );
}
export function InstanceStyles() {
  const list = useStyles();
  const [draft, edit] = useState<StyleDraft>();
  if (draft) return <StyleEditor draft={draft} close={() => edit(undefined)} />;
  return (
    <div className="instancePresets">
      <div className="presetHead">
        <strong>{tr("Shared styles")}</strong>
        <button onClick={() => edit({ shared: true })}>
          <Plus size={16} />
          {tr("New style")}
        </button>
      </div>
      {list
        .filter((p) => p.shared)
        .map((p) => (
          <button key={p.id} onClick={() => edit({ refId: p, shared: true })}>
            {p.cover ? <img src={p.cover} alt="" /> : <Palette />}
            {p.name} · v{p.version}
          </button>
        ))}
    </div>
  );
}
export function PresetChoices({
  list,
  value,
  change,
}: {
  list: StylePreset[];
  value: ImageOptions;
  change: (v: ImageOptions) => void;
}) {
  const selected = (value.presets ?? [])
    .map((ref) => list.find((p) => p.id === ref.id))
    .filter((p): p is StylePreset => !!p);
  const [mix, mixing] = useState(false);
  if (!list.length) return null;
  return (
    <div className="presetChoices">
      <div className="presetHead">
        <strong>{tr("Style presets")}</strong>
        {selected.length === 1 && (
          <button aria-pressed={mix} onClick={() => mixing(!mix)}>
            {tr("Mix styles")}
          </button>
        )}
      </div>
      <div className="presetGrid">
        {list.map((p) => {
          const active = selected.includes(p);
          const next = active
            ? selected.filter((i) => i !== p)
            : mix && selected.length === 1
              ? [...selected, p]
              : [p];
          const disabled = next.length > 0 && !blend(next);
          return (
            <button
              key={p.id}
              disabled={disabled}
              title={
                disabled
                  ? tr(
                      "These styles need a compatible model and up to four LoRAs.",
                    )
                  : p.description
              }
              aria-pressed={active}
              onClick={() => {
                mixing(false);
                change({
                  ...value,
                  style: "auto",
                  profile: undefined,
                  presets: next.map(({ id, version }) => ({ id, version })),
                  intensity: 1,
                  aspectRatio: next[0]?.ratio || value.aspectRatio,
                });
              }}
            >
              {p.cover ? <img src={p.cover} alt="" /> : <Palette />}
              <span>{p.name}</span>
              {active && <Check />}
            </button>
          );
        })}
      </div>
      {!!selected.length && (
        <label className="presetPair">
          {tr("Intensity")}
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round((value.intensity ?? 1) * 100)}
            onChange={(e) =>
              change({
                ...value,
                intensity: +e.target.value / 100,
                profile: undefined,
              })
            }
          />
          {Math.round((value.intensity ?? 1) * 100)}%
        </label>
      )}
    </div>
  );
}
