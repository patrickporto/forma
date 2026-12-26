import {
  Details,
  Pictures,
  Transfer,
  Group,
  Notes,
  type Options,
} from "./persona-options";
import type { PersonaChoice } from "./personas";
import { useState, useRef, useEffect } from "react";
import {
  BriefcaseBusiness,
  Drama,
  X,
  MessageCirclePlus,
  Copy,
} from "lucide-react";
import { tr } from "./i18n";
import { modal, showError } from "./dialog";
import type { Persona, PersonaVersion } from "./personas";
import "./persona.css";

const blank: Persona = {
  mode: "expert",
  name: "",
  identity: "",
  behavior: "",
  example: "",
  greeting: "",
};
export function PersonaEditor({
  id,
  version,
  parent,
  model,
  personas,
  close,
  saved,
  start,
}: {
  id?: string;
  version?: number;
  parent: string | null;
  model: string;
  personas: PersonaChoice[];
  close: () => void;
  saved: () => void;
  start: (id: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<PersonaVersion[]>([]);
  const [draft, set] = useState<Persona>(blank);
  const [selected, select] = useState(0);
  const [busy, wait] = useState(!!id);
  const [dirty, mark] = useState(false);
  const [options, configure] = useState<Options>({
    members: [],
    turns: 1,
    remember: true,
    order: "round",
    narrator: false,
  });
  const [automatic, auto] = useState(false);
  const [instruction, write] = useState("");
  const [answer, preview] = useState("");
  const [compare, against] = useState(0);
  async function assist(action: string) {
    wait(true);
    preview("");
    try {
      const response = await fetch("/persona-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, action, instruction, draft }),
      });
      if (!response.ok) throw Error(await response.text());
      const result = await response.json();
      if (action === "test") preview(result.answer);
      else {
        update(result);
        if (action === "design" && automatic) {
          const img = await fetch("/persona-assist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model,
              action: "portrait",
              instruction: "",
              draft: { ...draft, ...result },
            }),
          });
          if (!img.ok) throw Error(await img.text());
          const photo = await img.json();
          set((d) => ({ ...d, ...photo }));
        }
      }
    } catch (e) {
      void showError(e);
    } finally {
      wait(false);
    }
  }
  function load(v: PersonaVersion) {
    preview("");
    against(0);
    select(v.version);
    set(v);
    mark(false);
  }
  useEffect(() => {
    dialog.current?.showModal();
    if (!id) return;
    const controller = new AbortController();
    fetch("/personas/" + id, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error(tr("Unavailable"));
        const list: PersonaVersion[] = await r.json();
        if (!list.length) throw Error(tr("Unavailable"));
        setHistory(list);
        load(list.find((v) => v.version === version) ?? list[0]);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          close();
          void showError(e);
        }
      })
      .finally(() => wait(false));
    return () => controller.abort();
  }, []);
  const active = history.find((v) => v.version === selected);
  const expert = draft.mode === "expert";
  const valid = !!(draft.name.trim() && draft.identity.trim());
  const update = (patch: Partial<Persona>) => {
    set({ ...draft, ...patch });
    mark(true);
  };
  async function discard() {
    return (
      !dirty ||
      (await modal({
        title: tr("Discard changes?"),
        message: tr("Unsaved changes will be lost."),
        action: tr("Discard"),
        danger: true,
      }))
    );
  }
  async function dismiss() {
    if (!busy && (await discard())) close();
  }
  async function commit(chat = false) {
    if (busy || !valid) return;
    wait(true);
    try {
      let data = active;
      if (!data || dirty || !chat) {
        const res = await fetch("/personas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: history[0]?.id,
            base: history[0]?.version ?? 0,
            profile: draft,
            parent,
          }),
        });
        if (!res.ok) throw Error(await res.text());
        const value: PersonaVersion = await res.json();
        data = value;
        setHistory([value, ...history]);
        load(value);
        saved();
      }
      if (chat) {
        const r = await fetch("/personas/" + data.id + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: data.version, options }),
        });
        if (!r.ok) throw Error(await r.text());
        await start((await r.json()).id);
        close();
      }
    } catch (e) {
      void showError(e);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="personaEditor"
      aria-label={tr("Persona")}
      onCancel={(e) => {
        e.preventDefault();
        void dismiss();
      }}
    >
      <header>
        <strong>{history.length ? tr("Persona") : tr("New persona")}</strong>
        {active && (
          <select
            aria-label={tr("Version history")}
            value={selected}
            disabled={busy}
            onChange={async (e) => {
              const v = history.find(
                (x) => x.version === Number(e.target.value),
              );
              if (v && (await discard())) load(v);
            }}
          >
            {history.map((v, i) => (
              <option key={v.version} value={v.version}>
                v{v.version}
                {!i ? " " + tr("· Current") : ""}
              </option>
            ))}
          </select>
        )}
        <button aria-label={tr("Close")} onClick={dismiss}>
          <X />
        </button>
      </header>
      <fieldset disabled={busy}>
        <Pictures draft={draft} update={update} />
        <details open={!active || undefined}>
          <summary>{tr("Design and test with AI")}</summary>
          <textarea
            rows={2}
            maxLength={4000}
            placeholder={tr("Describe a persona, a change or a test message")}
            value={instruction}
            onChange={(e) => write(e.target.value)}
          />
          <div className="profileActions">
            <button
              disabled={!instruction.trim() || !model}
              onClick={() => assist("design")}
            >
              {tr("Refine draft")}
            </button>
            <button
              disabled={!valid || !instruction.trim() || !model}
              onClick={() => assist("test")}
            >
              {tr("Test reply")}
            </button>
            <button
              disabled={!valid || !model}
              onClick={() => assist("portrait")}
            >
              {tr("Generate portrait")}
            </button>
          </div>
          <label className="profileCheck">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(e) => auto(e.target.checked)}
            />
            {tr("Generate a portrait with each AI refinement")}
          </label>
          {answer && <p>{answer}</p>}
        </details>
        {busy && <small role="status">{tr("Working…")}</small>}
        <div className="personaModes">
          {(["expert", "character"] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={draft.mode === mode}
              onClick={() => update({ mode })}
            >
              {mode === "expert" ? (
                <>
                  <BriefcaseBusiness />
                  {tr("Expert")}
                </>
              ) : (
                <>
                  <Drama />
                  {tr("Character")}
                </>
              )}
            </button>
          ))}
        </div>
        <div className="personaIdentity">
          <input
            aria-label={tr("Name")}
            placeholder={tr("Name")}
            maxLength={80}
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </div>
        <input
          placeholder={tr("Short description")}
          aria-label={tr("Short description")}
          maxLength={160}
          value={draft.summary ?? ""}
          onChange={(e) => update({ summary: e.target.value })}
        />
        <label>
          {expert ? tr("Expertise and purpose") : tr("Backstory and setting")}
          <textarea
            rows={3}
            value={draft.identity}
            maxLength={2000}
            placeholder={
              expert
                ? tr("What problems does this expert solve?")
                : tr("Who is this character and where are they?")
            }
            onChange={(e) => update({ identity: e.target.value })}
          />
        </label>
        <label>
          {expert
            ? tr("Methods and communication")
            : tr("Personality and voice")}
          <textarea
            rows={3}
            maxLength={3000}
            value={draft.behavior}
            onChange={(e) => update({ behavior: e.target.value })}
          />
        </label>
        <label>
          {tr("Opening message")}
          <textarea
            rows={2}
            maxLength={500}
            value={draft.greeting}
            onChange={(e) => update({ greeting: e.target.value })}
          />
        </label>
        <label>
          {tr("Example dialogue")}
          <textarea
            rows={2}
            maxLength={1500}
            value={draft.example}
            onChange={(e) => update({ example: e.target.value })}
          />
        </label>
        <Details draft={draft} update={update} />
        <Group
          value={options}
          set={configure}
          personas={personas}
          id={active?.id}
        />
        {active && (
          <Notes
            key={active.id + draft.mode}
            id={active.id}
            mode={draft.mode}
          />
        )}
        <Transfer
          draft={draft}
          replace={(v) => {
            set(v);
            mark(true);
            preview("");
          }}
        />
        {!!history.length && (
          <details>
            <summary>{tr("Compare versions")}</summary>
            <select value={compare} onChange={(e) => against(+e.target.value)}>
              <option value={0}>{tr("Select version")}</option>
              {history.map((v) => (
                <option key={v.version} value={v.version}>
                  v{v.version}
                </option>
              ))}
            </select>
            {history
              .filter((v) => v.version === compare)
              .map((v) => (
                <div key={v.version}>
                  {Array.from(
                    new Set([...Object.keys(v), ...Object.keys(draft)]),
                  )
                    .filter((k) => !["id", "version", "avatar"].includes(k))
                    .map((k) => {
                      const key = k as keyof Persona;
                      if (v[key] === draft[key]) return null;
                      const show = (p: Persona) =>
                        key === "portrait" || key === "cover"
                          ? p[key] && <img src={p[key]} width="80" />
                          : p[key];
                      return (
                        <div className="profileDiff" key={k}>
                          <strong>{k}</strong>
                          <del>{show(v)}</del>
                          <ins>{show(draft)}</ins>
                        </div>
                      );
                    })}
                </div>
              ))}
          </details>
        )}
        <small>
          {tr(
            "Chats keep this version and do not read or update personal memory.",
          )}
        </small>
      </fieldset>
      <footer>
        {active && (
          <button
            title={tr("Duplicate")}
            aria-label={tr("Duplicate")}
            disabled={busy}
            onClick={() => {
              setHistory([]);
              select(0);
              update({ name: (draft.name + " (2)").slice(0, 80) });
            }}
          >
            <Copy />
          </button>
        )}
        <button
          disabled={
            busy || !valid || (!dirty && selected === history[0]?.version)
          }
          onClick={() => commit()}
        >
          {active ? tr("Save version") : tr("Save")}
        </button>
        <button
          className="dark"
          disabled={busy || !valid}
          onClick={() => commit(true)}
        >
          <MessageCirclePlus />
          {dirty || !active ? tr("Save and chat") : tr("Start chat")}
        </button>
      </footer>
    </dialog>
  );
}
