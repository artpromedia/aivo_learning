/**
 * Syllabus → classroom alignment, SG01 / SG02 (extraction fidelity).
 *
 * `extractSyllabusText` keeps its legacy keyword-matching corpus (`text`,
 * `source`: filename hint + body) and now also reports the document's OWN
 * text (`bodyText`) with a measured status, origin, coverage and the regions
 * it did not read. These cases pin the rule the parse worker depends on: a
 * filename is never body text, and a first subset of pages is never "full".
 *
 * OCR runs through an injected driver here (component level): the real
 * tesseract / pdftoppm CLIs are covered by teacher-syllabus.test.ts when the
 * host has them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { deflateSync } from "node:zlib";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";
import type { OcrDriver } from "../src/lib/syllabus-alignment.js";

const lib = () => import("../src/lib/syllabus-alignment.js");
const DB_SKIP = dbSuiteSkip();

function execFileAsync(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 30_000 }, (err) => (err ? reject(err) : resolve()));
  });
}

async function hasOcrTools(): Promise<boolean> {
  const results = await Promise.all(
    [
      execFileAsync("tesseract", ["--version"]),
      execFileAsync("pdftoppm", ["-v"]),
    ].map((result) => result.then(() => true, () => false)),
  );
  return results.every(Boolean);
}

async function ocrPrerequisite(t: { skip: (reason?: string) => void }): Promise<boolean> {
  const missing = await prerequisiteSkipOrFail(
    (await hasOcrTools()) ? null : "tesseract/pdftoppm not installed on this host — OCR extraction is unavailable",
  );
  if (missing) {
    t.skip(missing);
    return false;
  }
  return true;
}

async function renderPdfPage(pdf: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "aivo-curriculum-ocr-"));
  try {
    const input = path.join(dir, "scan.pdf");
    await writeFile(input, pdf);
    await execFileAsync("pdftoppm", ["-png", "-r", "150", "-f", "1", "-l", "1", input, path.join(dir, "page")]);
    const png = (await readdir(dir)).find((entry) => entry.endsWith(".png"));
    assert.ok(png, "pdftoppm produced the PNG fixture");
    return await readFile(path.join(dir, png!));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A PDF whose page i shows `pages[i]` lines ("" = a page with no text layer). */
function buildPdf(pages: string[][], opts: { compress?: boolean } = {}): Buffer {
  const objs: string[] = [];
  const n = pages.length;
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}] /Count ${n} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pages.forEach((lines, i) => {
    const pageNum = 4 + 2 * i;
    const content = lines.length
      ? `BT /F1 12 Tf 72 720 Td ${lines.map((l, k) => `${k ? "0 -16 Td " : ""}(${l}) Tj`).join(" ")} ET`
      : "";
    objs[pageNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNum + 1} 0 R >>`;
    if (opts.compress && content) {
      const z = deflateSync(Buffer.from(content, "latin1")).toString("latin1");
      objs[pageNum + 1] = `<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n${z}\nendstream`;
    } else {
      objs[pageNum + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    }
  });
  let out = "%PDF-1.4\n";
  for (let i = 1; i < objs.length; i++) out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** One stored (uncompressed) entry — enough for the dependency-free DOCX reader. */
function buildStoredZip(name: string, data: Buffer): Buffer {
  const nameBuf = Buffer.from(name, "utf8");
  const lfh = Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt32LE(data.length, 18);
  lfh.writeUInt32LE(data.length, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(46 + nameBuf.length, 12);
  eocd.writeUInt32LE(30 + nameBuf.length + data.length, 16);
  return Buffer.concat([lfh, nameBuf, data, cd, nameBuf, eocd]);
}

function buildDocx(paragraphs: string[], pictures = 0): Buffer {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("") +
    "<w:p><w:r><w:drawing><wp:inline/></w:drawing></w:r></w:p>".repeat(pictures) +
    "</w:body></w:document>";
  return buildStoredZip("word/document.xml", Buffer.from(xml, "utf8"));
}

/** A PDF page pdftoppm renders but the text pass cannot read (hex strings): a stand-in for a scan. */
function buildRenderOnlyPdf(pageTexts: string[]): Buffer {
  const objs: string[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pageTexts.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}] /Count ${pageTexts.length} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pageTexts.forEach((text, i) => {
    const pageNum = 4 + 2 * i;
    const hex = Buffer.from(text, "latin1").toString("hex");
    const content = `BT /F1 28 Tf 60 700 Td <${hex}> Tj ET`;
    objs[pageNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNum + 1} 0 R >>`;
    objs[pageNum + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

function cliPresent(cmd: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => execFile(cmd, args, { timeout: 30_000 }, (err) => resolve(!err)));
}

function fakeOcr(pageText: (page: number) => string | null | undefined, tools = { tesseract: true, pdftoppm: true }) {
  const calls: number[] = [];
  let closed = 0;
  const driver: OcrDriver = {
    available: async () => tools,
    image: async () => pageText(1) ?? null,
    openPdf: async () => ({
      page: async (page) => {
        calls.push(page);
        return pageText(page);
      },
      close: async () => {
        closed++;
      },
    }),
  };
  return { driver, calls, closed: () => closed };
}

test(
  "curriculum upload extraction: PNG fixture is OCR'd (tesseract)",
  { skip: DB_SKIP },
  async (t) => {
    if (!(await ocrPrerequisite(t))) return;
    const { extractSyllabusText } = await lib();
    const png = await renderPdfPage(buildRenderOnlyPdf(["Photosynthesis biology cells lab"]));
    assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
    const out = await extractSyllabusText(png, "image/png", "scan-001.png");
    assert.equal(out.origin, "ocr");
    assert.match(out.bodyText.toLowerCase(), /photosynthesis/);
  },
);

test(
  "curriculum upload extraction: scanned PDF with empty text layer uses pdftoppm and tesseract",
  { skip: DB_SKIP },
  async (t) => {
    if (!(await ocrPrerequisite(t))) return;
    const { extractPdfText, extractSyllabusText } = await lib();
    const scan = buildRenderOnlyPdf(["Photosynthesis biology cells lab"]);
    assert.equal(extractPdfText(scan), "");
    const out = await extractSyllabusText(scan, "application/pdf", "scan-ocr.pdf");
    assert.equal(out.origin, "ocr");
    assert.match(out.bodyText.toLowerCase(), /photosynthesis/);
  },
);

const noOcr = fakeOcr(() => null, { tesseract: false, pdftoppm: false }).driver;

test("SG01: an unreadable PDF with a subject-rich filename has no body text (the audit probe)", async () => {
  const { extractSyllabusText } = await lib();
  const scan = buildPdf([[]]);
  const out = await extractSyllabusText(scan, "application/pdf", "grade-six-science-complete-term-two-syllabus.pdf", {
    ocr: noOcr,
  });
  // Legacy matcher corpus is unchanged: the filename, labelled as such.
  assert.equal(out.source, "filename");
  assert.equal(out.text, "grade six science complete term two syllabus");
  assert.equal(out.filenameHint, "grade six science complete term two syllabus");
  // The document's own text: none. The filename never crosses over.
  assert.equal(out.bodyText, "");
  assert.equal(out.status, "unreadable");
  assert.equal(out.origin, "none");
  assert.deepEqual(out.omitted, [{ label: "Page 1", reason: "ocr_unavailable" }]);
  assert.equal(out.coverage?.unitsRead, 0);
});

test("SG01: legacy .doc, unreadable image and OCR failure are unreadable, each with its reason", async () => {
  const { extractSyllabusText } = await lib();
  const ole = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(64)]);
  const doc = await extractSyllabusText(ole, "application/msword", "grade-4-fractions-and-decimals-unit-plan.doc", { ocr: noOcr });
  assert.equal(doc.status, "unreadable");
  assert.equal(doc.bodyText, "");
  assert.deepEqual(doc.omitted, [{ label: "Document body", reason: "unsupported_format" }]);
  assert.equal(doc.retryable, false);

  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([0, 1, 2, 3])]);
  const img = await extractSyllabusText(png, "image/png", "photosynthesis-biology-weekly-plan.png", { ocr: noOcr });
  assert.equal(img.status, "unreadable");
  assert.equal(img.bodyText, "");
  assert.equal(img.source, "filename");
  assert.deepEqual(img.omitted, [{ label: "Image", reason: "ocr_unavailable" }]);

  const failing = await extractSyllabusText(png, "image/png", "photosynthesis-biology-weekly-plan.png", {
    ocr: fakeOcr(() => null).driver,
  });
  assert.equal(failing.status, "unreadable");
  assert.deepEqual(failing.omitted, [{ label: "Image", reason: "ocr_failed" }]);
  assert.equal(failing.retryable, true, "a tool failure may be retried; a missing tool may not");

  const blank = await extractSyllabusText(png, "image/png", "scan.png", { ocr: fakeOcr(() => " \n ").driver });
  assert.equal(blank.status, "unreadable");
  assert.deepEqual(blank.omitted, [{ label: "Image", reason: "no_text_found" }]);
});

test("plain text body is full; the filename stays out of bodyText", async () => {
  const { extractSyllabusText } = await lib();
  const body = "Week 1: Fractions\r\nStudents will compare fractions with unlike denominators.\r\n";
  const out = await extractSyllabusText(Buffer.from(body), "text/plain", "math-plan.txt");
  assert.equal(out.source, "text");
  assert.equal(out.text, `math plan ${body}`.trim(), "legacy corpus keeps filename + raw body");
  assert.equal(out.bodyText, "Week 1: Fractions\nStudents will compare fractions with unlike denominators.");
  assert.ok(!out.bodyText.includes("math plan"));
  assert.equal(out.status, "full");
  assert.equal(out.origin, "text");
  assert.deepEqual(out.coverage, { unitsRead: body.length, unitsTotal: body.length, unit: "char" });
  assert.deepEqual(out.omitted, []);
});

test("a body that is only specks of text is unreadable, not a short syllabus", async () => {
  const { extractSyllabusText } = await lib();
  const out = await extractSyllabusText(Buffer.from("~ . 1\n"), "text/plain", "algebra-geometry-term-plan.txt");
  assert.equal(out.status, "unreadable");
  assert.equal(out.bodyText, "");
  assert.equal(out.source, "text");
});

test("text-layer PDF: every page is read, lines and page breaks are kept, coverage is measured", async () => {
  const { extractSyllabusText, extractPdfPages, PAGE_BREAK } = await lib();
  for (const compress of [false, true]) {
    const pdf = buildPdf(
      [
        ["Term 1", "Week 1: Place value", "Students will read numbers to 1,000,000."],
        ["Week 2: Fractions", "Students will compare fractions."],
      ],
      { compress },
    );
    assert.deepEqual(extractPdfPages(pdf), [
      "Term 1\nWeek 1: Place value\nStudents will read numbers to 1,000,000.",
      "Week 2: Fractions\nStudents will compare fractions.",
    ]);
    const out = await extractSyllabusText(pdf, "application/pdf", "plan.pdf", { ocr: noOcr });
    assert.equal(out.source, "pdf");
    assert.equal(out.status, "full");
    assert.equal(out.origin, "text");
    assert.deepEqual(out.coverage, { unitsRead: 2, unitsTotal: 2, unit: "page" });
    assert.equal(out.bodyText.split(PAGE_BREAK).length, 2);
    assert.ok(out.bodyText.includes("Week 2: Fractions\nStudents will compare fractions."));
  }
});

test("SG02: mixed PDF — a page with no text layer is reported, never silently dropped", async () => {
  const { extractSyllabusText, PAGE_BREAK } = await lib();
  const pdf = buildPdf([
    ["Week 1: Ecosystems", "Students will describe a food web."],
    [],
    ["Week 3: Weather", "Students will read a rain gauge."],
  ]);
  const without = await extractSyllabusText(pdf, "application/pdf", "science.pdf", { ocr: noOcr });
  assert.equal(without.status, "partial");
  assert.deepEqual(without.coverage, { unitsRead: 2, unitsTotal: 3, unit: "page" });
  assert.deepEqual(without.omitted, [{ label: "Page 2", reason: "no_text_layer" }]);
  // Page numbering survives the unread page: page 3 is still the third.
  assert.equal(without.bodyText.split(PAGE_BREAK)[2], "Week 3: Weather\nStudents will read a rain gauge.");

  // With OCR allowed for textless pages (the parse worker), page 2 is read.
  const ocr = fakeOcr((p) => (p === 2 ? "Week 2: Habitats\nStudents will compare two habitats.\n" : undefined));
  const withOcr = await extractSyllabusText(pdf, "application/pdf", "science.pdf", { ocr: ocr.driver, ocrTextlessPages: true });
  assert.deepEqual(ocr.calls, [2], "only the page without a text layer is OCR'd");
  assert.equal(ocr.closed(), 1);
  assert.equal(withOcr.status, "full");
  assert.equal(withOcr.origin, "ocr", "any OCR'd page marks the document as OCR-read");
  assert.deepEqual(withOcr.coverage, { unitsRead: 3, unitsTotal: 3, unit: "page" });
  assert.equal(withOcr.bodyText.split(PAGE_BREAK)[1], "Week 2: Habitats\nStudents will compare two habitats.");

  // Legacy callers (no option) never start OCR for a PDF that has a text layer.
  const legacy = fakeOcr(() => "x");
  await extractSyllabusText(pdf, "application/pdf", "science.pdf", { ocr: legacy.driver });
  assert.deepEqual(legacy.calls, []);
});

test("SG02: a scan longer than the OCR bound is partial with the unread pages named", async () => {
  const { extractSyllabusText } = await lib();
  const scan = buildPdf([[], [], [], [], [], []]);
  const ocr = fakeOcr((p) => `Week ${p}: Topic ${p}\nStudents will practise skill number ${p}.\n`);
  const out = await extractSyllabusText(scan, "application/pdf", "scan.pdf", { ocr: ocr.driver });
  assert.deepEqual(ocr.calls, [1, 2, 3], "default bound: three pages");
  assert.equal(out.source, "ocr");
  assert.equal(out.status, "partial");
  assert.equal(out.origin, "ocr");
  assert.deepEqual(out.coverage, { unitsRead: 3, unitsTotal: 6, unit: "page" });
  assert.deepEqual(out.omitted, [{ label: "Pages 4–6", reason: "page_limit" }]);
  assert.ok(!out.bodyText.includes("Week 4"));

  // The parse worker's larger bound reads the late pages too.
  const all = await extractSyllabusText(scan, "application/pdf", "scan.pdf", {
    ocr: fakeOcr((p) => `Week ${p}: Topic ${p}\nStudents will practise skill number ${p}.\n`).driver,
    maxOcrPages: 40,
  });
  assert.equal(all.status, "full");
  assert.deepEqual(all.coverage, { unitsRead: 6, unitsTotal: 6, unit: "page" });
  assert.ok(all.bodyText.includes("Week 6: Topic 6"));
});

test("SG02: failed and blank scan pages are listed; a failed page makes the extraction retryable", async () => {
  const { extractSyllabusText } = await lib();
  const scan = buildPdf([[], [], [], []]);
  const ocr = fakeOcr((p) => (p === 2 ? null : p === 3 ? "\n" : `Week ${p}: Topic\nStudents will explain idea ${p}.\n`));
  const out = await extractSyllabusText(scan, "application/pdf", "scan.pdf", { ocr: ocr.driver, maxOcrPages: 10 });
  assert.equal(out.status, "partial");
  assert.deepEqual(out.coverage, { unitsRead: 2, unitsTotal: 4, unit: "page" });
  assert.deepEqual(out.omitted, [
    { label: "Page 2", reason: "ocr_failed" },
    { label: "Page 3", reason: "no_text_found" },
  ]);
  assert.equal(out.retryable, true);
});

test("a PDF whose text cannot be attributed to pages keeps its text with unmeasured coverage", async () => {
  const { extractSyllabusText } = await lib();
  // Text operators with no page tree at all: the whole-file pass still reads them.
  const raw = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Length 80 >>\nstream\nBT (Week 1: Poetry. Students will identify rhyme and rhythm in a poem.) Tj ET\nendstream\nendobj\n%%EOF\n",
    "latin1",
  );
  const out = await extractSyllabusText(raw, "application/pdf", "ela.pdf", { ocr: noOcr });
  assert.equal(out.source, "pdf");
  assert.equal(out.status, "unknown", "text was read, coverage was not measured — never 'full'");
  assert.deepEqual(out.coverage, { unitsRead: null, unitsTotal: null, unit: "page" });
  assert.ok(out.bodyText.includes("Students will identify rhyme"));
});

test("DOCX: body text is read; text inside embedded pictures is reported as not read", async () => {
  const { extractSyllabusText } = await lib();
  const ct = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const plain = await extractSyllabusText(
    buildDocx(["Week 1: Persuasive writing", "Students will write a claim with two reasons."]),
    ct,
    "ela-term-plan.docx",
  );
  assert.equal(plain.source, "docx");
  assert.equal(plain.status, "full");
  assert.equal(plain.bodyText, "Week 1: Persuasive writing\nStudents will write a claim with two reasons.");

  const withPictures = await extractSyllabusText(
    buildDocx(["Week 1: Persuasive writing", "Students will write a claim with two reasons."], 2),
    ct,
    "ela-term-plan.docx",
  );
  assert.equal(withPictures.status, "partial");
  assert.deepEqual(withPictures.omitted, [{ label: "Embedded images (2)", reason: "images_not_read" }]);

  const broken = await extractSyllabusText(Buffer.from("PK\x03\x04 not really a zip", "latin1"), ct, "fractions-decimals-percent-unit.docx");
  assert.equal(broken.status, "unreadable");
  assert.equal(broken.bodyText, "");
  assert.equal(broken.source, "filename");
});

test("real tesseract + pdftoppm: a five-page scan is read page by page, bound and coverage reported", async (t) => {
  const [tess, poppler] = await Promise.all([cliPresent("tesseract", ["--version"]), cliPresent("pdftoppm", ["-v"])]);
  if (!tess || !poppler || process.env.SYLLABUS_DISABLE_OCR === "1") {
    t.skip("tesseract/pdftoppm not installed on this host");
    return;
  }
  const { extractSyllabusText, extractPdfText, PAGE_BREAK } = await lib();
  const scan = buildRenderOnlyPdf([
    "Week 1 Fractions and decimals",
    "Week 2 Area and perimeter",
    "Week 3 Reading bar graphs",
    "Week 4 Long division practice",
    "Week 5 Measuring angles",
  ]);
  assert.equal(extractPdfText(scan), "", "no text layer the text pass can read — a scan as far as extraction goes");

  const bounded = await extractSyllabusText(scan, "application/pdf", "maths-scheme-of-work.pdf");
  assert.equal(bounded.source, "ocr");
  assert.equal(bounded.status, "partial");
  assert.deepEqual(bounded.coverage, { unitsRead: 3, unitsTotal: 5, unit: "page" });
  assert.deepEqual(bounded.omitted, [{ label: "Pages 4–5", reason: "page_limit" }]);
  assert.ok(!/maths scheme/i.test(bounded.bodyText), "the filename is not body text");

  const all = await extractSyllabusText(scan, "application/pdf", "maths-scheme-of-work.pdf", { maxOcrPages: 40 });
  assert.equal(all.status, "full");
  assert.equal(all.origin, "ocr");
  assert.deepEqual(all.coverage, { unitsRead: 5, unitsTotal: 5, unit: "page" });
  const pages = all.bodyText.split(PAGE_BREAK);
  assert.equal(pages.length, 5);
  assert.match(pages[4]!, /Week 5/);
  assert.match(pages[4]!, /angles/i);
});
