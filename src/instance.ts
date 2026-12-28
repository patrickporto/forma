import {localSpec} from "./stdio-spec"
import { tr } from "./i18n";
import type { Database } from "bun:sqlite";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { z } from "zod";
const base = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        /^https?:$/.test(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  })
  .transform((v) => v.replace(/\/+$/, ""));
const secret = z
  .string()
  .max(4096)
  .regex(/^[^\r\n]*$/);
export const mcpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{1,40}$/),
    url: z
      .string()
      .trim()
      .max(2048)
      .refine((value) => !!localSpec(value) || base.safeParse(value).success),
    ownerId: z.string().uuid().optional(),
    key: secret.optional(),
    timeoutSeconds: z.number().int().min(1).max(600).optional(),
    automatic:z.boolean().optional(),
    tools: z.array(z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)).max(500),
  })
  .strict();
export type McpServer = z.infer<typeof mcpSchema>;
function bindSession(server: McpServer): McpServer {
  if (!localSpec(server.url)?.cli) return server;
  const path = "data/azure-devops.owner";
  const ownerId = existsSync(path) ? readFileSync(path, "utf8").trim() : "";
  return { ...server, ownerId: ownerId || "00000000-0000-0000-0000-000000000000" };
}
export function assignedServers(account: {id:string;admin:number|boolean}) {
  return config.mcp.filter(s => s.ownerId ? s.ownerId === account.id : !!account.admin);
}
export function resolveMcp(server: McpServer) {
  const prior = config.mcp.find(
    (s) => s.name === server.name && s.url === server.url,
  );
  return bindSession({ ...server, key: server.key ?? prior?.key ?? "" });
}
const schema = z
  .object({
    mcp: z
      .array(mcpSchema)
      .max(12)
      .refine((list) => new Set(list.map((s) => s.name)).size === list.length),
    guests: z.boolean(),
    registration: z.boolean(),
    llmUrl: base,
    llmKey: secret,
    models: z.string().max(8000),
    vision: z.boolean(),
    comfyUrl: base,
    comfyKey: secret,
    checkpoint: z.string().trim().max(300),
    search: z.enum(["off", "text", "hybrid", "vector"]),
    limit: z.number().int().min(1).max(20),
    embeddingUrl: z.union([base, z.literal("")]),
    embeddingKey: secret,
    embeddingModel: z.string().trim().max(300),
    web: z.enum(["off", "searxng", "brave"]),
    webUrl: z.union([base, z.literal("")]),
    webKey: secret,
  })
  .strict();
export type Config = z.infer<typeof schema>;
const env = process.env;
const defaults: Config = {
  mcp: [],
  guests: true,
  registration: false,
  llmUrl: env.LLM_URL || "http://127.0.0.1:11434/v1",
  llmKey: env.LLM_KEY || "",
  models: env.MODELS || "",
  vision: env.VISION !== "false",
  comfyUrl: env.COMFY_URL || "http://127.0.0.1:8188",
  comfyKey: env.COMFY_KEY || "",
  checkpoint: env.CHECKPOINT || "",
  search: env.EMBEDDING_MODEL ? "hybrid" : "text",
  limit: 5,
  embeddingUrl: env.EMBEDDING_URL || "",
  embeddingKey: env.EMBEDDING_KEY || "",
  embeddingModel: env.EMBEDDING_MODEL || "",
  web: "off",
  webUrl: "",
  webKey: "",
};
export let config = defaults;
const secrets = ["llmKey", "comfyKey", "embeddingKey", "webKey"] as const;
const keyPath = "data/instance.key";
let db: Database;
export function encrypt(value: string) {
  if (!existsSync(keyPath))
    writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", readFileSync(keyPath), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
export function decrypt(value: string) {
  const b = Buffer.from(value, "base64");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    readFileSync(keyPath),
    b.subarray(0, 12),
  );
  cipher.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([
    cipher.update(b.subarray(28)),
    cipher.final(),
  ]).toString("utf8");
}
let saved: Partial<Config> = {};
export function initConfig(database: Database) {
  db = database;
  db.exec(
    "create table if not exists instance_config(id integer primary key, data text not null)",
  );
  const row = db
    .query<{ data: string }, []>("select data from instance_config where id=1")
    .get();
  if (row) {
    saved = JSON.parse(row.data);
    for (const server of saved.mcp ?? [])
      if (server.key) server.key = decrypt(server.key);
    for (const k of secrets) if (saved[k]) saved[k] = decrypt(saved[k]!);
  }
  config = schema.parse({ ...defaults, ...saved });
  config.mcp = config.mcp.map(bindSession);
}
export function publicConfig() {
  const safe = { ...config };
  const configured: Record<string, boolean> = {};
  for (const k of secrets) {
    configured[k] = !!safe[k];
    safe[k] = "";
  }
  safe.mcp = config.mcp.map(({ key, ...server }) => {
    configured["mcp:" + server.name] = !!key;
    return server;
  });
  return { values: safe, configured };
}
export function configure(input: unknown) {
  const parsed = schema.partial().safeParse(input);
  if (!parsed.success)
    return new Response(
      tr("Check the fields, limits and HTTP or HTTPS URLs."),
      { status: 400 },
    );
  const patch = parsed.data;
  if (patch.mcp) patch.mcp = patch.mcp.map(resolveMcp);
  const next = { ...config, ...patch };
  for (const [url, key] of [
    ["llmUrl", "llmKey"],
    ["comfyUrl", "comfyKey"],
    ["embeddingUrl", "embeddingKey"],
    ["webUrl", "webKey"],
    ["web", "webKey"],
  ] as const) {
    if (next[url] !== config[url] && patch[key] === undefined)
      next[key] = patch[key] = "";
  }
  if (
    (next.embeddingUrl || next.llmUrl) !==
      (config.embeddingUrl || config.llmUrl) &&
    patch.embeddingKey === undefined
  )
    next.embeddingKey = patch.embeddingKey = "";
  if (["vector", "hybrid"].includes(next.search) && !next.embeddingModel)
    return new Response(tr("Enter the embedding model."), { status: 400 });
  if (next.web === "searxng" && !next.webUrl)
    return new Response(tr("Enter the SearXNG URL."), { status: 400 });
  if (next.web === "brave" && !next.webKey)
    return new Response(tr("Enter the Brave Search key."), { status: 400 });
  const updated = { ...saved, ...patch },
    stored = { ...updated };
  if (stored.mcp)
    stored.mcp = stored.mcp.map((s) => ({
      ...s,
      key: s.key ? encrypt(s.key) : "",
    }));
  for (const k of secrets) if (stored[k]) stored[k] = encrypt(stored[k]!);
  db.run("insert or replace into instance_config values(1,?)", [
    JSON.stringify(stored),
  ]);
  saved = updated;
  config = next;
  return publicConfig();
}
export async function webSearch(q: string, signal: AbortSignal) {
  const { web, webUrl, webKey, limit } = config;
  if (web === "off") throw Error(tr("Web search is disabled."));
  const brave = web === "brave";
  const url = new URL(
    brave
      ? "https://api.search.brave.com/res/v1/web/search"
      : webUrl + "/search",
  );
  url.searchParams.set("q", q);
  if (!brave) url.searchParams.set("format", "json");
  const headers = new Headers({ Accept: "application/json" });
  if (webKey)
    headers.set(
      brave ? "X-Subscription-Token" : "Authorization",
      brave ? webKey : "Bearer " + webKey,
    );
  const r = await fetch(url, {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    redirect: "error",
  });
  if (!r.ok) throw Error(tr("Web search unavailable."));
  const data = (await r.json()) as any;
  const results = brave ? data.web?.results : data.results;
  if (!Array.isArray(results)) throw Error(tr("Invalid search response."));
  return results
    .filter(
      (i) =>
        typeof i?.url === "string" &&
        i.url.length <= 4096 &&
        /^https?:\/\//.test(i.url) &&
        URL.canParse(i.url),
    )
    .slice(0, limit)
    .map((i) => ({
      webSource: {
        title: String(i.title || "").slice(0, 180),
        url: i.url,
        snippet: String(i.content || i.description || "").slice(0, 200),
      },
      body: [i.title, i.url, i.content || i.description]
        .join(" ")
        .slice(0, 1200),
    }));
}
