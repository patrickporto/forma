import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { tr } from "./i18n";

export function FocusPreview() {
  const button = useRef<HTMLButtonElement>(null);
  const [hidden, hide] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const panel = button.current!.closest(".artifacts")!;
    let last = 0;
    function move(y: number) {
      if (
        !Number.isFinite(y) ||
        full ||
        panel.querySelector(
          ".studioCard,.pickHint,:focus:is(input,textarea,[contenteditable=true])",
        )
      )
        return;
      if (y > 50 && y > last + 16) {
        panel.classList.add("reading");
        hide(true);
      } else if (y < 15 || y < last - 10) reset();
      else return;
      last = y;
    }
    function scroll(e: Event) {
      if (e.target instanceof Element && e.target.matches(".paper"))
        move(e.target.scrollTop);
    }
    function message(e: MessageEvent) {
      const frame = panel.querySelector("iframe");
      if (frame && e.source === frame.contentWindow) move(e.data?.formaScroll);
    }
    function reset(e?: Event) {
      if (e?.target !== button.current) {
        panel.classList.remove("reading");
        hide(false);
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFull(false);
        reset();
      }
    }
    panel.classList.toggle("immersive", full);
    panel.addEventListener("scroll", scroll, true);
    panel.addEventListener("focusin", reset);
    window.addEventListener("message", message);
    window.addEventListener("keydown", escape);
    return () => {
      panel.classList.remove("reading", "immersive");
      panel.removeEventListener("scroll", scroll, true);
      panel.removeEventListener("focusin", reset);
      window.removeEventListener("message", message);
      window.removeEventListener("keydown", escape);
    };
  }, [full]);
  return (
    <button
      ref={button}
      className="focusPreview"
      aria-label={full || hidden ? tr("Show controls") : tr("Full screen")}
      onClick={(e) => {
        const panel = e.currentTarget.closest(".artifacts")!;
        if (panel.classList.contains("reading")) {
          panel.classList.remove("reading");
          hide(false);
        } else setFull(!full);
      }}
    >
      {full || hidden ? <Minimize2 /> : <Maximize2 />}
    </button>
  );
}
