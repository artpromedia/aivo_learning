/**
 * Platform placement review of a consumer learner's profile revision.
 *
 * A B2C_FAMILY learner has no campus reviewer, so PLATFORM_ADMIN (from the
 * platform console, HIGH_RISK_OPERATIONS "learner.profile_review") is the
 * only approver. With ADMIN_ENTERPRISE_STEP_UP_AUTH on:
 *   - the review needs a fresh single-use step-up grant (scope
 *     config:update) for the SAME subject — absent, foreign or replayed
 *     grants are refused and the revision is untouched;
 *   - a 409 already_reviewed answers before the grant is consumed;
 *   - an approved review records reviewedBy = the operator's sub, makes the
 *     revision effective, and emits PROFILE_REVISION_APPROVED;
 *   - campus-scoped school reviewers are unaffected (no step-up demanded).
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;
const FLAG = "ADMIN_ENTERPRISE_STEP_UP_AUTH";

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let prevFlag: string | undefined;

before(async () => {
  if (SKIP) return;
  prevFlag = process.env[FLAG];
  process.env[FLAG] = "true";
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  if (prevFlag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = prevFlag;
  await app?.close();
  if (teardown) await teardown();
});

const stamp = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

async function seedConsumer() {
  const { tenants, users, learners, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const s = stamp();
  const [tenant] = await db.insert(tenants).values({ name: `prs-${s}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (tenantId: string, role: string, name: string) =>
    (
      await db
        .insert(users)
        .values({ tenantId, name, role, email: `prs-${name}-${s}@test.local` } as any)
        .returning()
    )[0];
  const parent = await mkUser(tenant.id, "PARENT", "parent");
  const kid = await mkUser(tenant.id, "LEARNER", "kid");
  // The operator belongs to no customer tenant row of its own here; its
  // platform bearer carries no tenantId (mintPlatformServiceToken).
  const [opsTenant] = await db.insert(tenants).values({ name: `prs-ops-${s}`, type: "B2B_DISTRICT" } as any).returning();
  const operator = await mkUser(opsTenant.id, "PLATFORM_ADMIN", "operator");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Kid", gradeLevel: "3" } as any)
    .returning();
  const pending = async (profileVersion: number) =>
    (
      await db
        .insert(learnerAdaptiveProfiles)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          profileVersion,
          enrolledGrade: "3",
          targetCurriculumGrade: "3",
          revisionReason: "evidence_synthesis",
          reviewStatus: "pending_review",
        } as any)
        .returning()
    )[0];
  const operatorToken = await signJWT(
    { sub: operator.id, role: "PLATFORM_ADMIN", availableRoles: ["PLATFORM_ADMIN"], token_use: "access" } as any,
    "10m",
  );
  return { tenant, learner, operator, operatorToken, pending };
}

async function stepUpGrant(sub: string, overrides: Record<string, unknown> = {}) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(
    {
      sub,
      role: "PLATFORM_ADMIN",
      tenantId: "",
      purpose: "step-up",
      token_use: "step_up",
      scope: "config:update",
      factor: "totp",
      jti: randomUUID().replace(/-/g, ""),
      ...overrides,
    } as any,
    "5m",
  );
}

const reviewUrl = (learnerId: string, revisionId: string) =>
  `/api/assessments/learner/${learnerId}/profile/revisions/${revisionId}/review`;

async function rowOf(id: string) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select().from(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.id, id)))[0];
}

test("PLATFORM_ADMIN review without a step-up grant is challenged and changes nothing", { skip: SKIP }, async () => {
  const fam = await seedConsumer();
  const revision = await fam.pending(1);
  const res = await app.inject({
    method: "POST",
    url: reviewUrl(fam.learner.id, revision.id),
    headers: { authorization: `Bearer ${fam.operatorToken}` },
    payload: { action: "approve", note: "Evidence supports this placement." },
  });
  assert.equal(res.statusCode, 401, res.body);
  assert.equal((res.json() as any).code, "STEP_UP_REQUIRED");
  assert.equal((res.json() as any).scope, "config:update");
  const row = await rowOf(revision.id);
  assert.equal(row.reviewStatus, "pending_review");
  assert.equal(row.reviewedBy, null);
});

test("a grant minted for ANOTHER subject or scope is refused", { skip: SKIP }, async () => {
  const fam = await seedConsumer();
  const revision = await fam.pending(1);
  for (const grant of [
    await stepUpGrant(randomUUID()),
    await stepUpGrant(fam.operator.id, { scope: "user:impersonate" }),
  ]) {
    const res = await app.inject({
      method: "POST",
      url: reviewUrl(fam.learner.id, revision.id),
      headers: { authorization: `Bearer ${fam.operatorToken}`, "x-step-up-token": grant },
      payload: { action: "approve", note: "n" },
    });
    assert.equal(res.statusCode, 401, res.body);
    assert.equal((res.json() as any).code, "STEP_UP_REQUIRED");
  }
  assert.equal((await rowOf(revision.id)).reviewStatus, "pending_review");
});

test("a valid grant approves: reviewedBy = operator sub, effective now, PROFILE_REVISION_APPROVED; replay refused", { skip: SKIP }, async () => {
  const { auditEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const fam = await seedConsumer();
  const first = await fam.pending(1);
  const second = await fam.pending(2);
  const grant = await stepUpGrant(fam.operator.id);

  const res = await app.inject({
    method: "POST",
    url: reviewUrl(fam.learner.id, first.id),
    headers: {
      authorization: `Bearer ${fam.operatorToken}`,
      "x-step-up-token": grant,
      "x-aivo-active-role": "PLATFORM_ADMIN",
    },
    payload: { action: "approve", note: "Evidence supports this placement." },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal((res.json() as any).revision.reviewStatus, "approved");
  const row = await rowOf(first.id);
  assert.equal(row.reviewStatus, "approved");
  assert.equal(row.reviewedBy, fam.operator.id);
  assert.equal(row.reviewNote, "Evidence supports this placement.");
  assert.ok(row.effectiveAt, "an approved revision governs from now");

  const audits = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "PROFILE_REVISION_APPROVED"), eq(auditEvents.resourceId, first.id)));
  assert.equal(audits.length, 1);
  assert.equal(audits[0].userId, fam.operator.id);

  // The single-use grant cannot authorize a second decision.
  const replay = await app.inject({
    method: "POST",
    url: reviewUrl(fam.learner.id, second.id),
    headers: { authorization: `Bearer ${fam.operatorToken}`, "x-step-up-token": grant },
    payload: { action: "reject", note: "n" },
  });
  assert.equal(replay.statusCode, 401, replay.body);
  assert.equal((replay.json() as any).code, "STEP_UP_REPLAYED");
  assert.equal((await rowOf(second.id)).reviewStatus, "pending_review");
});

test("an already-reviewed revision answers 409 before any grant is consumed", { skip: SKIP }, async () => {
  const fam = await seedConsumer();
  const revision = await fam.pending(1);
  const approve = await app.inject({
    method: "POST",
    url: reviewUrl(fam.learner.id, revision.id),
    headers: { authorization: `Bearer ${fam.operatorToken}`, "x-step-up-token": await stepUpGrant(fam.operator.id) },
    payload: { action: "reject", note: "Contradictory evidence." },
  });
  assert.equal(approve.statusCode, 200, approve.body);
  const again = await app.inject({
    method: "POST",
    url: reviewUrl(fam.learner.id, revision.id),
    headers: { authorization: `Bearer ${fam.operatorToken}` },
    payload: { action: "approve", note: "n" },
  });
  assert.equal(again.statusCode, 409, again.body);
  assert.deepEqual(again.json(), { error: "already_reviewed", reviewStatus: "superseded" });
});

test("campus-scoped school reviewers are unaffected by the platform step-up", { skip: SKIP }, async () => {
  const { tenants, users, learners, schools, schoolAdminAssignments, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const s = stamp();
  const [tenant] = await db.insert(tenants).values({ name: `prs-school-${s}`, type: "B2B_DISTRICT" } as any).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `prs-school-${s}` } as any).returning();
  const mkUser = async (role: string, name: string) =>
    (
      await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `prs-${name}-${s}@test.local` } as any)
        .returning()
    )[0];
  const parent = await mkUser("PARENT", "school-parent");
  const kid = await mkUser("LEARNER", "school-kid");
  const admin = await mkUser("SCHOOL_ADMIN", "school-admin");
  await db
    .insert(schoolAdminAssignments)
    .values({ tenantId: tenant.id, userId: admin.id, schoolId: school.id, role: "SCHOOL_ADMIN" } as any);
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, schoolId: school.id, name: "Kid", gradeLevel: "4" } as any)
    .returning();
  const [revision] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    } as any)
    .returning();
  const token = await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", tenantId: tenant.id, schoolId: school.id } as any, "10m");
  const res = await app.inject({
    method: "POST",
    url: reviewUrl(learner.id, revision.id),
    headers: { authorization: `Bearer ${token}` },
    payload: { action: "approve" },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal((await rowOf(revision.id)).reviewedBy, admin.id);
});
