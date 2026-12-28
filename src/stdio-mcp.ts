import { azureSession } from "./azure-session";
import { StdioMCPTransport } from "@ai-sdk/mcp/mcp-stdio";
import { userInfo } from "node:os";
import { join } from "node:path";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { azurePackage, packageId, localSpec } from "./stdio-spec";
const home = join(userInfo().homedir, ".local/share/forma-mcp");
const folder = (pkg: string) =>
  join(
    home,
    pkg === azurePackage
      ? "azure"
      : new Bun.CryptoHasher("sha256").update(pkg).digest("hex"),
  );
async function entry(pkg: string, dir = folder(pkg)) {
  const at = pkg.lastIndexOf("@"),
    name = pkg.slice(0, at);
  const base = join(dir, "node_modules", name);
  const meta = await Bun.file(join(base, "package.json")).json();
  const bin =
    typeof meta.bin === "string" ? meta.bin : Object.values(meta.bin ?? {})[0];
  if (
    meta.name !== name ||
    meta.version !== pkg.slice(at + 1) ||
    typeof bin !== "string"
  )
    throw Error("Invalid MCP package");
  const file = realpathSync(join(base, bin));
  if (!file.startsWith(realpathSync(base) + "/"))
    throw Error("Invalid executable");
  return "/app/" + file.slice(realpathSync(dir).length + 1);
}
export async function installPackage(input: unknown) {
  const pkg = packageId.parse(input);
  if (existsSync(folder(pkg))) return entry(pkg);
  await mkdir(home, { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(home, "stage-"));
  try {
    await Bun.write(join(dir, "package.json"), '{"private":true}');
    const proc = Bun.spawn(
      [
        "npm",
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--save-exact",
        "--registry=https://registry.npmjs.org",
        pkg,
      ],
      {
        cwd: dir,
        env: { PATH: process.env.PATH, HOME: dir },
        stdout: "ignore",
        stderr: "ignore",
        timeout: 90000,
      },
    );
    if (await proc.exited) throw Error("Installation failed");
    const result = await entry(pkg, dir);
    await rm(join(dir, ".npm"), { recursive: true, force: true });
    await rename(dir, folder(pkg));
    return result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export async function localTransport(
  url: string,
  key: string | undefined,
  signal: AbortSignal,
) {
  const s = localSpec(url);
  if (!s) throw Error("Invalid local MCP");
  const file = await entry(s.pkg);
  const args = [...s.args],
    env: Record<string, string> = { HOME: "/tmp", PATH: "/usr/bin" };
  if (s.pkg === azurePackage) {
    args.push("--authentication", key ? "pat" : "envvar");
    if (s.project) env.ado_mcp_project = s.project;
    if (key)
      env.PERSONAL_ACCESS_TOKEN = Buffer.from(":" + key).toString("base64");
    else if (s.cli) {
      if (!Bun.which("az"))
        env.ADO_MCP_AUTH_TOKEN = await azureSession(s.args[0]);
      else {
        const proc = Bun.spawn(
          [
            "az",
            "account",
            "get-access-token",
            "--resource",
            "499b84ac-1321-427f-aa17-267ca6975798",
            "--query",
            "accessToken",
            "-o",
            "tsv",
          ],
          { stdout: "pipe", stderr: "ignore", signal },
        );
        env.ADO_MCP_AUTH_TOKEN = (
          await new Response(proc.stdout).text()
        ).trim();
        if (await proc.exited) throw Error("Azure CLI login required");
      }
    }
  } else if (s.variable && key) env[s.variable] = key;
  signal.throwIfAborted();
  const mounts = [
    "/usr",
    "/lib",
    "/lib64",
    "/etc/ssl",
    "/etc/resolv.conf",
    "/etc/hosts",
    "/etc/ca-certificates",
  ]
    .filter(existsSync)
    .flatMap((path) => ["--ro-bind", path, path]);
  return new StdioMCPTransport({
    command: "/usr/bin/bwrap",
    shell: false,
    stderr: "ignore",
    env,
    args: [
      "--new-session",
      "--die-with-parent",
      "--unshare-pid",
      "--unshare-ipc",
      "--unshare-uts",
      ...mounts,
      "--ro-bind",
      Bun.which("node")!,
      "/node",
      "--ro-bind",
      folder(s.pkg),
      "/app",
      "--proc",
      "/proc",
      "--dev",
      "/dev",
      "--tmpfs",
      "/tmp",
      "--chdir",
      "/app",
      "/node",
      file,
      ...args,
    ],
  });
}
