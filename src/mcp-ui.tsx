import { InstallServer } from "./mcp-install";
import { localSpec, azurePackage } from "./stdio-spec";
import { useEffect, useRef, useState, useId } from "react";
import {
  Plus,
  Plug,
  Trash2,
  Check,
  ChevronDown,
  RefreshCw,
  Server,
  Search,
  LockKeyhole,
  ShieldCheck,
  Wrench,
  SlidersHorizontal,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { tr } from "./i18n";
import type { McpServer } from "./instance";
import "./mcp.css";

type Definition = {
  name: string;
  description?: string;
  readOnly?: boolean;
  fields?: string[];
};
type Member = { id: string; email: string; status: string };
type ConnectionProps = {
  members: Member[];
  personal?: boolean;
  server: McpServer;
  hasKey: boolean;
  duplicate: boolean;
  update: (s: McpServer) => void;
  remove: () => void;
};

function ToolPicker({
  server,
  update,
  available,
}: {
  server: McpServer;
  update: ConnectionProps["update"];
  available: Definition[];
}) {
  const [query, search] = useState(""),
    [group, filter] = useState("all"),
    [limit, show] = useState(20),
    [detail, expand] = useState("");
  const automatic = server.automatic ?? server.tools.length === 0;
  const allowed = new Set(server.tools);
  const enabled = (t: Definition) => automatic || allowed.has(t.name);
  const visible = available.filter(
    (t) =>
      (group === "all" ||
        (group === "enabled" && enabled(t)) ||
        (group === "read" && t.readOnly) ||
        (group === "review" && t.readOnly === false)) &&
      [t.name, t.description, ...(t.fields ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const change = (tools: string[]) =>
    update({ ...server, automatic: false, tools });
  const all = available.map((t) => t.name);
  return (
    <div className="mcpPicker">
      <button
        className="mcpPolicy"
        type="button"
        role="switch"
        aria-label={tr("Automatically include new tools")}
        aria-checked={automatic}
        onClick={() =>
          update({
            ...server,
            automatic: !automatic,
            tools: automatic ? all : [],
          })
        }
      >
        <span>
          <strong>{tr("Automatically include new tools")}</strong>
          <small>
            {tr(
              "Read-only tools can run automatically. Other tools require your review.",
            )}
          </small>
        </span>
        <i aria-hidden="true" />
      </button>
      {available.length > 0 && (
        <>
          <div className="mcpSearch">
            <Search size={16} />
            <input
              type="search"
              placeholder={tr("Search tools")}
              aria-label={tr("Search tools")}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                show(20);
              }}
            />
          </div>
          <div className="mcpChips">
            {[
              ["all", tr("All")],
              ["enabled", tr("Enabled")],
              ["read", tr("Read only")],
              ["review", tr("Requires review")],
            ].map(([key, label]) => (
              <button
                type="button"
                aria-pressed={group === key}
                key={key}
                onClick={() => {
                  filter(key);
                  show(20);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mcpBulk">
            <span>
              {tr("Allowed tools")} · {available.filter(enabled).length}/
              {available.length}
            </span>
            <button
              type="button"
              disabled={!visible.length}
              onClick={() => {
                const names = new Set(
                  visible.slice(0, limit).map((t) => t.name),
                );
                const selected = automatic ? all : server.tools;
                change(
                  visible.slice(0, limit).every(enabled)
                    ? selected.filter((n) => !names.has(n))
                    : [...new Set([...selected, ...names])],
                );
              }}
            >
              {visible.length && visible.slice(0, limit).every(enabled)
                ? tr("Deselect visible")
                : tr("Select visible")}
            </button>
          </div>
          <div className="mcpTools">
            {visible.slice(0, limit).map((t) => (
              <div key={t.name} className="mcpTool">
                <button
                  type="button"
                  aria-pressed={enabled(t)}
                  aria-label={t.name}
                  onClick={() =>
                    change(
                      enabled(t)
                        ? (automatic ? all : server.tools).filter(
                            (n) => n !== t.name,
                          )
                        : [...server.tools, t.name],
                    )
                  }
                >
                  <i>{enabled(t) && <Check size={13} strokeWidth={3} />}</i>
                  <span>
                    <b>{t.name}</b>
                    {t.readOnly !== undefined && (
                      <small>
                        {t.readOnly ? (
                          <Eye size={13} />
                        ) : (
                          <ShieldCheck size={13} />
                        )}
                        {t.readOnly ? tr("Read only") : tr("Requires review")}
                      </small>
                    )}
                  </span>
                </button>
                {t.description || t.fields?.length ? (
                  <button
                    type="button"
                    aria-label={tr("Details") + " · " + t.name}
                    aria-expanded={detail === t.name}
                    onClick={() => expand(detail === t.name ? "" : t.name)}
                  >
                    <ChevronDown size={16} />
                  </button>
                ) : null}
                {detail === t.name && (
                  <div className="mcpDescription">
                    {t.description}
                    <div>
                      {t.fields?.map((k) => (
                        <code key={k}>{k}</code>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {!visible.length && <p>{tr("No results")}</p>}
            {visible.length > limit && (
              <button
                className="mcpMore"
                type="button"
                onClick={() => show(limit + 20)}
              >
                {tr("Show more")} · {visible.length - limit}
              </button>
            )}
          </div>
        </>
      )}
      {!automatic && !server.tools.length && (
        <p>
          {tr("Select at least one tool and save to use this server in chat.")}
        </p>
      )}
    </div>
  );
}

function Connection({
  members,
  personal,
  server,
  hasKey,
  duplicate,
  update,
  remove,
}: ConnectionProps) {
  const id = useId();
  const [open, expand] = useState(!server.name || !server.url),
    [tools, list] = useState<Definition[]>(),
    [error, report] = useState(""),
    [busy, wait] = useState(false),
    [retry, refresh] = useState(0),
    [confirm, ask] = useState(false),
    [reveal, show] = useState(false),
    [tab, select] = useState("connection");
  const name = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const validName = /^[a-zA-Z0-9_-]{1,40}$/.test(server.name);
  const address = URL.canParse(server.url) ? new URL(server.url) : null;
  const local = personal ? undefined : localSpec(server.url);
  const azure = local?.pkg === azurePackage;
  const needsPat =
    azure &&
    !local.cli &&
    !(server.key === undefined ? hasKey : server.key.trim());
  const validUrl =
    !!local ||
    (address &&
      /^https?:$/.test(address.protocol) &&
      !address.username &&
      !address.password &&
      !address.search &&
      !address.hash &&
      (!personal || (address.protocol === "https:" && !address.port)));
  const endpoint = useRef<HTMLInputElement>(null);
  const savedName = useRef(hasKey ? server.name : "");
  useEffect(() => {
    if (hasKey && server.key === undefined) savedName.current = server.name;
  }, [server.name, hasKey, server.key]);
  useEffect(() => {
    endpoint.current?.setCustomValidity(
      server.url && !validUrl
        ? tr(
            "Use a server URL without credentials, query parameters or fragments.",
          )
        : "",
    );
  }, [validUrl, server.url]);
  const ready = validName && validUrl && !duplicate;
  const automatic = server.automatic ?? server.tools.length === 0;
  const available: Definition[] =
    tools ?? server.tools.map((name) => ({ name }));
  const count = available.filter(
    (t) => automatic || server.tools.includes(t.name),
  ).length;
  const edit = () => {
    expand(true);
    select("connection");
    ask(false);
  };
  useEffect(() => {
    if (!server.name && !server.url) {
      name.current?.focus();
      panel.current?.scrollIntoView({ block: "nearest" });
    }
  }, []);
  useEffect(() => {
    name.current?.setCustomValidity(
      duplicate ? tr("Server names must be unique.") : "",
    );
  }, [duplicate]);
  useEffect(() => {
    list(undefined);
    report("");
    wait(!!ready);
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(
            personal ? "/mcp/personal/discover" : "/mcp/discover",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: server.name,
                url: server.url,
                key: server.key,
                tools: [],
              }),
              signal: controller.signal,
            },
          );
          if (!res.ok) {
            const message = await res.text();
            throw Error(
              message.length < 250 && !message.includes("<") ? message : "",
            );
          }
          const result = await res.json();
          if (!controller.signal.aborted) list(result);
        } catch (e) {
          if (!controller.signal.aborted)
            report(
              e instanceof Error && e.message && !(e instanceof TypeError)
                ? e.message
                : tr(
                    "Could not retrieve the MCP tool list. Check server availability.",
                  ),
            );
        } finally {
          if (!controller.signal.aborted) wait(false);
        }
      },
      server.key !== undefined ? 650 : 220,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [server.name, server.url, server.key, personal, retry, ready]);
  const status = error ? "error" : busy ? "busy" : tools ? "online" : "draft";
  return (
    <div
      ref={panel}
      className="mcpConnection"
      data-state={status}
      onInvalidCapture={(e) => {
        edit();
        if (
          e.target instanceof HTMLInputElement &&
          !e.target.getClientRects().length
        ) {
          e.preventDefault();
          const field = e.target;
          requestAnimationFrame(() => {
            field.focus();
            field.reportValidity();
          });
        }
      }}
    >
      <div className="mcpHeading">
        <button
          type="button"
          aria-controls={id}
          aria-expanded={open}
          onClick={() => {
            expand(!open);
            ask(false);
            show(false);
          }}
        >
          <span className="mcpGlyph">
            <Server size={19} />
          </span>
          <span className="mcpName">
            <strong>{server.name || tr("New server")}</strong>
            {!personal && server.ownerId && (
              <small>
                {tr("Only")} ·{" "}
                {members.find((m) => m.id === server.ownerId)?.email ||
                  tr("Restricted")}
              </small>
            )}
            <small>
              {local
                ? "stdio · " + local.pkg
                : address?.host || tr("Streamable HTTP endpoint")}
            </small>
          </span>
          <span className="mcpState" role="status">
            <i />
            {error
              ? tr("Connection failed.")
              : busy
                ? tr("Checking connection…")
                : needsPat
                  ? tr("PAT required")
                  : tools
                    ? tr("Connected") + " · " + count + "/" + tools.length
                    : tr("Draft")}
          </span>
          <ChevronDown size={17} />
        </button>
        {ready && (
          <button
            type="button"
            title={tr("Refresh")}
            aria-label={tr("Refresh") + " · " + server.name}
            disabled={busy}
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCw size={16} />
          </button>
        )}
      </div>
      {error && (
        <div className="mcpWarning" role="alert">
          <AlertCircle size={16} />
          {error}
        </div>
      )}
      <div id={id} className="mcpBody" hidden={!open}>
        <div className="mcpTabs">
          <button
            type="button"
            aria-pressed={tab === "connection"}
            onClick={edit}
          >
            <SlidersHorizontal size={15} />
            {tr("Connection")}
          </button>
          <button
            type="button"
            aria-pressed={tab === "tools"}
            onClick={() => {
              select("tools");
              ask(false);
              show(false);
            }}
          >
            <Wrench size={15} />
            {tr("Tools")}
            {tools && <span>{tools.length}</span>}
          </button>
        </div>
        <div className="mcpFields" hidden={tab !== "connection"}>
          {!personal && (
            <label>
              {tr("Who can use this server")}
              <select
                disabled={!!local?.cli || !members.length}
                value={server.ownerId ?? ""}
                onChange={(e) =>
                  update({ ...server, ownerId: e.target.value || undefined })
                }
              >
                <option value="">{tr("Administrators")}</option>
                {server.ownerId &&
                  !members.some((m) => m.id === server.ownerId) && (
                    <option value={server.ownerId}>{tr("Restricted")}</option>
                  )}
                {members
                  .filter(
                    (m) => m.status === "active" || m.id === server.ownerId,
                  )
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.email}
                    </option>
                  ))}
              </select>
              {local?.cli && (
                <small>{tr("Access is bound to the server sign-in.")}</small>
              )}
            </label>
          )}
          <label>
            {tr("Server name")}
            <input
              ref={name}
              value={server.name}
              maxLength={40}
              required
              pattern="[a-zA-Z0-9_\-]+"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="catalog"
              onChange={(e) => update({ ...server, name: e.target.value })}
            />
          </label>
          {duplicate ? (
            <small role="alert">{tr("Server names must be unique.")}</small>
          ) : (
            !validName &&
            server.name && (
              <small>
                {tr(
                  "Use a unique name with letters, numbers, underscores or hyphens.",
                )}
              </small>
            )
          )}
          {local ? (
            <div className="mcpLocal">
              <strong>{local.pkg}</strong>
              <small>
                {local.args.join(" · ")} {local.project}
              </small>
              {azure &&
                !server.key &&
                !(hasKey && server.key === undefined) && (
                  <small>
                    {local.cli
                      ? "Azure CLI"
                      : tr("Enter a PAT to access Azure DevOps.")}
                  </small>
                )}
            </div>
          ) : (
            <label>
              Streamable HTTP
              <input
                ref={endpoint}
                type="url"
                aria-label="Streamable HTTP"
                value={server.url}
                required
                pattern={personal ? "https://.+" : "https?://.+"}
                maxLength={2048}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://example.org/mcp"
                onChange={(e) =>
                  update({
                    ...server,
                    url: e.target.value,
                    tools: [],
                    automatic: true,
                    key: "",
                  })
                }
              />
            </label>
          )}
          {server.url && !validUrl && (
            <small role="alert">
              {personal
                ? tr("Use unique names and public HTTPS endpoints.")
                : tr("Enter a valid HTTP or HTTPS endpoint.")}
            </small>
          )}
          {savedName.current &&
            savedName.current !== server.name &&
            server.key === undefined && (
              <small role="alert">
                {tr(
                  "Changing the server name clears the saved token. Enter it again before saving.",
                )}
              </small>
            )}
          {(!local || azure || local.variable) && (
            <>
              {" "}
              <label htmlFor={id + "-token"}>
                {azure
                  ? tr("Personal access token")
                  : local
                    ? local.variable
                    : tr("Optional bearer token")}
              </label>
              <div className="mcpSecret">
                <LockKeyhole size={15} />
                <input
                  id={id + "-token"}
                  type={reveal ? "text" : "password"}
                  autoComplete="new-password"
                  value={server.key ?? ""}
                  maxLength={4096}
                  placeholder={
                    hasKey && server.key === undefined
                      ? tr("Key configured")
                      : needsPat
                        ? tr("Personal access token")
                        : tr("Optional")
                  }
                  onChange={(e) => update({ ...server, key: e.target.value })}
                />
                {hasKey && server.key === undefined ? (
                  <button
                    type="button"
                    onClick={() => update({ ...server, key: "" })}
                  >
                    {tr("Remove key")}
                  </button>
                ) : server.key ? (
                  <button
                    type="button"
                    aria-label={reveal ? tr("Hide token") : tr("Show token")}
                    onClick={() => show(!reveal)}
                  >
                    {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                ) : null}
              </div>
            </>
          )}
          <label className="mcpTimeout">
            <span>
              {tr("Tool timeout (seconds)")}
              <small>
                {tr("1–600 seconds per call. Leave blank for 120 seconds.")}
              </small>
            </span>
            <input
              type="number"
              min={1}
              max={600}
              step={1}
              inputMode="numeric"
              aria-label={tr("Tool timeout (seconds)")}
              placeholder="120"
              value={server.timeoutSeconds ?? ""}
              onChange={(e) =>
                update({
                  ...server,
                  timeoutSeconds:
                    e.target.value === "" ? undefined : e.target.valueAsNumber,
                })
              }
            />
          </label>
          <div className="mcpRemove">
            {confirm ? (
              <>
                <span>{tr("Remove this server?")}</span>
                <button type="button" onClick={() => ask(false)}>
                  {tr("Cancel")}
                </button>
                <button type="button" className="mcpDanger" onClick={remove}>
                  {tr("Remove server")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="mcpDanger"
                onClick={() => ask(true)}
              >
                <Trash2 size={15} />
                {tr("Remove server")}
              </button>
            )}
          </div>
        </div>
        {tab === "tools" && (
          <>
            {!tools && !busy && !error && (
              <p>
                {tr("Enter the server name and endpoint to discover tools.")}
              </p>
            )}
            {tools?.length === 0 && <p>{tr("No tools found.")}</p>}
            <ToolPicker server={server} update={update} available={available} />
          </>
        )}
      </div>
    </div>
  );
}

export function McpSettings({
  personal,
  servers,
  configured,
  change,
}: {
  personal?: boolean;
  servers: McpServer[];
  configured: Record<string, boolean>;
  change: (items: McpServer[]) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    if (personal) return;
    const controller = new AbortController();
    fetch("/instance/users", { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (r.ok) setMembers(await r.json());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [personal]);
  const [generation, reset] = useState(0);
  const add = (
    <button
      type="button"
      className="mcpAdd"
      disabled={servers.length >= 12}
      onClick={() => change([...servers, { name: "", url: "", tools: [] }])}
    >
      <Plus size={16} />
      {tr("Add server")}
    </button>
  );
  return (
    <div className="mcpHub">
      <div className="mcpIntro">
        <p>
          {tr(
            personal
              ? "Private to your account. Use /mcp in chat. Public HTTPS servers only."
              : "Choose administrators or a single account for each server. The selected account uses the server credentials.",
          )}
        </p>
        {servers.length > 0 && add}
      </div>
      {!personal && servers.length < 12 && (
        <InstallServer key={servers.length} servers={servers} change={change} />
      )}
      {!servers.length && (
        <div className="mcpEmpty">
          <Plug size={26} />
          <strong>{tr("Connect your first server")}</strong>
          <p>{tr("Add an endpoint to discover its tools automatically.")}</p>
          {add}
        </div>
      )}
      {servers.map((server, i) => (
        <Connection
          members={members}
          key={generation + "-" + i}
          personal={personal}
          server={server}
          duplicate={servers.some(
            (s, j) => j !== i && s.name === server.name && !!s.name,
          )}
          hasKey={configured["mcp:" + server.name]}
          update={(next) => change(servers.map((s, j) => (i === j ? next : s)))}
          remove={() => {
            reset(generation + 1);
            change(servers.filter((_, j) => i !== j));
          }}
        />
      ))}
    </div>
  );
}
export function McpMenu({
  draft,
  choose,
}: {
  draft: string;
  choose: (name: string) => void;
}) {
  const [items, list] = useState<string[]>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/mcp/tools", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then(list)
      .catch(() => {
        if (!controller.signal.aborted) list([]);
      });
    return () => controller.abort();
  }, []);
  const filter = draft.slice(4).trim().toLowerCase();
  return (
    <div className="mcpMenu">
      <strong>{tr("Select an MCP tool")}</strong>
      <small>
        {tr(
          "Tool arguments are sent to the selected server. Its result is shared with the model.",
        )}
      </small>
      {!items
        ? tr("Loading…")
        : !items.length
          ? tr("No enabled tools. Open Settings → MCP Servers.")
          : items
              .filter((s) => s.toLowerCase().includes(filter))
              .map((s) => (
                <button key={s} type="button" onClick={() => choose(s)}>
                  <Plug size={16} />
                  {s}
                </button>
              ))}
    </div>
  );
}

export function PersonalMcp() {
  const [data, set] = useState<{
    servers: McpServer[];
    configured: Record<string, boolean>;
  }>();
  const [busy, wait] = useState(false),
    [error, report] = useState(""),
    [dirty, mark] = useState(false),
    [saved, notice] = useState(false);
  async function sync(servers?: McpServer[]) {
    wait(true);
    report("");
    try {
      const r = await fetch(
        "/mcp/personal",
        servers
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(servers),
            }
          : { cache: "no-store" },
      );
      if (!r.ok) throw Error(await r.text());
      set(await r.json());
      mark(false);
      notice(!!servers);
    } catch (e) {
      report(e instanceof Error ? e.message : tr("Connection failed."));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void sync();
  }, []);
  return (
    <form
      className="instanceForm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void sync(data?.servers);
      }}
    >
      <div className="instanceActions">
        <span role="status">
          {error ||
            (saved
              ? tr("Changes saved")
              : dirty
                ? tr("Unsaved changes")
                : tr("Personal connections"))}
        </span>
        <button className="dark" disabled={busy || (!!data && !dirty)}>
          {busy
            ? tr("Please wait…")
            : data
              ? tr("Save changes")
              : tr("Refresh")}
        </button>
      </div>
      {data && (
        <fieldset disabled={busy}>
          <MicrosoftConnection />
          <McpSettings
            personal
            {...data}
            change={(servers) => {
              set({ ...data, servers });
              mark(true);
              notice(false);
            }}
          />
        </fieldset>
      )}
    </form>
  );
}

function MicrosoftConnection() {
  const [state, set] = useState<{ code?: string; connected: boolean }>();
  const [busy, wait] = useState(false),
    [error, fail] = useState(false);
  async function request(action: string) {
    wait(true);
    try {
      const r = await fetch("/mcp/microsoft365", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (r.status === 403) return;
      if (!r.ok) throw Error();
      set(await r.json());
      fail(false);
    } catch {
      fail(true);
      set({ connected: false });
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void request("status");
  }, []);
  useEffect(() => {
    if (!state?.code || busy) return;
    const timer = setTimeout(() => void request("poll"), 5500);
    return () => clearTimeout(timer);
  }, [state, busy]);
  if (!state) return null;
  return (
    <section className="mcpLocal">
      <strong>Microsoft Teams · Outlook</strong>
      <small>
        {tr("Read-only access to chats, teams, mail and calendar.")}
      </small>
      {error && (
        <small role="alert">
          {tr(
            "Sign-in failed. Try again with your assigned Microsoft account.",
          )}
        </small>
      )}
      {state.code ? (
        <>
          <strong style={{ userSelect: "text" }}>{state.code}</strong>
          <a
            href="https://microsoft.com/devicelogin"
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr("Enter this code at Microsoft")}
          </a>
        </>
      ) : (
        <button
          className="mcpAdd"
          type="button"
          disabled={busy}
          onClick={() =>
            void request(state.connected ? "disconnect" : "connect")
          }
        >
          {state.connected
            ? tr("Disconnect Microsoft 365")
            : tr("Sign in with Microsoft")}
        </button>
      )}
    </section>
  );
}
