import { QueueActivity, type LiveActivity } from "./answer-activity-ui";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpToLine,
  ChevronDown,
  ListOrdered,
  Pause,
  Play,
  X,
} from "lucide-react";
import { tr } from "./i18n";

export function MessageQueue({
  progress,
  items,
  paused,
  toggle,
  edit,
  promote,
  remove,
}: {
  progress?: LiveActivity;
  items: { id: string; text: string }[];
  paused: boolean;
  toggle: () => void;
  edit: (id: string, text: string) => void;
  promote: (id: string) => void;
  remove: (id: string) => void;
}) {
  const [open, expand] = useState(true);
  const [selected, select] = useState("");
  const quiet = useReducedMotion();
  const duration = quiet ? 0 : 0.18;
  const action = paused ? tr("Resume queue") : tr("Pause queue");
  return (
    <motion.section
      className="commandQueue"
      data-paused={paused}
      aria-label={tr("Queued messages")}
      initial={{ opacity: 0, y: quiet ? 0 : 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration }}
    >
      <div className="queueHead">
        <button
          className="queueSummary"
          aria-expanded={open}
          onClick={() => expand(!open)}
        >
          <ListOrdered />
          <strong>{paused ? tr("Queue paused") : tr("Queued messages")}</strong>
          <b aria-live="polite">{items.length}</b>
          <ChevronDown />
        </button>
        <button
          className="queueToggle"
          aria-label={action}
          title={action}
          onClick={toggle}
        >
          {paused ? <Play /> : <Pause />}
          {paused ? tr("Resume") : tr("Pause")}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="queueBody"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration }}
          >
            {progress && <QueueActivity progress={progress} />}
            <ol>
              <AnimatePresence initial={false}>
                {items.map((item, index) => (
                  <motion.li
                    layout={quiet ? false : "position"}
                    key={item.id}
                    initial={{ opacity: 0, y: quiet ? 0 : 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration }}
                  >
                    <button
                      className="queueText"
                      aria-expanded={selected === item.id}
                      onClick={() =>
                        select(selected === item.id ? "" : item.id)
                      }
                    >
                      <b>{index + 1}</b>
                      <span>{item.text}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={tr("Edit")}
                      title={tr("Edit")}
                      onClick={() => {
                        const next = prompt(tr("Edit"), item.text)?.trim();
                        if (next && next.length <= 30000) edit(item.id, next);
                      }}
                    >
                      ✎
                    </button>
                    {index > 0 && (
                      <button
                        title={tr("Send next")}
                        aria-label={tr("Send next")}
                        onClick={() => {
                          promote(item.id);
                        }}
                      >
                        <ArrowUpToLine />
                      </button>
                    )}
                    <button
                      title={tr("Remove")}
                      aria-label={tr("Remove")}
                      onClick={() => remove(item.id)}
                    >
                      <X />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
