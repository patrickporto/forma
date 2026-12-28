import { useState, useEffect } from "react";
import { Plus, Plug, Trash2, Check } from "lucide-react";
import { tr } from "./i18n";
import type { McpServer } from "./instance";

import "./mcp.css";

type Definition = {
  name: string;
  description?: string;
  readOnly: boolean;
  fields: string[];
};

function Connection({
  personal,
  server,
  hasKey,
  update,
  remove,
}: {
  personal?: boolean;
  server: McpServer;
  hasKey: boolean;
  update: (s: McpServer) => void;
  remove: () => void;
}) {
  const [tools, list] = useState<Definition[]>();
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const automatic = server.automatic ?? server.tools.length === 0;
  const [retry, refresh] = useState(0);
  useEffect(() => {
    list(undefined);
    report("");
    wait(false);
    if (!server.name || !/^https?:\/\/[^/]+/i.test(server.url)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => discover(controller.signal), 650);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [server.name, server.url, server.key, personal, retry]);
  async function discover(signal: AbortSignal) {
    wait(true);
    report("");
    try {
      const result = await fetch(
        personal ? "/mcp/personal/discover" : "/mcp/discover",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(server),
          signal,
        },
      );
      if (!result.ok) throw Error(await result.text());
      const data = await result.json();
      if (!signal.aborted) list(data);
    } catch (e) {
      if (signal.aborted) return;
      report(
        e instanceof Error
          ? e.message
          : tr(
              "Could not retrieve the MCP tool list. Check server availability.",
            ),
      );
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  const available =
    tools ??
    server.tools.map(
      (name) => ({ name }) as Partial<Definition> & { name: string },
    );
  return (
    <section className="mcpConnection">
      <div className="mcpHeading">
        <Plug size={17} />
        <strong>{server.name || "MCP"}</strong>
        <button type="button" onClick={remove} aria-label={tr("Remove server")}>
          <Trash2 size={16} />
        </button>
      </div>
      <label>
        {tr("Server name")}
        <input
          value={server.name}
          maxLength={40}
          pattern={"[a-zA-Z0-9_\\-]+"}
          placeholder="catalog"
          required
          onChange={(e) => update({ ...server, name: e.target.value })}
        />
      </label>
      <label>
        Streamable HTTP
        <input
          value={server.url}
          type="url"
          required
          placeholder="https://example.org/mcp"
          onChange={(e) => {
            list(undefined);
            report("");
            update({
              ...server,
              url: e.target.value,
              tools: [],
              automatic: true,
              key: "",
            });
          }}
        />
      </label>
      <label>
        {tr("Optional bearer token")}
        <input
          type="password"
          autoComplete="new-password"
          placeholder={
            hasKey && server.key === undefined
              ? tr("Key configured")
              : tr("Optional")
          }
          value={server.key ?? ""}
          onChange={(e) => {
            list(undefined);
            update({ ...server, key: e.target.value });
          }}
        />
      </label>
      {hasKey && server.key === undefined && (
        <button type="button" onClick={() => update({ ...server, key: "" })}>
          {tr("Remove key")}
        </button>
      )}
      <label>
        {tr("Tool timeout (seconds)")}
        <input
          type="number"
          min={1}
          max={600}
          step={1}
          inputMode="numeric"
          placeholder="120"
          value={server.timeoutSeconds ?? ""}
          onChange={(e) =>
            update({
              ...server,
              timeoutSeconds:
                e.target.value === "" ? undefined : e.target.valueAsNumber,
            })
          }
          onBlur={() => {
            if (server.timeoutSeconds !== undefined)
              update({
                ...server,
                timeoutSeconds: Math.min(
                  600,
                  Math.max(1, Math.round(server.timeoutSeconds)),
                ),
              });
          }}
        />
        <small>
          {tr("1–600 seconds per call. Leave blank for 120 seconds.")}
        </small>
      </label>
      {tools && !busy && !error && (
        <p role="status">
          {tr("Connected tools")} · {tools.length}
        </p>
      )}
      {busy && <p role="status">{tr("Checking connection…")}</p>}
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => refresh((n) => n + 1)}>
            {tr("Refresh")}
          </button>
        </p>
      )}
      <button
        type="button"
        className="pill"
        role="switch"
        aria-checked={automatic}
        onClick={() =>
          update({
            ...server,
            automatic: !automatic,
            tools: automatic ? [] : server.tools,
          })
        }
      >
        {automatic && <Check size={16} />}
        {tr("Automatically include new tools")}
      </button>
      {!automatic && !server.tools.length && (
        <p>
          {tr("Select at least one tool and save to use this server in chat.")}
        </p>
      )}
      {tools?.length === 0 && <p>{tr("No tools found.")}</p>}
      {!!available.length && (
        <>
          <h4>
            {tr("Allowed tools")} ·{" "}
            {automatic ? available.length : server.tools.length}
          </h4>
          <div className="mcpTools">
            {available.map((item) => {
              const selected = automatic || server.tools.includes(item.name);
              return (
                <button
                  type="button"
                  key={item.name}
                  aria-pressed={selected}
                  onClick={() =>
                    update({
                      ...server,
                      automatic: false,
                      tools: automatic
                        ? available
                            .filter((x) => x.name !== item.name)
                            .map((x) => x.name)
                        : selected
                          ? server.tools.filter((t) => t !== item.name)
                          : [...server.tools, item.name],
                    })
                  }
                >
                  <span>
                    <b>{item.name}</b>
                    {item.readOnly !== undefined && (
                      <small>
                        {item.readOnly
                          ? tr("Read only")
                          : tr("Exact JSON required")}
                      </small>
                    )}
                    {item.description && <small>{item.description}</small>}
                    {!!item.fields?.length && (
                      <code>{item.fields.join(", ")}</code>
                    )}
                  </span>
                  {selected ? <Check size={17} /> : <Plus size={17} />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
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
  const [generation, reset] = useState(0);
  return (
    <>
      <p>
        {tr(
          personal
            ? "Private to your account. Use /mcp in chat. Public HTTPS servers only."
            : "Only administrators can use these tools. Type /mcp in chat to select a tool.",
        )}
      </p>
      <p>
        {tr("Use a unique name with letters, numbers, underscores or hyphens.")}
      </p>
      <p>
        {tr(
          "Chat can use enabled read-only tools automatically. Other tools require your review.",
        )}
      </p>
      {servers.map((s, i) => (
        <Connection
          key={generation + "-" + i}
          personal={personal}
          server={s}
          hasKey={configured["mcp:" + s.name]}
          update={(server) =>
            change(servers.map((item, j) => (j === i ? server : item)))
          }
          remove={() => {
            reset(generation + 1);
            change(servers.filter((_, j) => i !== j));
          }}
        />
      ))}
      <button
        type="button"
        className="pill"
        disabled={servers.length >= 12}
        onClick={() => change([...servers, { name: "", url: "", tools: [] }])}
      >
        <Plus size={16} />
        {tr("Add server")}
      </button>
    </>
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
        <span role="status">{error || (saved ? tr("Changes saved") : "")}</span>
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
