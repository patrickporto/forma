import { test, expect } from "bun:test";
import {
  classifyFailure,
  legacyFailure,
  failureHint,
} from "./response-failure";
test("a deadline takes precedence over an empty response", () => {
  const error = Error("The model returned no content");
  expect(classifyFailure(error, true)).toBe("timeout");
  expect(classifyFailure(error)).toBe("empty");
  expect(
    legacyFailure("Chat failed. Error: The model returned no content", 240120),
  ).toEqual({ text: "", code: "timeout" });
  expect(
    legacyFailure(
      "Texto incompletoFalha na conversa. Error: O modelo não retornou conteúdo",
      520,
    ),
  ).toEqual({ text: "Texto incompleto", code: "empty" });
});
test("provider errors expose only actionable messages", () => {
  for (const [statusCode, code] of [
    [429, "capacity"],
    [401, "credentials"],
    [503, "unavailable"],
  ] as const) {
    const issue = classifyFailure({
      lastError: { statusCode, message: "private provider details" },
    });
    expect(issue).toBe(code);
    expect(failureHint(issue)).not.toContain("private provider details");
  }
  expect(classifyFailure(Error("maximum context length exceeded"))).toBe(
    "context",
  );
  expect(classifyFailure(Error("Select a document"))).toBe("Select a document");
});
