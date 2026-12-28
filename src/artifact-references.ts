export const roles = [
  "General",
  "Character",
  "Outfit",
  "Style",
  "Composition",
  "Scene",
  "Object",
] as const;
export const influences = ["Subtle", "Balanced", "Strong"] as const;
export type ReferenceBinding = {
  id: string;
  role: (typeof roles)[number];
  influence: (typeof influences)[number];
  alias?: string;
  sourceId?: string;
};
export type ImageArtifact = {
  kind: "image";
  id: string;
  name: string;
  tags: string[];
  imageVersions: string[];
};
export function bindingsFor(
  ids: string[],
  settings: ReferenceBinding[] = [],
): ReferenceBinding[] {
  return ids.map(
    (id) =>
      settings.find((s) => s.id === id) ?? {
        id,
        role: "General",
        influence: "Balanced",
      },
  );
}
const scope = {
  General: "visual guidance",
  Character: "character identity, face and distinguishing features",
  Outfit: "clothing and accessories",
  Style: "palette, lighting, texture and rendering style",
  Composition: "framing, pose and spatial layout",
  Scene: "environment and background",
  Object: "object shape and details",
};
export function referencePrompt(settings: ReferenceBinding[] = [], offset = 0) {
  return settings
    .map(
      ({ role, influence }, i) =>
        `Reference image ${i + 1 + offset}: ${influence.toLowerCase()} influence for ${scope[role]}${role === "General" ? "" : " only"}. `,
    )
    .join("");
}

// Resolve only mentions picked by the user. Longer names win when one is a prefix.
export function mentionRanges(text: string, bindings: ReferenceBinding[]) {
  const names = bindings
    .flatMap((b, index) =>
      b.alias ? [{ name: "@" + b.alias, number: index + 1 }] : [],
    )
    .sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return [];
  const line = text;
  const ranges = [];
  for (let i = 0; i < line.length;) {
    const hit =
      line[i] === "@" &&
      (i === 0 || /\s/.test(line[i - 1])) &&
      names.find(
        ({ name }) =>
          line.startsWith(name, i) &&
          !/[\p{L}\p{N}_]/u.test(line[i + name.length] ?? ""),
      );
    if (hit) {
      ranges.push({ start: i, end: i + hit.name.length, number: hit.number });
      i += hit.name.length;
    } else i++;
  }
  return ranges;
}

export function resolveMentions(text: string, bindings: ReferenceBinding[]) {
  return mentionRanges(text, bindings)
    .reverse()
    .reduce(
      (result, r) =>
        result.slice(0, r.start) +
        "reference image " +
        r.number +
        result.slice(r.end),
      text,
    );
}
