import { useLayoutEffect, useRef, useState } from "react";
import { Copy, Check, Pencil } from "lucide-react";
import { tr } from "./i18n";
import { copyValue } from "./action-menu";

export function MessageTools({
  text,
  edit,
}: {
  text: string;
  edit: () => void;
}) {
  const [copied, set] = useState(false);
  return (
    <span className="userTools">
      <button
        type="button"
        aria-label={tr("Copy")}
        title={tr("Copy")}
        onClick={async () => {
          if (await copyValue(text)) {
            set(true);
            setTimeout(() => set(false), 1500);
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
      </button>
      <button
        type="button"
        aria-label={tr("Edit message")}
        title={tr("Edit message")}
        onClick={edit}
      >
        <Pencil />
      </button>
    </span>
  );
}

export function MessageEdit({
  original,
  cancel,
  send,
  blocked,
  attached,
}: {
  original: string;
  cancel: () => void;
  send: (s: string) => void;
  blocked: boolean;
  attached: boolean;
}) {
  const [value, set] = useState(original);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = ref.current!;
    const resize = () => {
      field.style.height = "auto";
      field.style.height = field.scrollHeight + 2 + "px";
    };
    resize();
    field.focus({ preventScroll: true });
    field.setSelectionRange(original.length, original.length);
    field.parentElement?.scrollIntoView({ block: "nearest" });
    field.addEventListener("input", resize);
    window.addEventListener("resize", resize);
    return () => {
      field.removeEventListener("input", resize);
      window.removeEventListener("resize", resize);
    };
  }, []);
  const disabled =
    blocked ||
    !value.trim() ||
    value.trim() === original.trim() ||
    value.length > 30000;
  const submit = () => {
    if (!disabled) send(value.trim());
  };
  return (
    <form
      className="messageEdit"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        aria-label={tr("Edit message")}
        rows={1}
        ref={ref}
        value={value}
        maxLength={30000}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            (e.ctrlKey ||
              e.metaKey ||
              matchMedia("(hover:hover) and (pointer:fine)").matches)
          ) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {attached && <small>{tr("Only the edited text will be sent.")}</small>}
      <footer>
        <button type="button" onClick={cancel}>
          {tr("Cancel")}
        </button>
        <button type="submit" disabled={disabled}>
          {tr("Save and send")}
        </button>
      </footer>
    </form>
  );
}
