import { foldName } from "./mentions";
import { useEffect, useState } from "react";
import { Images, X } from "lucide-react";
import { tr } from "./i18n";
import {
  bindingsFor,
  roles,
  influences,
  type ImageArtifact,
  type ReferenceBinding,
} from "./artifact-references";
import { CreationPopover, useCreationPopover } from "./creation-popover";
import type { ImageOptions } from "./image-options";
import "./reference-picker.css";

export function useArtifactImages(enabled: boolean) {
  const [assets,setAssets]=useState<{id:string,name:string,kind:string}[]>([]);
  const [items, set] = useState<ImageArtifact[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled) {
      setAssets([]);set([]);
      return;
    }
    const controller = new AbortController();
    setStatus(tr("Loading…"));
    fetch("/drive", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = (await response.json()) as ImageArtifact[];
        if (controller.signal.aborted) return;
        setAssets(data.filter(i=>["doc","html","whiteboard","slides","sheet","todo","file","music","video"].includes(i.kind)));
        set(data.filter((i) => i.kind === "image"));
        setStatus("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setStatus(tr("Could not load artifacts."));
      });
    return () => controller.abort();
  }, [enabled]);
  return { items, status, assets };
}
export function findImages(
  items: ImageArtifact[],
  term: string,
  ids: string[],
) {
  const q = foldName(term);
  return items.filter(
    (i) =>
      !ids.includes(i.id) &&
      [i.name, ...i.tags].some((s) => foldName(s).includes(q)),
  );
}
type Upload = (files: File[]) => Promise<string[]>;
export function ReferencePicker({
  ids,
  settings,
  change,
  exclude,
  upload,
}: {
  upload: Upload;
  ids: string[];
  settings?: ReferenceBinding[];
  exclude?: string;
  change: (ids: string[], settings: ReferenceBinding[]) => void;
}) {
  const { items, status } = useArtifactImages(true);
  const [query, search] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [limit, more] = useState(12);
  const selected = bindingsFor(ids, settings);
  const matches = findImages(items, query, []).filter((i) =>
    i.imageVersions.some((id) => id !== exclude && !ids.includes(id)),
  );
  const update = (next: ReferenceBinding[]) =>
    change(
      next.map((b) => b.id),
      next,
    );
  return (
    <div className="refLibrary">
      {selected.map((b, index) => {
        const item = items.find((i) => i.imageVersions.includes(b.id));
        const edit = (patch: Partial<ReferenceBinding>) =>
          update(selected.map((s) => (s === b ? { ...b, ...patch } : s)));
        return (
          <div className="refBinding" key={b.id}>
            <img src={"/image/" + b.id} alt="" />
            <div>
              <strong>
                {index + 1} · {item?.name || tr("Image")}
              </strong>
              {item && item.imageVersions.length > 1 && (
                <select
                  aria-label={tr("Version")}
                  value={b.id}
                  onChange={(e) => edit({ id: e.target.value })}
                >
                  {item.imageVersions.map((id, n) => (
                    <option
                      key={id}
                      disabled={
                        id === exclude || (ids.includes(id) && id !== b.id)
                      }
                      value={id}
                    >
                      v{n + 1}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="button"
              aria-label={tr("Remove")}
              onClick={() => update(selected.filter((s) => s !== b))}
            >
              <X size={16} />
            </button>
            <div className="refControls">
              <select
                aria-label={tr("Reference role")}
                value={b.role}
                onChange={(e) =>
                  edit({ role: e.target.value as ReferenceBinding["role"] })
                }
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {tr(r)}
                  </option>
                ))}
              </select>
              <select
                aria-label={tr("Influence")}
                value={b.influence}
                onChange={(e) =>
                  edit({
                    influence: e.target.value as ReferenceBinding["influence"],
                  })
                }
              >
                {influences.map((r) => (
                  <option key={r} value={r}>
                    {tr(r)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        );
      })}
      {selected.length > 0 && (
        <small>{tr("Qwen uses these settings as prompt guidance.")}</small>
      )}
      {ids.length < 5 && (
        <>
          <label className="refUpload">
            {busy ? tr("Preparing…") : tr("Add references")}
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []).slice(
                  0,
                  5 - ids.length,
                );
                e.target.value = "";
                if (!files.length) return;
                wait(true);
                fail("");
                try {
                  update([...selected, ...bindingsFor(await upload(files))]);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          {error && <small role="alert">{error}</small>}
          <input
            type="search"
            placeholder={tr("Search images by name or tag")}
            aria-label={tr("Search images by name or tag")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              more(12);
            }}
          />
          <div className="refGrid">
            {matches.slice(0, limit).map((item) => {
              const id = item.imageVersions.findLast(
                (v) => v !== exclude && !ids.includes(v),
              )!;
              return (
                <button
                  key={id}
                  disabled={busy}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    update([...selected, ...bindingsFor([id])]);
                    search("");
                  }}
                >
                  <img loading="lazy" src={"/image/" + id} alt="" />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
          {!matches.length && (
            <small>{status || tr("No matching images")}</small>
          )}
          {matches.length > limit && (
            <button type="button" onClick={() => more(limit + 12)}>
              {tr("Show more")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function ReferenceButton({
  value,
  change,
  upload,
}: {
  upload: Upload;
  value: ImageOptions;
  change: (v: ImageOptions) => void;
}) {
  const pop = useCreationPopover();
  return (
    <>
      <button
        type="button"
        aria-expanded={!!pop.anchor}
        onClick={(e) => pop.toggle(e.currentTarget)}
      >
        {value.references?.length ? (
          <span className="mentionThumbs">
            {value.references.slice(0, 3).map((id) => (
              <img key={id} alt="" src={"/image/" + id} />
            ))}
          </span>
        ) : (
          <Images />
        )}
        {tr("References")} {value.references?.length || ""}
      </button>
      <CreationPopover
        {...pop}
        label={tr("References")}
        className="referenceOptions"
      >
        <header>
          <strong>
            {tr("References")} · {value.references?.length ?? 0}/5
          </strong>
          <button aria-label={tr("Close")} onClick={pop.hide}>
            <X />
          </button>
        </header>
        <ReferencePicker
          upload={upload}
          ids={value.references ?? []}
          settings={value.bindings}
          change={(references, bindings) =>
            change({ ...value, references, bindings })
          }
        />
      </CreationPopover>
    </>
  );
}
