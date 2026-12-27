import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
} from "@floating-ui/dom";
import { Activity, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./creation-popover.css";

export function useCreationPopover() {
  const [anchor, set] = useState<HTMLElement | null>(null);
  return {
    anchor,
    hide: () => set(null),
    toggle: (target: HTMLElement) =>
      set((prev) => (prev === target ? null : target)),
  };
}

export function CreationPopover({
  anchor,
  hide,
  label,
  className = "",
  keep = false,
  children,
}: ReturnType<typeof useCreationPopover> & {
  label: string;
  keep?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(hide);
  close.current = hide;
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!anchor || !panel) return;
    panel.style.visibility = "hidden";
    panel.showPopover();
    if (anchor.matches(":focus-visible"))
      panel
        .querySelector<HTMLElement>("button:not(:disabled),input")
        ?.focus({ preventScroll: true });
    const reposition = () =>
      void computePosition(anchor, panel, {
        strategy: "fixed",
        placement: "top-start",
        middleware: [
          offset(8),
          flip({ padding: 10 }),
          shift({ padding: 10 }),
          size({
            padding: 10,
            apply({ availableHeight }) {
              panel.style.setProperty(
                "--room",
                Math.max(140, availableHeight) + "px",
              );
            },
          }),
        ],
      }).then(({ x, y }) => {
        Object.assign(panel.style, {
          left: x + "px",
          top: y + "px",
          visibility: "visible",
        });
      });
    const stop = autoUpdate(anchor, panel, reposition);
    // iOS can shrink the scroll area after it has already focused the field.
    const revealField = () => {
      const field = document.activeElement;
      if (!panel.contains(field) || !(field instanceof HTMLElement) ||
          !field.matches("input, textarea, select")) return;
      const scroller = field.closest("section") ?? panel;
      const bounds = scroller.getBoundingClientRect();
      const box = field.getBoundingClientRect();
      if (box.bottom > bounds.bottom && box.height <= bounds.height)
        scroller.scrollTop += box.bottom - bounds.bottom + 10;
      else if (box.top < bounds.top || box.top >= bounds.bottom)
        scroller.scrollTop += box.top - bounds.top - 10;
    };
    const resize = new ResizeObserver(revealField);
    resize.observe(panel);
    panel.addEventListener("focusin", revealField);
    const outside = (event: PointerEvent) => {
      const path = event.composedPath();
      if (
        !path.includes(panel) &&
        !path.includes(anchor) &&
        !document.querySelector("dialog[open]")
      )
        close.current();
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close.current();
      anchor.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      stop();
      resize.disconnect();
      panel.removeEventListener("focusin", revealField);
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      if (panel.matches(":popover-open")) panel.hidePopover();
    };
  }, [anchor]);
  return anchor || keep
    ? createPortal(
        <div
          ref={ref}
          popover="manual"
          role="dialog"
          aria-label={label}
          className={"creationPopover " + className}
          onKeyDown={(e) => e.stopPropagation()}
          onSubmit={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <Activity mode={anchor ? "visible" : "hidden"}>{children}</Activity>
        </div>,
        document.body,
      )
    : null;
}
