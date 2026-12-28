import { useRef, type PointerEvent, type MouseEvent } from "react";

// A keyboard resize can move the button before WebKit dispatches click.
export function useSendGesture(send: () => void) {
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || e.button !== 0) return;
      suppressClick.current = false;
      if (e.pointerType !== "touch") return;
      e.preventDefault();
      gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      suppressClick.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const start = gesture.current;
      if (
        start?.id === e.pointerId &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14
      )
        gesture.current = null;
    },
    onPointerCancel() {
      gesture.current = null;
    },
    onPointerUp(e: PointerEvent<HTMLButtonElement>) {
      const start = gesture.current;
      if (start?.id !== e.pointerId) return;
      gesture.current = null;
      if (
        !e.currentTarget.disabled &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 14
      )
        send();
    },
    onClick(e: MouseEvent<HTMLButtonElement>) {
      if (suppressClick.current && e.detail !== 0) {
        suppressClick.current = false;
        return;
      }
      send();
    },
  };
}
