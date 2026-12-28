import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Repeat,
  LoaderCircle,
} from "lucide-react";
import { tr } from "./i18n";
import "./media-player.css";

export function MusicPlayer({ src }: { src: string }) {
  return <Player key={src} src={src} video={false} />;
}
export function VideoPlayer({ src }: { src: string }) {
  return <Player key={src} src={src} video />;
}

function timestamp(t: number) {
  const seconds = Math.floor(t);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function Player({ src, video }: { src: string; video: boolean }) {
  const root = useRef<HTMLDivElement>(null),
    ref = useRef<HTMLMediaElement | null>(null);
  const [at, time] = useState(0),
    [duration, length] = useState(0),
    [playing, play] = useState(false),
    [loading, load] = useState(false),
    [failed, fail] = useState(false),
    [muted, mute] = useState(false),
    [loop, repeat] = useState(false),
    [rate, speed] = useState(1),
    [full, expand] = useState(false);
  const [bars, draw] = useState<number[]>([]);
  useEffect(() => {
    const player = ref.current!;
    const pause = (e: Event) => {
      if (e.target !== player && e.target instanceof HTMLMediaElement)
        player.pause();
    };
    const resize = () => expand(document.fullscreenElement === root.current);
    document.addEventListener("play", pause, true);
    document.addEventListener("fullscreenchange", resize);
    return () => {
      document.removeEventListener("play", pause, true);
      document.removeEventListener("fullscreenchange", resize);
      player.pause();
    };
  }, []);
  useEffect(() => {
    if (video || !root.current) return;
    const controller = new AbortController();
    const audio = ref.current!;
    let started = false;
    function waveform() {
      if (started) return;
      started = true;
      observer.disconnect();
      void (async () => {
        const r = await fetch(src, { signal: controller.signal });
        if (!r.ok || Number(r.headers.get("content-length")) > 16000000) return;
        const ctx = new OfflineAudioContext(1, 1, 8000);
        const decoded = await ctx.decodeAudioData(await r.arrayBuffer());
        const data = decoded.getChannelData(0),
          stride = Math.max(1, Math.floor(data.length / 100));
        if (!controller.signal.aborted)
          draw(
            Array.from({ length: 100 }, (_, i) => {
              let peak = 0;
              for (let k = 0; k < stride; k += 5)
                peak = Math.max(peak, Math.abs(data[i * stride + k] || 0));
              return peak;
            }),
          );
      })().catch(() => {});
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) waveform();
    });
    audio.addEventListener("play", waveform);
    observer.observe(root.current);
    return () => {
      audio.removeEventListener("play", waveform);
      controller.abort();
      observer.disconnect();
    };
  }, [src, video]);
  async function toggle() {
    const p = ref.current!;
    if (!p.paused) {
      p.pause();
      return;
    }
    if (failed) {
      fail(false);
      p.load();
    }
    try {
      load(true);
      await p.play();
    } catch (e) {
      if ((e as Error).name !== "AbortError") fail(true);
    } finally {
      load(false);
    }
  }
  function seek(t: number) {
    if (!duration) return;
    ref.current!.currentTime = Math.min(duration, Math.max(0, t));
    time(ref.current!.currentTime);
  }
  async function fullscreen() {
    const p = ref.current as HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    };
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (root.current?.requestFullscreen)
        await root.current.requestFullscreen();
      else p.webkitEnterFullscreen?.();
    } catch {
      p.webkitEnterFullscreen?.();
    }
  }
  const events = {
    src,
    preload: "metadata",
    loop,
    muted,
    ref: (el: HTMLMediaElement | null) => {
      ref.current = el;
    },
    onTimeUpdate: () => time(ref.current!.currentTime),
    onDurationChange: () => {
      const d = ref.current!.duration;
      if (Number.isFinite(d)) length(d);
    },
    onPlaying: () => {
      play(true);
      load(false);
      fail(false);
    },
    onWaiting: () => load(true),
    onPause: () => {
      play(false);
      load(false);
    },
    onEnded: () => play(false),
    onError: () => {
      load(false);
      fail(true);
    },
  };
  const action = failed ? tr("Try again") : playing ? tr("Pause") : tr("Play");
  const icon = loading ? (
    <LoaderCircle className="playerBusy" />
  ) : playing ? (
    <Pause fill="currentColor" />
  ) : (
    <Play fill="currentColor" />
  );
  const progress = duration ? (at / duration) * 100 : 0;
  return (
    <div
      ref={root}
      className={"formaPlayer " + (video ? "filmPlayer" : "songPlayer")}
      role="group"
      aria-label={video ? tr("Video player") : tr("Music player")}
    >
      {video ? (
        <div className="filmScreen">
          <video playsInline {...events} />
          <button type="button" aria-label={action} onClick={toggle}>
            {!playing || loading ? <span>{icon}</span> : null}
          </button>
        </div>
      ) : (
        <audio {...events} />
      )}
      <div className="playerDesk">
        <div
          className="playerSeek"
          style={{ "--elapsed": progress + "%" } as React.CSSProperties}
        >
          {bars.length ? (
            <div className="playerPeaks" aria-hidden>
              {bars.map((v, i) => (
                <span
                  key={i}
                  data-lit={i < progress}
                  style={{ height: Math.max(7, v * 100) + "%" }}
                />
              ))}
            </div>
          ) : (
            <div className="playerLine">
              <span />
            </div>
          )}
          <input
            type="range"
            min="0"
            max={duration || 1}
            step=".05"
            value={Math.min(at, duration)}
            disabled={!duration}
            aria-label={tr("Playhead")}
            aria-valuetext={timestamp(at) + " / " + timestamp(duration)}
            onChange={(e) => seek(+e.target.value)}
          />
        </div>
        <div className="playerButtons">
          <button
            type="button"
            className="playerToggle"
            aria-label={action}
            title={action}
            onClick={toggle}
          >
            {icon}
          </button>
          <span className="playerTime">
            {timestamp(at)} <span>/ {timestamp(duration)}</span>
          </span>
          {[-10, 10].map((d) => (
            <button
              type="button"
              className="playerJump"
              key={d}
              disabled={!duration}
              aria-label={
                d < 0 ? tr("Back 10 seconds") : tr("Forward 10 seconds")
              }
              onClick={() => seek(at + d)}
            >
              {d < 0 ? <RotateCcw /> : <RotateCw />}
              <span>10</span>
            </button>
          ))}
          <button
            type="button"
            aria-label={tr("Loop")}
            aria-pressed={loop}
            onClick={() => repeat(!loop)}
          >
            <Repeat />
          </button>
          <label className="playerSpeed">
            {rate}×
            <select
              aria-label={tr("Playback speed")}
              value={rate}
              onChange={(e) => {
                speed(+e.target.value);
                ref.current!.playbackRate = +e.target.value;
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label={muted ? tr("Unmute") : tr("Mute")}
            onClick={() => mute(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          {video && (
            <button
              type="button"
              aria-label={full ? tr("Exit full screen") : tr("Full screen")}
              onClick={fullscreen}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
        {failed && (
          <small role="alert">
            {tr("Playback unavailable. Tap play to retry.")}
          </small>
        )}
      </div>
    </div>
  );
}
