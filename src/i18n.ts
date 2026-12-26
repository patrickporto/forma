import { createInstance } from "i18next";
import pt from "./locales/pt-BR.json";
export type Language = "en" | "pt-BR";
export function readLanguage(cookie: string): Language {
  return /(?:^|;\s*)forma_language=pt-BR(?:;|$)/.test(cookie) ? "pt-BR" : "en";
}
export const language: Language =
  typeof document === "undefined" ? "en" : readLanguage(document.cookie);
if (typeof document !== "undefined") document.documentElement.lang = language;
export const i18n = createInstance();
void i18n.init({
  lng: language,
  fallbackLng: "en",
  resources: { en: { translation: {} }, "pt-BR": { translation: pt } },
  initAsync: false,
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
});
let current = () => language;
export function setLanguageResolver(resolver: () => Language) {
  current = resolver;
}
export function tr(key: keyof typeof pt): string {
  return i18n.t(key, { lng: current(), defaultValue: key });
}
