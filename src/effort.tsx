import { createPortal } from "react-dom";
import { dismissDialog, cancelDialog } from "./dialog-motion";
import { tr } from "./i18n";
import { useRef, useState } from "react";
import { Gauge, X } from "lucide-react";
import { motion } from "motion/react";
import { rise, useQuiet } from "./motion";

const levels = [
  {
    value: "auto",
    label: "Auto",
    info: tr("Use the model’s default setting."),
  },
  {
    value: "low",
    label: tr("Low"),
    info: tr("Prioritize speed for simple questions."),
  },
  {
    value: "medium",
    label: tr("Medium"),
    info: tr("Balance response time and analysis."),
  },
  {
    value: "high",
    label: tr("High"),
    info: tr(
      "Request deeper analysis for complex tasks. This can take longer.",
    ),
  },
] as const;
export type Effort = (typeof levels)[number]["value"];
export function legacyEfforts() {
  const items: { model: string; effort: Effort }[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("forma.effort.")) continue;
      const model = key.slice("forma.effort.".length);
      const effort = levels.find(
        (l) => l.value === localStorage.getItem(key),
      )?.value;
      if (model && model.length <= 512 && effort) items.push({ model, effort });
      if (items.length === 256) break;
    }
  } catch {}
  return items;
}
export function EffortControl({
  value,
  change,
  model,
}: {
  value: Effort;
  change: (v: Effort) => Promise<void>;
  model: string;
}) {
  const quiet = useQuiet();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, select] = useState(value),
    [saving, wait] = useState(false),
    [error, report] = useState("");
  const index = levels.findIndex((l) => l.value === draft);
  const current = levels[index];
  return (
    <>
      <button
        type="button"
        className="effortTrigger pill"
        data-level={value}
        aria-label={
          tr("Reasoning effort:") +
          " " +
          levels.find((l) => l.value === value)!.label
        }
        aria-haspopup="dialog"
        disabled={!model}
        onClick={() => {
          select(value);
          report("");
          dialog.current?.showModal();
        }}
      >
        <Gauge />
        <motion.span key={value} {...rise}>
          {levels.find((l) => l.value === value)!.label}
        </motion.span>
      </button>
      {createPortal(
        <dialog
          onCancel={cancelDialog}
          ref={dialog}
          className="formaDialog effortDialog"
          aria-label={tr("Reasoning effort")}
          onClick={(e) => {
            if (e.target === dialog.current) dismissDialog(dialog.current);
          }}
        >
          <section>
            <header>
              <h2>{tr("Reasoning effort")}</h2>
              <button
                aria-label={tr("Close")}
                onClick={() => dismissDialog(dialog.current)}
              >
                <X />
              </button>
            </header>
            <div className="effortPreview">
              <div className="effortMeter" aria-hidden="true">
                {[10, 16, 23, 30, 38, 30, 23, 16, 10].map((height, i) => (
                  <motion.div
                    key={i}
                    animate={{
                      height:
                        draft === "auto"
                          ? [9, 16, 26, 15, 32, 19, 25, 14, 9][i]
                          : Math.max(5, (height * index) / 3),
                      opacity:
                        draft === "auto"
                          ? 0.72
                          : Math.min(1, 0.25 + index * 0.25),
                    }}
                    transition={
                      quiet
                        ? { duration: 0 }
                        : {
                            type: "spring",
                            stiffness: 325,
                            damping: 21,
                            delay: i * 0.012,
                          }
                    }
                  />
                ))}
              </div>
              <div aria-live="polite">
                <motion.div key={draft} {...rise}>
                  <strong>{current.label}</strong>
                  <p>{current.info}</p>
                </motion.div>
              </div>
            </div>
            <div className="effortRail">
              <div aria-hidden="true" className="effortTrack">
                <div style={{ width: (index * 100) / 3 + "%" }} />
                {levels.map((l, i) => (
                  <span key={l.value} data-filled={i <= index} />
                ))}
                <span
                  className="effortThumb"
                  style={{ left: (index * 100) / 3 + "%" }}
                />
              </div>
              <input
                aria-label={tr("Effort level")}
                aria-valuetext={current.label}
                type="range"
                min={0}
                max={levels.length - 1}
                step={1}
                value={index}
                onChange={(e) => select(levels[e.target.valueAsNumber].value)}
              />
            </div>
            <div className="effortSteps">
              {levels.map((l) => (
                <button
                  key={l.value}
                  aria-pressed={draft === l.value}
                  onClick={() => select(l.value)}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <small>
              {tr("Your profile preference for")} {model.split("/").pop()}
              {tr(". Results depend on model support.")}
            </small>
            {error && <p role="alert">{error}</p>}
            <footer>
              <button
                className="dark"
                disabled={saving}
                onClick={async () => {
                  wait(true);
                  try {
                    if (draft !== value) await change(draft);
                    dismissDialog(dialog.current);
                  } catch {
                    report(tr("Could not save your preference. Try again."));
                  } finally {
                    wait(false);
                  }
                }}
              >
                {tr("Done")}
              </button>
            </footer>
          </section>
        </dialog>,
        document.body,
      )}
    </>
  );
}
