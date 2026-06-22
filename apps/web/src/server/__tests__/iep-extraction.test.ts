/**
 * IEP document ingestion seam: accept pasted text, a base64 text file, or a base64 PDF (FlateDecode
 * inflate + text-operator extraction; external OCR via OCR_SVC_URL for scanned PDFs). The createIngestion
 * path now works from an uploaded file, not just pasted text.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { extractDocument, createIngestion } from "../services/iep/ingestion";

const IEP_TEXT = [
  "Present Levels: Liam decodes CVC words with 70% accuracy across 8 probes.",
  "Annual Goal: By May 2026, Liam will read multisyllabic words with 80% accuracy across 3 consecutive probes as measured by CBM oral reading.",
  "Accommodation: extended time (1.5x).",
].join("\n");

/** A tiny text-based PDF (uncompressed content stream with text-show literals). */
function fakePdf(text: string): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj<<>>\nstream\nBT (${text}) Tj ET\nendstream\nendobj\n%%EOF`, "latin1");
}

describe("extractDocument", () => {
  it("returns pasted text unchanged", async () => {
    expect(await extractDocument({ text: "hello\r\nworld" })).toBe("hello\nworld");
  });
  it("decodes a base64 text/plain file", async () => {
    const b64 = Buffer.from(IEP_TEXT, "utf8").toString("base64");
    expect(await extractDocument({ fileBase64: b64, mimeType: "text/plain" })).toContain("Annual Goal");
  });
  it("extracts text from a text-based PDF", async () => {
    const pdf = fakePdf("Annual Goal: Liam will read with 80% accuracy");
    const out = await extractDocument({ fileBase64: pdf.toString("base64"), mimeType: "application/pdf" });
    expect(out).toContain("Annual Goal");
    expect(out).toContain("Liam");
  });
  it("throws ocr_unavailable on a scanned PDF with no OCR provider", async () => {
    const scanned = Buffer.from("%PDF-1.4\n\x00\x01\x02 image-only no text operators \x03\x04\n%%EOF", "latin1");
    await expect(extractDocument({ fileBase64: scanned.toString("base64"), mimeType: "application/pdf" })).rejects.toThrow(/ocr_unavailable/);
  });
});

describe("createIngestion from an uploaded file", () => {
  let db: Db;
  const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("ingests a base64 text file into a review-ready record", async () => {
    const b64 = Buffer.from(IEP_TEXT, "utf8").toString("base64");
    const result = await createIngestion(db, teacher, { learnerId: "liam", fileName: "liam-iep.txt", fileBase64: b64, mimeType: "text/plain" });
    expect(result!.status).toBe("review");
    expect(result!.sourceText).toContain("Annual Goal");
    const rows = await db.select().from(s.iepIngestions).where(and(eq(s.iepIngestions.tenantId, T), eq(s.iepIngestions.learnerId, "liam")));
    expect(rows.length).toBe(1);
  });

  it("ingests a text-based PDF upload", async () => {
    const pdf = fakePdf("Present Levels: Liam reads CVC words. Annual Goal: 80% accuracy by May 2026.");
    const result = await createIngestion(db, teacher, { learnerId: "liam", fileName: "liam-iep.pdf", fileBase64: pdf.toString("base64"), mimeType: "application/pdf" });
    expect(result!.status).toBe("review");
    expect(result!.sourceText).toContain("Liam");
  });
});
