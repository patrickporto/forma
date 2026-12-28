import { z } from "zod";
import { rmSync } from "node:fs";
export const shot = z.object({
  id: z.uuid(),
  start: z.number().min(0).max(3600).default(0),
  end: z.number().min(0.05).max(3600).optional(),
  speed: z.number().min(0.5).max(2).default(1),
  brightness: z.number().min(-1).max(1).default(0),
  saturation: z.number().min(0).max(3).default(1),
  gain: z.number().min(0).max(3).default(1),
  fade: z.number().min(0).max(3).default(0),
  captions: z
    .array(
      z.object({
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
        caption: z.string().max(1200),
      }),
    )
    .max(240)
    .optional(),
  caption: z.string().max(250).default(""),
  zoom: z.number().min(1).max(2).default(1),
  overlay: z.uuid().optional(),
  voice: z.uuid().optional(),
});
export const timeline = z.object({
  music: z.uuid().optional(),
  musicGain: z.number().min(0).max(2).default(0.4),
  shots: z.array(shot).min(1).max(24),
  size: z.enum(["720", "1080", "2160"]).default("1080"),
  portrait: z.boolean().default(false),
});
export type Cut = z.input<typeof shot>;
export async function execVideo(args: string[], signal?: AbortSignal) {
  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-nostdin",
      "-v",
      "error",
      "-y",
      "-filter_complex_threads",
      "2",
      ...args,
    ],
    { stdout: "ignore", stderr: "pipe", signal, timeout: 600000 },
  );
  const log = await new Response(proc.stderr).text();
  if (await proc.exited) throw Error("FFmpeg: " + log.slice(-300));
}
export async function probe(file: string) {
  const proc = Bun.spawn(
    [
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,width,height",
      "-of",
      "json",
      file,
    ],
    { stdout: "pipe", stderr: "ignore", timeout: 15000 },
  );
  const details = (await new Response(proc.stdout).json()) as any;
  if ((await proc.exited) || !Number(details.format?.duration))
    throw Error("Unreadable clip");
  const v = details.streams.find((s: any) => s.codec_type === "video");
  return {
    seconds: Number(details.format.duration),
    audio: details.streams.some((s: any) => s.codec_type === "audio"),
    width: v?.width,
    height: v?.height,
  };
}
export async function renderTimeline(
  id: string,
  edit: z.output<typeof timeline>,
  file: (id: string) => string,
  signal?: AbortSignal,
) {
  const small = Number(edit.size),
    large = Math.round((small * 8) / 9) * 2;
  const [w, h] = edit.portrait ? [small, large] : [large, small];
  const args: string[] = [],
    filters: string[] = [],
    temps: string[] = [];
  let index = 0,
    total = 0;
  try {
    for (const [i, c] of edit.shots.entries()) {
      const src = file(c.id),
        m = await probe(src),
        duration = Math.min(c.end ?? m.seconds, m.seconds) - c.start,
        len = duration / c.speed;
      if (duration < 0.04 || (total += len) > 600)
        throw Error("Check clip boundaries and total length (10 min max)");
      const n = index++;
      args.push("-ss", String(c.start), "-t", String(duration), "-i", src);
      let video =
        "[" +
        n +
        ":v]setpts=(PTS-STARTPTS)/" +
        c.speed +
        ",scale=" +
        w +
        ":" +
        h +
        ":force_original_aspect_ratio=increase,crop=" +
        w +
        ":" +
        h +
        ",setsar=1,fps=24,eq=brightness=" +
        c.brightness +
        ":saturation=" +
        c.saturation;
      if (c.zoom > 1)
        video +=
          ",zoompan=z='1+on*" +
          (c.zoom - 1) / (len * 24) +
          "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=" +
          w +
          "x" +
          h +
          ":fps=24";
      if (c.overlay) {
        const layer = index++;
        args.push("-i", file(c.overlay));
        filters.push(
          video + "[bg" + i + "]",
          "[" +
            layer +
            ":v]scale=" +
            Math.round((w * 0.32) / 2) * 2 +
            ":-2[fg" +
            i +
            "]",
        );
        video = "[bg" + i + "][fg" + i + "]overlay=W-w-24:24:eof_action=pass";
      }
      for (const cue of c.caption
        ? [{ start: c.start, end: c.start + duration, caption: c.caption }]
        : (c.captions ?? [])) {
        const a = Math.max(0, (cue.start - c.start) / c.speed),
          b = Math.min(len, (cue.end - c.start) / c.speed);
        if (a >= b) continue;
        const text = "data/" + id + "-" + temps.length + ".txt";
        temps.push(text);
        await Bun.write(
          text,
          cue.caption.replace(/(.{1,40})(?:\s+|$)/g, "$1\n").trim(),
        );
        video +=
          ",drawtext=textfile=" +
          text +
          ":expansion=none:fontsize=" +
          Math.round(small / 25) +
          ":fontcolor=white:borderw=2:x=(w-tw)/2:y=h*0.87-th/2:enable='between(t," +
          a +
          "," +
          b +
          ")'";
      }
      const fade = Math.min(c.fade, len / 2);
      if (fade)
        video +=
          ",fade=in:d=" + fade + ",fade=out:st=" + (len - fade) + ":d=" + fade;
      filters.push(video + ",format=yuv420p[v" + i + "]");
      let audio = m.audio
        ? "[" + n + ":a]asetpts=PTS-STARTPTS,atempo=" + c.speed
        : "anullsrc=r=48000:cl=stereo";
      audio +=
        ",aresample=48000,aformat=channel_layouts=stereo,volume=" +
        c.gain +
        ",apad,atrim=duration=" +
        len;
      if (c.voice) {
        const a = index++;
        args.push("-i", file(c.voice));
        filters.push(audio + "[bed" + i + "]");
        audio = "[bed" + i + "][" + a + ":a]amix=inputs=2:duration=first";
      }
      filters.push(audio + "[a" + i + "]");
    }
    filters.push(
      edit.shots.map((_, i) => "[v" + i + "][a" + i + "]").join("") +
        "concat=n=" +
        edit.shots.length +
        ":v=1:a=1[v][a]",
    );
    if (edit.music) {
      args.push("-stream_loop", "-1", "-i", file(edit.music));
      filters.push(
        `[${index}:a]volume=${edit.musicGain},atrim=duration=${total}[music]`,
        "[a][music]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[mix]",
      );
    }
    await execVideo(
      [
        ...args,
        "-filter_complex",
        filters.join(";"),
        "-map",
        "[v]",
        "-map",
        edit.music ? "[mix]" : "[a]",
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-c:a",
        "aac",
        "-movflags",
        "+faststart",
        "data/" + id + ".mp4",
      ],
      signal,
    );
    return total;
  } finally {
    for (const f of temps) rmSync(f, { force: true });
  }
}
