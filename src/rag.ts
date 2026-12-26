const ignored = new Set(
  "the a an and of for to from in is are what how which with this that de do da das dos em na no nos nas por para com uma um que qual como os as sobre".split(
    " ",
  ),
);
export function terms(text: string) {
  return [
    ...new Set(
      text
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu)
        ?.filter((w) => !ignored.has(w) && w.length <= 80) ?? [],
    ),
  ].slice(0, 24);
}

export function passages(text: string, title = "") {
  const result: string[] = [];
  const headings: string[] = [];
  let fragment = "",
    label = "",
    fenced = false;
  function flush() {
    if (fragment.trim()) result.push(label + fragment.trim());
    fragment = "";
  }
  // Bound fragmentation for machine-generated files full of short headings.
  let sections = 0;
  let pendingHeading = "";
  for (const line of text.split(/\r?\n/)) {
    const heading =
      sections < 1500 && !fenced && /^(#{1,6})\s+(.{1,180})$/.exec(line);
    if (/^ *(?:~~~|```)/.test(line)) fenced = !fenced;
    if (heading) {
      if (pendingHeading && heading[1].length <= headings.length)
        result.push(label.trim());
      flush();
      sections++;
      headings.length = heading[1].length - 1;
      headings.push(heading[2]);
      pendingHeading = heading[2];
      label =
        [title, ...headings].filter(Boolean).join(" › ").slice(0, 320) + "\n";
      continue;
    }
    if (!line.trim() && !fragment) continue;
    pendingHeading = "";
    if (!label && title) label = title.slice(0, 220);
    if (label && !label.endsWith("\n")) label += "\n";
    if (fragment.length + line.length > 1250) flush();
    let rest = line;
    while (rest.length > 1250) {
      const window = rest.slice(0, 1250);
      const sentence = window.lastIndexOf(". ") + 1;
      let end =
        sentence > 850 ? sentence : Math.max(950, window.lastIndexOf(" "));
      if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
      fragment = rest.slice(0, end);
      flush();
      let start = rest.lastIndexOf(" ", end - 120) + 1;
      if (start < end - 200) start = end;
      rest = rest.slice(start);
    }
    fragment += rest + "\n";
  }
  flush();
  if (pendingHeading) result.push(label.trim());
  return result;
}

const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export function relevantText(text: string, question: string, budget: number) {
  if (text.length <= budget) return text;
  const parts = passages(text);
  if (!parts.length) return "";
  const keys = terms(question).map(fold);
  const ranked = parts
    .map((body, i) => {
      const tokens = new Set(fold(body).match(/[\p{L}\p{N}]+/gu));
      const score = keys.filter((k) => tokens.has(k)).length;
      return { i, score };
    })
    .sort((a, b) => b.score - a.score);
  const selected = new Set<number>();
  let used = 0;
  function include(i: number) {
    if (selected.has(i) || used + parts[i].length + 5 > budget) return;
    selected.add(i);
    used += parts[i].length + 5;
  }
  for (const { i, score } of ranked) if (score) include(i);
  const count = Math.max(2, Math.floor(budget / 1500));
  for (let i = 0; i < count; i++)
    include(Math.round((i * (parts.length - 1)) / (count - 1)));
  return [...selected]
    .sort((a, b) => a - b)
    .map((i) => parts[i])
    .join("\n…\n");
}

export function sourceExcerpt(body: string, question: string) {
  if (body.length <= 360) return body;
  const label = body.split("\n", 1)[0].slice(0, 100);
  const keys = new Set(terms(question).map(fold));
  const hit = Array.from(body.matchAll(/[\p{L}\p{N}]+/gu)).find(
    (m) => m.index >= label.length && keys.has(fold(m[0])),
  );
  const start = Math.max(0, (hit?.index ?? 0) - 80);
  return start > label.length
    ? label + " … " + body.slice(start, start + 250)
    : body.slice(0, 360);
}

// Keep explicit requests for evidence, attachments and follow-up instructions out of this fast path.
export function conversationalOnly(input: string) {
  const q = input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[!?.,…]+$/, "")
    .replace(/\s+/g, " ");
  return /^(?:oi|ola|bom dia|boa tarde|boa noite|tudo bem|como (?:vai|voce esta)|obrigad[oa]|valeu|hi|hello|hey|thank you|thanks|how are you|(?:qual (?:e )?(?:o )?|voce (?:sabe|lembra) (?:d?o )?|como e (?:o )?)meu (?:nome|apelido)|como (?:eu )?me chamo|quem (?:eu )?sou|what(?: is|['’]s) my (?:name|nickname)|do you (?:know|remember) my name|who am i)$/.test(
    q,
  );
}
