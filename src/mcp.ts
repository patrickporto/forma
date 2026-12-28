import { personal, personalFetch } from "./personal-mcp";
import { createMCPClient } from "@ai-sdk/mcp";
import { generateText, tool, jsonSchema, type LanguageModel } from "ai";
import { config, type McpServer } from "./instance";
import { tr } from "./i18n";

export const mcpCommand =
  /^\/mcp\s+((?:me:)?[\w-]+)\/([\w.-]+)(?:\s+([\s\S]*))?$/i;

async function connect(
  server: McpServer,
  signal: AbortSignal,
  privateTool = false,
) {
  return createMCPClient({
    name: "Forma",
    maxRetries: 0,
    transport: {
      type: "http",
      url: server.url,
      redirect: "error",
      headers: server.key ? { Authorization: "Bearer " + server.key } : {},
      fetch: Object.assign(
        (url: Parameters<typeof fetch>[0], init?: RequestInit) =>
          (privateTool ? personalFetch : fetch)(url, {
            ...init,
            redirect: "error",
            signal: AbortSignal.any([
              signal,
              AbortSignal.timeout(30000),
              ...(init?.signal ? [init.signal] : []),
            ]),
          }),
        { preconnect: fetch.preconnect },
      ),
    },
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

export async function discover(server: McpServer, privateTool = false) {
  const signal = AbortSignal.timeout(15000);
  const client = await connect(server, signal, privateTool);
  try {
    return (await definitions(client, signal)).map((t) => ({
      name: t.name,
      description: t.description?.slice(0, 320),
      readOnly: t.annotations?.readOnlyHint === true,
      fields: Object.keys(t.inputSchema.properties ?? {}).slice(0, 20),
    }));
  } finally {
    await client.close().catch(() => {});
  }
}

export async function runMcp(
  match: RegExpMatchArray,
  account: { id: string; admin: number },
  model: LanguageModel,
  abort: AbortSignal,
  claim: () => boolean,
  inspect?: (keys: string[]) => void,
) {
  const [, name, requested, input = ""] = match;
  const privateTool = name.startsWith("me:");
  const available = () =>
    privateTool ? personal(account.id) : account.admin ? config.mcp : [];
  const server = available().find(
    (s) =>
      s.name === (privateTool ? name.slice(3) : name) &&
      s.tools.includes(requested),
  );
  if (!server)
    throw Error(
      tr(
        "This MCP tool is not enabled. Check the server and tool in Settings.",
      ),
    );
  const signal = AbortSignal.any([abort, AbortSignal.timeout(60000)]);
  const client = await connect(server, signal, privateTool);
  try {
    const definition = (await definitions(client, signal)).find(
      (t) => t.name === requested,
    );
    if (!definition)
      throw Error(
        tr(
          "This MCP tool is not enabled. Check the server and tool in Settings.",
        ),
      );
    const readOnly = definition.annotations?.readOnlyHint === true;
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
          s.tools.includes(requested),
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
    const result = await client.callTool({
      name: requested,
      arguments: args,
      options: { signal, timeout: 30000 },
    });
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
    return text.length > 24000
      ? text.slice(0, 24000) + "\n[truncated]"
      : text || "[No text returned]";
  } finally {
    await client.close().catch(() => {});
  }
}
