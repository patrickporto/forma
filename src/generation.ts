import { z } from "zod";
import { tr } from "./i18n";

function limit(name: string, fallback: number, min: number, max: number) {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
export const generation = {
  timeout: limit("MODEL_TIMEOUT_SECONDS", 600, 10, 3600) * 1000,
  output: limit("CHAT_OUTPUT_TOKENS", 16384, 512, 65536),
  site: limit("SITE_OUTPUT_TOKENS", 16384, 1024, 65536),
  compact: process.env.DOCUMENT_TOOL_SCHEMA === "compact",
};
export class OutputLimit extends Error {}
export class SiteValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(tr("Site not saved.") + " " + issues.join(" "));
  }
}
export function describeFailure(error: unknown): string[] {
  let cause = error;
  for (let i = 0; i < 6 && cause instanceof Error; i++, cause = cause.cause) {
    if (cause instanceof SiteValidationError)
      return cause.issues.slice(0, 5).map((issue) => issue.slice(0, 180));
    if (cause instanceof z.ZodError) {
      const details: string[] = [];
      function inspect(issues: z.core.$ZodIssue[], prefix: string[] = []) {
        for (const issue of issues) {
          if (details.length >= 6) return;
          const path = [...prefix, ...issue.path.map(String)];
          if (issue.code === "invalid_union")
            for (const group of issue.errors) inspect(group, path);
          else
            details.push(
              path.join(".").slice(0, 120) +
                " · " +
                issue.code +
                ("expected" in issue
                  ? " (" + String(issue.expected) + ")"
                  : ""),
            );
        }
      }
      inspect(cause.issues);
      return details;
    }
    if (cause instanceof SyntaxError)
      return [
        "JSON · " +
          (cause.message.match(/position \d+|line \d+ column \d+/i)?.[0] ??
            "invalid syntax"),
      ];
    if (
      [
        tr("Duplicate block ID"),
        tr("Source block not found"),
        tr("Invalid document size"),
        tr("Invalid tool arguments"),
        tr("Site too large for a single version."),
      ].includes(cause.message)
    )
      return [cause.message];
  }
  if (error instanceof Error) {
    const status =
      "statusCode" in error && typeof error.statusCode === "number"
        ? " · HTTP " + error.statusCode
        : "";
    return [error.name.replace(/[^\w.-]/g, "").slice(0, 60) + status];
  }
  return [];
}
