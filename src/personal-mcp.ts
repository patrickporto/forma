import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { db, one } from "./store";
import { encrypt, decrypt, mcpSchema, type McpServer } from "./instance";
import { z } from "zod";

db.exec(
  "create table if not exists personal_mcp(owner text primary key, connections text not null)",
);
export function personal(owner: string): McpServer[] {
  const value = one(
    "select connections from personal_mcp where owner=?",
    owner,
  )?.connections;
  return value ? JSON.parse(decrypt(value)) : [];
}
export function personalView(owner: string) {
  const configured: Record<string, boolean> = {};
  const servers = personal(owner).map(({ key, ...s }) => {
    configured["mcp:" + s.name] = !!key;
    return s;
  });
  return { servers, configured };
}
export function resolvePersonal(owner: string, s: McpServer) {
  return {
    ...s,
    key:
      s.key ??
      personal(owner).find((p) => p.name === s.name && p.url === s.url)?.key ??
      "",
  };
}
export function publicAddress(address: string) {
  const ip = ipaddr.parse(address);
  return ip.kind() === "ipv4" && ip.range() === "unicast";
}
export const personalSchema = mcpSchema.refine((s) => {
  const url = new URL(s.url);
  return (
    url.protocol === "https:" &&
    !url.port &&
    !url.hostname.includes(":") &&
    (!ipaddr.isValid(url.hostname) || publicAddress(url.hostname))
  );
});
export function savePersonal(owner: string, body: unknown) {
  const parsed = z
    .array(personalSchema)
    .max(12)
    .refine((items) => new Set(items.map((s) => s.name)).size === items.length)
    .safeParse(body);
  if (!parsed.success) return null;
  const servers = parsed.data.map((s) => resolvePersonal(owner, s));
  db.run("insert or replace into personal_mcp values(?,?)", [
    owner,
    encrypt(JSON.stringify(servers)),
  ]);
  return personalView(owner);
}
// Connect to the validated address directly, keeping the original TLS identity.
export async function personalFetch(
  url: Parameters<typeof fetch>[0],
  init: RequestInit,
) {
  const target = new URL(
    typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
  );
  if (target.protocol !== "https:" || target.port)
    throw Error("Invalid endpoint");
  const host = target.hostname;
  const { address } = await lookup(host, { family: 4 });
  if (!publicAddress(address)) throw Error("Private address");
  target.hostname = address;
  const headers = new Headers(init.headers);
  headers.set("Host", host);
  return fetch(target, {
    ...init,
    headers,
    redirect: "error",
    keepalive: false,
    tls: { serverName: host },
  });
}
