import type { BunFile } from "bun";

export function mediaResponse(file: BunFile, range?: string | null) {
  const size = file.size;
  if (!size) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": file.type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-cache",
  });
  const match = range?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2]))
    return new Response(file, { headers });
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end) {
    headers.set("Content-Range", "bytes */" + size);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
