export const reasons = {
  long: "Too long",
  short: "Too brief",
  incorrect: "Inaccurate",
  irrelevant: "Missed my request",
  sources: "Poor sources",
  format: "Hard to read",
} as const;
export type Reason = keyof typeof reasons;
type Vote = {
  rating: number;
  reason?: Reason;
  size: number;
  source: string;
  site: number;
  structured: number;
};
export function feedbackProfile(votes: Vote[]) {
  const weights = new Map<string, number>();
  for (const v of votes)
    weights.set(
      v.source,
      v.rating > 0 ? 1.15 : v.reason === "incorrect" ? 0 : 0.45,
    );
  function guidance(site: boolean) {
    const sample = votes.filter((v) => Boolean(v.site) === site);
    const count = (reason: Reason) =>
      sample.filter((v) => v.rating < 0 && v.reason === reason).length;
    const liked = sample.filter((v) => v.rating > 0);
    const length = count("long") - count("short");
    const tips: string[] = [];
    if (length > 0) tips.push("Favor concise copy and remove repetition.");
    if (length < 0) tips.push("Provide more detail and concrete examples.");
    if (!site && !count("long") && !count("short") && liked.length >= 3) {
      if (liked.every((v) => v.size < 320)) tips.push("Favor short answers.");
      if (liked.every((v) => v.size > 1500))
        tips.push("Favor thorough explanations.");
    }
    if (count("incorrect"))
      tips.push("Double-check factual claims and flag uncertainty.");
    if (count("irrelevant"))
      tips.push("Stick closely to the requested scope and omit tangents.");
    if (count("sources"))
      tips.push(
        "Verify that each citation directly supports its claim. Omit weak references.",
      );
    if (count("format") || liked.filter((v) => v.structured).length >= 3)
      tips.push(
        site
          ? "Improve visual hierarchy, spacing and mobile readability."
          : "Use clear sections for complex answers.",
      );
    return tips.length
      ? "Feedback preferences (secondary to explicit instructions and saved preferences; do not mention): " +
          tips.join(" ") +
          "\n"
      : "";
  }
  return { weights, chat: guidance(false), site: guidance(true) };
}
