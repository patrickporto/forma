import { mkdtemp, rm, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { all, db, one } from "./store";
import { validateProject, revisionSource } from "./project-build";
import { packageParts, packages, readProject } from "./web-project";
const exec = promisify(execFile);
db.exec(
  "create table if not exists site_repositories(owner text,doc text,repo text,primary key(owner,doc))",
);
export function githubRepo(owner: string, doc: string) {
  return (
    one(
      "select repo from site_repositories where owner=? and doc=?",
      owner,
      doc,
    )?.repo ?? ""
  );
}
export function linkRepo(owner: string, doc: string, repo: string) {
  if (
    !one(
      "select 1 from revisions r join chats c on r.chat=c.id where r.doc=? and c.owner=? and c.expires is null",
      doc,
      owner,
    )
  )
    return false;
  if (!repo)
    db.run("delete from site_repositories where owner=? and doc=?", [
      owner,
      doc,
    ]);
  else if (/^[a-z0-9][a-z0-9-]{0,38}\/[\w-][\w.-]{0,99}$/i.test(repo))
    db.run("insert or replace into site_repositories values(?,?,?)", [
      owner,
      doc,
      repo,
    ]);
  else return false;
  return true;
}
export async function exportGit(
  owner: string,
  id: string,
  version: number,
  push: boolean,
  destination?: string,
  token?: string,
) {
  const rows = all(
    "select r.version,r.blocks from revisions r join chats c on c.id=r.chat where r.doc=? and c.owner=? and c.expires is null and r.version<=? order by r.version",
    id,
    owner,
    version,
  );
  if (
    rows.at(-1)?.version !== version ||
    !readProject(revisionSource(rows.at(-1).blocks))
  )
    throw Error("Save a permanent React project first.");
  const dir = await mkdtemp(join(tmpdir(), "forma-git-"));
  const branch = "forma/" + id;
  const git = (...args: string[]) =>
    exec(
      "git",
      ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args],
      {
        cwd: dir,
        timeout: 30000,
        env: {
          PATH: process.env.PATH,
          HOME: token ? dir : process.env.HOME,
          ...(token ? { FORMA_PUSH_TOKEN: token } : {}),
          GIT_TERMINAL_PROMPT: "0",
          GIT_AUTHOR_NAME: "Forma",
          GIT_COMMITTER_NAME: "Forma",
          GIT_AUTHOR_EMAIL: "forma@localhost",
          GIT_COMMITTER_EMAIL: "forma@localhost",
          GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
          GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
        },
      },
    );
  try {
    await git("init", "-b", branch);
    for (const row of rows) {
      const data = readProject(revisionSource(row.blocks));
      if (!data) continue;
      const project = validateProject(data);
      await rm(join(dir, "src"), { recursive: true, force: true });
      await rm(join(dir, "tests.json"), { force: true });
      for (const [path, content] of Object.entries(project.files)) {
        const dest = join(dir, path);
        await mkdir(dirname(dest), { recursive: true });
        await writeFile(dest, content);
      }
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify(
          {
            private: true,
            type: "module",
            scripts: { dev: "vite", build: "vite build" },
            dependencies: {
              react: "19.3.1",
              "react-dom": "19.3.1",
              ...Object.fromEntries(
                project.dependencies.map((d) => {
                  const { name, version } = packageParts(d);
                  return [name, version ?? packages[name]];
                }),
              ),
            },
            devDependencies: {
              vite: "8.0.10",
              tailwindcss: "4.3.5",
              "@tailwindcss/vite": "4.3.5",
              typescript: "5.9.3",
            },
          },
          null,
          2,
        ),
      );
      await writeFile(
        join(dir, "vite.config.js"),
        'import tailwind from "@tailwindcss/vite"; export default {plugins:[tailwind()]};',
      );
      await writeFile(
        join(dir, "tsconfig.json"),
        '{"compilerOptions":{"jsx":"react-jsx","target":"ES2022","module":"ESNext","moduleResolution":"Bundler"}}',
      );
      await writeFile(join(dir, "tailwind.css"), '@import "tailwindcss";');
      await writeFile(
        join(dir, "index.html"),
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/tailwind.css"><div id="root"></div><script type="module" src="/src/main.tsx"></script>',
      );
      await git("add", "--all");
      await git("commit", "--allow-empty", "-m", "Version " + row.version);
    }
    if (push) {
      const repo = githubRepo(owner, id);
      if (!repo || repo !== destination)
        throw Error("GitHub is not configured.");
      try {
        await git(
          "-c",
          "credential.helper=",
          "-c",
          token
            ? 'credential.helper=!f() { if [ "$1" = get ]; then echo username=x-access-token; echo "password=$FORMA_PUSH_TOKEN"; fi; }; f'
            : "credential.helper=!gh auth git-credential",
          "push",
          "https://github.com/" + repo + ".git",
          "HEAD:refs/heads/" + branch,
        );
      } catch {
        throw Error(
          "GitHub rejected the push. Check gh authentication, network and branch history.",
        );
      }
      return { url: "https://github.com/" + repo + "/tree/" + branch };
    }
    await git("bundle", "create", "project.bundle", "--all");
    return new Response(
      new Uint8Array(await readFile(join(dir, "project.bundle"))),
      {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": "attachment; filename=forma.bundle",
        },
      },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
