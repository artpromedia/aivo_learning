/**
 * G-004 — the public consent write routes (`POST /consent`,
 * `POST /consent/revoke`) authorize against the learner row.
 *
 * Runs the real app (buildApp) behind the real enterprise auth hook, using
 * its non-production x-actor-* header path so the role normalization
 * ("PARENT" → "parent") is exercised too, against a real database so the
 * canonical relationship resolver reads real guardianship / school-admin
 * rows.
 *
 * DB-gated: skipped without DATABASE_URL. Run: tsx --test test/*.test.ts
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

const tenantA = randomUUID();
const tenantB = randomUUID();
const schoolA = randomUUID();
const schoolA2 = randomUUID();
const parentA = randomUUID();
const childUserA = randomUUID();
const learnerA = randomUUID();
const parentB = randomUUID();
const childUserB = randomUUID();
const learnerB = randomUUID();
const teacherA = randomUUID();
const districtAdminA = randomUUID();
const districtAdminB = randomUUID();
const schoolAdminA = randomUUID();
const schoolAdminA2 = randomUUID();
const platformAdmin = randomUUID();

type Principal = { id: string; role: string; tenantId: string };

const P = {
  parentA: { id: parentA, role: "PARENT", tenantId: tenantA },
  parentB: { id: parentB, role: "PARENT", tenantId: tenantA },
  learnerA: { id: childUserA, role: "LEARNER", tenantId: tenantA },
  teacherA: { id: teacherA, role: "TEACHER", tenantId: tenantA },
  districtAdminA: { id: districtAdminA, role: "DISTRICT_ADMIN", tenantId: tenantA },
  districtAdminB: { id: districtAdminB, role: "DISTRICT_ADMIN", tenantId: tenantB },
  schoolAdminA: { id: schoolAdminA, role: "SCHOOL_ADMIN", tenantId: tenantA },
  schoolAdminA2: { id: schoolAdminA2, role: "SCHOOL_ADMIN", tenantId: tenantA },
  platform: { id: platformAdmin, role: "PLATFORM_ADMIN", tenantId: tenantB },
} satisfies Record<string, Principal>;

let app: any;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let savedNodeEnv: string | undefined;

before(async () => {
  if (SKIP) return;
  savedNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  const s = await import("@aivo/db");
  const provisioned = await s.provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;

  await db.insert(s.tenants).values([
    { id: tenantA, name: "Consent Authz Tenant A", type: "B2B_DISTRICT" },
    { id: tenantB, name: "Consent Authz Tenant B", type: "B2B_DISTRICT" },
  ]);
  await db.insert(s.schools).values([
    { id: schoolA, tenantId: tenantA, name: "Consent Authz School A" },
    { id: schoolA2, tenantId: tenantA, name: "Consent Authz School A2" },
  ]);
  await db.insert(s.users).values([
    { id: parentA, tenantId: tenantA, name: "Parent A", role: "PARENT" },
    { id: childUserA, tenantId: tenantA, name: "Child A", role: "LEARNER" },
    { id: parentB, tenantId: tenantA, name: "Parent B", role: "PARENT" },
    { id: childUserB, tenantId: tenantA, name: "Child B", role: "LEARNER" },
    { id: teacherA, tenantId: tenantA, name: "Teacher A", role: "TEACHER" },
    { id: districtAdminA, tenantId: tenantA, name: "District Admin A", role: "DISTRICT_ADMIN" },
    { id: districtAdminB, tenantId: tenantB, name: "District Admin B", role: "DISTRICT_ADMIN" },
    { id: schoolAdminA, tenantId: tenantA, name: "School Admin A", role: "SCHOOL_ADMIN" },
    { id: schoolAdminA2, tenantId: tenantA, name: "School Admin A2", role: "SCHOOL_ADMIN" },
  ]);
  await db.insert(s.learners).values([
    { id: learnerA, tenantId: tenantA, userId: childUserA, parentId: parentA, schoolId: schoolA, name: "Learner A" },
    { id: learnerB, tenantId: tenantA, userId: childUserB, parentId: parentB, schoolId: schoolA, name: "Learner B" },
  ]);
  // A teacher with a REAL accepted link to the learner: still no consent authority.
  await db.insert(s.learnerTeachers).values({
    tenantId: tenantA,
    learnerId: learnerA,
    teacherEmail: `teacher-${teacherA}@example.test`,
    teacherUserId: teacherA,
    invitedBy: parentA,
    status: "ACCEPTED",
  });
  await db.insert(s.schoolAdminAssignments).values([
    { tenantId: tenantA, userId: schoolAdminA, schoolId: schoolA, role: "SCHOOL_ADMIN" },
    { tenantId: tenantA, userId: schoolAdminA2, schoolId: schoolA2, role: "SCHOOL_ADMIN" },
  ]);

  const { buildApp } = await import("../src/server.js");
  app = await buildApp({ db });
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  if (db) {
    const s = await import("@aivo/db");
    const { inArray } = await import("drizzle-orm");
    await db.delete(s.consents).where(inArray(s.consents.subjectId, [learnerA, learnerB]));
    await db.delete(s.schoolAdminAssignments).where(inArray(s.schoolAdminAssignments.tenantId, [tenantA, tenantB]));
    await db.delete(s.learnerTeachers).where(inArray(s.learnerTeachers.tenantId, [tenantA, tenantB]));
    await db.delete(s.learners).where(inArray(s.learners.id, [learnerA, learnerB]));
    await db.delete(s.schools).where(inArray(s.schools.id, [schoolA, schoolA2]));
    await db.delete(s.users).where(inArray(s.users.tenantId, [tenantA, tenantB]));
    await db.delete(s.tenants).where(inArray(s.tenants.id, [tenantA, tenantB]));
  }
  if (teardown) await teardown();
  process.env.NODE_ENV = savedNodeEnv;
});

function as(p: Principal, extra: Record<string, string> = {}): Record<string, string> {
  return { "x-actor-id": p.id, "x-actor-role": p.role, "x-tenant-id": p.tenantId, ...extra };
}

function grant(p: Principal, payload: Record<string, unknown>, extra: Record<string, string> = {}) {
  return app.inject({ method: "POST", url: "/consent", headers: as(p, extra), payload });
}

function revoke(p: Principal, payload: Record<string, unknown>, extra: Record<string, string> = {}) {
  return app.inject({ method: "POST", url: "/consent/revoke", headers: as(p, extra), payload });
}

async function rowsFor(subjectId: string, consentType: string) {
  const { consents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(consents)
    .where(and(eq(consents.subjectId, subjectId), eq(consents.consentType, consentType)));
}

test("guardian grants consent for their own child → 201, attributed to the verified parent", { skip: SKIP }, async () => {
  const res = await grant(P.parentA, { subjectId: learnerA, consentType: "child_data_collection", granted: true });
  assert.equal(res.statusCode, 201, res.body);
  const rec = res.json();
  assert.equal(rec.subjectId, learnerA);
  assert.equal(rec.granted, true);
  assert.equal(rec.actorId, parentA);
  assert.equal(rec.actorRole, "parent");
  assert.equal(rec.tenantId, tenantA);
});

test("a parent for another family's child (same tenant) → 403, nothing written", { skip: SKIP }, async () => {
  const res = await grant(P.parentB, { subjectId: learnerA, consentType: "research_participation", granted: true });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "not_guardian_of_record");
  assert.equal((await rowsFor(learnerA, "research_participation")).length, 0);
});

test("learners can never write consent, not even their own → 403", { skip: SKIP }, async () => {
  const res = await grant(P.learnerA, { subjectId: learnerA, consentType: "ai_personalization", granted: true });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "role_cannot_write_consent");
  const rev = await revoke(P.learnerA, { subjectId: learnerA, consentType: "child_data_collection" });
  assert.equal(rev.statusCode, 403);
  assert.equal((await rowsFor(learnerA, "ai_personalization")).length, 0);
});

test("teachers can never write consent, even with an accepted link → 403", { skip: SKIP }, async () => {
  const res = await grant(P.teacherA, { subjectId: learnerA, consentType: "ai_personalization", granted: true });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "role_cannot_write_consent");
  const rev = await revoke(P.teacherA, { subjectId: learnerA, consentType: "child_data_collection" });
  assert.equal(rev.statusCode, 403);
  assert.equal((await rowsFor(learnerA, "ai_personalization")).length, 0);
});

test("a district admin in another tenant → 403", { skip: SKIP }, async () => {
  const res = await grant(P.districtAdminB, { subjectId: learnerA, consentType: "child_data_collection", granted: false });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "cross_tenant_denied");
  const rev = await revoke(P.districtAdminB, { subjectId: learnerA, consentType: "child_data_collection" });
  assert.equal(rev.statusCode, 403);
});

test("body actorRole/actorId/tenantId from a parent token are ignored → stored as the parent", { skip: SKIP }, async () => {
  const res = await grant(P.parentA, {
    subjectId: learnerA,
    consentType: "service_improvement",
    granted: true,
    actorRole: "platform_admin",
    actorId: platformAdmin,
    tenantId: tenantB,
    subjectType: "staff",
  });
  assert.equal(res.statusCode, 201, res.body);
  const [row] = await rowsFor(learnerA, "service_improvement");
  assert.equal(row.actorRole, "parent");
  assert.equal(row.actorId, parentA);
  assert.equal(row.tenantId, tenantA);
  assert.equal(row.subjectType, "learner");
});

test("revoke by an unrelated parent → 403 and the record is unchanged", { skip: SKIP }, async () => {
  const before = await rowsFor(learnerA, "child_data_collection");
  assert.equal(before.length, 1);
  assert.equal(before[0].granted, true);

  const res = await revoke(P.parentB, { subjectId: learnerA, consentType: "child_data_collection" });
  assert.equal(res.statusCode, 403);

  const after = await rowsFor(learnerA, "child_data_collection");
  assert.equal(after.length, 1);
  assert.equal(after[0].granted, true);
  assert.equal(after[0].revokedAt, null);
});

test("the guardian can revoke; the revocation record carries the verified actor and learner tenant", { skip: SKIP }, async () => {
  const res = await revoke(P.parentA, { subjectId: learnerA, consentType: "service_improvement" });
  assert.equal(res.statusCode, 201, res.body);
  const rec = res.json();
  assert.equal(rec.granted, false);
  assert.equal(rec.actorId, parentA);
  assert.equal(rec.actorRole, "parent");
  assert.equal(rec.tenantId, tenantA);
  const rows = await rowsFor(learnerA, "service_improvement");
  for (const row of rows) {
    assert.equal(row.granted, false);
    assert.ok(row.revokedAt instanceof Date);
  }
});

test("district admin in the learner's tenant: school-official consent types only", { skip: SKIP }, async () => {
  const ok = await grant(P.districtAdminA, { subjectId: learnerB, consentType: "ai_personalization", granted: true });
  assert.equal(ok.statusCode, 201, ok.body);
  assert.equal(ok.json().actorRole, "district_admin");
  assert.equal(ok.json().tenantId, tenantA);

  const research = await grant(P.districtAdminA, { subjectId: learnerB, consentType: "research_participation", granted: true });
  assert.equal(research.statusCode, 403);
  assert.equal(research.json().code, "consent_type_requires_guardian");
  const training = await revoke(P.districtAdminA, { subjectId: learnerB, consentType: "model_training" });
  assert.equal(training.statusCode, 403);
});

test("school admin: only for learners in an assigned school", { skip: SKIP }, async () => {
  const ok = await grant(P.schoolAdminA, { subjectId: learnerB, consentType: "child_data_collection", granted: true });
  assert.equal(ok.statusCode, 201, ok.body);
  assert.equal(ok.json().actorRole, "school_admin");

  const other = await grant(P.schoolAdminA2, { subjectId: learnerB, consentType: "child_data_collection", granted: true });
  assert.equal(other.statusCode, 403);
  assert.equal(other.json().code, "learner_outside_school_scope");
  const otherRevoke = await revoke(P.schoolAdminA2, { subjectId: learnerB, consentType: "child_data_collection" });
  assert.equal(otherRevoke.statusCode, 403);
  assert.equal((await rowsFor(learnerB, "child_data_collection"))[0].granted, true);
});

test("platform admin needs x-support-reason; the reason is carried on the audit event", { skip: SKIP }, async () => {
  const denied = await grant(P.platform, { subjectId: learnerB, consentType: "model_training", granted: true });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.json().code, "admin_requires_reason");

  const savedFlag = process.env.AIVO_FEATURE_DATA_GOVERNANCE_CENTER;
  const savedFetch = globalThis.fetch;
  const emitted: any[] = [];
  process.env.AIVO_FEATURE_DATA_GOVERNANCE_CENTER = "1";
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    emitted.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response("{}", { status: 201 });
  }) as typeof fetch;
  try {
    const res = await grant(
      P.platform,
      { subjectId: learnerB, consentType: "model_training", granted: true },
      { "x-support-reason": "SUP-4242 guardian requested by phone" },
    );
    assert.equal(res.statusCode, 201, res.body);
    assert.equal(res.json().actorRole, "platform_admin");
    assert.equal(res.json().tenantId, tenantA, "the learner's tenant, not the operator's");
    const event = emitted.find((e) => e.action === "consent_granted");
    assert.ok(event, "consent_granted audit event emitted");
    assert.equal(event.actorId, platformAdmin);
    assert.equal(event.actorRole, "platform_admin");
    assert.equal(event.reason, "SUP-4242 guardian requested by phone");
    assert.deepEqual(event.metadata, { consentType: "model_training", subjectId: learnerB });
  } finally {
    globalThis.fetch = savedFetch;
    if (savedFlag === undefined) delete process.env.AIVO_FEATURE_DATA_GOVERNANCE_CENTER;
    else process.env.AIVO_FEATURE_DATA_GOVERNANCE_CENTER = savedFlag;
  }
});

test("an unknown learner is refused (no orphan consent rows)", { skip: SKIP }, async () => {
  const ghost = randomUUID();
  const res = await grant(P.parentA, { subjectId: ghost, consentType: "child_data_collection", granted: true });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "learner_not_found");
  assert.equal((await rowsFor(ghost, "child_data_collection")).length, 0);
});

test("SEC-4: a district awaiting verification is no school consent authority; verification flips it", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(s.tenants).set({ verificationStatus: "pending" } as any).where(eq(s.tenants.id, tenantA));
  try {
    const before = (await rowsFor(learnerB, "ai_personalization")).length;
    const refused = await grant(P.districtAdminA, { subjectId: learnerB, consentType: "ai_personalization", granted: true });
    assert.equal(refused.statusCode, 403, refused.body);
    assert.equal(refused.json().code, "tenant_verification_pending");
    const refusedSchool = await grant(P.schoolAdminA, { subjectId: learnerB, consentType: "ai_personalization", granted: true });
    assert.equal(refusedSchool.json().code, "tenant_verification_pending");
    assert.equal((await rowsFor(learnerB, "ai_personalization")).length, before, "nothing written");
    // The guardian's own authority does not depend on the school's verification.
    const guardian = await grant(P.parentB, { subjectId: learnerB, consentType: "ai_personalization", granted: false });
    assert.equal(guardian.statusCode, 201, guardian.body);
  } finally {
    await db.update(s.tenants).set({ verificationStatus: "verified" } as any).where(eq(s.tenants.id, tenantA));
  }
  const ok = await grant(P.districtAdminA, { subjectId: learnerB, consentType: "ai_personalization", granted: true });
  assert.equal(ok.statusCode, 201, ok.body);
});

test("SEC-4: whole-learner topic consent is family-svc's — this ledger refuses to record it, even from the guardian", { skip: SKIP }, async () => {
  for (const granted of [true, false]) {
    const res = await grant(P.parentA, { subjectId: learnerA, consentType: "whole_learner.feelings_checkin", granted, policyVersion: randomUUID() });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_type_owned_by_family_svc");
  }
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN = "sec4-dg-internal-token";
  try {
    const upsert = await app.inject({
      method: "POST",
      url: "/api/data-governance/internal/consents",
      headers: { "x-service-token": "sec4-dg-internal-token" },
      payload: { subjectId: learnerA, consentTypes: ["whole_learner.substance_use"], granted: true, tenantId: tenantA },
    });
    assert.equal(upsert.statusCode, 403, upsert.body);
    assert.equal(upsert.json().code, "consent_type_owned_by_family_svc");
  } finally {
    if (savedToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = savedToken;
  }
  assert.equal((await rowsFor(learnerA, "whole_learner.feelings_checkin")).length, 0);
  assert.equal((await rowsFor(learnerA, "whole_learner.substance_use")).length, 0);
});
