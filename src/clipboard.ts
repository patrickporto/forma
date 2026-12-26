import { modal } from "./dialog";
import { tr } from "./i18n";

export async function copyValue(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // A browser can expose the API but deny permission.
  }
  // On HTTP this must run synchronously within the original tap.
  const focus = document.activeElement;
  const field = document.createElement("textarea");
  field.readOnly = true;
  field.value = text;
  field.style.cssText =
    "position:fixed;inset:0 auto auto 0;opacity:0;font-size:16px;pointer-events:none";
  const host =
    focus?.closest("dialog[open]") ??
    document.querySelector("dialog[open]") ??
    document.body;
  try {
    host.append(field);
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    if (document.execCommand("copy")) return true;
  } catch {
    // Some mobile browsers require manual selection.
  } finally {
    field.remove();
    if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
  }
  await modal({
    title: tr("Copy manually"),
    copyText: text,
    action: tr("Close"),
  });
  return false;
}
