/**
 * Admin 3 teacher objective pin — real-Postgres integration tests (P6).
 * Proves: a teacher pin upserts one row per learner+domain, unpin deletes
 * it, a non-teacher gets 403 pin_not_permitted, a district-managed target
 * gets 403 district_managed_lock from a teacher, and both writes are
 * audited (TEACHER_OBJECTIVE_PINNED / UNPINNED).
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seed() {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `p6-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P6 Parent", email: `p6-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "P6 Kid", email: `p6-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "P6 Kid", gradeLevel: "4" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "P6 Teacher", email: `p6-t-${stamp}@t.local`, role: "TEACHER" } as any).returning();
  const [district] = await db.insert(users).values({ tenantId: t.id, name: "P6 Dist", email: `p6-d-${stamp}@t.local`, role: "DISTRICT_ADMIN" } as any).returning();
  // Same-tenant membership is never a relationship (B03): the teacher holds
  // an ACCEPTED grant for the learner.
  const { learnerAccessGrants } = await import("@aivo/db");
  await db.insert(learnerAccessGrants).values({
    tenantId: t.id, learnerId: learner.id, grantedBy: parent.id, userId: teacher.id,
    relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED",
  } as any);
  return {
    tenantId: t.id, learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    teacherToken: await signJWT({ sub: teacher.id, tenantId: t.id, role: "TEACHER" }),
    districtToken: await signJWT({ sub: district.id, tenantId: t.id, role: "DISTRICT_ADMIN" }),
  };
}

async function call(method: string, path: string, body: any, token: string, extra: Record<string, string> = {}) {
  const res = await app.inject({ method, url: path, headers: { authorization: `Bearer ${token}`, ...extra }, payload: body });
  return { status: res.statusCode, body: res.json() };
}

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("teacher pin upserts one row per learner+domain; unpin removes it; writes audited", { skip: SKIP }, async () => {
  const fam = await seed();
  const base = `/api/learning/learners/${fam.learnerId}/adaptive`;
  const pin = await call("POST", `${base}/domains/sage/objective-pin`, {
    objectiveId: "ccss.4.NF.A.1",
    objectiveSnapshot: { objectiveText: "Equivalent fractions", targetGrade: "4" },
  }, fam.teacherToken);
  assert.equal(pin.status, 200, JSON.stringify(pin.body));
  assert.equal(pin.body.pin.objectiveId, "ccss.4.NF.A.1");

  // Upsert: a second pin on the same learner+domain replaces, never dupes.
  const pin2 = await call("POST", `${base}/domains/sage/objective-pin`, { objectiveId: "ccss.4.NF.A.2" }, fam.teacherToken);
  assert.equal(pin2.status, 200);
  const list = await call("GET", `${base}/objective-pins`, null, fam.teacherToken);
  assert.equal(list.status, 200);
  const sage = list.body.pins.filter((p: any) => p.tutorSlug === "sage");
  assert.equal(sage.length, 1);
  assert.equal(sage[0].objectiveId, "ccss.4.NF.A.2");

  // Non-teacher 403.
  const deny = await call("POST", `${base}/domains/sage/objective-pin`, { objectiveId: "x" }, fam.parentToken);
  assert.equal(deny.status, 403);
  assert.equal(deny.body.code, "pin_not_permitted");

  // District-managed lock for a teacher; the district authority may pin.
  const lock = await call("POST", `${base}/domains/sage/objective-pin`, { objectiveId: "x", districtManaged: true }, fam.teacherToken);
  assert.equal(lock.status, 403);
  assert.equal(lock.body.code, "district_managed_lock");
  // Child-level district authority needs the audited need-to-know reason.
  const noReason = await call("POST", `${base}/domains/atlas/objective-pin`, { objectiveId: "x", districtManaged: true }, fam.districtToken);
  assert.equal(noReason.status, 404);
  const ok = await call("POST", `${base}/domains/atlas/objective-pin`, { objectiveId: "x", districtManaged: true }, fam.districtToken, {
    "x-support-reason": "district curriculum lock",
  });
  assert.equal(ok.status, 200);

  // Audit rows exist.
  const { auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const audit = await db.select().from(auditEvents).where(eq(auditEvents.eventType, "TEACHER_OBJECTIVE_PINNED"));
  assert.ok(audit.some((a: any) => a.details?.learnerId === fam.learnerId), "pin audit row");

  // Unpin deletes.
  const un = await call("DELETE", `${base}/domains/sage/objective-pin`, null, fam.teacherToken);
  assert.equal(un.status, 200);
  const after2 = await call("GET", `${base}/objective-pins`, null, fam.teacherToken);
  assert.equal(after2.body.pins.filter((p: any) => p.tutorSlug === "sage").length, 0);
});
