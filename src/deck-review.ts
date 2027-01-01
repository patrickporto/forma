import { fitSize, type Deck, type Slide, makeSlide } from "./deck";

export function slideIssues(slide: Slide) {
  const issues = new Set<string>();
  const boxes = slide.items.filter(
    (i) => i.type === "diagram" || (i.type === "text" && i.text?.trim()),
  );
  if (!boxes.length && !slide.items.some((i) => i.type === "image"))
    issues.add("empty");
  for (const [index, item] of boxes.entries()) {
    if (item.x + item.w > 960 || item.y + item.h > 540) issues.add("bounds");
    if (item.type === "text" && fitSize(item) < 14) issues.add("dense");
    if (
      boxes
        .slice(0, index)
        .some(
          (b) =>
            Math.min(b.x + b.w, item.x + item.w) - Math.max(b.x, item.x) > 4 &&
            Math.min(b.y + b.h, item.y + item.h) - Math.max(b.y, item.y) > 4,
        )
    )
      issues.add("overlap");
  }
  return [...issues];
}

export function reviewDeck(deck: Deck, prior?: Deck) {
  let pending = 0;
  const slides = deck.slides.map((slide) => {
    const issues = slideIssues(slide);
    if (!issues.length || slide.hidden) return slide;
    if (
      !prior?.slides.some((s) => s.id === slide.id) &&
      slide.items.length === 2 &&
      slide.items.every((i) => i.type === "text")
    ) {
      const fallback = makeSlide(
        "list",
        slide.items.find((i) => i.role === "title")?.text,
        slide.items.find((i) => i.role === "body")?.text,
      );
      if (!slideIssues(fallback).length)
        return { ...slide, layout: fallback.layout, items: fallback.items };
    }
    pending += issues.length;
    return slide;
  });
  return { deck: { ...deck, slides }, pending };
}
