export function palette(pixels: Uint8ClampedArray, width = 128) {
  const bins = new Map<number, number[]>();
  let edges = 0;
  let light = 0,
    squares = 0,
    chroma = 0,
    warm = 0,
    total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = pixels.subarray(i, i + 4);
    if (a < 96) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bucket = bins.get(key) || [0, 0, 0, 0];
    bucket[0] += r;
    bucket[1] += g;
    bucket[2] += b;
    bucket[3]++;
    bins.set(key, bucket);
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    for (const offset of [4, width * 4]) {
      const j = i - offset;
      if (
        j < 0 ||
        pixels[j + 3] < 96 ||
        (offset === 4 && i % (width * 4) === 0)
      )
        continue;
      const neighbor =
        0.2126 * pixels[j] + 0.7152 * pixels[j + 1] + 0.0722 * pixels[j + 2];
      if (Math.abs(neighbor - l) > 30) edges++;
    }
    light += l;
    squares += l * l;
    chroma += Math.max(r, g, b) - Math.min(r, g, b);
    warm += r - b;
    total++;
  }
  if (!total) return null;
  const colors: number[][] = [];
  for (const bin of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    const rgb = bin.slice(0, 3).map((v) => Math.round(v / bin[3]));
    if (colors.every((c) => Math.hypot(...c.map((v, i) => v - rgb[i])) > 46))
      colors.push(rgb);
    if (colors.length === 6) break;
  }
  const hex = colors.map(
    (rgb) =>
      "#" +
      rgb
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase(),
  );
  const tags = [
    edges / total > 0.32
      ? "Dense detail"
      : edges / total > 0.08
        ? "Defined edges"
        : "Smooth surfaces",
    light / total < 90
      ? "Low key"
      : light / total > 175
        ? "High key"
        : "Midtones",
    Math.sqrt(squares / total - (light / total) ** 2) > 62
      ? "Strong contrast"
      : "Soft contrast",
    chroma / total < 22
      ? "Near monochrome"
      : chroma / total > 85
        ? "Vibrant"
        : "Muted",
    warm / total > 12 ? "Warm" : warm / total < -12 ? "Cool" : "Neutral",
  ] as const;
  return { hex, tags };
}
