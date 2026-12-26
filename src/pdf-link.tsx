import { useEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { tr } from "./i18n";
import type { PDFDocumentProxy } from "pdfjs-dist";

export function FileAnchor({
  initialPage = 1,
  ...props
}: ComponentProps<"a"> & { initialPage?: number }) {
  const [reading, open] = useState(false);
  if (!/\.pdf$/i.test(String(props.download))) return <a {...props} />;
  return (
    <>
      <a
        {...props}
        aria-label={tr("Preview") + " " + props.download}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          open(true);
        }}
      />
      {reading &&
        createPortal(
          <Reader
            initialPage={initialPage}
            name={String(props.download)}
            url={props.href!}
            close={() => open(false)}
          />,
          document.body,
        )}
    </>
  );
}
function Reader({
  initialPage,
  name,
  url,
  close,
}: {
  initialPage: number;
  name: string;
  url: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy>(),
    [number, page] = useState(1),
    [error, fail] = useState(false);
  useEffect(() => {
    dialog.current!.showModal();
    let stopped = false,
      dispose = () => {};
    async function load() {
      const path = new URL("/assets/pdf.js", location.origin).href;
      const pdf: typeof import("pdfjs-dist") = await import(path);
      if (stopped) return;
      pdf.GlobalWorkerOptions.workerSrc = "/assets/pdf.worker.js";
      const task = pdf.getDocument({
        url,
        isEvalSupported: false,
        enableXfa: false,
      });
      dispose = () => void task.destroy();
      const result = await task.promise;
      if (!stopped) {
        page(Math.min(result.numPages, Math.max(1, initialPage)));
        setDoc(result);
      }
    }
    load().catch(() => {
      if (!stopped) fail(true);
    });
    return () => {
      stopped = true;
      dispose();
    };
  }, []);
  useEffect(() => {
    if (!doc) return;
    let stopped = false,
      cancel = () => {};
    const target = canvas.current!;
    target.width = 0;
    target.parentElement!.scrollTop = 0;
    doc
      .getPage(number)
      .then(async (p) => {
        if (stopped) return;
        const size = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(1800 / size.width, 2600 / size.height),
        });
        target.width = viewport.width;
        target.height = viewport.height;
        const task = p.render({ canvas: target, viewport });
        cancel = () => task.cancel();
        await task.promise;
      })
      .catch(() => {
        if (!stopped) fail(true);
      });
    return () => {
      stopped = true;
      cancel();
    };
  }, [doc, number]);
  return (
    <dialog
      ref={dialog}
      className="pdfReader"
      aria-label={name}
      onClose={close}
    >
      <header>
        <strong>{name}</strong>
        <a href={url} download={name} aria-label={tr("Download")}>
          <Download />
        </a>
        <button
          aria-label={tr("Close")}
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
      </header>
      <div>
        {error ? (
          <p>{tr("Preview unavailable")}</p>
        ) : !doc ? (
          <progress />
        ) : null}
        <canvas ref={canvas} />
      </div>
      {doc && (
        <footer>
          <button
            disabled={number === 1}
            aria-label={tr("Previous page")}
            onClick={() => page(number - 1)}
          >
            <ChevronLeft />
          </button>
          <output>
            {number} / {doc.numPages}
          </output>
          <button
            disabled={number === doc.numPages}
            aria-label={tr("Next page")}
            onClick={() => page(number + 1)}
          >
            <ChevronRight />
          </button>
        </footer>
      )}
    </dialog>
  );
}
