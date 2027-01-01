import { useLayoutEffect, useRef } from "react";
import { CornerDownLeft, Images, UsersRound } from "lucide-react";
import type { PersonaChoice } from "./personas";
import type { ImageArtifact } from "./artifact-references";
import { tr } from "./i18n";
export type Choice =
  | PersonaChoice
  | ImageArtifact
  | { kind: "reference"; id: string; name: string };
export function MentionList({
  matches,
  active,
  choose,
  status,
}: {
  matches: Choice[];
  active: number;
  choose: (p: Choice) => void;
  status: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current,
      row = box?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!box || !row) return;
    const y = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (!active) box.scrollTop = 0;
    else if (y < 0) box.scrollTop += y - 5;
    else if (y + row.offsetHeight > box.clientHeight)
      box.scrollTop += y + row.offsetHeight - box.clientHeight + 5;
  }, [active, matches[active]?.id]);
  return (
    <div
      className="mentionList"
      id="composer-mentions"
      role="listbox"
      aria-label={tr("Personas and images")}
      ref={list}
    >
      {!matches.length && (
        <div role="status">{status || tr("No results. Try another word.")}</div>
      )}
      {matches.map((p, i) => {
        const image = "kind" in p && p.kind === "image";
        const asset = "kind" in p && p.kind === "reference";
        const prev = matches[i - 1];
        const first =
          !prev ||
          ("kind" in prev ? prev.kind : undefined) !==
            ("kind" in p ? p.kind : undefined);
        return (
          <div key={p.id} role="presentation">
            {first && (
              <div className="mentionSection">
                {image ? <Images size={14} /> : <UsersRound size={14} />}
                {image
                  ? tr("Images")
                  : asset
                    ? tr("Artifacts")
                    : tr("Personas")}
                <small>{image ? tr("Create image") : ""}</small>
              </div>
            )}
            <button
              type="button"
              tabIndex={-1}
              id={"mention-" + i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              {image ? (
                <img loading="lazy" alt="" src={"/image/" + p.id} />
              ) : (
                <b className="mentionAvatar">
                  {p.name.trim().slice(0, 1).toUpperCase()}
                </b>
              )}
              <span className="mentionTitle">
                {p.name}
                {image && p.tags.length > 0 && (
                  <small>{p.tags.slice(0, 3).join(" · ")}</small>
                )}
              </span>
              <small>
                {image
                  ? p.imageVersions.length > 1
                    ? "v" + p.imageVersions.length
                    : ""
                  : asset
                    ? "@"
                    : "mode" in p && p.mode === "expert"
                      ? tr("Expert")
                      : tr("Character")}
              </small>
              <CornerDownLeft className="mentionReturn" size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// Keep selection, IME and the caret native. Only the tinted backgrounds are mirrored.
export function MentionHighlights({
  text,
  ranges,
}: {
  text: string;
  ranges: { start: number; end: number }[];
}) {
  const mirror = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = mirror.current!;
    const field = layer.nextElementSibling as HTMLTextAreaElement;
    const scroll = () => {
      layer.scrollTop = field.scrollTop;
      layer.scrollLeft = field.scrollLeft;
    };
    const sync = () => {
      const style = getComputedStyle(field);
      for (const key of [
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "line-height",
        "letter-spacing",
        "word-spacing",
        "white-space",
        "overflow-wrap",
        "word-break",
        "text-align",
        "text-indent",
        "tab-size",
        "direction",
        "padding",
      ]) {
        layer.style.setProperty(key, style.getPropertyValue(key));
      }
      layer.style.width = field.clientWidth + "px";
      layer.style.height = field.clientHeight + "px";
      layer.style.left = field.offsetLeft + field.clientLeft + "px";
      layer.style.top = field.offsetTop + field.clientTop + "px";
      scroll();
    };
    sync();
    const resize = new ResizeObserver(sync);
    resize.observe(field);
    field.addEventListener("scroll", scroll);
    return () => {
      resize.disconnect();
      field.removeEventListener("scroll", scroll);
    };
  }, []);
  useLayoutEffect(() => {
    const layer = mirror.current!;
    layer.scrollTop = layer.nextElementSibling!.scrollTop;
  }, [text]);
  return (
    <div className="mentionHighlights" aria-hidden="true" ref={mirror}>
      {ranges.flatMap((r, i) => [
        text.slice(i ? ranges[i - 1].end : 0, r.start),
        <mark key={r.start}>{text.slice(r.start, r.end)}</mark>,
      ])}
      {text.slice(ranges.at(-1)!.end) + "\u200b"}
    </div>
  );
}
