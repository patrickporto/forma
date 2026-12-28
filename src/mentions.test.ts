import { expect, test } from "bun:test";
import { foldName, mentionAt, insertMention } from "./mentions";
test("mentions respect cursor position and preserve surrounding text", () => {
  const text = "Draw @forest at dusk";
  expect(insertMention(text, mentionAt(text, 8, [])!, "Woods")).toEqual({
    text: "Draw @Woods at dusk",
    caret: 12,
  });
  expect(insertMention("@Pat hello", mentionAt("@Pat hello", 4, [])!)).toEqual({
    text: "hello",
    caret: 0,
  });
  expect(mentionAt("a@b.com", 7, [])).toBeUndefined();
  expect(mentionAt("@Sky blue at dusk", 17, ["Sky blue"])).toBeUndefined();
  expect(foldName("São Paulo")).toBe("sao paulo");
});
import { editMentions } from "./mentions";
import { bindingsFor } from "./artifact-references";
test("native edits remove entire references and preserve adjacent text", () => {
  const refs = bindingsFor(["a", "b"]);
  refs[0].alias = "São Paulo";
  refs[1].alias = "Sky";
  const text = "In @São Paulo beneath @Sky";
  for (let i = 3; i < 13; i++) {
    const result = editMentions(
      text,
      text.slice(0, i) + text.slice(i + 1),
      i,
      refs,
    );
    expect(result.text).toBe("In beneath @Sky");
    expect(result.removed).toEqual(["a"]);
  }
  expect(editMentions(text, "In @São XYZ beneath @Sky", 11, refs).text).toBe(
    "In XYZ beneath @Sky",
  );
  expect(editMentions(text, "In @Sãxo Paulo beneath @Sky", 7, refs).text).toBe(
    text,
  );
  expect(editMentions(text, "", 0, refs).removed).toEqual(["a", "b"]);
  expect(editMentions("@Sky @Sky", "@Sky @Sk", 8, refs).removed).toEqual([]);
});
