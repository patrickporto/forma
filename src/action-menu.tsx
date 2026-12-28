import {ListChecks} from "lucide-react";
import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef, useState } from "react";
import {
  GalleryHorizontal, Presentation, Sheet, GitCompare, BookOpen, ContactRound, FileText, CodeXml, FolderPlus, Upload, Blocks,
  Check,
  CornerUpRight,
  ListPlus,
  ChevronRight,
  Copy,
  Download,
  FolderInput,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Share2,
  Star,
  Tags,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import { tr } from "./i18n";
import "./interaction.css";
type Action = {
  id: string;
  label: string;
  run?: () => unknown;
  children?: Action[];
  checked?: boolean;
};
const icons: Record<string, typeof Copy> = {
  compare: GitCompare, pdf: FileText, docx: FileText, md: CodeXml,
  todo:ListChecks,slides:GalleryHorizontal, whiteboard:Presentation, sheet:Sheet, document: FileText, html: CodeXml, react: Blocks, knowledge: BookOpen,
  persona: ContactRound, folder: FolderPlus, upload: Upload,
  queue: ListPlus,
  steer: CornerUpRight,
  copy: Copy,
  link: Link2,
  move: FolderInput,
  delete: Trash2,
  rename: Pencil,
  edit: Pencil,
  tags: Tags,
  star: Star,
  share: Share2,
  versions: History,
  download: Download,
  origin: MessageSquare,
};
export { copyValue } from "./clipboard";
let dismiss: (() => void) | undefined;
export function openActions(
  event:
    | React.MouseEvent
    | React.KeyboardEvent
    | { clientX: number; clientY: number; currentTarget: HTMLElement },
  items: Action[],
  placement: "pointer" | "above" = "pointer",
) {
  if ("preventDefault" in event) {
    event.preventDefault();
    event.stopPropagation();
  }
  dismiss?.();
  const anchor = event.currentTarget as HTMLElement,
    rect = anchor.getBoundingClientRect();
  const x = ("clientX" in event && event.clientX) || rect.left;
  const y = ("clientY" in event && event.clientY) || rect.bottom;
  const host = document.createElement("div");
  host.popover = "manual";
  host.className = "actionPopup";
  document.body.append(host);
  const root = createRoot(host);
  const clean = new AbortController();
  const options = { capture: true, signal: clean.signal };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.composedPath().includes(host)) close();
    },
    options,
  );
  document.addEventListener(
    "focusin",
    (e) => {
      if (
        !e.composedPath().includes(host) &&
        !anchor.contains(e.target as Node)
      )
        close();
    },
    options,
  );
  let positionAbove: (() => void) | undefined;
  if (placement === "above") {
    const position = () => {
      const bounds = anchor.getBoundingClientRect();
      const view = window.visualViewport;
      const left = (view?.offsetLeft ?? 0) + 8;
      const top = (view?.offsetTop ?? 0) + 8;
      const right = left + (view?.width ?? innerWidth) - 16;
      const bottom = top + (view?.height ?? innerHeight) - 16;
      host.style.maxHeight = Math.max(0, bottom - top) + "px";
      host.style.left =
        Math.max(left, Math.min(bounds.right, right) - host.offsetWidth) + "px";
      host.style.top =
        Math.max(top, Math.min(bounds.top - 8, bottom) - host.offsetHeight) +
        "px";
    };
    positionAbove = position;
    const observer = new ResizeObserver(position);
    observer.observe(host);
    observer.observe(anchor);
    clean.signal.addEventListener("abort", () => observer.disconnect());
    window.addEventListener("resize", position, options);
    window.visualViewport?.addEventListener("resize", position, options);
    window.visualViewport?.addEventListener("scroll", position, options);
  } else window.addEventListener("resize", close, options);
  window.addEventListener("popstate", close, options);
  function close() {
    clean.abort();
    if (!host.isConnected) return;
    if (dismiss === close) dismiss = undefined;
    host.hidePopover();
    root.unmount();
    host.remove();
  }
  dismiss = close;
  host.addEventListener("toggle", () => {
    if (!host.matches(":popover-open")) close();
  });
  host.showPopover();
  function Menu() {
    const [sub, set] = useState<Action>();
    const list = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      if (positionAbove) positionAbove();
      else {
        host.style.left =
          Math.max(8, Math.min(x, innerWidth - host.offsetWidth - 8)) + "px";
        host.style.top =
          Math.max(8, Math.min(y, innerHeight - host.offsetHeight - 8)) + "px";
      }
      list.current?.querySelector("button")?.focus({ preventScroll: true });
    }, [sub]);
    return (
      <div
        role="menu"
        ref={list}
        onKeyDown={(e) => {
          const buttons = Array.from(list.current!.querySelectorAll("button"));
          const i = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (e.key === "Escape" || e.key === "Tab") {
            close();
            (anchor.matches("button")
              ? anchor
              : anchor.querySelector("button")
            )?.focus();
            return;
          }
          if (e.key === "ArrowLeft") set(undefined);
          if (
            e.key === "ArrowRight" &&
            buttons[i]?.hasAttribute("aria-haspopup")
          )
            buttons[i].click();
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            buttons[
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? buttons.length - 1
                  : (i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                    buttons.length
            ].focus();
          }
        }}
      >
        {sub && (
          <button role="menuitem" onClick={() => set(undefined)}>
            ‹ {sub.label}
          </button>
        )}
        {(sub?.children ?? items).map((a) => {
          const Icon = icons[a.id] ?? ArrowUpRight;
          return (
            <button
              key={a.id}
              role={a.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={a.checked}
              aria-haspopup={a.children ? "menu" : undefined}
              data-danger={a.id === "delete"}
              onClick={() => {
                if (a.children) return set(a);
                close();
                void a.run?.();
              }}
            >
              <Icon />
              <span>{a.label}</span>
              {a.checked && <Check />}
              {a.children && <ChevronRight />}
            </button>
          );
        })}
      </div>
    );
  }
  root.render(<Menu />);
  return close;
}
const hosts = new WeakMap<Element, number>();
export function contextActions(items: () => Action[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
  }
  return {
    onContextMenu: (e: React.MouseEvent) => {
      cancel();
      if (window.getSelection()?.toString()) return;
      openActions(e, items());
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))
        openActions(e, items());
    },
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) return cancel();
      const { clientX, clientY } = e.touches[0];
      const currentTarget = e.currentTarget as HTMLElement;
      timer = setTimeout(() => {
        if (!currentTarget.isConnected || window.getSelection()?.toString())
          return;
        hosts.set(currentTarget, Date.now());
        openActions({ clientX, clientY, currentTarget }, items());
      }, 520);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (
        hosts.has(e.currentTarget) &&
        Date.now() - (hosts.get(e.currentTarget) ?? 0) < 900
      ) {
        e.preventDefault();
        e.stopPropagation();
        hosts.delete(e.currentTarget);
      }
    },
    onTouchMove: cancel,
    onTouchEnd: cancel,
    onTouchCancel: cancel,
  };
}
