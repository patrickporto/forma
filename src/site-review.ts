import { tr } from "./i18n";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { parse as javascript } from "acorn";
import postcss from "postcss";

export function reviewSite(source: string) {
  const errors = new Set<string>(),
    advice = new Set<string>();
  const root = parse(source, { sourceCodeLocationInfo: true });
  const ids = new Set<string>(),
    links: string[] = [],
    labels = new Set<string>(),
    fields: string[] = [];
  const tags = new Set<string>();
  const accessibleRefs: string[] = [];
  let viewport = false,
    css = "",
    scripts = false,
    buttons = false,
    visible = false;
  const nodes: DefaultTreeAdapterMap["node"][] = [root];
  while (nodes.length) {
    const el = nodes.pop()!;
    if ("childNodes" in el)
      for (const child of el.childNodes) nodes.push(child);
    if (!("tagName" in el)) continue;
    const tag = el.tagName,
      a = Object.fromEntries(el.attrs.map((x) => [x.name, x.value]));
    const raw = el.childNodes
      .map((n) => ("value" in n ? n.value : ""))
      .join("");
    tags.add(tag);
    if (
      !["head", "style", "script", "title", "html", "noscript"].includes(tag) &&
      (raw.trim() || ["canvas", "svg", "img", "video", "input"].includes(tag))
    )
      visible = true;
    if (a.id) {
      if (ids.has(a.id))
        advice.add(tr("Duplicate IDs. Use unique identifiers."));
      ids.add(a.id);
    }
    if (tag === "html" && !a.lang)
      advice.add(tr("Declare the language on the html element."));
    if (
      tag === "meta" &&
      a.name?.toLowerCase() === "viewport" &&
      /width\s*=\s*device-width/i.test(a.content)
    )
      viewport = true;
    if (tag === "img" && a.alt === undefined)
      advice.add(
        tr("Add alt text to images. Use empty alt text for decoration."),
      );
    if (
      tag === "meta" &&
      a.name?.toLowerCase() === "viewport" &&
      /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(?:\.0+)?(?:\s*[,;]|$)/i.test(
        a.content,
      )
    )
      advice.add(tr("Keep browser zoom enabled for low-vision users."));
    if (Number(a.tabindex) > 0)
      advice.add(tr("Use DOM order instead of positive tabindex."));
    for (const key of ["aria-labelledby", "aria-describedby"])
      if (a[key]) accessibleRefs.push(...a[key].trim().split(/\s+/));
    if (
      a.role === "button" &&
      !["button", "input"].includes(tag) &&
      (!("tabindex" in a) || (!a.onkeydown && !a.onkeyup))
    )
      advice.add(tr("Use native buttons or support focus, Enter and Space."));
    if (
      (tag === "button" || (tag === "a" && a.href)) &&
      !a["aria-label"]?.trim() &&
      !a["aria-labelledby"] &&
      !a.title?.trim()
    ) {
      const children = [...el.childNodes];
      let named = false;
      while (children.length && !named) {
        const child = children.pop()!;
        if ("value" in child) named = !!child.value.trim();
        if ("tagName" in child) {
          const props = Object.fromEntries(
            child.attrs.map((x) => [x.name, x.value]),
          );
          if (
            props["aria-hidden"] === "true" ||
            "hidden" in props ||
            child.tagName === "script" ||
            child.tagName === "style"
          )
            continue;
          named = !!(props.alt?.trim() || props["aria-label"]?.trim());
          for (const nested of child.childNodes) children.push(nested);
        }
      }
      if (!named) advice.add(tr("Give icon-only controls an accessible name."));
    }
    if (tag === "label" && a.for) labels.add(a.for);
    if (
      ["input", "select", "textarea"].includes(tag) &&
      !["hidden", "submit", "reset", "button"].includes(a.type) &&
      !a["aria-label"] &&
      !a["aria-labelledby"] &&
      !(
        el.parentNode &&
        "tagName" in el.parentNode &&
        el.parentNode.tagName === "label"
      )
    )
      fields.push(a.id);
    if (tag === "a" && a.href?.startsWith("#") && !a.onclick)
      links.push(a.href.slice(1));
    if (tag === "button" && !a.onclick && a.type !== "submit") buttons = true;
    if (
      (["img", "script", "video", "source", "iframe"].includes(tag) &&
        a.src &&
        !/^(data:|blob:)/i.test(a.src)) ||
      (tag === "link" && a.rel === "stylesheet")
    )
      advice.add(tr("Embed resources. The preview restricts external files."));
    for (const attr of el.attrs) {
      if (!/^on[a-z]+$/.test(attr.name)) continue;
      try {
        javascript("function handle(event){\n" + attr.value + "\n}", {
          ecmaVersion: "latest",
        });
      } catch {
        errors.add(
          tr("Event") +
            " " +
            attr.name.slice(0, 40) +
            " " +
            tr("invalid on line") +
            " " +
            el.sourceCodeLocation?.startLine +
            ".",
        );
      }
    }
    const position = (line = 1, column = 1) => {
      const start = el.sourceCodeLocation?.startTag;
      return (
        (start?.endLine ?? 1) +
        line -
        1 +
        ":" +
        ((line === 1 ? (start?.endCol ?? 1) - 1 : 0) + column)
      );
    };
    if (tag === "style") {
      if (
        a["data-forma-base"] === undefined &&
        a["data-forma-motion"] === undefined
      )
        css += raw;
      try {
        postcss.parse(raw);
      } catch (error) {
        const cssError = error as {
          line?: number;
          column?: number;
          reason?: string;
        };
        errors.add(
          tr("Invalid CSS near line") +
            " " +
            position(cssError.line, cssError.column) +
            " · " +
            (cssError.reason ?? "SyntaxError").slice(0, 80),
        );
      }
    }
    if (
      tag === "script" &&
      !a.src &&
      (!a.type || /^(module|(?:text|application)\/javascript)$/i.test(a.type))
    ) {
      scripts = true;
      try {
        javascript(raw, {
          ecmaVersion: "latest",
          sourceType: a.type === "module" ? "module" : "script",
        });
      } catch (e) {
        const loc = (e as { loc?: { line: number; column: number } }).loc;
        errors.add(
          tr("Invalid JavaScript in script on line") +
            " " +
            position(loc?.line, (loc?.column ?? 0) + 1) +
            " · " +
            String(e).slice(0, 90),
        );
      }
    }
  }
  if (!visible && !scripts) errors.add(tr("Page has no visible content."));
  if (
    !/<\/html\s*>\s*$/i.test(source) ||
    !tags.has("body") ||
    !/<body[\s>]/i.test(source)
  )
    errors.add(
      tr("Provide a complete document with a body and a closing html tag."),
    );
  if (!viewport) advice.add(tr("Set viewport to width=device-width."));
  if (!tags.has("title")) advice.add(tr("Include a page title."));
  if (!tags.has("h1")) advice.add(tr("Mark the main heading with h1."));
  if (!css.trim()) advice.add(tr("Define a visual system with embedded CSS."));
  else if (
    !/@(media|container)|clamp\(|auto-fit|auto-fill|flex-wrap/i.test(css)
  )
    advice.add(tr("Check the layout on small screens."));
  if (accessibleRefs.some((id) => !ids.has(id)))
    advice.add(tr("Check missing ARIA label or description targets."));
  if (fields.some((x) => !x || !labels.has(x)))
    advice.add(tr("Associate labels with form fields."));
  if (links.some((x) => !ids.has(x)))
    advice.add(tr("Check anchor links without a target on the page."));
  if (buttons && !scripts)
    advice.add(tr("Check buttons without an apparent action."));
  return { errors: [...errors].slice(0, 8), advice: [...advice] };
}
