import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { referenceData } from "./workspace-references";
import { checkpoint, initSiteCheckpoints } from "./site-checkpoint";
import { buildSite } from "./site-builder";
import { mobileReview } from "./mobile-review";
test("references use latest saved version and exclude foreign or temporary chats", () => {
  const db = new Database(":memory:");
  db.exec(
    "create table chats(id,owner,expires); create table revisions(doc,chat,version,title,body);create table uploads(id,chat,event,name,content);create table events(id,chat);create table video_jobs(artifact,kind,prompt,owner,status,event);insert into chats values(1,'a',null)",
  );
  const id = crypto.randomUUID();
  for (const v of [1, 2])
    db.run("insert into revisions values(?,1,?,'note',?)", [
      id,
      v,
      "secret" + v,
    ]);
  const lookup = (owner: string) =>
    referenceData(db, owner, "@[note](" + id + ")");
  expect(lookup("a")).toContain("secret2");
  expect(lookup("a")).not.toContain("secret1");
  expect(lookup("b")).not.toContain("secret");
  db.run("update chats set expires=500");
  expect(lookup("a")).not.toContain("secret");
  db.close();
});
test("failed build resumes from design and completed html can proceed directly to checks", async () => {
  const db = new Database(":memory:");
  db.exec("create table events(id);insert into events values('e')");
  initSiteCheckpoints(db);
  const stages: string[] = [];
  async function run() {
    const pipe = buildSite(
      { brief: "news", checkpoint: checkpoint(db, "e", "v1") },
      async (stage) => {
        stages.push(stage);
        if (stage === "design") return "plan";
        if (stages.length === 2) throw Error("offline");
        return '<!doctype html><html lang="en"><head><title>News</title><meta name="viewport" content="width=device-width"><style>h1{font-size:clamp(1rem,5vw,4rem)}</style></head><body><h1>News</h1></body></html>';
      },
    );
    for await (const _ of pipe) {
    }
  }
  await expect(run()).rejects.toThrow("offline");
  await run();
  await run();
  expect(stages).toEqual(["design", "implementation", "implementation"]);
  expect(checkpoint(db, "e", "v2").plan).toBeUndefined();
  db.exec("delete from events");
  expect(checkpoint(db, "e", "v1").plan).toBeUndefined();
  db.close();
});
test.skipIf(!Bun.which("chromium") && !process.env.CHROMIUM_PATH)(
  "review detects body collisions, clipping and broken targets",
  async () => {
    const result = await mobileReview(
      '<main><p style="position:absolute;height:9px;overflow:hidden">example</p><p style="position:absolute">example</p><button aria-controls="missing">go</button></main>',
    );
    expect(result.join()).toContain("Overlapping text");
    expect(result.join()).toContain("Clipped body");
    expect(result.join()).toContain("Missing control");
  },
  15000,
);
import { slideIssues, reviewDeck } from "./deck-review";
import { makeSlide, type Deck } from "./deck";
import { runProject } from "./project-runner";
test("review fixes new overlapping slide copy while preserving existing designs", () => {
  const slide = makeSlide("split", "Title", "Body", "Notes");
  slide.items[1].x = 64;
  const deck: Deck = { slides: [slide], theme: "Paper" };
  expect(slideIssues(slide)).toContain("overlap");
  expect(reviewDeck(deck, deck).deck.slides[0]).toEqual(slide);
  const fixed = reviewDeck(deck);
  expect(fixed.pending).toBe(0);
  expect(fixed.deck.slides[0].notes).toBe("Notes");
  expect(fixed.deck.slides[0].items[1].text).toBe("Body");
});
test.skipIf(!Bun.which("chromium") && !process.env.CHROMIUM_PATH)(
  "React inspection catches runtime failures on both viewports",
  async () => {
    const { results } = await runProject(
      {
        files: {
          "src/main.tsx":
            'document.querySelector("#root")!.innerHTML="<h1>Test</h1>";throw new Error("broken component")',
        },
        dependencies: [],
      },
      true,
    );
    expect(results).toHaveLength(2);
    for (const r of results) expect(r.detail).toContain("broken component");
  },
  20000,
);
import { reviewRuntime } from "./project-runner";
test.skipIf(!Bun.which("chromium") && !process.env.CHROMIUM_PATH)(
  "isolated HTML runtime reports broken scripts",
  async () => {
    expect(
      (
        await reviewRuntime(
          '<!doctype html><body><script>throw Error("bad widget")</script></body>',
        )
      ).join(),
    ).toContain("bad widget");
  },
  15000,
);
