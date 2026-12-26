import { useRef, useState, useEffect } from "react";
import { Hand, Minus, Plus, Scan } from "lucide-react";
import { tr } from "./i18n";
type Point = { x: number; y: number };
const origin = { x: 0, y: 0, z: 1 };
export function zoomAt(
  view: typeof origin,
  from: Point,
  to: Point,
  ratio: number,
) {
  const z = Math.min(12, Math.max(0.25, view.z * ratio));
  return {
    x: to.x + ((view.x - from.x) * z) / view.z,
    y: to.y + ((view.y - from.y) * z) / view.z,
    z,
  };
}
export function useImageViewport(rollback: () => void) {
  const surface = useRef<HTMLDivElement>(null);
  const [view, set] = useState(origin),
    [pan, hand] = useState(false);
  const points = useRef(new Map<number, Point>()),
    moving = useRef(false);
  function local(x: number, y: number) {
    const b = surface.current!.getBoundingClientRect();
    return { x: x - b.left - b.width / 2, y: y - b.top - b.height / 2 };
  }
  useEffect(() => {
    const node = surface.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      set((v) =>
        zoomAt(
          v,
          p,
          p,
          Math.exp(
            -Math.sign(e.deltaY) * Math.min(0.3, Math.abs(e.deltaY) * 0.003),
          ),
        ),
      );
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);
  function release(e: React.PointerEvent) {
    points.current.delete(e.pointerId);
    if (!points.current.size) moving.current = false;
  }
  const bind = {
    ref: surface,
    "data-pan": pan,
    onPointerDownCapture(e: React.PointerEvent<HTMLDivElement>) {
      if ((e.target as Element).closest(".zoomTools") || e.button === 2) return;
      const map = points.current;
      if (map.size >= 2) return;
      map.set(e.pointerId, local(e.clientX, e.clientY));
      if (map.size === 2 || pan || e.button === 1) {
        if (map.size === 2 && !moving.current) rollback();
        moving.current = true;
        for (const id of map.keys()) e.currentTarget.setPointerCapture(id);
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onPointerMoveCapture(e: React.PointerEvent) {
      const map = points.current,
        old = map.get(e.pointerId);
      if (!old) return;
      const next = local(e.clientX, e.clientY);
      map.set(e.pointerId, next);
      if (!moving.current) return;
      e.stopPropagation();
      const other = [...map.values()].find((p) => p !== next);
      if (!other) {
        set((v) => zoomAt(v, old, next, 1));
        return;
      }
      const distance = (p: Point) =>
        Math.max(1, Math.hypot(other.x - p.x, other.y - p.y));
      const mid = (p: Point) => ({
        x: (other.x + p.x) / 2,
        y: (other.y + p.y) / 2,
      });
      set((v) =>
        zoomAt(v, mid(old), mid(next), distance(next) / distance(old)),
      );
    },
    onPointerUpCapture: release,
    onPointerCancelCapture: release,
    onPointerLeave: release,
  };
  const controls = (
    <div className="zoomTools">
      <button
        title={tr("Pan")}
        aria-label={tr("Pan")}
        aria-pressed={pan}
        onClick={() => hand(!pan)}
      >
        <Hand />
      </button>
      <button
        disabled={view.z <= 0.25}
        aria-label={tr("Zoom out")}
        onClick={() => set((v) => zoomAt(v, origin, origin, 0.8))}
      >
        <Minus />
      </button>
      <button
        title={tr("Fit to view")}
        aria-label={tr("Fit to view")}
        onClick={() => set(origin)}
      >
        {Math.round(view.z * 100)}%<Scan />
      </button>
      <button
        disabled={view.z >= 12}
        aria-label={tr("Zoom in")}
        onClick={() => set((v) => zoomAt(v, origin, origin, 1.25))}
      >
        <Plus />
      </button>
    </div>
  );
  return {
    bind,
    controls,
    pan,
    hand,
    view,
    fit: () => set(origin),
    frame: (x: number, y: number, z: number) => set({ x, y, z }),
  };
}
