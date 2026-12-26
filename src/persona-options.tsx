import { useEffect, useState } from "react";
import { tr } from "./i18n";
import { showError } from "./dialog";
import type { Persona, PersonaChoice } from "./personas";
import { fields, traits, importCard, exportCard } from "./persona-card";
import { Pin, Trash2, Save } from "lucide-react";
const labels = {
  skills: "Competencies",
  knowledge: "Knowledge and sources",
  tools: "Preferred tools",
  constraints: "Scope and limits",
  appearance: "Appearance",
  mannerisms: "Mannerisms",
  relationships: "Relationships",
  world: "World and setting",
  creativity: "Creativity",
  formality: "Formality",
  initiative: "Initiative",
  detail: "Level of detail",
} as const;
type Props = { draft: Persona; update: (p: Partial<Persona>) => void };
export function Details({ draft, update }: Props) {
  return (
    <details>
      <summary>{tr("Profile and style")}</summary>
      {fields[draft.mode].map((key) => (
        <label key={key}>
          {tr(labels[key])}
          <textarea
            rows={2}
            maxLength={1000}
            value={draft[key] ?? ""}
            onChange={(e) => update({ [key]: e.target.value })}
          />
        </label>
      ))}
      {traits.map((key) => (
        <label key={key}>
          {tr(labels[key])} · {draft[key] ?? 50}
          <input
            type="range"
            value={draft[key] ?? 50}
            onChange={(e) => update({ [key]: +e.target.value })}
          />
        </label>
      ))}
    </details>
  );
}
async function picture(file: File, key: string) {
  if (file.size > 12e6 || !/^image\/(png|jpeg|webp)$/.test(file.type))
    throw Error(tr("Invalid file"));
  const form = new FormData();
  form.append("file", file);
  form.append("kind", key);
  const res = await fetch("/persona-picture", { method: "POST", body: form });
  if (!res.ok) throw Error(tr("Invalid file"));
  return (await res.json()).url;
}
export function Pictures({ draft, update }: Props) {
  return (
    <div
      className="profilePictures"
      style={{
        backgroundImage: draft.cover ? "url(" + draft.cover + ")" : undefined,
      }}
    >
      {(["portrait", "cover"] as const).map((key) => (
        <div key={key}>
          <label>
            {key === "portrait" && draft.portrait && (
              <img src={draft.portrait} alt="" />
            )}
            {key === "portrait" ? tr("Profile photo") : tr("Cover image")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  try {
                    update({ [key]: await picture(file, key) });
                  } catch (err) {
                    void showError(err);
                  }
              }}
            />
          </label>
          {draft[key] && (
            <button
              onClick={() => update({ [key]: undefined })}
              aria-label={tr("Remove")}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
export function Transfer({
  draft,
  replace,
}: {
  draft: Persona;
  replace: (v: Persona) => void;
}) {
  return (
    <details>
      <summary>{tr("Import and export")}</summary>
      <label>
        {tr("Import JSON or Character Card")}
        <input
          type="file"
          accept=".json,application/json,image/png"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.type === "image/png") {
                const data = new FormData();
                data.append("file", file);
                const res = await fetch("/persona-card/import", {
                  method: "POST",
                  body: data,
                });
                if (!res.ok) throw Error();
                replace(await res.json());
                return;
              }
              if (file.size > 2e6) throw Error();
              replace(importCard(JSON.parse(await file.text())));
            } catch {
              void showError(Error(tr("Invalid file")));
            }
          }}
        />
      </label>
      <div className="profileActions">
        {["JSON", "V2", "V3", "PNG V2", "PNG V3"].map((f) => (
          <button
            key={f}
            disabled={!draft.name || !draft.identity}
            onClick={async () => {
              const png = f.startsWith("PNG");
              try {
                const res = png
                  ? await fetch("/persona-card/export", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ draft, format: f.slice(-2) }),
                    })
                  : undefined;
                if (res && !res.ok) throw Error(tr("Invalid file"));
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  res
                    ? await res.blob()
                    : new Blob(
                        [JSON.stringify(exportCard(draft, f), null, 2)],
                        { type: "application/json" },
                      ),
                );
                a.download = draft.name + "-" + f + (png ? ".png" : ".json");
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              } catch (err) {
                void showError(err);
              }
            }}
          >
            {f === "JSON" ? f : "Card " + f}
          </button>
        ))}
      </div>
    </details>
  );
}
export type Options = {
  members: PersonaChoice[];
  turns: number;
  order: string;
  remember: boolean;
  narrator: boolean;
};
export function Group({
  personas,
  id,
  value,
  set,
}: {
  personas: PersonaChoice[];
  id?: string;
  value: Options;
  set: (o: Options) => void;
}) {
  const patch = (o: Partial<Options>) => set({ ...value, ...o });
  const list = value.members;
  return (
    <details>
      <summary>
        {tr("Chat participants")} · {list.length + 1}
      </summary>
      <label className="profileCheck">
        <input
          type="checkbox"
          checked={value.remember}
          onChange={(e) => patch({ remember: e.target.checked })}
        />
        {tr("Use and learn persona memories")}
      </label>
      {!!list.length && (
        <small>
          {tr("With memory on, participants may share remembered details.")}
        </small>
      )}
      <small>{tr("Select up to five more personas in speaking order.")}</small>
      {personas
        .filter((p) => p.id !== id)
        .map((p) => {
          const i = list.findIndex((m) => m.id === p.id);
          return (
            <label key={p.id} className="profileCheck">
              <input
                type="checkbox"
                checked={i >= 0}
                disabled={i < 0 && list.length >= 5}
                onChange={() => {
                  const members =
                    i < 0 ? [...list, p] : list.filter((m) => m !== p);
                  patch({
                    members,
                    remember: false,
                    turns: members.length + 1,
                  });
                }}
              />
              {i >= 0 ? i + 2 + ". " : ""}
              {p.name}
            </label>
          );
        })}
      {!!list.length && (
        <>
          <select
            aria-label={tr("Speaking order")}
            value={value.order}
            onChange={(e) => patch({ order: e.target.value, narrator: false })}
          >
            <option value="round">{tr("Round robin")}</option>
            <option value="auto">{tr("Match by topic")}</option>
            <option value="debate">{tr("Debate")}</option>
            <option value="story">{tr("Roleplay")}</option>
          </select>
          {value.order === "story" && (
            <label className="profileCheck">
              <input
                type="checkbox"
                checked={value.narrator}
                onChange={(e) =>
                  patch({
                    narrator: e.target.checked,
                    turns: Math.min(
                      6,
                      list.length + 1 + Number(e.target.checked),
                    ),
                  })
                }
              />
              {tr("Narrator")}
            </label>
          )}
          <label>
            {tr("Replies per message")} · {value.turns}
            <input
              type="range"
              min={value.narrator ? 2 : 1}
              max={Math.min(6, list.length + 1 + Number(value.narrator))}
              value={value.turns}
              onChange={(e) => patch({ turns: +e.target.value })}
            />
          </label>
        </>
      )}
    </details>
  );
}
type Note = { id: string; body: string; pinned: number };
export function Notes({ id, mode }: { id: string; mode: string }) {
  const [items, set] = useState<Note[]>([]);
  const [body, write] = useState("");
  const url = "/personas/" + id + "/notes";
  useEffect(() => {
    let alive = true;
    fetch(url + "?mode=" + mode)
      .then((r) => r.json())
      .then((v) => {
        if (alive) set(v);
      })
      .catch(showError);
    return () => {
      alive = false;
    };
  }, [url, mode]);
  async function action(p: object) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...p, mode }),
      });
      if (!res.ok) throw Error(tr("Unavailable"));
      set(await res.json());
      if (!("id" in p)) write("");
    } catch (e) {
      void showError(e);
    }
  }
  return (
    <details>
      <summary>
        {tr("Persona memories")} · {items.length}
      </summary>
      {items.map((n) => (
        <div key={n.id} className="profileActions">
          <textarea
            maxLength={600}
            value={n.body}
            onChange={(e) =>
              set(
                items.map((i) =>
                  i === n ? { ...n, body: e.target.value } : i,
                ),
              )
            }
          />
          <button
            aria-label={tr("Save")}
            onClick={() => action({ id: n.id, body: n.body })}
          >
            <Save size={16} />
          </button>
          <button
            aria-label={tr("Pin")}
            aria-pressed={!!n.pinned}
            onClick={() => action({ id: n.id, pinned: !n.pinned })}
          >
            <Pin size={16} />
          </button>
          <button
            aria-label={tr("Delete")}
            onClick={() => action({ id: n.id, remove: true })}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <div className="profileActions">
        <input
          placeholder={tr("New memory")}
          maxLength={600}
          value={body}
          onChange={(e) => write(e.target.value)}
        />
        <button disabled={!body.trim()} onClick={() => action({ body })}>
          {tr("Save")}
        </button>
      </div>
    </details>
  );
}
