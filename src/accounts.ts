import { tr } from "./i18n";
import { randomBytes } from "node:crypto";
import { db, one, uid, all } from "./store";
import { config } from "./instance";
import { z } from "zod";
db.exec(`
create table if not exists accounts(id text primary key,email text unique not null,password text not null,admin integer not null);
create table if not exists logins(token text primary key,account text not null,expires integer not null);
create index if not exists login_expiry on logins(expires);
`);
if (!one("select 1 from pragma_table_info('accounts') where name='status'"))
  db.exec(
    "alter table accounts add column status text not null default 'active' check(status in ('pending','active','disabled'))",
  );
if (!one("select 1 from pragma_table_info('accounts') where name='name'"))
  db.transaction(() => {
    db.exec("alter table accounts add column name text not null default ''");
    db.exec("update accounts set name=substr(email,1,instr(email,'@')-1)");
  }).immediate();
const displayName = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\p{Cc}]+$/u);
export function directory() {
  return all(
    "select id,name,email,admin,status from accounts order by status='pending' desc, email",
  );
}
export const changeAccess = db.transaction(
  (id: string, action: "approve" | "decline" | "enable" | "disable") => {
    const from = {
      approve: "pending",
      decline: "pending",
      enable: "disabled",
      disable: "active",
    }[action];
    const status =
      action === "approve" || action === "enable" ? "active" : "disabled";
    const result = db.run(
      "update accounts set status=? where id=? and status=? and admin=0",
      [status, id, from],
    );
    if (!result.changes)
      return new Response(tr("Account unavailable or already updated."), {
        status: 409,
      });
    if (status === "disabled")
      db.run("delete from logins where account=?", [id]);
    return directory();
  },
);
export const setupNeeded = () => !one("select 1 from accounts limit 1");
const hash = (s: string) => Bun.SHA256.hash(s, "hex");
export function identify(session: unknown, visitor: unknown) {
  const user =
    typeof session === "string"
      ? one(
          "select a.id,a.name,a.email,a.admin from logins l join accounts a on a.id=l.account where a.status='active' and l.token=? and l.expires>?",
          hash(session),
          Date.now(),
        )
      : undefined;
  const guest =
    !user && typeof visitor === "string"
      ? one(
          "select id from visitors where secret=? and not exists(select 1 from accounts where accounts.id=visitors.id)",
          hash(visitor),
        )?.id
      : undefined;
  return {
    user,
    guest,
    owner: (user?.id ??
      (guest && config.guests && !setupNeeded() ? guest : undefined)) as string,
  };
}
const auth = z.object({
  name: displayName.optional(),
  action: z.enum(["setup", "login", "register"]),
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(10).max(256),
});
const attempts = new Map<string, { until: number; count: number }>();
export function logout(token: unknown) {
  if (typeof token === "string")
    db.run("delete from logins where token=?", [hash(token)]);
}
export async function authenticate(body: unknown, guest?: string) {
  const input = auth.safeParse(body);
  if (!input.success)
    return new Response(
      tr("Enter a valid email and a password with 10 to 256 characters."),
      { status: 400 },
    );
  const { action, email, password } = input.data;
  const denied = () =>
    new Response(tr("Registration unavailable. Refresh the page."), {
      status: 403,
    });
  const allowed = () =>
    action === "setup" ? setupNeeded() : !setupNeeded() && config.registration;
  let owner: string;
  if (action === "login") {
    const limit = rateLimit(email);
    if (limit) return limit;
    const row = one("select id,password from accounts where email=?", email);
    if (!row || !(await Bun.password.verify(password, row.password)))
      return new Response(tr("Incorrect email or password."), { status: 401 });
    if (
      !one(
        "select 1 from accounts where id=? and password=?",
        row.id,
        row.password,
      )
    )
      return denied();
    attempts.delete(email);
    owner = row.id;
  } else {
    if (!allowed()) return denied();
    const digest = await Bun.password.hash(password, {
      algorithm: "argon2id",
      memoryCost: 32768,
      timeCost: 3,
    });
    const created = db
      .transaction(() => {
        if (!allowed() || one("select 1 from accounts where email=?", email))
          return null;
        const id =
          guest && !one("select 1 from accounts where id=?", guest)
            ? guest
            : uid();
        db.run(
          "insert into accounts(id,email,password,admin,status,name) values(?,?,?,?,?,?)",
          [
            id,
            email,
            digest,
            Number(action === "setup"),
            action === "setup" ? "active" : "pending",
            input.data.name ?? email.split("@")[0],
          ],
        );
        if (guest === id)
          db.run("update visitors set secret=? where id=?", [
            hash(randomBytes(32).toString("hex")),
            id,
          ]);
        return id;
      })
      .immediate();
    if (!created)
      return new Response(
        tr("Registration unavailable or email already in use."),
        {
          status: 409,
        },
      );
    owner = created;
  }
  if (action === "register")
    return Response.json({ pending: true }, { status: 202 });
  const status = one("select status from accounts where id=?", owner)?.status;
  if (status !== "active")
    return new Response(
      status === "pending"
        ? tr("Awaiting administrator approval.")
        : tr("Account disabled. Contact your administrator."),
      { status: 403 },
    );
  const token = randomBytes(32).toString("hex");
  db.run("delete from logins where expires<=?", [Date.now()]);
  db.run("insert into logins values(?,?,?)", [
    hash(token),
    owner,
    Date.now() + 30 * 86400000,
  ]);
  return token;
}

function rateLimit(email: string) {
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const rate = attempts.get(email) ?? { until: now + 60000, count: 0 };
  if (rate.count >= 8)
    return new Response(tr("Wait a minute before trying again."), {
      status: 429,
    });
  rate.count++;
  attempts.set(email, rate);
}
const edit = z.union([
  z.object({ name: displayName }).strict(),
  z
    .object({
      current: z.string().min(1).max(256),
      password: z.string().min(10).max(256),
    })
    .strict(),
]);
export async function updateAccount(id: string, token: unknown, body: unknown) {
  const invalid = () =>
    new Response(tr("Check your name or password."), { status: 400 });
  const parsed = edit.safeParse(body);
  if (!parsed.success || typeof token !== "string") return invalid();
  const data = parsed.data;
  if ("name" in data) {
    db.run("update accounts set name=? where id=?", [data.name, id]);
    return { name: data.name };
  }
  const key = "password:" + id;
  const limit = rateLimit(key);
  if (limit) return limit;
  const prior = one("select password from accounts where id=?", id).password;
  if (!(await Bun.password.verify(data.current, prior)))
    return new Response(tr("Incorrect current password."), { status: 403 });
  if (data.current === data.password)
    return new Response(tr("Choose a different password."), { status: 400 });
  const digest = await Bun.password.hash(data.password, {
    algorithm: "argon2id",
    memoryCost: 32768,
    timeCost: 3,
  });
  return db
    .transaction(() => {
      const keep = hash(token);
      if (
        !one(
          "select 1 from logins where account=? and token=? and expires>?",
          id,
          keep,
          Date.now(),
        )
      )
        return invalid();
      if (
        !db.run(
          "update accounts set password=? where id=? and password=? and status='active'",
          [digest, id, prior],
        ).changes
      )
        return invalid();
      db.run("delete from logins where account=? and token<>?", [id, keep]);
      attempts.delete(key);
      return { ok: true };
    })
    .immediate();
}
