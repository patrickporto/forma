import {
  existsSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { assignedServers, decrypt, encrypt, type McpServer } from "./instance";
import { stdioUrl } from "./stdio-spec";
const path = "data/microsoft365.json",
  session = "data/microsoft365.session";
const settings = existsSync(path)
  ? JSON.parse(readFileSync(path, "utf8"))
  : null;
const scopes =
  "offline_access User.Read Chat.Read Team.ReadBasic.All Channel.ReadBasic.All Mail.Read Calendars.Read";
const groups = {
  teams: [
    "list-chats",
    "get-chat",
    "list-chat-messages",
    "get-chat-message",
    "list-joined-teams",
    "get-team",
    "list-team-channels",
    "get-team-channel",
  ],
  outlook: [
    "list-mail-folders",
    "list-mail-folder-messages",
    "list-mail-messages",
    "get-mail-message",
    "list-calendars",
    "get-calendar-view",
    "list-calendar-events",
    "get-calendar-event",
  ],
};
const managed: McpServer[] = Object.entries(groups).map(([name, tools]) => ({
  name,
  ownerId: settings?.owner,
  automatic: false,
  tools,
  url: stdioUrl({
    pkg: "@softeria/ms-365-mcp-server@0.208.4",
    args: [
      "--org-mode",
      "--read-only",
      "--enabled-tools",
      "^(" + tools.join("|") + ")$",
    ],
    variable: "MS365_MCP_OAUTH_TOKEN",
  }),
}));
export function serversFor(account: { id: string; admin: number | boolean }) {
  const base = assignedServers(account);
  if (!settings || settings.owner !== account.id) return base;
  return [
    ...base.filter((s) => !managed.some((m) => m.name === s.name)),
    ...managed,
  ];
}
type Login = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
};
let login: Login | undefined,
  expires = 0,
  next = 0,
  token = "",
  until = 0,
  refreshing: Promise<void> | undefined;
async function oauth(method: string, fields: Record<string, string>) {
  const response = await fetch(
    "https://login.microsoftonline.com/" +
      settings.tenant +
      "/oauth2/v2.0/" +
      method,
    {
      method: "POST",
      body: new URLSearchParams({ client_id: settings.client, ...fields }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  return response.json();
}
async function save(data: any) {
  if (!data.access_token || !data.refresh_token)
    throw Error("Sign in to Microsoft 365 in Settings → MCP Servers.");
  const me = await fetch("https://graph.microsoft.com/v1.0/me?$select=id", {
    headers: { Authorization: "Bearer " + data.access_token },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!me.ok || (await me.json()).id !== settings.user)
    throw Error("Microsoft account mismatch");
  const tmp = session + "." + crypto.randomUUID();
  writeFileSync(tmp, encrypt(data.refresh_token), { flag: "wx", mode: 0o600 });
  renameSync(tmp, session);
  token = data.access_token;
  until = Date.now() + (data.expires_in - 300) * 1000;
}
export async function withMicrosoftToken(server: McpServer) {
  if (!managed.includes(server)) return server;
  if (!existsSync(session))
    throw Error("Sign in to Microsoft 365 in Settings → MCP Servers.");
  if (Date.now() >= until) {
    refreshing ??= oauth("token", {
      grant_type: "refresh_token",
      refresh_token: decrypt(readFileSync(session, "utf8")),
      scope: scopes,
    })
      .then(save)
      .finally(() => {
        refreshing = undefined;
      });
    await refreshing;
  }
  return { ...server, key: token };
}
export async function microsoftLogin(
  owner: string | undefined,
  action: string,
) {
  if (!settings || !owner || settings.owner !== owner)
    return new Response(null, { status: 403 });
  try {
    if (action === "connect" && (!login || expires < Date.now())) {
      const data = await oauth("devicecode", { scope: scopes });
      if (!data.device_code) throw Error();
      login = data;
      expires = Date.now() + data.expires_in * 1000;
      next = Date.now() + data.interval * 1000;
    }
    if (action === "poll" && login && Date.now() >= next) {
      const pending = login;
      next = Date.now() + Math.max(5, login.interval) * 1000;
      const data = await oauth("token", {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: login.device_code,
      });
      if (login !== pending) throw Error();
      if (data.error === "slow_down") login.interval += 5;
      else if (data.error !== "authorization_pending") {
        login = undefined;
        await save(data);
      }
    }
    if (action === "disconnect") {
      login = undefined;
      await refreshing?.catch(() => {});
      token = "";
      until = 0;
      if (existsSync(session)) unlinkSync(session);
    }
    if (login && expires < Date.now()) login = undefined;
    return Response.json(
      { connected: existsSync(session), code: login?.user_code },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response("Microsoft sign-in failed", { status: 400 });
  }
}
