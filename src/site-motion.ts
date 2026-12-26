// Keep the defaults in the first cascade layer so the site's own design wins.
export const motionDirection =
  " On new sites plan and implement a small motion system. Name actual elements, triggers, timing and feedback. Choreograph one brief entrance for the focal content, tactile feedback on main actions (press on touch, hover on fine pointers, visible keyboard focus), and a bespoke state change such as a rotating disclosure icon, selected tab indicator, filter results or confirmation. Match the site's character. Use 90–160ms for input feedback and 180–320ms for entrances with ease-out. Run entrances once. Use CSS transform and opacity, explicit properties, no scroll handlers, layout animation, transition:all or decorative loops. Keep content visible without JS. Gate motion with prefers-reduced-motion:no-preference. Preserve existing motion on edits unless requested otherwise. Explicit requests for no motion take priority. ";

export const motionCSS = `@layer formaMotion {
@media (prefers-reduced-motion:no-preference) {
  :where(button,a[href],summary,[role="button"],[role="tab"],input[type="submit"]):not(:disabled,[aria-disabled="true"]) {
    transition: translate 160ms ease-out, scale 120ms ease-out, color 150ms ease-out, background-color 150ms ease-out, border-color 150ms ease-out;
  }
  @media (hover:hover) and (pointer:fine) {
    :where(button,a[href],summary,[role="button"],[role="tab"],input[type="submit"]):not(:disabled,[aria-disabled="true"]):hover { translate:0 -2px }
    nav a[href]:hover { text-decoration:underline; text-underline-offset:.25em }
  }
  :where(button,a[href],summary,[role="button"],[role="tab"],input[type="submit"]):not(:disabled,[aria-disabled="true"]):active {
    scale:.965; translate:0 0; transition-duration:85ms;
  }
  :where(h1,dialog[open],[role="dialog"],details[open]>:not(summary),[role="tabpanel"],[role="status"]:not(:empty)) {
    transition:opacity 210ms ease-out, translate 260ms cubic-bezier(.2,.75,.25,1);
  }
  @starting-style {
    :where(h1,dialog[open],[role="dialog"],details[open]>:not(summary),[role="tabpanel"],[role="status"]:not(:empty)) {
      opacity:.35; translate:0 7px;
    }
  }
}
}`;

export function wantsMotion(request: string) {
  return !/(?:\b(?:no|without|disable|remove|sem|desative|remova|retire|não use)\s+(?:(?:any|all|todas as|qualquer|as)\s+)?(?:micro[ -]?)?(?:anima(?:tion|ç|c)|motion|transi(?:tion|ç|c)))/iu.test(
    request,
  );
}

export function applySiteMotion(html: string, enabled: boolean) {
  const clean = html.replace(
    /<style data-forma-motion>[\s\S]*?<\/style>/gi,
    "",
  );
  if (!enabled) return clean;
  return clean.replace(
    /<head(?:\s[^>]*)?>/i,
    (tag) => tag + "<style data-forma-motion>" + motionCSS + "</style>",
  );
}

export function applyProjectMotion(
  files: Record<string, string>,
  enabled: boolean,
) {
  const file = "src/forma-motion.css";
  const line = 'import "./forma-motion.css";\n';
  if (!enabled) {
    if (files[file] === motionCSS) {
      delete files[file];
      files["src/main.tsx"] = files["src/main.tsx"].replace(line, "");
    }
    return;
  }
  files[file] ??= motionCSS;
  if (!files["src/main.tsx"].includes("./forma-motion.css"))
    files["src/main.tsx"] = line + files["src/main.tsx"];
}
