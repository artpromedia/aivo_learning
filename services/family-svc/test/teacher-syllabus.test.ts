/**
 * Teacher syllabus list reads the legacy syllabus_uploads records.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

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

test("teacher syllabus: POST is no longer registered", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  const app = Fastify({ logger: false });
  (app as any).db = {};
  await registerTeacherRoutes(app);
  await app.ready();

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/family/teacher/syllabus",
      payload: {},
    });
    assert.equal(response.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("teacher syllabus: GET lists each teacher's own legacy uploads", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { tenants, users, syllabusUploads } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const [tenant] = await db.insert(tenants).values({ name: `syl-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacherA] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ms. Syllabus", role: "TEACHER", email: `syl-a-${stamp}@test.local` } as any)
    .returning();
  const [teacherB] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Mr. Other", role: "TEACHER", email: `syl-b-${stamp}@test.local` } as any)
    .returning();

  try {
    const authA = {
      authorization: `Bearer ${await tokenFor({ sub: teacherA.id, role: "TEACHER", tenantId: tenant.id, email: teacherA.email })}`,
    };
    const authB = {
      authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: tenant.id, email: teacherB.email })}`,
    };
    await db.insert(syllabusUploads).values([
      {
        tenantId: tenant.id,
        teacherUserId: teacherA.id,
        filename: "math-plan.pdf",
        contentType: "application/pdf",
        storageKey: "syllabi/math-plan.pdf",
        bytes: 12,
        alignment: [{ subject: "Mathematics", tutorId: "nova", tutorName: "Nova", confidence: 0.9, matchedTerms: ["algebra"] }],
        status: "aligned",
        uploadedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        tenantId: tenant.id,
        teacherUserId: teacherA.id,
        filename: "science-plan.pdf",
        contentType: "application/pdf",
        storageKey: "syllabi/science-plan.pdf",
        bytes: 20,
        alignment: [{ subject: "Science", tutorId: "spark", tutorName: "Spark", confidence: 0.8, matchedTerms: ["ecosystems"] }],
        status: "aligned",
        uploadedAt: new Date("2026-01-02T00:00:00.000Z"),
      },
    ]);

    const listResponse = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus", headers: authA });
    assert.equal(listResponse.statusCode, 200, listResponse.body);
    const list = listResponse.json() as any;
    assert.equal(list.uploads.length, 2);
    assert.equal(list.uploads[0].filename, "science-plan.pdf");
    assert.deepEqual(list.uploads.map((upload: any) => upload.status), ["aligned", "aligned"]);
    assert.deepEqual(list.alignedSubjects, ["Science", "Mathematics"]);

    const listB = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus", headers: authB });
    assert.equal(listB.statusCode, 200, listB.body);
    assert.deepEqual((listB.json() as any).uploads, []);
    assert.deepEqual((listB.json() as any).alignedSubjects, []);

    const anonymous = await app.inject({ method: "GET", url: "/api/family/teacher/syllabus" });
    assert.equal(anonymous.statusCode, 401);
  } finally {
    await db.delete(syllabusUploads).where(eq(syllabusUploads.tenantId, tenant.id));
    await db.delete(users).where(eq(users.tenantId, tenant.id));
    await db.delete(tenants).where(eq(tenants.id, tenant.id));
    await app.close();
  }
});
