import { ornaments, fragments } from "./deck-design";
import PptxGenJS from "pptxgenjs";
import { themes, fitSize, type Deck } from "./deck";
export function powerPoint(deck: Deck, title: string) {
  const ppt = new PptxGenJS();
  ppt.layout = "LAYOUT_WIDE";
  ppt.title = title;
  ppt.author = "Forma";
  const theme = themes[deck.theme],
    accent = (deck.accent ?? theme.accent).slice(1);
  for (const s of deck.slides) {
    const slide = ppt.addSlide();
    slide.hidden = !!s.hidden;
    slide.background = { color: (s.background ?? theme.background).slice(1) };
    for (const e of [
      ...ornaments(deck, s),
      ...s.items.flatMap((item) => fragments(deck, s, item)),
    ]) {
      const box = { x: e.x / 72, y: e.y / 72, w: e.w / 72, h: e.h / 72 };
      if (e.type === "image") slide.addImage({ ...box, data: e.image });
      else if (e.type === "shape")
        slide.addShape(e.round ? ppt.ShapeType.ellipse : ppt.ShapeType.rect, {
          ...box,
          fill: { color: e.color?.slice(1) ?? accent },
          line: { transparency: 100 },
        });
      else
        slide.addText(e.text ?? "", {
          ...box,
          margin: 0,
          fontSize: fitSize(e),
          fontFace: deck.font ?? theme.font,
          color: (e.color ?? theme.ink).slice(1),
          bold: e.bold,
          italic: e.italic,
          align: e.align ?? "left",
          valign: "top",
          fit: "shrink",
          paraSpaceAfter: 0,
          breakLine: false,
        });
    }
    if (s.notes) slide.addNotes(s.notes);
  }
  return ppt;
}
