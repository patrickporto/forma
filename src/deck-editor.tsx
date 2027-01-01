import { useRef, type RefObject } from "react";
import { tr, language } from "./i18n";
import type { Deck } from "./deck";
import "./deck-editor.css";
export type DeckProps = {
  model?: string;
  deck: Deck;
  doc?: string;
  title: string;
  change: (deck: Deck) => void;
};
export function DeckEditor(
  props: DeckProps & {
    compact?: boolean;
    heading: RefObject<HTMLTextAreaElement | null>;
    rename: (s: string) => void;
  },
) {
  const latest = useRef(props);
  latest.current = props;
  return (
    <div className="deckEditor">
      {!props.compact && (
        <textarea
          ref={props.heading}
          className="deckName"
          value={props.title}
          rows={1}
          maxLength={180}
          placeholder={tr("Untitled presentation")}
          aria-label={tr("Presentation")}
          onChange={(e) => props.rename(e.target.value.replaceAll("\n", ""))}
        />
      )}
      <iframe
        title={tr("Presentation")}
        allow="fullscreen; clipboard-write"
        src={"/slides?editor=" + language}
        onLoad={(e) => {
          const child = e.currentTarget.contentWindow as Window & {
            startDeck?: (p: DeckProps) => void;
          };
          child?.startDeck?.({
            get model() {
              return latest.current.model;
            },
            deck: props.deck,
            doc: props.doc,
            get title() {
              return latest.current.title;
            },
            change: (d) => latest.current.change(d),
          });
        }}
      />
    </div>
  );
}
