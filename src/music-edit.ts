import { z } from "zod";
import { execVideo, probe } from "./video-export";
export const spliceSpec = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("extend") }),
  z
    .object({
      mode: z.literal("replace"),
      start: z.number().nonnegative().max(1200),
      end: z.number().positive().max(1200),
    })
    .refine((v) => v.end - v.start >= 1 && v.end - v.start <= 240),
]);
export async function spliceMusic(
  original: string,
  addition: string,
  target: string,
  spec: z.infer<typeof spliceSpec>,
  signal?: AbortSignal,
) {
  const duration = (await probe(original)).seconds;
  const fresh = (await probe(addition)).seconds;
  const start = spec.mode === "extend" ? duration : spec.start;
  const end = spec.mode === "extend" ? duration : Math.min(duration, spec.end);
  if (start > duration || end < start) throw Error("Invalid music range");
  const before = start > 0.1,
    after = duration - end > 0.1;
  const overlap = Math.min(0.08, fresh / 4);
  const size =
    spec.mode === "extend"
      ? fresh
      : Math.min(
          fresh,
          end - start + overlap * (Number(before) + Number(after)),
        );
  if (start + size + duration - end > 1200)
    throw Error("Track exceeds 20 minutes");
  const chain: string[] = [];
  const nodes: string[] = [];
  function part(input: number, a: number, b: number) {
    const label = "[cut" + nodes.length + "]";
    chain.push(
      `[${input}:a]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo${label}`,
    );
    nodes.push(label);
  }
  if (before) part(0, 0, start);
  part(1, 0, size);
  if (after) part(0, end, duration);
  let output = nodes[0];
  nodes.slice(1).forEach((node, i) => {
    chain.push(
      output + node + "acrossfade=d=" + overlap + ":c1=tri:c2=tri[m" + i + "]",
    );
    output = "[m" + i + "]";
  });
  await execVideo(
    [
      "-i",
      original,
      "-i",
      addition,
      "-filter_complex",
      chain.join(";"),
      "-map",
      output,
      "-b:a",
      "320k",
      target,
    ],
    signal,
  );
}
