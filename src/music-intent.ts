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
  return /^(?:(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|componha|compor|produza|quero|create|generate|make|compose|produce|i want)\s+)+(?:pra mim |para mim |me )?(?:(?:um|uma|a|o|an|the|nova|novo|new|short|original|instrumental|ambient|lo-fi|jazz|rock|pop|\d+[- ]?(?:s|seconds?))\s+)*(?:musica|cancao|trilha sonora|faixa musical|beat|instrumental|jingle|music|song|soundtrack|track)\b/.test(
    text,
  );
}
