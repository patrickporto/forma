import { tr } from "./i18n";
import { useState, useEffect } from "react";
import { X, Sparkles } from "lucide-react";
import { describe, patch } from "./site-visual";
import type { reviewSite } from "./site-review";
export function Studio({
  item,
  source,
  apply,
  close,
  ask,
}: {
  item?: ReturnType<typeof describe>;
  source: string;
  apply: (s: string) => void;
  close: () => void;
  ask?: (s: string) => void;
}) {
  const [text, set] = useState(item?.text ?? ""),
    [styles, style] = useState<Record<string, string>>({});
  const [result, report] = useState<ReturnType<typeof reviewSite>>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (item) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/sites/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ html: source }),
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        report(await res.json());
      } catch {
        if (!controller.signal.aborted) fail(true);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, item]);
  const [tall, expand] = useState(false);
  const [request, write] = useState("");
  const issues = result ? [...result.errors, ...result.advice] : [];
  return (
    <section className="studioCard" data-tall={tall}>
      <button
        className="sheetGrip"
        aria-label={tr("Resize panel")}
        aria-expanded={tall}
        onClick={() => expand(!tall)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.dataset.y = String(e.clientY);
        }}
        onPointerUp={(e) => {
          const delta = e.clientY - Number(e.currentTarget.dataset.y);
          if (Math.abs(delta) < 18) return;

          e.currentTarget.addEventListener(
            "click",
            (e) => e.stopPropagation(),
            { once: true },
          );
          if (delta > 85) close();
          else expand(delta < 0);
        }}
      />
      <div>
        <strong>{item ? tr("Edit element") : tr("Site review")}</strong>
        <button aria-label={tr("Close tools")} onClick={close}>
          <X size={16} />
        </button>
      </div>
      {item ? (
        <>
          <code>
            {item.label} {tr("· line")} {item.line}
          </code>
          {item.text !== undefined && (
            <label>
              {tr("Text")}
              <textarea value={text} onChange={(e) => set(e.target.value)} />
            </label>
          )}
          <div>
            {[
              ["color", tr("Text")],
              ["background-color", tr("Background")],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="color"
                  aria-label={tr("Color ·") + " " + label}
                  value={
                    styles[key] ?? (key === "color" ? "#222222" : "#ffffff")
                  }
                  onChange={(e) => style({ ...styles, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div>
            {[
              ["font-size", tr("Font")],
              ["border-radius", tr("Radius")],
              ["padding", tr("Padding")],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={0}
                  max={500}
                  placeholder="px"
                  onChange={(e) => {
                    const next = { ...styles };
                    if (e.target.value)
                      next[key] =
                        Math.max(0, Math.min(500, +e.target.value)) + "px";
                    else delete next[key];
                    style(next);
                  }}
                />
              </label>
            ))}
          </div>
          <button
            className="dark"
            disabled={text === (item.text ?? "") && !Object.keys(styles).length}
            onClick={() => apply(patch(source, item, text, styles))}
          >
            {tr("Apply changes")}
          </button>
          {(item.loc.endTag || item.label.split("#")[0] === "img") && (
            <button
              onClick={() =>
                apply(
                  source.slice(0, item.loc.startOffset) +
                    source.slice(item.loc.endOffset),
                )
              }
            >
              {tr("Remove element")}
            </button>
          )}
          {item.label.split("#")[0] === "img" && (
            <label>
              {tr("Replace image")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const image = await createImageBitmap(file);
                    const canvas = document.createElement("canvas"),
                      scale = Math.min(
                        1,
                        800 / Math.max(image.width, image.height),
                      );
                    canvas.width = image.width * scale;
                    canvas.height = image.height * scale;
                    canvas
                      .getContext("2d")!
                      .drawImage(image, 0, 0, canvas.width, canvas.height);
                    image.close();
                    const data = canvas.toDataURL("image/webp", 0.75);
                    const attr = item.loc.attrs?.src;
                    const start = attr?.startOffset ?? item.loc.startOffset + 4;
                    const next =
                      source.slice(0, start) +
                      ' src="' +
                      data +
                      '"' +
                      source.slice(attr?.endOffset ?? start);
                    if (next.length <= 300000) apply(next);
                    else fail(true);
                  } catch {
                    fail(true);
                  }
                }}
              />
              {failed && tr("Site too large for a single version.")}
            </label>
          )}
        </>
      ) : (
        <>
          {failed ? (
            tr("Could not review.")
          ) : !result ? (
            tr("Analyzing code…")
          ) : !issues.length ? (
            tr("No issues detected by static analysis.")
          ) : (
            <>
              <small>
                {result.errors.length}{" "}
                {result.errors.length === 1 ? tr("error") : tr("errors")} ·{" "}
                {result.advice.length}{" "}
                {result.advice.length === 1
                  ? tr("suggestion")
                  : tr("suggestions")}
              </small>
              <ul>
                {issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {(item || !!issues.length) &&
        (ask ? (
          <>
            {item && (
              <textarea
                aria-label={tr("Requested change")}
                placeholder={tr("Describe the change…")}
                value={request}
                onChange={(e) => write(e.target.value)}
              />
            )}
            <button
              className="studioAsk"
              onClick={() =>
                ask(
                  item
                    ? tr("Change the element") +
                        " " +
                        item.label +
                        " " +
                        tr("on line") +
                        " " +
                        item.line +
                        " " +
                        tr("of the current site. Requested change:") +
                        " " +
                        request
                    : tr(
                        "Fix these issues on the current site while keeping its visual direction.",
                      ) +
                        " " +
                        issues.join(" "),
                )
              }
            >
              <Sparkles size={15} />{" "}
              {item
                ? tr("Request a change in chat")
                : tr("Prepare fixes in chat")}
            </button>
          </>
        ) : (
          <small>{tr("Save as the current version to edit with AI.")}</small>
        ))}
    </section>
  );
}
