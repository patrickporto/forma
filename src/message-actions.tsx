import { reasons, type Reason } from "./feedback";
import {
  Wrench,
  BookOpen,
  ChevronDown,
  Check,
  Copy,
  Link2,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  Square,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { copyValue } from "./clipboard";
import { tr, language } from "./i18n";
import { showError } from "./dialog";

export function MessageActions({
  text,
  url,
  rating,
  reason,
  artifact,
  rate,
  again,
  activity,
  versions,
}: {
  text: string;
  url: string;
  rating?: number;
  reason?: Reason;
  artifact?: boolean;
  rate: (value: number, reason?: Reason) => Promise<void>;
  again?: () => Promise<void>;
  versions?: React.ReactNode;
  activity?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(""),
    [speaking, speak] = useState(false),
    [saving, save] = useState(false),
    [running, run] = useState(false);
  const [asking, ask] = useState(false);
  const timer = useRef<number>(0);
  const voice = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (voice.current) window.speechSynthesis.cancel();
    },
    [],
  );
  async function copy(kind: string) {
    if (await copyValue(kind === "link" ? url : text)) {
      clearTimeout(timer.current);
      setCopied(kind);
      timer.current = window.setTimeout(() => setCopied(""), 1600);
    }
  }
  function read() {
    const engine = window.speechSynthesis;
    engine.cancel();
    if (speaking) {
      voice.current = null;
      speak(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(
      text.replace(/\[([0-9]+)\]|[*_#`]/g, ""),
    );
    utterance.lang = document.documentElement.lang || language;
    utterance.onend = utterance.onerror = () => {
      if (voice.current === utterance) {
        voice.current = null;
        speak(false);
      }
    };
    voice.current = utterance;
    speak(true);
    engine.speak(utterance);
  }
  function action(
    label: string,
    Icon: typeof Copy,
    click: () => void,
    pressed?: boolean,
    disabled = false,
  ) {
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={pressed}
        onClick={click}
        disabled={disabled}
      >
        <Icon key={label + String(pressed)} />
      </button>
    );
  }
  return (
    <div className="responseControls">
      {versions && (
        <div className="versionStrip">
          {versions}
          {activity}
        </div>
      )}
      <div
        className="answerTools"
        role="group"
        aria-label={tr("Message actions")}
      >
        {!artifact &&
          action(
            copied === "text" ? tr("Copied") : tr("Copy response"),
            copied === "text" ? Check : Copy,
            () => copy("text"),
          )}
        {(again || running) &&
          action(
            tr("Generate another response"),
            RefreshCw,
            async () => {
              if (!again) return;
              run(true);
              try {
                await again();
              } finally {
                run(false);
              }
            },
            undefined,
            running,
          )}
        {[1, -1].map((n) => (
          <span key={n}>
            {action(
              tr(n === 1 ? "Helpful" : "Not helpful"),
              n === 1 ? ThumbsUp : ThumbsDown,
              async () => {
                save(true);
                try {
                  await rate(rating === n ? 0 : n);
                  ask(n === -1 && rating !== n);
                } catch (e) {
                  void showError(e);
                } finally {
                  save(false);
                }
              },
              rating === n,
              saving,
            )}
          </span>
        ))}
        {!artifact &&
          "speechSynthesis" in window &&
          action(
            tr(speaking ? "Stop reading" : "Read aloud"),
            speaking ? Square : Volume2,
            read,
            speaking,
          )}
        {action(
          copied === "link" ? tr("Copied") : tr("Copy link"),
          copied === "link" ? Check : Link2,
          () => copy("link"),
        )}
        {!versions && activity}
        {rating === -1 && (
          <div className="ratingReasons">
            <button
              disabled={saving}
              aria-expanded={asking}
              onClick={() => ask(!asking)}
            >
              {asking
                ? tr("Dismiss")
                : reason
                  ? tr(reasons[reason])
                  : tr("Add a reason")}
            </button>
            {asking &&
              (Object.keys(reasons) as Reason[]).map((key) => (
                <button
                  key={key}
                  disabled={saving}
                  aria-pressed={key === reason}
                  onClick={async () => {
                    save(true);
                    try {
                      await rate(-1, key === reason ? undefined : key);
                      ask(false);
                    } catch (e) {
                      void showError(e);
                    } finally {
                      save(false);
                    }
                  }}
                >
                  {tr(reasons[key])}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ActivityShortcut({activity,iconOnly}: {
  iconOnly?: boolean;
  activity?: {
    tools?: number;
    sources?: number;
    time: string;
    expanded: boolean;
    toggle: () => void;
  };
}) {
  const description = activity
    ? [
        tr("Response activity"),
        activity.time,
        activity.tools && tr("Tool calls") + " " + activity.tools,
        activity.sources && tr("Retrieved sources") + " " + activity.sources,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  return (
    <>
      {activity && (
        <button
          type="button"
          className="activityShortcut"
          aria-expanded={activity.expanded}
          title={description}
          aria-label={description}
          onClick={activity.toggle}
        >
          <svg
            className="activityPulse"
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            {[5, 11, 16, 9, 5].map((h, i) => (
              <path key={i} d={`M${2 + i * 4} ${10 - h / 2}v${h}`} />
            ))}
          </svg>
          {!iconOnly && <>
          <small>{activity.time}</small>
          {!!activity.tools && (
            <small className="traceCount">
              <Wrench />
              {activity.tools}
            </small>
          )}
          {!!activity.sources && (
            <small className="traceCount">
              <BookOpen />
              {activity.sources}
            </small>
          )}
          <ChevronDown className="activityCaret" aria-hidden />
          </>}
        </button>
      )}
    </>
  );
}
