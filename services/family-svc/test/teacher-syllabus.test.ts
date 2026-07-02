/**
 * Teacher syllabus pipeline — POST upload persists a syllabus_uploads row and runs the
 * deterministic tutor-subject alignment pass; GET lists ONLY the teacher's own uploads
 * with their real alignment + status ("aligned" | "stored" — never a fake "processing").
 * Runs against a real Postgres (skips when DATABASE_URL is unset).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// syllabus-storage.ts resolves its local dir at import time — point it at a temp dir
// BEFORE any dynamic import so test uploads never land in the repo tree.
process.env.SYLLABUS_STORAGE_DIR ??= mkdtempSync(path.join(tmpdir(), "aivo-syllabus-test-"));

const SKIP = !process.env.DATABASE_URL;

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
