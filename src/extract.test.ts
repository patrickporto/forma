import { test, expect } from "bun:test";
for (const [extension, part] of Object.entries({
  docx: "word/document.xml",
  odt: "content.xml",
  pptx: "ppt/slides/slide1.xml",
})) {
  test("extracts text from " + extension, async () => {
    const xml =
      '<root xmlns:t="urn:example"><t:p><t:r><t:t>Teste</t:t></t:r><t:r><t:t> de anexo</t:t></t:r></t:p></root>';
    const fixture = Bun.spawnSync([
      "python3",
      "-c",
      'import zipfile,sys; z=zipfile.ZipFile(sys.stdout.buffer,"w");z.writestr(sys.argv[1],sys.argv[2]);z.close()',
      part,
      xml,
    ]);
    const result = Bun.spawnSync(
      ["python3", import.meta.dir + "/extract.py", extension],
      { stdin: fixture.stdout },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).toBe("Teste de anexo");
  });
}

function extract(extension: string, input: string | Uint8Array) {
  const result = Bun.spawnSync(
    ["python3", import.meta.dir + "/extract.py", extension, process.execPath],
    { stdin: Buffer.from(input) },
  );
  expect(result.exitCode).toBe(0);
  return result.stdout.toString();
}
test("delimited records preserve quoted separators, embedded lines and sparse values", () => {
  expect(
    extract("csv", 'Name;Notes;Amount\nAlice;"first;\nsecond";18'),
  ).toContain("Row 2 · Name: Alice · Notes: first; second · Amount: 18");
  expect(extract("tsv", "City\tState\tCode\nRecife\t\t123")).toContain(
    "City: Recife · Code: 123",
  );
});
test("nested JSON and JSONL retain record paths", () => {
  expect(extract("json", '{"orders":[{"price":32}]}')).toBe(
    "$.orders[0].price = 32",
  );
  expect(extract("jsonl", '{"id":1}\n{"id":2}')).toContain("Line 2 $.id = 2");
});
test("workbook relationships, shared strings, sparse rows and cached formulas", () => {
  const files = {
    "xl/workbook.xml":
      '<workbook xmlns:r="urn:test"><sheets><sheet name="North" r:id="a"/><sheet name="South" r:id="b"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="b" Target="/xl/worksheets/sheet1.xml"/><Relationship Id="a" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>Revenue</t></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><row><c r="A1" t="inlineStr"><is><t>City</t></is></c></row><row r="8"><c r="A8" t="inlineStr"><is><t>Porto Alegre</t></is></c></row></worksheet>',
    "xl/worksheets/sheet2.xml":
      '<worksheet><row><c r="C1" t="s"><v>0</v></c></row><row r="97"><c r="C97"><f>31+11</f><v>42</v></c></row></worksheet>',
  };
  const zip = Bun.spawnSync(
    [
      "python3",
      "-c",
      'import zipfile,json,sys;z=zipfile.ZipFile(sys.stdout.buffer,"w");[z.writestr(k,v) for k,v in json.load(sys.stdin).items()];z.close()',
    ],
    { stdin: Buffer.from(JSON.stringify(files)) },
  );
  expect(extract("xlsx", zip.stdout)).toMatch(
    /# Sheet North[\s\S]*Row 97 · Revenue: 42\n# Sheet South[\s\S]*Row 8 · City: Porto Alegre/,
  );
});

test("large text is preserved through the five million character boundary", () => {
  const input = "abcdefghi ".repeat(499999) + "0123456789";
  expect(extract("txt", input) === input).toBe(true);
  const result = Bun.spawnSync(
    ["python3", import.meta.dir + "/extract.py", "txt"],
    { stdin: Buffer.from(input + "x") },
  );
  expect(result.exitCode).toBe(4);
  expect(result.stdout.length).toBe(0);
});
