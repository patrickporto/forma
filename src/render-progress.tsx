import { useState } from "react";
import { motion } from "motion/react";
import { Square } from "lucide-react";
import { Activity, rise } from "./motion";
import { tr } from "./i18n";
import { showError } from "./dialog";
import "./render-progress.css";

export function stepPercent(step?: number, total?: number) {
  return step != null && total && total > 0
    ? Math.floor((100 * step) / total)
    : undefined;
}
export function RenderMeter({
  label,
  percent,
}: {
  label: string;
  percent?: number;
}) {
  const value =
    percent == null
      ? undefined
      : Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="renderMeter">
      <div>
        <Activity label={label} />
        {value != null && <strong>{value}%</strong>}
      </div>
      <div
        className="renderTrack"
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
      >
        <span
          style={
            value == null
              ? undefined
              : { transform: "scaleX(" + value / 100 + ")" }
          }
        />
      </div>
    </div>
  );
}
export function RenderProgress({
  label,
  percent,
  cancel,
  activity,
  preview,
  video = false,
}: {
  label: string;
  percent?: number;
  cancel: () => Promise<void>;
  activity?: React.ReactNode;
  preview?: string;
  video?: boolean;
}) {
  const [waiting, set] = useState(false);
  return (
    <motion.div
      {...rise}
      className={"imageProgress" + (video ? " videoRender" : "")}
    >
      <div className="imageMist" aria-hidden />
      {preview && (
        <img
          className="renderPreview"
          src={preview}
          alt=""
          onError={(e) => (e.currentTarget.hidden = true)}
          onLoad={(e) => (e.currentTarget.hidden = false)}
        />
      )}
      {activity}
      <div className="jobBar">
        <RenderMeter label={label} percent={percent} />
        <button
          type="button"
          disabled={waiting}
          aria-label={tr("Cancel generation")}
          title={tr("Cancel generation")}
          onClick={async () => {
            set(true);
            try {
              await cancel();
            } catch (e) {
              void showError(e);
            } finally {
              set(false);
            }
          }}
        >
          <Square />
        </button>
      </div>
    </motion.div>
  );
}
