import { chromium } from "playwright-core";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Block } from "@blocknote/core";
import { publicDocument } from "./blocks";

function xml(value: string) {
  return value
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function runs(items: any[]): string {
  return items
    .map((item) => {
      if (item.type === "link") return runs(item.content);
      const s = item.styles ?? {};
      return (
        "<w:r><w:rPr>" +
        (s.bold ? "<w:b/>" : "") +
        (s.italic ? "<w:i/>" : "") +
        (s.underline ? '<w:u w:val="single"/>' : "") +
        (s.strike ? "<w:strike/>" : "") +
        '</w:rPr><w:t xml:space="preserve">' +
        xml(item.text ?? "").replaceAll(
          "\n",
          '</w:t><w:br/><w:t xml:space="preserve">',
        ) +
        "</w:t></w:r>"
      );
    })
    .join("");
}
function paragraphs(blocks: Block[], depth = 0): string {
  let number = 0;
  return blocks
    .map((b) => {
      if (b.type !== "numberedListItem") number = 0;
      if (b.type === "table")
        return (
          "<w:tbl><w:tblPr/><w:tblGrid>" +
          b.content.rows[0].cells.map(() => "<w:gridCol/>").join("") +
          "</w:tblGrid>" +
          b.content.rows
            .map(
              (row) =>
                "<w:tr>" +
                row.cells
                  .map(
                    (cell) =>
                      "<w:tc><w:p>" +
                      runs(Array.isArray(cell) ? cell : cell.content) +
                      "</w:p></w:tc>",
                  )
                  .join("") +
                "</w:tr>",
            )
            .join("") +
          "</w:tbl>"
        );
      const prefix =
        b.type === "bulletListItem"
          ? "• "
          : b.type === "numberedListItem"
            ? ++number + ". "
            : b.type === "checkListItem"
              ? b.props.checked
                ? "☑ "
                : "☐ "
              : "";
      const heading =
        b.type === "heading"
          ? '<w:rPr><w:b/><w:sz w:val="' +
            (44 - b.props.level * 4) +
            '"/></w:rPr>'
          : "";
      const content = Array.isArray(b.content) ? runs(b.content) : "";
      return (
        '<w:p><w:pPr><w:spacing w:after="140"/><w:ind w:left="' +
        depth * 360 +
        '"/></w:pPr>' +
        runs([{ text: prefix }]) +
        (heading
          ? content.replaceAll("<w:rPr>", heading.replace("</w:rPr>", ""))
          : content) +
        "</w:p>" +
        paragraphs(b.children, depth + 1)
      );
    })
    .join("");
}
export async function exportDocument(blocks: Block[], format: "pdf" | "docx") {
  if (format === "pdf") {
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH || Bun.which("chromium") || undefined,
      chromiumSandbox: true,
    });
    try {
      const page = await browser.newPage({
        javaScriptEnabled: false,
        offline: true,
        serviceWorkers: "block",
      });
      await page.route("**/*", (r) => r.abort());
      await page.setContent(
        "<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'\"><style>body{font:12pt/1.5 sans-serif;overflow-wrap:anywhere}h1,h2,h3{break-after:avoid}pre{white-space:pre-wrap}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aaa;padding:5px}</style>" +
          (await publicDocument(blocks)),
        { timeout: 10000 },
      );
      return new Response(
        new Uint8Array(
          await page.pdf({
            format: "A4",
            margin: {
              top: "18mm",
              bottom: "18mm",
              left: "18mm",
              right: "18mm",
            },
          }),
        ),
        { headers: { "Content-Type": "application/pdf" } },
      );
    } finally {
      await browser.close();
    }
  }
  const dir = await mkdtemp(join(tmpdir(), "forma-word-"));
  try {
    await mkdir(join(dir, "_rels"));
    await mkdir(join(dir, "word"));
    await writeFile(
      join(dir, "[Content_Types].xml"),
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    );
    await writeFile(
      join(dir, "_rels/.rels"),
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    );
    await writeFile(
      join(dir, "word/document.xml"),
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        paragraphs(blocks) +
        "</w:body></w:document>",
    );
    const proc = Bun.spawn(
      [
        "zip",
        "-q",
        "-",
        "[Content_Types].xml",
        "_rels/.rels",
        "word/document.xml",
      ],
      { cwd: dir, stdout: "pipe" },
    );
    const bytes = await new Response(proc.stdout).arrayBuffer();
    if (await proc.exited) throw Error("Word export failed");
    return new Response(bytes, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
