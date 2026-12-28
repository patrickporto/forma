// The requested output takes precedence over the input medium.
export function wantsVideo(text: string) {
  const s = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(
      /^(?:(?:por favor|please|voce pode|pode|consegue|can you|could you|quero que voce|quero que|agora)[, ]+)+/,
      "",
    );
  if (
    /^(?:anime|animar|dar vida a|de vida a|animate)\s+(?:@|(?:essa|esta|a|essa minha|a minha|this|the|my|it|that)\b)/.test(
      s,
    )
  )
    return true;
  if (
    /^(?:transforme?|converta|converter|turn|convert|make)\b.{0,160}\b(?:em|into|to) (?:um |uma |a |an )?(?:video|animacao|animation|clip|mp4)\b/.test(
      s,
    )
  )
    return true;
  return /^(?:(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|produza|renderize|monte|quero|preciso de|create|generate|make|render|produce|i want|i need)\s+)+(?:para mim |pra mim |me )?(?:(?:um|uma|o|a|an|the|novo|nova|new|short|curto|outro|another|cinematic|vertical|horizontal|\d+[- ]?(?:s|seconds?))\s+)*(?:video(?! (?:game|script|thumbnail|cover|prompt|storyboard|player|editor|description)\b)|videoclipe|animacao|animation|clipe|clip|filme|film|mp4)\b/.test(
    s,
  );
}
