import { useState } from "react";
import { Check } from "lucide-react";
import { themes, getTheme, canvasColor, type ThemeId } from "./themes";
import { tr } from "./i18n";
import { showError } from "./dialog";
export function applyTheme(id?: string) {
  const theme = getTheme(id);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.night = String(
    theme.id === "midnight-bloom" || theme.id === "aurora-night",
  );
  root.style.setProperty("--welcome", canvasColor(theme.id));
  root.style.setProperty("--accent", theme.accent);
  theme.colors.forEach((color, i) =>
    root.style.setProperty("--tone-" + i, color),
  );
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", "#fcfbf9");
}
export function Appearance() {
  const [active, select] = useState<ThemeId>(
    () => getTheme(document.documentElement.dataset.theme).id,
  );
  const [busy, wait] = useState(false);
  async function change(id: ThemeId) {
    if (busy || id === active) return;
    wait(true);
    applyTheme(id);
    select(id);
    try {
      const result = await fetch("/preferences/theme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: id }),
      });
      if (!result.ok)
        throw Error(tr("Could not save your preference. Try again."));
    } catch (e) {
      applyTheme(active);
      select(active);
      void showError(e);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="appearance">
      <h3>
        {tr("Theme")}
        <small aria-live="polite">{getTheme(active).name}</small>
      </h3>
      <div
        className="paletteGrid"
        role="group"
        aria-label={tr("Theme")}
        aria-busy={busy}
      >
        {themes.map((theme) => (
          <button
            key={theme.id}
            aria-pressed={active === theme.id}
            type="button"
            onClick={() => void change(theme.id)}
          >
            <span
              className="palettePreview"
              style={{ background: canvasColor(theme.id), color: theme.accent }}
            >
              <span className="sampleRail" aria-hidden="true" />
              <span className="sampleInput" aria-hidden="true" />
              {active === theme.id && <Check aria-hidden />}
            </span>
            {theme.name}
          </button>
        ))}
      </div>
    </div>
  );
}
