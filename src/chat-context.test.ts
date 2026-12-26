import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { initContext, prepareHistory } from "./chat-context";
function setup() {
  const db = new Database(":memory:");
  db.exec(
    "create table chats(id text); insert into chats values('a'),('b'); create table events(id text primary key,chat text,role text,body text,image text,status text)",
  );
  initContext(db);
  const add = (n: number, body = "message " + n, status = "done", chat = "a") =>
    db.run("insert into events values(?,?,?,?,null,?)", [
      String(n),
      chat,
      n % 2 ? "user" : "assistant",
      body,
      status,
    ]);
  const read = (n: number, tokens = 12000) =>
    prepareHistory(db, "a", String(n), (r) => r.body, tokens);
  return { db, add, read };
}
test("incremental summary boundaries survive retries and exclude failures and other chats", () => {
  const { db, add, read } = setup();
  add(-1, "other", "done", "b");
  add(0, "error", "response_failed");
  for (let n = 1; n <= 33; n++) add(n);
  expect(read(31).count).toBe(0);
  const h = read(33);
  expect(h.count).toBe(20);
  expect(h.transcript.split("\n")).toEqual(
    Array.from(
      { length: 20 },
      (_, i) => (i % 2 ? "assistant" : "user") + ": message " + (i + 1),
    ),
  );
  expect(h.recent[0].content).toBe("message 21");
  expect(h.recent.at(-1)?.content).toBe("message 32");
  expect(h.save("first")).toBeTrue();
  expect(read(33).count).toBe(0);
  for (let i = 34; i <= 53; i++) add(i);
  const second = read(53);
  expect(second.digest).toBe("first");
  expect(second.transcript.startsWith("user: message 21")).toBeTrue();
  expect(second.save("second")).toBeTrue();
  expect(db.query("select count(*) n from events").get()).toEqual({ n: 55 });
  db.run("update events set body='removed' where id='1'");
  expect(read(53).digest).toBe("");
  db.run("delete from chats where id='a'");
  expect(db.query("select * from chat_context").get()).toBeNull();
  db.close();
});
test("large multilingual turns trigger compaction and a bounded fallback", () => {
  const { db, add, read } = setup();
  add(1, "Decisão antiga " + "🌻".repeat(4000) + " prazo");
  add(2, "ok");
  add(3, "current");
  const h = read(3, 2048);
  expect(h.count).toBe(1);
  expect(h.fallback).toContain("Decisão antiga");
  expect(h.fallback).toContain("prazo");
  expect(Buffer.byteLength(h.fallback)).toBeLessThanOrEqual(h.cap);
  db.run("delete from events where id='1'");
  expect(h.save("stale")).toBeFalse();
  db.close();
});

import { estimateHistory } from "./context-usage";
test("usage counts only active history and reports independent thresholds", () => {
  const rows = Array.from({ length: 32 }, (_, i) => ({
    id: String(i),
    status: "done",
    body: "abc",
    activity: i === 31 ? '{"inputTokens":1234}' : undefined,
  }));
  const { entries, ...usage } = estimateHistory(rows, "1", 30, 12000);
  expect(entries.reduce((sum, item) => sum + item.tokens, 0)).toBe(270);
  expect(usage).toEqual({
    used: 280,
    summary: 10,
    count: 30,
    lastInput: 1234,
    pending: false,
  });
  expect(estimateHistory(rows, "0", 0, 12000).pending).toBeTrue();
  expect(estimateHistory(rows, "1", 30, 279).pending).toBeTrue();
  rows[31].status = "response_failed";
  expect(estimateHistory(rows, "30", 0, 12000).used).toBe(0);
});
test("manual compaction preserves the newest pair and original messages, and invalidates stale metrics", () => {
  const { db, add } = setup();
  for (let i = 1; i <= 6; i++) add(i);
  const h = prepareHistory(db, "a", null, (r) => r.body);
  expect(h.count).toBe(4);
  expect(h.recent.map((r) => r.content)).toEqual(["message 5", "message 6"]);
  expect(h.save("short")).toBeTrue();
  expect(h.save("duplicate")).toBeFalse();
  expect(
    db.query("select count,manual,afterTokens from compactions").all(),
  ).toEqual([{ count: 4, manual: 1, afterTokens: 2 }]);
  expect(db.query("select id from events").all()).toHaveLength(6);
  db.run("delete from events where id='1'");
  expect(db.query("select * from compactions").all()).toHaveLength(0);
  db.close();
});
