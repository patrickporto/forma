import {PersonalMcp} from "./mcp-ui";
import {InstanceStyles} from "./style-ui";
import { ModelSelect } from "./model-select";
import { copyValue } from "./clipboard";
import { Skills } from "./skills-ui";
import {
  Blocks,
  Palette,
  CircleUserRound,
  ImageIcon,
  ChevronDown,
} from "lucide-react";
import { dismissDialog } from "./dialog-motion";
import { Appearance } from "./appearance";
import { ShieldCheck, Cable, Cpu } from "lucide-react";
import { ImagePicker } from "./image-picker";
import { LanguagePicker } from "./language-picker";
import { language } from "./i18n";
import { tr } from "./i18n";
import { isInstanceTab, type SettingsTab } from "./routes";
import { AppControls } from "./pwa";
import { Instance, Account, type Access, type User } from "./access";
import { Server } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Brain,
  SlidersHorizontal,
  X,
  Trash2,
  Pencil,
  Plus,
  Search,
  MessageCircleDashed,
  Copy,
  Check,
} from "lucide-react";
import { EffortControl, type Effort } from "./effort";
import { modal, Picker, showError } from "./dialog";
import { Selection, useQuiet } from "./motion";
import "./settings.css";

type Memory = {
  kind: string;
  related: string[];
  stale: boolean;
  id: string;
  body: string;
  updated: number;
};
type Profile = {
  suggestions?: boolean;
  feedbackCount?: number;
  enabled: boolean;
  items: Memory[];
};
type Props = {
  projects: { id: string; name: string }[];
  project?: string;
  active: SettingsTab;
  tab: (s: SettingsTab) => void;
  access: Access;
  user?: User;
  renamed:(name:string)=>void;
  saved: (web: boolean) => void;
  owner: string;
  ttl: number;
  close: () => void;
  models: string[];
  model: string;
  effort: Effort;
  setEffort: (v: Effort) => Promise<void>;
  setModel: (model: string) => Promise<void>;
};

export function Settings({
  projects,
  project,
  active,
  tab,
  access,
  user,renamed,
  saved,
  owner,
  ttl,
  close: onDismiss,
  models,
  model,
  effort,
  setEffort,
  setModel,
}: Props) {
  const quiet = useQuiet();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(dialog.current, onDismiss);
  const [profile, set] = useState<Profile>(),
    [pending, wait] = useState(false),
    [query, search] = useState(""),
    [copied, copy] = useState(false);
  const seq = useRef(0);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function request(body?: object) {
    const id = ++seq.current;
    wait(true);
    try {
      const res = await fetch(
        "/memory",
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : undefined,
      );
      if (!res.ok) throw Error(await res.text());
      const data = (await res.json()) as Profile;
      if (id === seq.current) set(data);
    } catch (e) {
      if (id === seq.current) void showError(e);
    } finally {
      if (id === seq.current) wait(false);
    }
  }
  useEffect(() => {
    void request();
    return () => {
      seq.current++;
    };
  }, []);
  const [scope, chooseScope] = useState(project || "");
  const style = profile?.items.find(
    (i) => i.kind === (scope ? "project:" + scope : "writing"),
  );
  async function editStyle() {
    const value = await modal({
      title: tr("Writing profile"),
      field: tr("Tone, length, vocabulary and formatting"),
      initial: style?.body,
      maxLength: 300,
      action: tr("Save"),
    });
    if (value)
      await request({
        action: "style",
        body: value,
        project: scope || undefined,
      });
  }
  async function edit(item?: Memory) {
    const value = await modal({
      title: item ? tr("Edit memory") : tr("Add memory"),
      field: tr("What should I remember?"),
      maxLength: 300,
      initial: item?.body,
      action: tr("Save"),
    });
    if (value) await request({ action: "save", body: value, id: item?.id });
  }
  async function erase(item?: Memory) {
    const yes = await modal({
      title: item ? tr("Delete memory?") : tr("Delete all memories?"),
      message: item
        ? item.body
        : tr(
            "Saved memories will be deleted and feedback learning reset. Your chats and votes will remain available.",
          ),
      danger: true,
      action: item ? tr("Delete") : tr("Delete all"),
    });
    if (yes)
      await request(
        item ? { action: "delete", id: item.id } : { action: "clear" },
      );
  }
  const items =
    profile?.items.filter((i) =>
      i.body.toLowerCase().includes(query.toLowerCase().trim()),
    ) || [];
  const categories = [
    { id: "general", label: tr("General"), icon: SlidersHorizontal },
    { id: "appearance", label: tr("Appearance"), icon: Palette },
    { id: "memory", label: tr("Memory"), icon: Brain },
    ...(user?[{id:"personal-mcp" as const,label:tr("MCP Servers"),icon:Cable}]:[]),
    { id: "skills", label: tr("Skills"), icon: Blocks },
    { id: "account", label: tr("Account"), icon: CircleUserRound },
  ] as const;
  const adminPages = [
    { id: "access", label: tr("Access"), icon: ShieldCheck },
    { id: "language-model", label: tr("Language model"), icon: Cpu },
    { id: "comfyui", label: "ComfyUI", icon: Server },
    { id: "images", label: tr("Image generation"), icon: ImageIcon },
    { id: "retrieval", label: tr("Search and retrieval"), icon: Search },
    { id: "mcp", label: tr("Global MCP Servers"), icon: Cable },
  ] as const;
  const groups = [
    { title: tr("Settings"), pages: categories },
    ...(user?.admin ? [{ title: tr("Instance"), pages: adminPages }] : []),
  ];
  const current =
    groups.flatMap((g) => [...g.pages]).find((c) => c.id === active) ??
    categories[0];
  return (
    <dialog
      className="formaDialog settings"
      aria-label={tr("Settings")}
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <nav className="settingsTabs" aria-label={tr("Settings")}>
        {groups.map(({ title, pages }) => (
          <div role="group" aria-label={title} key={title}>
            <h2>{title}</h2>
            {pages.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                aria-pressed={id === active}
                aria-controls="settingsContent"
                onClick={() => tab(id)}
              >
                {id === active && <Selection group="settings-tab" />}
                <Icon aria-hidden />
                {label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <header>
        <h2 id="sectionTitle">{current.label}</h2>
        <label className="settingsMobile">
          <current.icon aria-hidden />
          <span>{current.label}</span>
          <ChevronDown aria-hidden />
          <select
            aria-label={tr("Settings")}
            value={current.id}
            onChange={(e) => tab(e.target.value as SettingsTab)}
          >
            {groups.map(({ title, pages }) => (
              <optgroup key={title} label={title}>
                {pages.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button aria-label={tr("Close settings")} onClick={close}>
          <X />
        </button>
      </header>
      <motion.section
        id="settingsContent"
        aria-label={current.label}
        key={active}
        initial={quiet ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: quiet ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {active==="personal-mcp" && user ? <PersonalMcp/> : active === "skills" ? (
          <Skills />
        ) : user?.admin && isInstanceTab(active) ? (
          active === "images" ? (
            <div><ImagePicker /><InstanceStyles/></div>
          ) : (
            <Instance section={active} saved={saved} />
          )
        ) : active === "memory" ? (
          profile ? (
            <>
              <div className="settingsLine">
                <h3>{tr("Personal memory")}</h3>
                <button
                  className="memorySwitch"
                  role="switch"
                  aria-checked={profile.enabled}
                  aria-label={tr("Personal memory")}
                  disabled={pending}
                  onClick={() =>
                    request({ action: "toggle", enabled: !profile.enabled })
                  }
                >
                  <span />
                </button>
              </div>
              <p>
                {profile.enabled
                  ? tr(
                      "I automatically save lasting preferences, habits and goals you mention for use in other chats and projects. You can review, edit or delete them here.",
                    )
                  : tr(
                      "Memory is off. Saved information is kept but is not used or updated.",
                    )}
              </p>
              <p>
                {tr(
                  "With memory on, your last 64 eligible ratings guide answer style and search. Temporary chats are excluded.",
                )}
              </p>
              {profile.feedbackCount ? (
                <button
                  className="clearMemories"
                  disabled={pending}
                  onClick={async () => {
                    if (
                      await modal({
                        title: tr("Reset feedback learning"),
                        message: tr(
                          "Keep your votes but stop using them for personalization.",
                        ),
                        cancel: true,
                        action: tr("Reset"),
                      })
                    )
                      await request({ action: "resetFeedback" });
                  }}
                >
                  {tr("Reset feedback learning")} · {profile.feedbackCount}
                </button>
              ) : null}
              {profile.enabled && (
                <section className="writingProfile">
                  <strong>{tr("Writing profile")}</strong>
                  <select
                    aria-label={tr("Writing profile")}
                    value={scope}
                    onChange={(e) => chooseScope(e.target.value)}
                  >
                    <option value="">{tr("All projects")}</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <p>
                    {style?.body ||
                      tr(
                        "Set a preferred tone, length and format. Project preferences override your default.",
                      )}
                  </p>
                  <button disabled={pending} onClick={editStyle}>
                    {style ? tr("Edit") : tr("Add")}
                  </button>
                </section>
              )}
              {profile.enabled && (
                <div className="settingsLine">
                  <strong>{tr("Personalized suggestions")}</strong>
                  <button
                    className="memorySwitch"
                    role="switch"
                    aria-label={tr("Personalized suggestions")}
                    aria-checked={profile.suggestions !== false}
                    disabled={pending}
                    onClick={() =>
                      request({
                        action: "suggestions",
                        enabled: profile.suggestions === false,
                      })
                    }
                  >
                    <span />
                  </button>
                </div>
              )}
              <div className="memoryPrivacy">
                <MessageCircleDashed />
                <span>
                  {tr("Temporary chats never read or create memories.")}
                </span>
              </div>
              <div className="settingsLine">
                <h3>
                  {tr("Saved memories")} <small>{profile.items.length}</small>
                </h3>
                {profile.enabled && (
                  <button disabled={pending} onClick={() => edit()}>
                    <Plus />
                    {tr("Add")}
                  </button>
                )}
              </div>
              {profile.items.length > 4 && (
                <label className="memorySearch">
                  <Search />
                  <input
                    aria-label={tr("Search memories")}
                    placeholder={tr("Search memories")}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              )}
              <div className="memoryList">
                {items.map((item) => (
                  <div className="settingsLine" key={item.id}>
                    <div>
                      {item.body}
                      {item.kind.startsWith("correction:") && (
                        <small>{tr("Learned from corrections")}</small>
                      )}
                      {(item.kind.startsWith("project:") ||
                        item.kind.startsWith("correction:")) && (
                        <small>
                          {
                            projects.find(
                              (p) => p.id === item.kind.split(":")[1],
                            )?.name
                          }
                        </small>
                      )}
                      {item.stale && (
                        <small>{tr("Paused until reviewed")}</small>
                      )}
                      {item.related?.length > 0 && (
                        <details>
                          <summary>
                            {tr("Related memories")} · {item.related.length}
                          </summary>
                          {profile.items
                            .filter((r) => item.related.includes(r.id))
                            .map((r) => (
                              <small key={r.id}>{r.body}</small>
                            ))}
                        </details>
                      )}
                      <small>
                        {new Date(item.updated).toLocaleDateString(language, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </small>
                    </div>
                    {profile.enabled && (
                      <button
                        disabled={pending}
                        aria-label={tr("Edit memory") + " " + item.body}
                        title={tr("Edit")}
                        onClick={() => edit(item)}
                      >
                        <Pencil />
                      </button>
                    )}
                    <button
                      disabled={pending}
                      aria-label={tr("Delete memory") + " " + item.body}
                      title={tr("Delete")}
                      onClick={() => erase(item)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
                {!items.length && (
                  <p>
                    {profile.items.length
                      ? tr("No memories found.")
                      : profile.enabled
                        ? tr(
                            "No memories yet. Try saying “Remember that I prefer short answers” in chat.",
                          )
                        : tr("No saved memories.")}
                  </p>
                )}
              </div>
              {profile.items.length > 0 && (
                <button
                  disabled={pending}
                  className="clearMemories"
                  onClick={() => erase()}
                >
                  <Trash2 />
                  {tr("Delete all memories")}
                </button>
              )}
              <p className="settingsHint">
                {tr(
                  "Memories stay on the server and may be sent to the selected model. Deleting a chat keeps its memories. Deleting a memory keeps the original messages.",
                )}
              </p>
            </>
          ) : (
            <p>{pending ? tr("Loading…") : tr("Memory unavailable")}</p>
          )
        ) : (
          <>
            {active === "appearance" ? (
              <Appearance />
            ) : active === "account" ? (
              <>
                <Account renamed={renamed} user={user} access={access} />
                <h3>{tr("Local profile")}</h3>
                <div className="settingsLine">
                  <span>ID · {owner.slice(-6)}</span>
                  <button
                    onClick={async () => {
                      try {
                        if (!(await copyValue(owner))) return;
                        copy(true);
                      } catch (e) {
                        void showError(e);
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? tr("Copied") : tr("Copy ID")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <LanguagePicker />
                <AutonomySettings />
                <h3>{tr("Chats")}</h3>
                <div className="settingsLine">
                  <span>{tr("Model")}</span>
                  <ModelSelect
                    label={tr("Default model")}
                    value={model}
                    models={models}
                    onChange={setModel}
                  />
                </div>
                <div className="settingsLine">
                  <span>{tr("Reasoning effort")}</span>
                  <EffortControl
                    value={effort}
                    model={model}
                    change={setEffort}
                  />
                </div>
                <div className="settingsLine">
                  <span>{tr("Temporary chat lifetime")}</span>
                  <strong>{ttl / 60000} min</strong>
                </div>
                {access?.web && (
                  <p>
                    {tr(
                      "To search the web, type /search followed by your query.",
                    )}
                  </p>
                )}
                <AppControls />
              </>
            )}
          </>
        )}
      </motion.section>
    </dialog>
  );
}

function AutonomySettings() {
  const [mode, setMode] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch("/agent-preferences").then(async res => {
      if (!res.ok) throw Error(tr("Unavailable"));
      setMode((await res.json()).mode);
    }).catch(error => { setMode("unavailable"); void showError(error); });
  }, []);
  const choices = [
    { value: "autonomous", label: tr("Autonomous") },
    { value: "balanced", label: tr("Balanced") },
    { value: "collaborative", label: tr("Collaborative") },
  ];
  return (
    <div className="settingsLine">
      <span>
        {tr("Agent autonomy")}
        {mode && mode !== "unavailable" && <small style={{ display: "block" }}>
          {mode === "autonomous" ? tr("Decide missing details")
            : mode === "collaborative" ? tr("Discuss key decisions together")
            : tr("Ask about important ambiguities")}
        </small>}
      </span>
      <Picker
        label={tr("Agent autonomy")}
        value={mode}
        choices={mode && !saving ? choices : []}
        triggerLabel={mode === "unavailable" ? tr("Unavailable") : !mode ? tr("Loading…") : saving ? tr("Saving…") : undefined}
        onChange={async (value) => {
          setSaving(true);
          try {
            const res = await fetch("/agent-preferences", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: value }),
            });
            if (!res.ok) throw Error(tr("Unavailable"));
            setMode(value);
          } catch (error) {
            void showError(error);
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
}
