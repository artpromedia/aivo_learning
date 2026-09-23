/**
 * Shared route-test harness: real Postgres 16 (`AIVO_TEST_DATABASE_URL`,
 * skip cleanly when unset — same convention as
 * `lib/apply-saga-runner.test.ts`), the SAME `buildApp()` this service
 * boots in production, and Fastify's own `.inject()` for HTTP-shaped
 * assertions with no listening socket. A fake query-builder mock cannot
 * exercise these routes' authz (`assertIepAction` / `requireStaffOnLearner`
 * call the REAL cross-service `resolveLearnerAccess`, which reads
 * `learners`/`learner_access_grants`/`school_admin_assignments`), so real
 * Postgres is the only way to test them honestly.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import {
  createDb,
  learnerAccessGrants,
  learners,
  schoolAdminAssignments,
  schools,
  spedIepPlans,
  spedTeamMemberships,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { buildApp } from "../../index.js";

export function migrateTestDatabase(url: string): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

export interface TestStack {
  db: Database;
  app: Awaited<ReturnType<typeof buildApp>>;
}

/**
 * Returns `null` when `AIVO_TEST_DATABASE_URL` is not set — callers
 * `ctx.skip(...)`. Does NOT migrate — `vitest.config.ts`'s `globalSetup`
 * (`global-setup.ts`) already did that exactly once, before any test file's
 * `beforeAll` (this one included) started running.
 *
 * Under AIVO_REQUIRE_DB_CERTIFICATION=1 (the CI DB-certification job) a
 * missing URL THROWS instead, so the suite fails rather than skips.
 */
export async function setupTestStack(): Promise<TestStack | null> {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    if (process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
      throw new Error("AIVO_REQUIRE_DB_CERTIFICATION=1 but AIVO_TEST_DATABASE_URL is not set — this real-Postgres suite must run, not skip");
    }
    return null;
  }
  const db = createDb(url);
  const app = await buildApp(db);
  await app.ready();
  return { db, app };
}

export interface SeededPerson {
  id: string;
  token: string;
}

export interface SeededIdentity {
  tenantId: string;
  schoolId: string;
  learnerId: string;
  guardian: SeededPerson;
  /**
   * A TEACHER identity holding a `district_teacher` ACCEPTED grant AND — by
   * default — the learner's active plan-specific `case_manager` roster row
   * (bootstrapped exactly as a school admin would through
   * `POST /api/iep/learners/:learnerId/case-manager`). Pass
   * `{ bootstrap: false }` to get the pre-bootstrap state instead.
   */
  caseManager: SeededPerson;
  /** A classroom TEACHER on the roster (ACCEPTED grant) with NO team membership — never an author. */
  teacher: SeededPerson;
  provider: SeededPerson;
  /** SCHOOL_ADMIN with a live `school_admin_assignments` row on `schoolId`. */
  schoolAdmin: SeededPerson;
  /** SPED_LEAD with a live `school_admin_assignments` row on `schoolId`. */
  spedLead: SeededPerson;
  /** The plan head the bootstrap created (undefined when `bootstrap: false`). */
  planId?: string;
}

export interface SeedIdentityOptions {
  /** Default true: assign `caseManager` as the learner's case manager (creates the plan head). */
  bootstrap?: boolean;
  /**
   * When provided, the bootstrap goes through the REAL route with the school
   * admin's token (exercising `team.bootstrap_case_manager`); otherwise the
   * equivalent rows are inserted directly as a fixture.
   */
  app?: TestStack["app"];
}

/**
 * Seeds the base-platform tables (tenants/schools/users/learners/
 * learner_access_grants/school_admin_assignments) this service never writes
 * — the SAME rows `e2e/iep-canonical/client.ts` seeds for the real-infra
 * suite, at unit-test scale.
 */
export async function seedIdentity(db: Database, opts: SeedIdentityOptions = {}): Promise<SeededIdentity> {
  const [tenant] = await db.insert(tenants).values({ name: `test-tenant-${crypto.randomUUID()}`, type: "B2B_DISTRICT" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant!.id, name: `test-school-${crypto.randomUUID()}` }).returning();

  const [guardianUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Guardian", role: "PARENT", email: `guardian-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [caseManagerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Case Manager", role: "TEACHER", email: `cm-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();
  const [teacherUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Classroom Teacher", role: "TEACHER", email: `teacher-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();
  const [providerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Provider", role: "THERAPIST", email: `provider-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();
  const [schoolAdminUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test School Admin", role: "SCHOOL_ADMIN", email: `school-admin-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();
  const [spedLeadUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test SPED Lead", role: "SPED_LEAD", email: `sped-lead-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();

  const [learnerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Learner (user)", role: "LEARNER", email: `learner-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant!.id, userId: learnerUser!.id, parentId: guardianUser!.id, name: "Test Learner", gradeLevel: "5", schoolId: school!.id })
    .returning();

  for (const [userId, relationship] of [
    [caseManagerUser!.id, "district_teacher"],
    [teacherUser!.id, "district_teacher"],
    [providerUser!.id, "district_therapist"],
  ] as const) {
    await db.insert(learnerAccessGrants).values({
      tenantId: tenant!.id,
      learnerId: learner!.id,
      grantedBy: guardianUser!.id,
      userId,
      relationship,
      invitationSource: "district",
      status: "ACCEPTED",
      schoolId: school!.id,
    });
  }
  await db.insert(schoolAdminAssignments).values({ tenantId: tenant!.id, userId: schoolAdminUser!.id, schoolId: school!.id, role: "SCHOOL_ADMIN" });
  await db.insert(schoolAdminAssignments).values({ tenantId: tenant!.id, userId: spedLeadUser!.id, schoolId: school!.id, role: "SPED_LEAD" });

  const token = (sub: string, role: string) => signJWT({ sub, tenantId: tenant!.id, role }, "30m");
  const identity: SeededIdentity = {
    tenantId: tenant!.id,
    schoolId: school!.id,
    learnerId: learner!.id,
    guardian: { id: guardianUser!.id, token: await token(guardianUser!.id, "PARENT") },
    caseManager: { id: caseManagerUser!.id, token: await token(caseManagerUser!.id, "TEACHER") },
    teacher: { id: teacherUser!.id, token: await token(teacherUser!.id, "TEACHER") },
    provider: { id: providerUser!.id, token: await token(providerUser!.id, "THERAPIST") },
    schoolAdmin: { id: schoolAdminUser!.id, token: await token(schoolAdminUser!.id, "SCHOOL_ADMIN") },
    spedLead: { id: spedLeadUser!.id, token: await token(spedLeadUser!.id, "SPED_LEAD") },
  };

  if (opts.bootstrap !== false) {
    identity.planId = opts.app
      ? await bootstrapCaseManager(opts.app, identity.schoolAdmin.token, identity.learnerId, identity.caseManager.id)
      : await insertBootstrapFixture(db, identity);
  }
  return identity;
}

/** The real S5 path: school admin names the case manager; returns the plan head id. */
export async function bootstrapCaseManager(app: TestStack["app"], schoolAdminToken: string, learnerId: string, personId: string): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: `/api/iep/learners/${learnerId}/case-manager`,
    headers: { authorization: `Bearer ${schoolAdminToken}` },
    payload: { personId },
  });
  if (res.statusCode !== 201 && res.statusCode !== 200) {
    throw new Error(`bootstrapCaseManager failed (${res.statusCode}): ${res.body}`);
  }
  return res.json().plan.id as string;
}

async function insertBootstrapFixture(db: Database, identity: SeededIdentity): Promise<string> {
  const [plan] = await db
    .insert(spedIepPlans)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      lifecycleState: "evidence_collecting",
      createdBy: identity.schoolAdmin.id,
      source: "human_entry",
    })
    .returning();
  await db.insert(spedTeamMemberships).values({
    tenantId: identity.tenantId,
    districtId: identity.tenantId,
    schoolId: identity.schoolId,
    learnerId: identity.learnerId,
    planId: plan!.id,
    personId: identity.caseManager.id,
    role: "case_manager",
    relationshipBasis: "assigned_by:school_admin (test fixture)",
    canReview: true,
    canApprove: true,
    signatureRequired: true,
    effectiveAt: new Date(),
    state: "active",
    createdBy: identity.schoolAdmin.id,
    source: "human_entry",
  });
  return plan!.id;
}

/** POST .../versions on an EXISTING plan (e.g. the bootstrap head) — returns the version id. */
export async function createDraftVersion(app: TestStack["app"], token: string, planId: string): Promise<string> {
  const versionRes = await app.inject({
    method: "POST",
    url: `/api/iep/plans/${planId}/versions`,
    headers: { authorization: `Bearer ${token}` },
    payload: { reason: "initial", effectivePeriod: { start: new Date().toISOString().slice(0, 10) } },
  });
  if (versionRes.statusCode !== 201) {
    throw new Error(`createDraftVersion failed (${versionRes.statusCode}): ${versionRes.body}`);
  }
  return versionRes.json().id as string;
}

/**
 * POST /api/iep/plans (as the case manager — their capability carries onto
 * the new head), then POST .../versions — returns both ids.
 */
export async function createDraftPlanAndVersion(
  app: TestStack["app"],
  token: string,
  learnerId: string,
): Promise<{ planId: string; versionId: string }> {
  const planRes = await app.inject({
    method: "POST",
    url: "/api/iep/plans",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId, effectivePeriod: { start: new Date().toISOString().slice(0, 10) } },
  });
  if (planRes.statusCode !== 201) {
    throw new Error(`createDraftPlanAndVersion: plan creation failed (${planRes.statusCode}): ${planRes.body}`);
  }
  const planId = planRes.json().id as string;

  const versionRes = await app.inject({
    method: "POST",
    url: `/api/iep/plans/${planId}/versions`,
    headers: { authorization: `Bearer ${token}` },
    payload: { reason: "initial", effectivePeriod: { start: new Date().toISOString().slice(0, 10) } },
  });
  if (versionRes.statusCode !== 201) {
    throw new Error(`createDraftPlanAndVersion: version creation failed (${versionRes.statusCode}): ${versionRes.body}`);
  }
  return { planId, versionId: versionRes.json().id as string };
}
