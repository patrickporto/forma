import {
  type ReactNode,
  useSyncExternalStore,
  useLayoutEffect,
  useRef,
} from "react";
import { motion, MotionConfig } from "motion/react";
import "./motion.css";

const preference = matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(update: () => void) {
  preference.addEventListener("change", update);
  return () => preference.removeEventListener("change", update);
}
export function useQuiet() {
  return useSyncExternalStore(subscribe, () => preference.matches);
}
const ease = [0.22, 1, 0.36, 1] as const;
export const transition = { duration: 0.22, ease };
export function MotionRoot({ children }: { children: ReactNode }) {
  const quiet = useQuiet();
  return (
    <MotionConfig
      reducedMotion={quiet ? "always" : "never"}
      transition={quiet ? { duration: 0 } : transition}
    >
      {children}
    </MotionConfig>
  );
}
// Animate the existing surface so navigation preserves focus and editor state.
export function useScreenTransition<T extends HTMLElement>(screen: string) {
  const ref = useRef<T>(null);
  const quiet = useQuiet();
  useLayoutEffect(() => {
    const node = ref.current;
    if (quiet || !node?.animate) return;
    const mobile = matchMedia("(max-width: 760px)").matches;
    const animation = node.animate(
      [
        { opacity: 0, translate: mobile ? "0 14px" : "0 10px" },
        { opacity: 1, translate: "0 0" },
      ],
      {
        id: "screen-enter",
        duration: mobile ? 260 : 300,
        easing: "cubic-bezier(.22,1,.36,1)",
      },
    );
    return () => animation.cancel();
  }, [screen, quiet]);
  return ref;
}

export const rise = {
  initial: { opacity: 0, y: 7 },
  animate: { opacity: 1, y: 0 },
};
export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};
export function reveal(index: number) {
  if (preference.matches) return { initial: false as const };
  return {
    ...rise,
    transition: { ...transition, delay: Math.min(index, 5) * 0.035 },
  };
}
export function Selection({ group }: { group: string }) {
  if (useQuiet()) return <span aria-hidden className="selectionMark" />;
  return (
    <motion.span
      aria-hidden
      className="selectionMark"
      layoutId={group}
      transition={transition}
    />
  );
}
export function ArtifactBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div className="artifactBody" {...fade}>
      <section className={className}>{children}</section>
    </motion.div>
  );
}
export function Activity({ label }: { label: string }) {
  return (
    <span role="status" className="activity">
      <span className="dots" aria-hidden>
        <span />
        <span />
        <span />
      </span>
      <motion.span key={label} {...rise}>
        {label}
      </motion.span>
    </span>
  );
}
