// Flux omits readOnlyHint on these two lookups. Never infer safety from a name alone.
export function readOnlyLookup(
  url: string,
  name: string,
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean },
) {
  if (annotations?.destructiveHint) return false;
  if (annotations?.readOnlyHint !== undefined) return annotations.readOnlyHint;
  return (
    new URL(url).origin === "https://flux.patrickporto.com" &&
    ["flux_list_cards", "flux_search"].includes(name)
  );
}

export function boardRevision(text: string) {
  const query = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase();
  if (
    !/\b(?:whiteboard|quadro|lousa|visao|perspectiva|abordagem|foco|regra|regras|diagrama|board|perspective|view|focus|rules|diagram)\b/.test(
      query,
    )
  )
    return false;
  return (
    /^(?:(?:mas|agora|por favor|please|but|now)[, ]+)*(?:eu quero|quero|preciso|refaca|atualize|mude|inclua|adicione|ajuste|mostre|reorganize|detalhe|i want|update|revise|change|add|include|rework)\b/.test(
      query,
    ) && !query.endsWith("?")
  );
}
