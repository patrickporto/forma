import { FileFan } from "./file-fan";
import { dismissDialog, cancelDialog } from "./dialog-motion";
import { tr } from "./i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X, Paperclip, ChevronDown, Check } from "lucide-react";

type Options = {
  title: string;
  message?: string;
  copyText?: string;
  action: string;
  field?: string;
  initial?: string;
  maxLength?: number;
  danger?: boolean;
  cancel?: boolean;
  choices?: Choice[];
  current?: string;
};
function Modal({
  options,
  finish,
}: {
  options: Options;
  finish: (value: string | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, set] = useState(options.initial ?? "");
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog
      .querySelector<HTMLElement>(
        options.choices
          ? "[aria-pressed=true]"
          : options.field
            ? "input"
            : options.danger
              ? "[data-cancel]"
              : "[type=submit]",
      )
      ?.focus();
  }, [options]);
  function close(result: string | null) {
    dismissDialog(ref.current, () => finish(result));
  }
  return (
    <dialog
      ref={ref}
      className={
        options.title === tr("Version history")
          ? "formaDialog versionSheet"
          : "formaDialog"
      }
      aria-label={options.title}
      onCancel={(e) => {
        e.preventDefault();
        close(null);
      }}
      onClick={(e) => {
        if (e.target === ref.current) close(null);
      }}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!options.field || value.trim()) close(value.trim() || "ok");
        }}
      >
        <header
          onPointerDown={(e) => {
            if (
              options.title !== tr("Version history") ||
              e.pointerType !== "touch" ||
              (e.target as HTMLElement).closest("button")
            )
              return;
            e.currentTarget.dataset.down = String(e.clientY);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            if (
              e.currentTarget.hasPointerCapture(e.pointerId) &&
              e.clientY - Number(e.currentTarget.dataset.down) > 70
            )
              close(null);
          }}
        >
          <h2>{options.title}</h2>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={() => close(null)}
          >
            <X />
          </button>
        </header>
        {options.message && <p>{options.message}</p>}
        {options.copyText !== undefined && (
          <textarea
            readOnly
            rows={7}
            style={{ width: "100%", fontSize: 16, userSelect: "text" }}
            aria-label={tr("Copy manually")}
            value={options.copyText}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
          />
        )}
        {options.field && (
          <label>
            {options.field}
            <input
              maxLength={options.maxLength ?? 100}
              aria-required="true"
              value={value}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        {options.choices ? (
          <div className="choices">
            {options.choices.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={c.value === options.current}
                onClick={() => close(c.value)}
              >
                {c.label}
                {c.value === options.current && <Check />}
              </button>
            ))}
          </div>
        ) : (
          <footer>
            {(options.field || options.danger || options.cancel) && (
              <button type="button" data-cancel onClick={() => close(null)}>
                {tr("Cancel")}
              </button>
            )}
            <button
              type="submit"
              className={options.danger ? "danger" : "dark"}
              disabled={!!options.field && !value.trim()}
            >
              {options.action}
            </button>
          </footer>
        )}
      </form>
    </dialog>
  );
}
export function modal(options: Options) {
  return new Promise<string | null>((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    root.render(
      <Modal
        options={options}
        finish={(value) => {
          root.unmount();
          host.remove();
          resolve(value);
        }}
      />,
    );
  });
}
export function showError(error: unknown) {
  return modal({
    title: tr("Could not complete the request"),
    message: error instanceof Error ? error.message : String(error),
    action: tr("Close"),
  });
}

type Choice = { value: string; label: string };
export function Picker({
  label,
  value,
  choices,
  onChange,
  model = false,
  triggerLabel,
}: {
  label: string;
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
  model?: boolean;
  triggerLabel?: string;
}) {
  const current = choices.find((c) => c.value === value);
  return (
    <button
      type="button"
      className={model ? "model" : "picker"}
      aria-label={label}
      aria-haspopup="dialog"
      disabled={!choices.length}
      onClick={async () => {
        const choice = await modal({
          title: label,
          choices,
          current: value,
          action: tr("Cancel"),
        });
        if (choice !== null && choice !== value) onChange(choice);
      }}
    >
      {model && <i />}
      <span>
        {model
          ? current?.label.split("/").pop() || tr("Model unavailable")
          : (triggerLabel ?? current?.label)}
      </span>
      <ChevronDown />
    </button>
  );
}

export function Attachment({ onFiles }: { onFiles: (files: File[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  function choose(files: FileList) {
    if (!files.length) return;
    dismissDialog(dialog.current);
    onFiles(Array.from(files));
  }
  return (
    <>
      <button
        type="button"
        aria-label={tr("Attach files")}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Paperclip />
      </button>
      <dialog
        onCancel={cancelDialog}
        ref={dialog}
        className="formaDialog"
        aria-label={tr("Attach files")}
        onClick={(e) => {
          if (e.target === dialog.current) dismissDialog(dialog.current);
        }}
        onPaste={(e) => {
          e.preventDefault();
          choose(e.clipboardData.files);
        }}
        onDragOver={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.stopPropagation();
          e.preventDefault();
          choose(e.dataTransfer.files);
        }}
      >
        <section>
          <header>
            <h2>{tr("Attach files")}</h2>
            <button
              aria-label={tr("Close")}
              onClick={() => dismissDialog(dialog.current)}
            >
              <X />
            </button>
          </header>
          <div className="dropzone">
            <FileFan />
            <strong>{tr("Drop or paste files here")}</strong>
            <p>
              {tr(
                "PDF, DOCX, ODT, PPTX, TXT, MD, CSV, TSV, XLSX, JSON or JSONL",
              )}
              <br />
              {tr("PNG, JPEG or WebP")}
            </p>
            <p>
              {tr(
                "Up to 6 documents (50 MB each) and 1 image (14 MB) per message",
              )}
            </p>
            <input
              ref={input}
              type="file"
              hidden
              multiple
              accept=".pdf,.docx,.odt,.pptx,.txt,.md,.csv,.tsv,.xlsx,.json,.jsonl,image/png,image/jpeg,image/webp"
              onChange={(e) => {
                if (e.target.files) choose(e.target.files);
                e.target.value = "";
              }}
            />
            <button className="dark" onClick={() => input.current?.click()}>
              {tr("Choose files")}
            </button>
          </div>
        </section>
      </dialog>
    </>
  );
}
