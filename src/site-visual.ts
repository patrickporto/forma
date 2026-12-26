import { parse, type DefaultTreeAdapterMap } from "parse5";

export function markElements(source: string) {
  const root = parse(source, { sourceCodeLocationInfo: true });
  const nodes: DefaultTreeAdapterMap["node"][] = [root];
  const elements = new Map<number, DefaultTreeAdapterMap["element"]>();
  let html = "",
    last = 0;
  while (nodes.length) {
    const n = nodes.pop()!;
    if ("tagName" in n) {
      if (
        [
          "script",
          "style",
          "head",
          "template",
          "textarea",
          "noscript",
          "select",
          "iframe",
          "title",
        ].includes(n.tagName)
      )
        continue;
      const loc = n.sourceCodeLocation?.startTag;
      if (
        loc &&
        !["html", "body"].includes(n.tagName) &&
        n.namespaceURI === "http://www.w3.org/1999/xhtml"
      ) {
        elements.set(loc.startOffset, n);
      }
    }
    if ("childNodes" in n) for (const c of n.childNodes) nodes.push(c);
  }
  for (const id of [...elements.keys()].sort((a, b) => a - b)) {
    const offset = id + 1 + elements.get(id)!.tagName.length;
    html += source.slice(last, offset) + ' data-forma-target="' + id + '"';
    last = offset;
  }
  return { html: html + source.slice(last), elements };
}
export function describe(el: DefaultTreeAdapterMap["element"]) {
  const loc = el.sourceCodeLocation!;
  const attrs = Object.fromEntries(el.attrs.map((x) => [x.name, x.value]));
  return {
    label: el.tagName + (attrs.id ? "#" + attrs.id : ""),
    line: loc.startLine,
    text:
      loc.endTag && el.childNodes.every((c) => c.nodeName === "#text")
        ? el.childNodes.map((c) => ("value" in c ? c.value : "")).join("")
        : undefined,
    attrs,
    loc,
  };
}
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export function patch(
  source: string,
  item: ReturnType<typeof describe>,
  text: string,
  styles: Record<string, string>,
) {
  const { loc, attrs } = item;
  if (item.text !== undefined && text !== item.text)
    source =
      source.slice(0, loc.startTag!.endOffset) +
      escape(text) +
      source.slice(loc.endTag!.startOffset);
  if (Object.keys(styles).length) {
    const attr = loc.attrs?.style;
    const start =
      attr?.startOffset ??
      loc.startOffset + 1 + item.label.split("#")[0].length;
    const css = [
      attrs.style,
      ...Object.entries(styles).map(([key, value]) => key + ":" + value),
    ]
      .filter(Boolean)
      .join(";");
    source =
      source.slice(0, start) +
      ' style="' +
      escape(css) +
      '"' +
      source.slice(attr?.endOffset ?? start);
  }
  return source;
}
export const picker = `<script>
(()=>{
let selected
const target=e=>e.target.closest?.('[data-forma-target]')
const highlight=node=>{
 selected?.removeAttribute('data-forma-highlight')
 selected=node
 node?.setAttribute('data-forma-highlight','')
}
addEventListener('pointerover',e=>highlight(target(e)),true)
addEventListener('click',e=>{
 e.preventDefault();e.stopImmediatePropagation()
 const node=target(e)
 highlight(node)
 if(node)parent.postMessage({formaPick:Number(node.dataset.formaTarget)},'*')
},true)
})()
</script><style>[data-forma-target]{cursor:crosshair!important}[data-forma-highlight]{outline:2px solid #0d9488!important;outline-offset:3px!important}</style>`;
