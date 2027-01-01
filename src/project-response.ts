import { filename } from "./web-project";
import { SiteValidationError } from "./generation";

export const fileProtocol = `Return raw source code, no JSON envelope, commentary or Markdown fences. Return only changed files. For a localized edit prefer this exact replacement format, using a unique literal excerpt of the existing file, including indentation:
<<<EDIT src/App.tsx>>>
exact old lines
<<<WITH>>>
replacement lines
<<<END>>>
For a new file or full rewrite, use:
<<<FILE src/App.tsx>>>
complete raw file contents
<<<END>>>
Repeat blocks as needed. Each marker occupies its own line. Use actual file paths from the project. Never escape quotes or newlines for transport. tests.json is a raw JSON array.`;

export function projectChanges(raw: string, base: Record<string, string>) {
  const fail = (reason: string): never => {
    throw new SiteValidationError([reason]);
  };
  const text = raw
    .trim()
    .replace(/\r\n/g, "\n")
    .replace(/^```[\w-]*\s*\n([\s\S]*?)\n```$/, "$1");
  const files: Record<string, string> = Object.create(null);
  if (text.startsWith("{")) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return fail("Invalid project JSON. Retry with raw FILE or EDIT blocks.");
    }
    if (
      !data?.files ||
      typeof data.files !== "object" ||
      Array.isArray(data.files)
    )
      return fail("Missing project files.");
    for (const [path, value] of Object.entries(data.files)) {
      if (!filename.test(path) || typeof value !== "string")
        return fail("Invalid project file.");
      files[path] = value;
    }
  } else {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length;) {
      const line = lines[i++].trim();
      if (!line) continue;
      const head = /^<<<(FILE|EDIT) (\S+?)>>>$/.exec(line);
      if (!head || !filename.test(head[2]))
        return fail("Expected a FILE or EDIT block with a valid project path.");
      const [, kind, path] = head;
      const start = i;
      while (i < lines.length && lines[i].trim() !== "<<<END>>>") {
        if (/^<<<(?:FILE|EDIT) /.test(lines[i].trim()))
          return fail("Missing END before the next file.");
        i++;
      }
      if (i === lines.length)
        return fail(
          "Incomplete project block. Use a smaller EDIT and close with <<<END>>>.",
        );
      const body = lines.slice(start, i++).join("\n");
      if (kind === "FILE") {
        if (path in files || !body.trim())
          return fail("Duplicate or empty file block.");
        files[path] = body;
      } else {
        const source = (files[path] ?? base[path])?.replace(/\r\n/g, "\n");
        const parts = body.split(/\n[ \t]*<<<WITH>>>[ \t]*\n/);
        if (!source || parts.length !== 2 || !parts[0]?.trim())
          return fail("Invalid EDIT. Supply exact old lines and a WITH block.");
        const [before, after] = parts;
        const index = source.indexOf(before);
        if (index < 0 || index !== source.lastIndexOf(before))
          return fail(
            "EDIT must match exactly once. Copy a unique excerpt verbatim or return the complete FILE.",
          );
        files[path] =
          source.slice(0, index) + after + source.slice(index + before.length);
      }
    }
  }
  if (!Object.keys(files).length) return fail("No project files returned.");
  return files;
}
