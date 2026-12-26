import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import theme from "@shikijs/themes/github-dark";
import ts from "@shikijs/langs/typescript";
import js from "@shikijs/langs/javascript";
import py from "@shikijs/langs/python";
import html from "@shikijs/langs/html";
import css from "@shikijs/langs/css";
import json from "@shikijs/langs/json";
import sql from "@shikijs/langs/sql";
import bash from "@shikijs/langs/shellscript";
import tsx from "@shikijs/langs/tsx";
const ready = createHighlighterCore({
  engine: createJavaScriptRegexEngine({ forgiving: true }),
  themes: [theme],
  langs: [ts, js, py, html, css, json, sql, bash, tsx],
});
export async function highlight(code: string, lang: string) {
  const h = await ready;
  if (!h.getLoadedLanguages().includes(lang)) return;
  return h.codeToTokens(code, { lang, theme: "github-dark" }).tokens;
}
