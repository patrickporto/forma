export function completionText(prefix: string, suffix: string, text: string) {
  if (prefix && text.startsWith(prefix)) text = text.slice(prefix.length);
  if (suffix && text.endsWith(suffix)) text = text.slice(0, -suffix.length);
  if (!text.trim() || suffix.startsWith(text)) return "";
  return text;
}
