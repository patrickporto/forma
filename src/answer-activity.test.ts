import { test, expect } from "bun:test";
import { publicAnswer, activityLog } from "./answer-activity";
test("only the complete public summary is separated from a response", () => {
  const prefix =
    "<think>internal</think><summary>Based on two sources.</summary>";
  for (let i = 1; i < prefix.length; i++) {
    expect(publicAnswer(prefix.slice(0, i))).toEqual({ text: "", summary: "" });
  }
  expect(publicAnswer(prefix + "\nAnswer")).toEqual({
    text: "Answer",
    summary: "Based on two sources.",
  });
  expect(publicAnswer("<think>unfinished").text).toBe("");
  const html = "<details><summary>FAQ</summary>Answer</details>";
  expect(publicAnswer(html).text).toBe(html);
});
test("activity timestamps are relative and previous snapshots cannot change", () => {
  let now = 5000;
  const run = activityLog("local", () => now);
  now += 100;
  const snapshot = run.enter("reasoning")!;
  expect(run.enter("reasoning")).toBeUndefined();
  now += 1250;
  run.enter("writing");
  expect(snapshot.steps).toHaveLength(2);
  expect(run.snapshot().steps.at(-1)?.at).toBe(1350);
});
import { toolPreview } from "./answer-activity";
test("tool previews redact secrets and keep finished calls separate from live snapshots", () => {
  const input = {
    token: "never",
    nested: { password: "secret" },
    headers: "Bearer hidden",
    query: "test",
  };
  const preview = toolPreview(input)!;
  expect(preview).not.toMatch(/never|secret|hidden/);
  expect(JSON.parse(preview).query).toBe("test");
  const activity = activityLog("demo");
  activity.log.tools = [{ name: "search", start: 0 }];
  const live = activity.snapshot();
  activity.log.tools[0].state = "done";
  expect(live.tools?.[0].state).toBeUndefined();
});
import { executionTimeline, toolPhase } from "./answer-activity";
test("timeline interleaves tools once and keeps detailed specialist stages", () => {
  const timeline = executionTimeline({
    model: "test",
    elapsed: 300,
    steps: [
      { phase: "context", at: 0 },
      { phase: "search", at: 11 },
      { phase: "model", at: 20 },
      { phase: "site", at: 40 },
      { phase: "site", label: "Review", at: 61 },
    ],
    tools: [
      { name: "web_search", start: 10 },
      { name: "save_page", start: 40 },
    ],
  });
  expect(timeline.map((entry) => entry.at)).toEqual([0, 10, 20, 40, 61]);
  expect(toolPhase("server/search")).toBe("mcp");
  expect(toolPhase("generate_music")).toBe("music");
  expect(toolPhase("render_video")).toBe("video");
});
