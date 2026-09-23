/**
 * Teacher syllabus pipeline — POST upload persists a syllabus_uploads row and runs the
 * deterministic tutor-subject alignment pass; GET lists ONLY the teacher's own uploads
 * with their real alignment + status ("aligned" | "stored" — never a fake "processing").
 * Covers body-text extraction end to end: plain text, PDF text layer, DOCX (hand-rolled
 * ZIP built in-test), and feature-detected OCR (tesseract + pdftoppm — those tests skip
 * with a clear message when the CLIs are absent, and FAIL instead under the DB-certification
 * env AIVO_REQUIRE_DB_CERTIFICATION=1; SYLLABUS_DISABLE_OCR=1 forces the honest
 * filename-only fallback). Runs against a real Postgres (skips when DATABASE_URL is unset).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { deflateRawSync } from "node:zlib";
import { tmpdir } from "node:os";
import path from "node:path";
import { dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

// syllabus-storage.ts resolves its local dir at import time — point it at a temp dir
// BEFORE any dynamic import so test uploads never land in the repo tree.
process.env.SYLLABUS_STORAGE_DIR ??= mkdtempSync(path.join(tmpdir(), "aivo-syllabus-test-"));

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherRoutes(app);
  await app.ready();
  return { app, db };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

/** Create a throwaway tenant + teacher; returns ids, auth header and a cleanup fn. */
async function makeTeacher(db: any) {
  const { eq } = await import("drizzle-orm");
  const { tenants, users, syllabusUploads } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `syl-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Extract", role: "TEACHER", email: `syl-x-${stamp}@test.local` } as any).returning();
  const auth = { authorization: `Bearer ${await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email })}` };
  const cleanup = async () => {
    await db.delete(syllabusUploads).where(eq(syllabusUploads.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
  };
  return { tenant: t, teacher, auth, cleanup };
}

// ---------------------------------------------------------------------------
// Hand-rolled DOCX (a DOCX is a ZIP): local file headers + central directory
// + EOCD, correct CRC-32, method 8 (deflate-raw) and method 0 (stored).
// ---------------------------------------------------------------------------

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: { name: string; data: Buffer; method: 0 | 8 }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, data, method } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const payload = method === 8 ? deflateRawSync(data) : data;
    const crc = crc32(data);
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0); // "PK\x03\x04"
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0, 6); // flags
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mtime
    lfh.writeUInt16LE(0x21, 12); // mdate
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len
    const cdfh = Buffer.alloc(46);
    cdfh.writeUInt32LE(0x02014b50, 0); // "PK\x01\x02"
    cdfh.writeUInt16LE(20, 4); // version made by
    cdfh.writeUInt16LE(20, 6); // version needed
    cdfh.writeUInt16LE(0, 8); // flags
    cdfh.writeUInt16LE(method, 10);
    cdfh.writeUInt16LE(0, 12); // mtime
    cdfh.writeUInt16LE(0x21, 14); // mdate
    cdfh.writeUInt32LE(crc, 16);
    cdfh.writeUInt32LE(payload.length, 20);
    cdfh.writeUInt32LE(data.length, 24);
    cdfh.writeUInt16LE(nameBuf.length, 28);
    cdfh.writeUInt32LE(offset, 42); // local header offset (extra/comment/disk/attrs stay 0)
    locals.push(lfh, nameBuf, payload);
    centrals.push(cdfh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // "PK\x05\x06"
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, eocd]);
}

function buildDocx(bodyText: string): Buffer {
  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    "</Types>";
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></w:p></w:body></w:document>`;
  return buildZip([
    { name: "[Content_Types].xml", data: Buffer.from(contentTypes, "utf8"), method: 0 }, // stored
    { name: "word/document.xml", data: Buffer.from(documentXml, "utf8"), method: 8 }, // deflate
  ]);
}

// ---------------------------------------------------------------------------
// Minimal RENDERABLE single-page PDF (catalog/pages/page/font/contents +
// xref) — pdftoppm can rasterise it, and its uncompressed Tj text is exactly
// what the embedded-text pass reads. Empty text → a truly blank page.
// ---------------------------------------------------------------------------

function buildRenderablePdf(text: string): Buffer {
  const objs: string[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
  objs[3] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  const content = text ? `BT /F1 32 Tf 72 700 Td (${text}) Tj ET` : "";
  objs[5] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 1; i <= 5; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

function execFileP(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 30_000 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

/** Runtime feature check mirroring the lib's detection — tests skip honestly when absent. */
async function ocrCliAvailable(): Promise<boolean> {
  const ok = (cmd: string, args: string[]) => execFileP(cmd, args).then(() => true, () => false);
  const [tess, poppler] = await Promise.all([ok("tesseract", ["--version"]), ok("pdftoppm", ["-v"])]);
  return tess && poppler;
}

/**
 * The OCR cases' prerequisite, through the certification gate: an ordinary
 * run without the CLIs gets the reason to skip loudly; the DB-certification
 * run (AIVO_REQUIRE_DB_CERTIFICATION=1), where the manifest makes these
 * LMS-optional syllabus cases required, FAILS instead of skipping.
 */
async function ocrSkipReason(): Promise<string | null> {
  return prerequisiteSkipOrFail(
    (await ocrCliAvailable()) ? null : "tesseract/pdftoppm not installed on this host — OCR stays filename-only there (documented)",
  );
}

/** Rasterise page 1 of a PDF buffer to a PNG buffer via pdftoppm. */
async function pdfToPng(pdf: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "aivo-syllabus-testpng-"));
  try {
    const pdfPath = path.join(dir, "in.pdf");
    await writeFile(pdfPath, pdf);
    await execFileP("pdftoppm", ["-png", "-r", "150", "-f", "1", "-l", "1", pdfPath, path.join(dir, "page")]);
    const png = (await readdir(dir)).find((f) => f.endsWith(".png"));
    assert.ok(png, "pdftoppm produced a PNG");
    return await readFile(path.join(dir, png!));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("teacher syllabus: upload → row + real alignment; list scoped to own uploads", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { tenants, users, syllabusUploads, auditEvents } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `syl-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacherA] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Syllabus", role: "TEACHER", email: `syl-a-${stamp}@test.local` } as any).returning();
  const [teacherB] = await db.insert(users).values({ tenantId: t.id, name: "Mr. Other", role: "TEACHER", email: `syl-b-${stamp}@test.local` } as any).returning();

  try {
    const authA = { authorization: `Bearer ${await tokenFor({ sub: teacherA.id, role: "TEACHER", tenantId: t.id, email: teacherA.email })}` };
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };

    // 1. Plain-text upload with math vocabulary → status "aligned", Nova/Mathematics matched.
    const mathText = "Unit 1: Algebra basics. Unit 2: Geometry and fractions review.";
    const res = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: authA,
      payload: { filename: "grade5-math-plan.txt", contentBase64: Buffer.from(mathText).toString("base64"), contentType: "text/plain" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const up = res.json() as any;
    assert.equal(up.uploaded, true);
    assert.equal(up.status, "aligned");
    const math = up.alignment.find((a: any) => a.subject === "Mathematics");
    assert.ok(math, "Mathematics aligned");
    assert.equal(math.tutorId, "nova");
    assert.equal(math.tutorName, "Nova");
    assert.ok(math.matchedTerms.includes("algebra"), `matchedTerms: ${JSON.stringify(math.matchedTerms)}`);
    assert.ok(math.confidence > 0 && math.confidence <= 0.95, "confidence in (0, 0.95]");

    // 2. A syllabus_uploads row was persisted with the same key/bytes/alignment.
    const rows = await db.select().from(syllabusUploads).where(eq(syllabusUploads.teacherUserId, teacherA.id));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].storageKey, up.key);
    assert.equal(rows[0].bytes, Buffer.byteLength(mathText));
    assert.equal(rows[0].status, "aligned");
    assert.equal((rows[0].alignment as any[])[0]?.subject, "Mathematics");

    // 3. PDF path: a minimal uncompressed PDF — text comes from its Tj operator.
    const pdf =
      "%PDF-1.4\n1 0 obj\n<< /Length 62 >>\nstream\n" +
      "BT /F1 12 Tf (Photosynthesis and ecosystems lab schedule) Tj ET\n" +
      "endstream\nendobj\ntrailer\n%%EOF\n";
    const pdfRes = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: authA,
      payload: { filename: "term-overview.pdf", contentBase64: Buffer.from(pdf).toString("base64"), contentType: "application/pdf" },
    });
    assert.equal(pdfRes.statusCode, 200, pdfRes.body);
    const pdfUp = pdfRes.json() as any;
    assert.equal(pdfUp.status, "aligned");
    const sci = pdfUp.alignment.find((a: any) => a.subject === "Science");
    assert.ok(sci, "Science aligned from PDF text");
    assert.equal(sci.tutorId, "spark");
    assert.ok(sci.matchedTerms.includes("photosynthesis"));

    // 4. Nothing matched → the HONEST state is "stored" with an empty alignment,
    //    not a forever-"processing" placeholder.
    const noneRes = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: authA,
      payload: { filename: "notes.txt", contentBase64: Buffer.from("zzz qqq unrelated").toString("base64"), contentType: "text/plain" },
    });
    assert.equal(noneRes.statusCode, 200, noneRes.body);
    const noneUp = noneRes.json() as any;
    assert.equal(noneUp.status, "stored");
    assert.deepEqual(noneUp.alignment, []);

    // 5. GET list: teacher A's own uploads, newest first, with alignment + union of subjects.
    const listRes = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus", headers: authA });
    assert.equal(listRes.statusCode, 200, listRes.body);
    const list = listRes.json() as any;
    assert.equal(list.uploads.length, 3);
    assert.equal(list.uploads[0].filename, "notes.txt"); // newest first
    assert.ok(list.uploads.every((u: any) => u.status === "aligned" || u.status === "stored"));
    assert.ok(list.alignedSubjects.includes("Mathematics"));
    assert.ok(list.alignedSubjects.includes("Science"));

    // 6. Scoping: teacher B sees NONE of teacher A's uploads.
    const listB = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus", headers: authB });
    assert.equal(listB.statusCode, 200, listB.body);
    assert.deepEqual((listB.json() as any).uploads, []);
    assert.deepEqual((listB.json() as any).alignedSubjects, []);

    // 7. Unauthenticated → 401.
    const anon = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus" });
    assert.equal(anon.statusCode, 401);

    // 8. Audit: the upload event records the real outcome (status + subjects).
    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "TEACHER_SYLLABUS_UPLOADED")));
    assert.ok(audits.length >= 3, "each upload audited");
    const auditForMath = audits.find((a) => (a.details as any)?.filename === "grade5-math-plan.txt");
    assert.equal((auditForMath?.details as any)?.status, "aligned");
    assert.ok(((auditForMath?.details as any)?.alignedSubjects ?? []).includes("Mathematics"));
  } finally {
    await db.delete(syllabusUploads).where(eq(syllabusUploads.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// DOCX text layer: real body extraction (hand-rolled ZIP), not the filename.
// ---------------------------------------------------------------------------

test("teacher syllabus: DOCX body text drives alignment, not the filename", { skip: SKIP }, async () => {
  const docx = buildDocx("Algebra equations and fractions practice");

  // Unit level: the dependency-free unzip + <w:t> pass reads the body text.
  const { extractDocxText, extractSyllabusText } = await import("../src/lib/syllabus-alignment.js");
  assert.equal(extractDocxText(docx), "Algebra equations and fractions practice");
  const extracted = await extractSyllabusText(
    docx,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "term-plan.docx",
  );
  assert.equal(extracted.source, "docx");
  assert.ok(extracted.text.includes("Algebra equations"));
  // Malformed ZIP → honest empty result, never a throw.
  assert.equal(extractDocxText(Buffer.from("PK\x03\x04 not really a zip")), "");

  const { app, db } = await bootstrap();
  const { auth, cleanup } = await makeTeacher(db);
  try {
    // Filename "term-plan.docx" carries NO subject keywords — a match proves body text won.
    const res = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: auth,
      payload: {
        filename: "term-plan.docx",
        contentBase64: docx.toString("base64"),
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const up = res.json() as any;
    assert.equal(up.status, "aligned");
    const math = up.alignment.find((a: any) => a.subject === "Mathematics");
    assert.ok(math, `Mathematics aligned from DOCX body: ${JSON.stringify(up.alignment)}`);
    assert.equal(math.tutorId, "nova");
    assert.ok(math.matchedTerms.includes("algebra"), `matchedTerms: ${JSON.stringify(math.matchedTerms)}`);
    assert.ok(math.matchedTerms.includes("fractions"));
  } finally {
    await cleanup();
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// OCR: image uploads (tesseract) + scanned PDFs (pdftoppm → tesseract).
// Feature-gated at runtime, mirroring the lib's own detection.
// ---------------------------------------------------------------------------

test("teacher syllabus: image upload is OCR'd (tesseract) and aligns from the pixels", { skip: SKIP }, async (t) => {
  const missing = await ocrSkipReason();
  if (missing) {
    t.skip(missing);
    return;
  }
  // Render OCR-friendly science text to a PNG via pdftoppm (no npm image deps).
  const png = await pdfToPng(buildRenderablePdf("Photosynthesis biology cells lab"));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");

  const { app, db } = await bootstrap();
  const { auth, cleanup } = await makeTeacher(db);
  try {
    // Filename "scan-001.png" carries NO subject keywords — a match proves OCR read the image.
    const res = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: auth,
      payload: { filename: "scan-001.png", contentBase64: png.toString("base64"), contentType: "image/png" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const up = res.json() as any;
    assert.equal(up.status, "aligned", `expected OCR alignment, got: ${res.body}`);
    const sci = up.alignment.find((a: any) => a.subject === "Science");
    assert.ok(sci, `Science aligned from OCR text: ${JSON.stringify(up.alignment)}`);
    assert.equal(sci.tutorId, "spark");
    assert.ok(sci.matchedTerms.includes("photosynthesis") || sci.matchedTerms.includes("biology"), `matchedTerms: ${JSON.stringify(sci.matchedTerms)}`);
  } finally {
    await cleanup();
    await app.close();
  }
});

test("teacher syllabus: PDF with empty text layer takes the OCR branch; blank scan stays honestly 'stored'", { skip: SKIP }, async (t) => {
  const missing = await ocrSkipReason();
  if (missing) {
    t.skip(missing);
    return;
  }
  const blankPdf = buildRenderablePdf(""); // valid, renderable, zero text operators

  // The needs-OCR predicate: the embedded-text pass yields NOTHING for this
  // PDF, which is exactly what routes a PDF down the pdftoppm+tesseract branch.
  const { extractPdfText, extractSyllabusText } = await import("../src/lib/syllabus-alignment.js");
  assert.equal(extractPdfText(blankPdf), "");
  // Sanity: the same skeleton WITH text is read by the text pass (no OCR needed).
  assert.ok(extractPdfText(buildRenderablePdf("algebra basics")).includes("algebra basics"));
  // Full pipeline on the blank scan: pdftoppm renders a white page, tesseract
  // finds nothing → honest filename-only corpus. No crash, no fabrication.
  const extracted = await extractSyllabusText(blankPdf, "application/pdf", "scan-doc.pdf");
  assert.equal(extracted.source, "filename");
  assert.equal(extracted.text, "scan doc");

  const { app, db } = await bootstrap();
  const { auth, cleanup } = await makeTeacher(db);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: auth,
      payload: { filename: "scan-doc.pdf", contentBase64: blankPdf.toString("base64"), contentType: "application/pdf" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const up = res.json() as any;
    assert.equal(up.status, "stored"); // blank page OCR'd → no text → honest "stored"
    assert.deepEqual(up.alignment, []);
  } finally {
    await cleanup();
    await app.close();
  }
});

test("teacher syllabus: SYLLABUS_DISABLE_OCR=1 → honest filename-only behavior for images", { skip: SKIP }, async () => {
  process.env.SYLLABUS_DISABLE_OCR = "1";
  const { app, db } = await bootstrap();
  const { auth, cleanup } = await makeTeacher(db);
  try {
    // Body pixels say "science" (when OCR-able) — but OCR is force-disabled, so
    // only the FILENAME keywords may match. PNG magic + junk = a real binary body.
    const fakePng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([0, 1, 2, 3, 4, 5])]);

    const { extractSyllabusText } = await import("../src/lib/syllabus-alignment.js");
    const extracted = await extractSyllabusText(fakePng, "image/png", "music-rhythm-plan.png");
    assert.equal(extracted.source, "filename");
    assert.equal(extracted.text, "music rhythm plan");

    // Filename WITH keywords → aligned from the filename alone.
    const withKeywords = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: auth,
      payload: { filename: "music-rhythm-plan.png", contentBase64: fakePng.toString("base64"), contentType: "image/png" },
    });
    assert.equal(withKeywords.statusCode, 200, withKeywords.body);
    const kw = withKeywords.json() as any;
    assert.equal(kw.status, "aligned");
    const music = kw.alignment.find((a: any) => a.subject === "Music");
    assert.ok(music, `Music aligned from filename: ${JSON.stringify(kw.alignment)}`);
    assert.ok(music.matchedTerms.includes("music"));
    assert.ok(music.matchedTerms.includes("rhythm"));

    // Filename WITHOUT keywords → honest "stored" (no OCR ran to save it).
    const noKeywords = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      headers: auth,
      payload: { filename: "photo-002.png", contentBase64: fakePng.toString("base64"), contentType: "image/png" },
    });
    assert.equal(noKeywords.statusCode, 200, noKeywords.body);
    assert.equal((noKeywords.json() as any).status, "stored");
    assert.deepEqual((noKeywords.json() as any).alignment, []);
  } finally {
    delete process.env.SYLLABUS_DISABLE_OCR;
    await cleanup();
    await app.close();
  }
});
