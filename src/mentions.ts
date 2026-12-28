export const foldName = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function mentionAt(text: string, caret: number, aliases: string[]) {
  const match = text.slice(0, caret).match(/(?:^|\s)@([^@\n]{0,80})$/);
  if (!match) return;
  const query = match[1];
  if (aliases.some((alias) => query === alias || query.startsWith(alias + " ")))
    return;
  const start = caret - query.length - 1;
  const suffix = text.slice(caret).match(/^[\p{L}\p{N}_-]+/u)?.[0] ?? "";
  return { start, end: caret + suffix.length, query };
}
export function insertMention(
  text: string,
  range: { start: number; end: number },
  alias?: string,
) {
  const tail = text.slice(range.end);
  const prefix = text.slice(0, range.start);
  const value = alias
    ? "@" + alias + (!tail || !/^\s|^[,.;!?]/.test(tail) ? " " : "")
    : "";
  const rest = alias ? tail : tail.replace(/^ /, "");
  return {
    text: prefix + value + rest,
    caret:
      prefix.length + value.length + (alias && rest.startsWith(" ") ? 1 : 0),
  };
}

import { mentionRanges, type ReferenceBinding } from "./artifact-references";

// Reconcile the native edit, including mobile keyboards, cut and paste.
export function editMentions(
  before: string,
  after: string,
  caret: number,
  bindings: ReferenceBinding[],
) {
  const ranges = mentionRanges(before, bindings);
  const unchanged = { text: after, caret, removed: [] as string[] };
  if (!ranges.length) return unchanged;
  let start = 0;
  while (
    start < caret &&
    start < before.length &&
    before[start] === after[start]
  )
    start++;
  let end = before.length,
    tail = after.length;
  while (end > start && tail > caret && before[end - 1] === after[tail - 1]) {
    end--;
    tail--;
  }
  const touched = ranges.filter((r) => r.start < end && r.end > start);
  if (start === end && touched.length)
    return { text: before, caret: touched[0].end, removed: [] };
  const left = Math.min(start, ...touched.map((r) => r.start));
  const right = Math.max(end, ...touched.map((r) => r.end));
  let inserted = after.slice(start, tail);
  const prefix = before.slice(0, left);
  let suffix = before.slice(right);
  if (touched.length && !inserted && (!prefix || prefix.endsWith(" ")))
    suffix = suffix.replace(/^ /, "");
  if (
    ranges.some((r) => r.end === left) &&
    /^[\p{L}\p{N}_]/u.test(inserted + suffix)
  )
    inserted = " " + inserted;
  if (ranges.some((r) => r.start === right) && /\S$/.test(prefix + inserted))
    inserted += " ";
  const text = prefix + inserted + suffix;
  const kept = mentionRanges(text, bindings);
  const removed = touched
    .filter((r) => !kept.some((k) => k.number === r.number))
    .map((r) => bindings[r.number - 1].id);
  return { text, caret: left + inserted.length, removed };
}
