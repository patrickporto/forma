import { useRef, type RefObject } from "react";
import { tr, language } from "./i18n";
import type { Board } from "./whiteboard";
import "./board-editor.css";
export type BoardProps = {
  status?: (valid: boolean) => void;
  board: Board;
  model: string;
  doc?: string;
  title: string;
  change: (board: Board) => void;
};
export function BoardEditor(
  props: BoardProps & {
    heading: RefObject<HTMLTextAreaElement | null>;
    rename: (s: string) => void;
  },
) {
  const initial = useRef(props);
  return (
    <div className="boardEditor">
      <textarea
        ref={props.heading}
        aria-label={tr("Whiteboard")}
        placeholder={tr("Untitled whiteboard")}
        value={props.title}
        rows={1}
        maxLength={180}
        onChange={(e) => props.rename(e.target.value.replaceAll("\n", ""))}
      />
      <iframe
        title={tr("Whiteboard")}
        allow="clipboard-read; clipboard-write; microphone; fullscreen"
        src={"/whiteboard?editor=" + language}
        onLoad={(e) => {
          const win = e.currentTarget.contentWindow as Window & {
            startBoard?: (props: BoardProps) => void;
          };
          win?.startBoard?.(initial.current);
        }}
      />
    </div>
  );
}
