import {serversFor,withMicrosoftToken} from "./microsoft365"
import {azurePackage,localSpec,stdioUrl} from "./stdio-spec"
import {localTransport} from "./stdio-mcp"
import type { TraceCall } from "./answer-activity";
import { personal, personalFetch } from "./personal-mcp";
import { createMCPClient } from "@ai-sdk/mcp";
import { generateText, tool, jsonSchema, type LanguageModel } from "ai";
import { type McpServer } from "./instance";
import { tr } from "./i18n";

export const mcpCommand =
  /^\/mcp\s+((?:me:)?[\w-]+)\/([\w.-]+)(?:\s+([\s\S]*))?$/i;

const executionMs = (server: McpServer) =>
  (server.timeoutSeconds ?? 120) * 1000;

async function connect(
  server: McpServer,
  signal: AbortSignal,
  privateTool = false,
  trace?: TraceCall["mcp"],
) {
  signal.throwIfAborted();
  const token = server.key
    ?.trim()
    .replace(/^Bearer\s+/i, "")
    .trim();
  const local = !privateTool && server.url.startsWith("stdio:") ? await localTransport(server.url,server.key,signal) : undefined;
  if(local && trace){trace.stdio=true; trace.method="initialize"}
  const pending = createMCPClient({
    name: "Forma",
    maxRetries: 0,
    transport: local ?? {
      type: "http",
      url: server.url,
      redirect: "error",
      headers: token ? { Authorization: "Bearer " + token } : {},
      fetch: Object.assign(
        async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
          const method =
            typeof init?.body === "string"
              ? JSON.parse(init.body).method
              : undefined;
          const tracked =
            trace &&
            ["initialize", "tools/list", "tools/call"].includes(method);
          if (tracked) {
            trace.method = method;
            delete trace.http;
          }
          const deadline = AbortSignal.timeout(
            method === "tools/call" ? executionMs(server) : 30_000,
          );
          try {
            const options: RequestInit & { timeout: false } = {
              ...init,
              timeout: false, // The abort signal below owns the per-call deadline.
              redirect: "error",
              signal: AbortSignal.any([
                signal,
                deadline,
                ...(init?.signal ? [init.signal] : []),
              ]),
            };
            const response = await (privateTool ? personalFetch : fetch)(
              url,
              options,
            );
            if (tracked && trace.method === method)
              trace.http = response.status;
            return response;
          } catch (error) {
            if (tracked && deadline.aborted) trace.timeout = true;
            throw error;
          }
        },
        { preconnect: fetch.preconnect },
      ),
    },
  });
  // Some transports acknowledge initialization without returning a response.
  return new Promise<Awaited<typeof pending>>((resolve, reject) => {
    const cancel = () => {void local?.close().catch(()=>{});reject(signal.reason)};
    signal.addEventListener("abort", cancel, { once: true });
    pending
      .then((client) => {
        if (signal.aborted) void client.close().catch(() => {});
        else resolve(client);
      }, reject)
      .finally(() => signal.removeEventListener("abort", cancel));
  });
}
type Client = Awaited<ReturnType<typeof connect>>;
async function definitions(client: Client, signal: AbortSignal) {
  const items = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await client.listTools({
      params: cursor ? { cursor } : undefined,
      options: { signal, timeout: 10000 },
    });
    for (const item of result.tools) {
      if (/^[\w.-]{1,128}$/.test(item.name)) items.push(item);
      if (items.length > 500) throw Error("Tool limit");
    }
    cursor = result.nextCursor;
    if (!cursor) return items;
  }
  throw Error("Pagination limit");
}

const automatic = (s: McpServer) => s.automatic ?? s.tools.length === 0;
const permits = (s: McpServer, name: string) =>
  automatic(s) || s.tools.includes(name);
function isRead(
  server: McpServer,
  item: Awaited<ReturnType<typeof definitions>>[number],
) {
  const hint = item.annotations?.readOnlyHint;
  if (hint !== undefined) return hint;
  // Flux does not publish annotations for its task listing.
  const url = new URL(server.url);
  return (
    url.origin === "https://flux.patrickporto.com" &&
    item.name === "flux_list_cards"
  );
}
function diagnose(error: unknown) {
  let cause = error;
  for (let n = 0; n < 5 && cause instanceof Error; n++) {
    const e = cause as Error & { statusCode?: number; code?: string };
    const status = e.statusCode ?? Number(e.message.match(/HTTP (\d{3})/)?.[1]);
    if (status === 401 || status === 403)
      return {
        message: tr("MCP access denied. Check the token and its permissions."),
        retry: false,
      };
    if (status === 404 || status === 405)
      return {
        message: tr("MCP endpoint not found. Check the Streamable HTTP URL."),
        retry: false,
      };
    if (status === 429)
      return {
        message: tr("MCP rate limit reached. Try again later."),
        retry: false,
      };
    if (status >= 500)
      return {
        message: tr("MCP server temporarily unavailable."),
        retry: true,
      };
    if (e.name === "TimeoutError" || /timed? ?out/i.test(e.message))
      return { message: tr("MCP connection timed out."), retry: true };
    if (e.message === "Private address")
      return {
        message: tr("Use unique names and public HTTPS endpoints."),
        retry: false,
      };
    if (/CERT|TLS|SSL/.test(e.code ?? ""))
      return {
        message: tr("MCP certificate verification failed."),
        retry: false,
      };
    cause = e.cause;
  }
  return {
    message: tr(
      "Could not retrieve the MCP tool list. Check server availability.",
    ),
    retry: true,
  };
}
export function discoveryError(error: unknown) {
  return new Response(diagnose(error).message, { status: 502 });
}
async function loadDefinitions(
  server: McpServer,
  privateTool: boolean,
  abort: AbortSignal,
  timeout: number,
) {
  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.any([abort, AbortSignal.timeout(timeout)]);
    try {
      const client = await connect(server, signal, privateTool);
      try {
        return await definitions(client, signal);
      } finally {
        await client.close().catch(() => {});
      }
    } catch (error) {
      const reason = signal.aborted ? signal.reason : error;
      if (attempt || abort.aborted || !diagnose(reason).retry) throw reason;
      await Bun.sleep(350);
    }
  }
}
export async function discover(
  server: McpServer,
  privateTool = false,
  signal = new AbortController().signal,
) {
  const spec = localSpec(server.url);
  // Listing Azure tools does not require access to the host identity.
  if (spec?.cli) server = {...server, url:stdioUrl({...spec,cli:false}),key:""};
  return (await loadDefinitions(server, privateTool, signal, 7500)).map(
    (t) => ({
      name: t.name,
      description: t.description?.slice(0, 320),
      readOnly: isRead(server, t),
      fields: Object.keys(t.inputSchema.properties ?? {}).slice(0, 20),
    }),
  );
}
export async function runMcp(
  match: RegExpMatchArray,
  account: { id: string; admin: number },
  model: LanguageModel | undefined,
  abort: AbortSignal,
  claim: () => boolean,
  inspect?: (keys: string[]) => void,
  trace?: TraceCall["mcp"],
  onResult?: (text: string, source?: import("./table-pages").Source) => void,
  expectedUrl?: string,
) {
  const [, name, requested, input = ""] = match;
  const privateTool = name.startsWith("me:");
  const available = () =>
    privateTool ? personal(account.id) : serversFor(account);
  const server = available().find(
    (s) =>
      s.name === (privateTool ? name.slice(3) : name) && permits(s, requested),
  );
  if (!server || (expectedUrl && server.url !== expectedUrl))
    throw Error(
      tr(
        "This MCP tool is not enabled. Check the server and tool in Settings.",
      ),
    );
  const spec = localSpec(server.url);
  if (spec?.pkg===azurePackage && !spec.cli && !server.key?.trim())
    throw Error(tr("Enter a PAT to access Azure DevOps."));
  const signal = AbortSignal.any([
    abort,
    AbortSignal.timeout(60_000 + executionMs(server)),
  ]);
  try {
    const client = await connect(await withMicrosoftToken(server), signal, privateTool, trace);
    try {
      if(trace?.stdio) trace.method="tools/list"
      const definition = (await definitions(client, signal)).find(
        (t) => t.name === requested,
      );
      if (!definition)
        throw Error(
          tr(
            "This MCP tool is not enabled. Check the server and tool in Settings.",
          ),
        );
      const readOnly = isRead(server, definition);
      if (expectedUrl && !readOnly) throw Error("Read-only tool required");
      let args: Record<string, unknown>;
      if (input.trim().startsWith("{") || !input.trim()) {
        try {
          args = JSON.parse(input.trim() || "{}");
          if (
            !args ||
            Array.isArray(args) ||
            typeof args !== "object" ||
            (!readOnly && !input.trim())
          )
            throw Error();
        } catch {
          throw Error(
            tr(
              "Provide the exact MCP arguments as a JSON object. Use {} for no arguments.",
            ),
          );
        }
      } else {
        if (!readOnly)
          throw Error(
            tr(
              "Provide the exact MCP arguments as a JSON object. Use {} for no arguments.",
            ),
          );
        if (!model) throw Error("Missing arguments");
        const plan = await generateText({
          model,
          maxRetries: 0,
          abortSignal: signal,
          system:
            "Translate only the supplied request into arguments for the selected tool. Do not invent values.",
          prompt: input,
          tools: {
            selected_tool: tool({
              description: definition.description?.slice(0, 1200) ?? requested,
              inputSchema: jsonSchema<Record<string, unknown>>(
                definition.inputSchema as any,
              ),
            }),
          },
          toolChoice: { type: "tool", toolName: "selected_tool" },
        });
        const call = plan.toolCalls[0];
        if (!call || call.invalid || call.toolName !== "selected_tool")
          throw Error(tr("Invalid tool arguments"));
        args = call.input as Record<string, unknown>;
      }
      if (
        !available().some(
          (s) =>
            s.name === server.name &&
            s.url === server.url &&
            s.key === server.key &&
            permits(s, requested),
        ) ||
        signal.aborted
      )
        throw Error("Configuration changed");
      if (!readOnly && !claim())
        throw Error(
          tr(
            "This action was already attempted. Check the MCP server before sending a new request.",
          ),
        );
      inspect?.(Object.keys(args));
      if(trace?.stdio) trace.method="tools/call"
      const result = await client.callTool({
        name: requested,
        arguments: args,
        options: { signal, timeout: executionMs(server) },
      });
      if (result.isError && trace) trace.rejected = true;
      if (result.isError)
        throw Error(
          tr("The MCP tool rejected the request. Check its arguments."),
        );
      const text = result.structuredContent
        ? JSON.stringify(result.structuredContent)
        : Array.isArray(result.content)
          ? result.content
              .filter((c) => c.type === "text" && typeof c.text === "string")
              .map((c) => c.text)
              .join("\n")
          : "";
      onResult?.(
        text,
        readOnly
          ? {
              path: name + "/" + requested,
              url: server.url,
              args,
              properties: definition.inputSchema.properties ?? {},
            }
          : undefined,
      );
      return text.length > 24000
        ? text.slice(0, 24000) + "\n[truncated]"
        : text || "[No text returned]";
    } finally {
      await client.close().catch(() => {});
    }
  } catch (error) {
    if (trace && error instanceof Error) {
      if (
        signal.reason?.name === "TimeoutError" ||
        error.name === "TimeoutError" ||
        /timed? ?out/i.test(error.message)
      )
        trace.timeout = true;
      const code = (error as Error & { code?: number }).code;
      if (typeof code === "number" && code < 0) trace.rpc = code;
    }
    throw error;
  }
}

type Catalog = Awaited<ReturnType<typeof definitions>>;
const catalogs = new Map<string, { expires: number; items: Catalog }>();
async function catalog(
  server: McpServer,
  personalTool: boolean,
  owner: string,
  abort: AbortSignal,
) {
  const key = Bun.SHA256.hash(
    JSON.stringify([owner, personalTool, server]),
    "hex",
  );
  const hit = catalogs.get(key);
  if (hit && hit.expires > Date.now()) return hit.items;
  const items = (
    await loadDefinitions(server, personalTool, abort, 4500)
  ).filter((i) => permits(server, i.name));
  if (catalogs.size >= 64) catalogs.delete(catalogs.keys().next().value!);
  catalogs.set(key, { items, expires: Date.now() + 120000 });
  return items;
}
function words(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}
function namedLookup(text: string, server: McpServer) {
  const query = words(text).join(" ");
  if (
    !/^(como (estao|esta|anda|andam|vai|ficou)|quais|quantos|quantas|liste|mostre|consulte|verifique|busque|qual (o|a|e)|status|list|show|check|find|how (are|is|many)|what (are|is))\b/.test(
      query,
    )
  )
    return false;
  if (
    /\b(nao|sem|without|not|tutorial|exemplo|example|explique|configure|configurar|integrar)\b/.test(
      query,
    )
  )
    return false;
  const name = words(server.name)
    .filter((w) => w !== "mcp" && w !== "server")
    .join(" ");
  return name.length >= 2 && (" " + query + " ").includes(" " + name + " ");
}
export async function chatMcp(
  account: { id: string; admin: number },
  abort: AbortSignal,
  text: string,
) {
  const entries = [
    ...personal(account.id).map((server) => ({ server, privateTool: true })),
    ...serversFor(account).map((server) => ({ server, privateTool: false })),
  ];
  const named = entries.filter((e) => namedLookup(text, e.server));
  const focused = named.length === 1 ? named[0] : undefined;
  const candidates = focused
    ? [focused]
    : entries.filter((x) => automatic(x.server) || x.server.tools.length);
  const routes = new Map<string, { path: string; readOnly: boolean }>();
  const tools: import("ai").ToolSet = {};
  const groups = await Promise.all(
    candidates.map(async ({ server, privateTool }) => {
      const path = (privateTool ? "me:" : "") + server.name;
      if (!automatic(server) && !server.tools.length)
        return { path, items: [] };
      try {
        return {
          path,
          items: await catalog(server, privateTool, account.id, abort),
        };
      } catch (error) {
        return { path, items: [], failure: diagnose(error).message };
      }
    }),
  );
  for (const [index, { path, items }] of groups.entries()) {
    const server = candidates[index].server;
    const terms = words(text);
    if (terms.some((t) => /^tarefas?$/.test(t)))
      terms.push("task", "tasks", "issues", "cards");
    const score = (item: Catalog[number]) => {
      const keys = words(item.name.replace(/([a-z])([A-Z])/g, "$1 $2"));
      return (
        keys.filter((k) => terms.includes(k)).length * 10 +
        Number(isRead(server, item)) * 3 +
        Number(
          keys.some((k) => ["list", "search", "find", "lookup"].includes(k)),
        )
      );
    };
    const ranked = [...items].sort((a, b) => score(b) - score(a));
    const reads = ranked.filter(
      (i) =>
        isRead(server, i) &&
        (i.name !== "flux_list_cards" ||
          terms.some((t) =>
            ["card", "cards", "task", "tasks", "tarefas", "tarefa"].includes(t),
          )),
    );
    for (const item of focused && reads.length ? reads : ranked) {
      if (routes.size >= 32) break;
      const name = (
        "mcp_" +
        routes.size +
        "_" +
        item.name.replace(/[^a-zA-Z0-9_-]/g, "_")
      ).slice(0, 64);
      const readOnly = isRead(server, item);
      const target = path + "/" + item.name;
      routes.set(name, { path: target, readOnly });
      tools[name] = tool({
        description:
          (readOnly ? "Read from " : "Prepare for user review: ") +
          target +
          ". " +
          (item.description ?? "").slice(0, 700),
        inputSchema: jsonSchema<Record<string, unknown>>(
          item.inputSchema as any,
        ),
      });
    }
  }
  return {
    routes,
    tools,
    focused: focused?.server.name,
    failure: focused ? groups[0]?.failure : undefined,
    unavailable: groups.filter((g) => !g.items.length).map((g) => g.path),
  };
}

export async function menuTools(
  user: { id: string; admin: number },
  signal: AbortSignal,
) {
  const servers = [
    ...personal(user.id).map((server) => ({ server, privateTool: true })),
    ...serversFor(user).map((server) => ({ server, privateTool: false })),
  ];
  return (
    await Promise.all(
      servers.map(async ({ server, privateTool }) => {
        const names = automatic(server)
          ? await catalog(server, privateTool, user.id, signal)
              .then((items) => items.map((t) => t.name))
              .catch(() => [])
          : server.tools;
        return names.map(
          (name) => (privateTool ? "me:" : "") + server.name + "/" + name,
        );
      }),
    )
  ).flat();
}
