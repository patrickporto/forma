import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CornerUpRight, ListPlus } from "lucide-react";
import { openActions } from "./action-menu";
import { tr } from "./i18n";

export function DeliveryButton({
  steer,
  stopping,
  enabled,
  submit,
  choose,
}: {
  steer: boolean;
  stopping: boolean;
  enabled: boolean;
  submit: () => void;
  choose: (steer: boolean) => void;
}) {
  const quiet = useReducedMotion();
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  const closeMenu = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    return () => {
      cancel();
      // The popover lives in a separate React root.
      if (closeMenu.current) queueMicrotask(closeMenu.current);
      closeMenu.current = undefined;
    };
  }, [stopping]);
  function show(anchor: HTMLButtonElement) {
    cancel();
    if (!anchor.isConnected || anchor.disabled) return;
    held.current = true;
    closeMenu.current = openActions(
      { currentTarget: anchor, clientX: 0, clientY: 0 },
      [
        {
          id: "queue",
          label: tr("Queue"),
          checked: !steer,
          run: () => anchor.isConnected && choose(false),
        },
        {
          id: "steer",
          label: tr("Steer"),
          checked: steer,
          run: () => anchor.isConnected && choose(true),
        },
      ],
      "above",
    );
  }
  return (
    <motion.button
      type="button"
      className="deliveryMode"
      disabled={stopping}
      aria-label={steer ? tr("Steer") : tr("Queue")}
      aria-haspopup="menu"
      aria-keyshortcuts="ArrowUp Shift+F10"
      aria-disabled={!enabled}
      title={
        (steer
          ? tr("Stop and redirect the current response")
          : tr("Send after the current response")) +
        " · " +
        tr("Hold to change mode")
      }
      whileTap={quiet ? undefined : { scale: 0.88 }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        cancel();
        held.current = false;
        const anchor = e.currentTarget;
        timer.current = window.setTimeout(() => show(anchor), 450);
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!held.current || e.button === 2) show(e.currentTarget);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") held.current = false;
        if (
          e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          (e.shiftKey && e.key === "F10")
        ) {
          e.preventDefault();
          show(e.currentTarget);
        }
      }}
      onClick={(e) => {
        if (held.current) return;
        if (enabled) submit();
      }}
    >
      <motion.span
        key={String(steer)}
        initial={quiet ? false : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.14 }}
      >
        {steer ? <CornerUpRight /> : <ListPlus />}
      </motion.span>
    </motion.button>
  );
}
