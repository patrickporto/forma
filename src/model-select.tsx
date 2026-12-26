import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Check, ChevronDown, Box, Search, X } from "lucide-react";
import { tr } from "./i18n";
import { dismissDialog, cancelDialog } from "./dialog-motion";
import { useQuiet } from "./motion";
import "./model-select.css";

export function ModelSelect({
  value,
  models,
  label,
  onChange,
  compact = false,
}: {
  value: string;
  models: string[];
  label: string;
  onChange: (name: string) => Promise<void>;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, filter] = useState(""),
    [open, set] = useState(false),
    [busy, wait] = useState(false);
  const quiet = useQuiet();
  const choices = models.filter((m) =>
    m.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function close() {
    dismissDialog(ref.current);
  }
  async function choose(name: string) {
    if (busy) return;
    wait(true);
    try {
      if (name !== value) await onChange(name);
      close();
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={value}
        className={compact ? "model" : "picker"}
        disabled={!models.length}
        onClick={() => {
          filter("");
          set(true);
          ref.current?.showModal();
        }}
      >
        {compact && <i />}
        <motion.span
          key={value}
          initial={quiet ? false : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {(compact ? value.split("/").pop() : value) ||
            tr("Model unavailable")}
        </motion.span>
        <ChevronDown />
      </button>
      {createPortal(
        <dialog
          aria-label={label}
          ref={ref}
          className="formaDialog modelSheet"
          onCancel={cancelDialog}
          onClose={() => set(false)}
          onClick={(e) => {
            if (e.target === ref.current) close();
          }}
        >
          <section>
            <header>
              <h2>{label}</h2>
              <button type="button" aria-label={tr("Close")} onClick={close}>
                <X />
              </button>
            </header>
            {open && (
              <>
                {models.length > 3 && (
                  <div className="modelSearch">
                    <Search size={17} />
                    <input
                      type="search"
                      aria-label={tr("Search models")}
                      placeholder={tr("Search models")}
                      value={query}
                      onChange={(e) => filter(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.nativeEvent.isComposing &&
                          choices.length === 1
                        ) {
                          e.preventDefault();
                          void choose(choices[0]);
                        }
                      }}
                    />
                  </div>
                )}
                <div className="modelChoices">
                  {choices.map((name, index) => {
                    const split = name.lastIndexOf("/");
                    return (
                      <motion.button
                        type="button"
                        key={name}
                        aria-label={name}
                        aria-pressed={name === value}
                        disabled={busy}
                        initial={quiet || query ? false : { opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: quiet ? 0 : 0.18,
                          delay:
                            quiet || query ? 0 : Math.min(index, 5) * 0.032,
                        }}
                        whileTap={quiet ? undefined : { scale: 0.98 }}
                        onClick={() => choose(name)}
                      >
                        <span className="modelTile">
                          <Box size={18} />
                        </span>
                        <span>
                          {name.slice(split + 1)}
                          {split > 0 && <small>{name.slice(0, split)}</small>}
                        </span>
                        {name === value && (
                          <span className="modelCheck">
                            <Check size={14} />
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                  {!choices.length && (
                    <p role="status">{tr("No models found")}</p>
                  )}
                </div>
              </>
            )}
          </section>
        </dialog>,
        document.body,
      )}
    </>
  );
}
