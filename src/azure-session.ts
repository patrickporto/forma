import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { decrypt, encrypt } from "./instance";

const path = "data/azure-devops.session";
let cached: { token: string; until: number; org: string } | undefined;
let pending: Promise<void> | undefined;

async function refresh(org: string) {
  const session = JSON.parse(decrypt(readFileSync(path, "utf8")));
  if (session.org !== org || !/^[a-f0-9-]{36}$/i.test(session.tenant))
    throw Error("Azure organization mismatch");
  const response = await fetch(
    "https://login.microsoftonline.com/" +
      session.tenant +
      "/oauth2/v2.0/token",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: session.client,
        grant_type: "refresh_token",
        refresh_token: session.refresh,
        scope: "499b84ac-1321-427f-aa17-267ca6975798/.default offline_access",
      }),
    },
  );
  if (!response.ok) throw Error("Azure sign-in required");
  const data = await response.json();
  if (!data.access_token) throw Error("Azure sign-in required");
  if (data.refresh_token) {
    session.refresh = data.refresh_token;
    const temp = path + "." + crypto.randomUUID();
    writeFileSync(temp, encrypt(JSON.stringify(session)), {
      mode: 0o600,
      flag: "wx",
    });
    renameSync(temp, path);
  }
  cached = {
    org,
    token: data.access_token,
    until: Date.now() + (Number(data.expires_in) - 300) * 1000,
  };
}

export async function azureSession(org: string) {
  if (!cached || cached.until <= Date.now()) {
    pending ??= refresh(org).finally(() => {
      pending = undefined;
    });
    await pending;
  }
  if (cached?.org !== org) throw Error("Azure organization mismatch");
  return cached.token;
}
