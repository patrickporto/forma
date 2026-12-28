export function wantsMusic(input: string) {
  const text = input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(
      /^(?:(?:por favor|please|voce pode|pode|consegue|can you|could you|quero que voce|agora)[, ]+)+/,
      "",
    );
  if (/^(?:\/music\s+|(?:create music|criar musica):\s*)\S/.test(text))
    return true;
  if (
    /\b(?:music video|music player|music app|music site|music website|music prompt|music playlist|song lyrics|letra (?:de|para)|videoclipe)\b/.test(
      text,
    )
  )
    return false;
  return /^(?:(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|componha|compor|produza|quero|create|generate|make|compose|produce|i want)\s+)+(?:pra mim |para mim |me )?(?:(?:um|uma|a|o|an|the|nova|novo|new|short|original|instrumental|ambient|lo-fi|jazz|rock|pop|\d+[- ]?(?:s|seconds?))\s+)*(?:musica|rap|cancao|trilha sonora|faixa musical|beat|instrumental|jingle|music|song|soundtrack|track)\b/.test(
    text,
  );
}

export function vocalMode(brief: string, caption = "") {
  const text = brief.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (
    /\b(?:sem (?:letra|voz|vocais|vocal)|no (?:lyrics|vocals)|without (?:lyrics|vocals)|instrumental only)\b/.test(
      text,
    )
  )
    return "instrumental";
  if (
    /\b(?:letras?|rimas?|rimad[ao]|refrao|cantad[ao]|voz|vocais|lyrics|singing|vocals?|chorus)\b/.test(
      text,
    )
  )
    return "vocal";
  if (/\binstrumental\b/.test(text)) return "instrumental";
  if (
    /\b(?:rap|cancao|song)\b/.test(text) ||
    /\b(?:vocals?|singing|rapper)\b/i.test(
      caption.replace(/\b(no|without) vocals?\b/gi, ""),
    )
  )
    return "vocal";
  return "auto";
}

export function hasLyrics(value?: string) {
  const words = value?.replace(/\[[^\]]*\]/g, "").trim();
  return (
    !!words &&
    /\p{L}/u.test(words) &&
    !/^(?:instrumental|no vocals|none|null|sem letra)$/i.test(words)
  );
}
