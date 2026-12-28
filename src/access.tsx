import { McpSettings } from "./mcp-ui";
import type { InstanceTab } from "./routes";
import { LanguagePicker } from "./language-picker";
import { tr } from "./i18n";
import { useState } from "react";
import { ArrowRight, ShieldCheck, LogOut } from "lucide-react";
import { motion } from "motion/react";
import { rise } from "./motion";
import type { Config } from "./instance";
import { useEffect } from "react";
import "./access.css";
export type Access = {
  setup: boolean;
  registration: boolean;
  guests: boolean;
  web: boolean;
};
export type User = { name: string; email: string; admin: boolean };
export function AccessForm({
  access,
  cancel,
}: {
  access: Access;
  cancel?: () => void;
}) {
  const [pending, notify] = useState(false);
  const [signup, register] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const action = access.setup ? "setup" : signup ? "register" : "login";
  const label = access.setup
    ? tr("Create administrator")
    : signup
      ? tr("Create account")
      : tr("Sign in");
  return (
    <motion.form
      className="accountForm"
      {...rise}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        notify(false);
        const values = new FormData(e.currentTarget);
        const password = String(values.get("password"));
        if (action !== "login" && password !== values.get("confirm")) {
          report(tr("Passwords must match."));
          return;
        }
        wait(true);
        report("");
        try {
          const response = await fetch("/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action,
              password,
              name: values.get("name") ?? undefined,
              email: values.get("email"),
            }),
          });
          if (!response.ok) throw Error(await response.text());
          if (response.status === 202) {
            form.reset();
            register(false);
            notify(true);
            wait(false);
            return;
          }
          location.reload();
        } catch (e) {
          report(e instanceof Error ? e.message : tr("Connection failed."));
          wait(false);
        }
      }}
    >
      {access.setup && <ShieldCheck />}
      <h2>
        {access.setup
          ? tr("Set up your instance")
          : signup
            ? tr("Create account")
            : tr("Sign in to your account")}
      </h2>
      {access.setup && (
        <p>
          {tr(
            "The first account manages access, models and services for Forma.",
          )}
        </p>
      )}
      {signup && cancel && (
        <p>{tr("This guest’s history will be linked to the new account.")}</p>
      )}
      {action !== "login" && (
        <label>
          {tr("Name")}
          <input
            name="name"
            autoComplete="name"
            maxLength={100}
            required
            pattern=".*\S.*"
          />
        </label>
      )}
      <label>
        {tr("Email")}
        <input
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
        />
      </label>
      <label>
        {tr("Password")}
        <input
          name="password"
          type="password"
          minLength={10}
          maxLength={256}
          required
          autoComplete={
            action === "login" ? "current-password" : "new-password"
          }
          placeholder={tr("At least 10 characters")}
        />
      </label>
      {action !== "login" && (
        <label>
          {tr("Confirm password")}
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
      )}
      {pending && (
        <p role="status">
          {tr(
            "Request received. Sign in after an administrator approves your account.",
          )}
        </p>
      )}
      {signup && <p>{tr("New accounts require administrator approval.")}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="dark" disabled={busy}>
        {busy ? tr("Please wait…") : label}
        <ArrowRight />
      </button>
      {!access.setup && access.registration && (
        <button
          type="button"
          onClick={() => {
            notify(false);
            register(!signup);
            report("");
          }}
        >
          {signup ? tr("I already have an account") : tr("Create account")}
        </button>
      )}
      {cancel && (
        <button type="button" onClick={cancel}>
          {tr("Back")}
        </button>
      )}
      {!cancel && <LanguagePicker />}
    </motion.form>
  );
}
export function Account({
  user,
  access,
  renamed,
}: {
  renamed: (name: string) => void;
  user?: User;
  access: Access;
}) {
  const [show, login] = useState(false);
  if (show) return <AccessForm access={access} cancel={() => login(false)} />;
  if (!user)
    return (
      <button className="dark" onClick={() => login(true)}>
        {tr("Sign in")}
        {access.registration ? " " + tr("or create an account") : ""}
      </button>
    );
  return (
    <>
      <ProfileEditor user={user} renamed={renamed} />
      <div className="settingsLine">
        <span>
          {user.admin ? tr("Administrator") : tr("User")} · {user.email}
        </span>
        <button
          onClick={async () => {
            if ((await fetch("/logout", { method: "POST" })).ok) {
              window.dispatchEvent(new Event("forma-signout"));
              try {
                for (const key of Object.keys(sessionStorage))
                  if (key.startsWith("forma.draft."))
                    sessionStorage.removeItem(key);
              } catch {}
              location.reload();
            }
          }}
        >
          <LogOut />
          {tr("Sign out")}
        </button>
      </div>
    </>
  );
}
type Payload = { values: Config; configured: Record<string, boolean> };
export function Instance({
  saved,
  section,
}: {
  section: Exclude<InstanceTab, "images">;
  saved: (web: boolean) => void;
}) {
  const [snapshot, init] = useState<Payload>(),
    [draft, change] = useState<Partial<Config>>({}),
    [busy, wait] = useState(false),
    [error, report] = useState(""),
    [done, notice] = useState(false);
  useEffect(() => {
    fetch("/instance")
      .then(async (r) => {
        if (!r.ok) throw Error(tr("Access denied."));
        init((await r.json()) as Payload);
      })
      .catch((e) => report(e.message));
  }, []);
  if (!snapshot) return <p>{error || tr("Loading…")}</p>;
  const c = { ...snapshot.values, ...draft };
  function set(
    key: keyof Config,
    value: string | boolean | number | Config["mcp"],
  ) {
    notice(false);
    report("");
    change((old) => ({ ...old, [key]: value }));
  }
  function toggle(
    key: "guests" | "registration" | "vision",
    title: string,
    help: string,
  ) {
    return (
      <div className="settingsLine">
        <div>
          <strong>{title}</strong>
          <p>{help}</p>
        </div>
        <button
          type="button"
          role="switch"
          className="memorySwitch"
          aria-label={title}
          aria-checked={c[key]}
          onClick={() => set(key, !c[key])}
        >
          <span />
        </button>
      </div>
    );
  }
  function field(
    key: keyof Config,
    label: string,
    placeholder = "",
    password = false,
  ) {
    const configured = snapshot!.configured[key];
    return (
      <div className="instanceInput">
        <label>
          {label}
          <input
            aria-label={label}
            type={password ? "password" : "text"}
            autoComplete={password ? "new-password" : "off"}
            placeholder={
              password && configured
                ? draft[key] === undefined
                  ? tr("Key configured")
                  : tr("The key will be removed")
                : placeholder
            }
            value={String(c[key])}
            onChange={(e) => set(key, e.target.value)}
          />
        </label>
        {password && configured && (
          <button type="button" onClick={() => set(key, "")}>
            {tr("Remove key")}
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      className="instanceForm"
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        report("");
        notice(false);
        try {
          const r = await fetch("/instance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(draft),
          });
          if (!r.ok) throw Error(await r.text());
          const response = (await r.json()) as Payload;
          init(response);
          change({});
          notice(true);
          saved(response.values.web !== "off");
        } catch (e) {
          report(e instanceof Error ? e.message : tr("Could not save."));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="instanceActions">
        {error ? (
          <p role="alert">{error}</p>
        ) : done ? (
          <span role="status">{tr("Changes saved")}</span>
        ) : (
          <span>{section==="mcp"?tr("Administrator connections"):tr("These settings apply to all users.")}</span>
        )}
        <button
          type="submit"
          className="dark"
          disabled={busy || !Object.keys(draft).length}
        >
          {busy ? tr("Saving…") : tr("Save changes")}
        </button>
      </div>
      <fieldset disabled={busy}>
        {section === "access" && (
          <>
            {toggle(
              "guests",
              tr("Allow guests"),
              tr("Use the app without an account."),
            )}
            {toggle(
              "registration",
              tr("Allow registration"),
              tr("New accounts require administrator approval."),
            )}
            <UserDirectory />
          </>
        )}
        {section === "language-model" && (
          <>
            {field(
              "llmUrl",
              tr("OpenAI-compatible API URL"),
              "http://localhost:11434/v1",
            )}
            {field("llmKey", tr("LLM key"), tr("Optional"), true)}
            {field("models", tr("Available models"), "modelo-a, modelo-b")}
            <p>
              {tr("Separate IDs with commas. Leave blank to query /models.")}
            </p>
            {toggle(
              "vision",
              tr("Vision"),
              tr("Send the image in context to the model."),
            )}
          </>
        )}
        {section === "comfyui" && (
          <>
            {field("comfyUrl", tr("ComfyUI URL"), "http://localhost:8188")}
            {field(
              "comfyKey",
              tr("ComfyUI key"),
              tr("Optional bearer token"),
              true,
            )}
            {field(
              "checkpoint",
              tr("SDXL checkpoint"),
              tr("Leave blank for Qwen workflows"),
            )}
            <p>
              {tr(
                "Enter the file name installed in ComfyUI. Changes apply to future jobs.",
              )}
            </p>
          </>
        )}
        {section === "retrieval" && (
          <>
            <label>
              {tr("Local retrieval")}
              <select
                value={c.search}
                onChange={(e) => set("search", e.target.value)}
              >
                <option value="off">{tr("Disabled")}</option>
                <option value="text">{tr("Text · SQLite FTS5")}</option>
                <option value="hybrid">
                  {tr("Hybrid · text and vectors")}
                </option>
                <option value="vector">{tr("Vector")}</option>
              </select>
            </label>
            <p>
              {tr(
                "Retrieval includes the conversation and project documents. Recent history stays in context.",
              )}
            </p>
            {["hybrid", "vector"].includes(c.search) && (
              <>
                {field("embeddingModel", tr("Embedding model"))}
                {field(
                  "embeddingUrl",
                  tr("Embedding URL"),
                  tr("Use LLM endpoint"),
                )}
                {field(
                  "embeddingKey",
                  tr("Embedding key"),
                  tr("Optional"),
                  true,
                )}
                <p>
                  {tr(
                    "Indexing sends excerpts from saved conversations and documents to the configured service.",
                  )}
                </p>
              </>
            )}
            <label>
              {tr("Web search")}
              <select
                value={c.web}
                onChange={(e) => set("web", e.target.value)}
              >
                <option value="off">{tr("Disabled")}</option>
                <option value="searxng">SearXNG</option>
                <option value="brave">Brave Search</option>
              </select>
            </label>
            {c.web === "searxng" &&
              field("webUrl", tr("SearXNG URL"), "https://search.example.com")}
            {c.web !== "off" && (
              <>
                {field(
                  "webKey",
                  tr("Search API key"),
                  c.web === "brave"
                    ? tr("Required")
                    : tr("Optional bearer token"),
                  true,
                )}
                <p>
                  {tr(
                    "Type /search followed by your query in chat. Only the query is sent to the search engine.",
                  )}
                </p>
              </>
            )}
            <label>
              {tr("Results per search")}
              <input
                type="number"
                min={1}
                max={20}
                value={c.limit || ""}
                required
                onChange={(e) => set("limit", Number(e.target.value))}
              />
            </label>
          </>
        )}
        {section === "mcp" && (
          <McpSettings
            servers={c.mcp}
            configured={snapshot.configured}
            change={(servers) => set("mcp", servers)}
          />
        )}
        {section !== "access" && section !== "mcp" && (
          <p>
            {tr(
              "When changing an endpoint or search engine, enter a new key if needed. The previous key will not transfer.",
            )}
          </p>
        )}
      </fieldset>
    </form>
  );
}

type Member = {
  name: string;
  id: string;
  email: string;
  status: "active" | "disabled" | "pending";
  admin: number;
};
function UserDirectory() {
  const [rows, set] = useState<Member[]>([]),
    [busy, wait] = useState(true),
    [error, report] = useState(""),
    [filter, search] = useState(""),
    [confirm, choose] = useState("");
  async function load(id?: string, action?: string) {
    wait(true);
    report("");
    choose("");
    try {
      const response = await fetch(
        "/instance/users",
        id
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, action }),
            }
          : { cache: "no-store" },
      );
      if (!response.ok)
        throw Error(
          response.status === 409
            ? tr("Account unavailable or already updated.")
            : tr("Could not load users."),
        );
      set(await response.json());
    } catch (e) {
      report(e instanceof Error ? e.message : tr("Connection failed."));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const n = rows.filter((x) => x.status === "pending").length;
  const matches = rows.filter((x) =>
    (x.name + " " + x.email)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <section className="userDirectory" aria-busy={busy}>
      <div>
        <strong>
          {tr("Users")} · {rows.length}
        </strong>
        {n > 0 && (
          <small>
            {tr("Pending")} · {n}
          </small>
        )}
        <button disabled={busy} type="button" onClick={() => load()}>
          {tr("Refresh")}
        </button>
      </div>
      <p>
        {tr(
          "Changes to accounts apply immediately. Disabling an account ends its sessions.",
        )}
      </p>
      <input
        type="search"
        aria-label={tr("Search by name or email")}
        placeholder={tr("Search by name or email")}
        value={filter}
        onChange={(e) => {
          search(e.target.value);
          choose("");
        }}
      />
      {error && <p role="alert">{error}</p>}
      {!busy && !error && !matches.length && <p>{tr("No matching users.")}</p>}
      {matches.map((x) => (
        <div key={x.id} data-state={x.status}>
          <span>
            <strong>{x.name}</strong>
            <br />
            {x.email}
            <small>
              {x.admin
                ? tr("Administrator")
                : x.status === "pending"
                  ? tr("Pending")
                  : x.status === "active"
                    ? tr("Active")
                    : tr("Disabled")}
            </small>
          </span>
          {!x.admin && (
            <div>
              {confirm === x.id ? (
                <>
                  <button type="button" onClick={() => choose("")}>
                    {tr("Cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      load(x.id, x.status === "pending" ? "decline" : "disable")
                    }
                  >
                    {tr("Confirm")}
                  </button>
                </>
              ) : (
                <>
                  {x.status !== "active" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        load(
                          x.id,
                          x.status === "pending" ? "approve" : "enable",
                        )
                      }
                    >
                      {x.status === "pending" ? tr("Approve") : tr("Activate")}
                    </button>
                  )}
                  {x.status !== "disabled" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => choose(x.id)}
                    >
                      {x.status === "pending"
                        ? tr("Decline")
                        : tr("Deactivate")}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function ProfileEditor({
  user,
  renamed,
}: {
  user: User;
  renamed: (name: string) => void;
}) {
  const [name, setName] = useState(user.name),
    [password, expand] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState(""),
    [notice, notify] = useState("");
  return (
    <form
      className="accountForm profileEditor"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget,
          data = new FormData(form);
        report("");
        notify("");
        if (password && data.get("password") !== data.get("confirm")) {
          report(tr("Passwords must match."));
          return;
        }
        wait(true);
        try {
          const response = await fetch("/account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              password
                ? {
                    current: data.get("current"),
                    password: data.get("password"),
                  }
                : { name: name.trim() },
            ),
          });
          if (!response.ok) throw Error(await response.text());
          if (password) {
            expand(false);
            notify(tr("Password changed. Other sessions have ended."));
          } else {
            const result = await response.json();
            renamed(result.name);
            setName(result.name);
            notify(tr("Changes saved"));
          }
        } catch (e) {
          report(e instanceof Error ? e.message : tr("Connection failed."));
        } finally {
          wait(false);
        }
      }}
    >
      {password ? (
        <>
          <input hidden readOnly autoComplete="username" value={user.email} />
          <label>
            {tr("Current password")}
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
            />
          </label>
          <label>
            {tr("New password")}
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={256}
              placeholder={tr("At least 10 characters")}
            />
          </label>
          <label>
            {tr("Confirm password")}
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={256}
            />
          </label>
          <small>
            {tr("Changing your password signs you out on other devices.")}
          </small>
        </>
      ) : (
        <label>
          {tr("Name")}
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              notify("");
            }}
            autoComplete="name"
            required
            maxLength={100}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <small role="status">{notice}</small>}
      <div className="settingsLine">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            expand(!password);
            notify("");
            report("");
          }}
        >
          {password ? tr("Cancel") : tr("Change password")}
        </button>
        <button
          className="dark"
          type="submit"
          disabled={
            busy || (!password && (!name.trim() || name.trim() === user.name))
          }
        >
          {busy ? tr("Saving…") : tr("Save changes")}
        </button>
      </div>
    </form>
  );
}
