import { expect, test } from "bun:test";
import { documentInput } from "./blocks";
import { describeFailure, SiteValidationError } from "./generation";
import { localizedStream } from "./request-language";
test("invalid blocks report paths without recording content", () => {
  const invalid = documentInput.safeParse({
    title: "Private",
    action: "create",
    blocks: [
      { type: "heading", props: { level: 8 }, content: "Secret manuscript" },
    ],
  });
  if (invalid.success) throw Error("invalid heading accepted");
  const details = describeFailure(invalid.error).join(" ");
  expect(details).toContain("blocks.0.props.level");
  expect(details).not.toContain("Secret manuscript");
  expect(describeFailure(new SiteValidationError(["CSS line 2"]))).toEqual([
    "CSS line 2",
  ]);
});
test("keepalives never duplicate generation and disconnection drains the outstanding pull", async () => {
  const release = Promise.withResolvers<void>(),
    done = Promise.withResolvers<void>();
  let calls = 0;
  async function* response() {
    yield "accepted";
    await release.promise;
    calls++;
    yield "generated";
    done.resolve();
  }
  const stream = localizedStream(
    new Request("http://localhost"),
    response(),
    5,
  );
  expect((await stream.next()).value).toBe("accepted");
  expect((await stream.next()).value).toContain("heartbeat");
  await stream.return(undefined);
  release.resolve();
  await done.promise;
  expect(calls).toBe(1);
});
