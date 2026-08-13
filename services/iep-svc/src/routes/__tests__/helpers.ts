/**
 * Shared route-test harness: real Postgres 16 (`AIVO_TEST_DATABASE_URL`,
 * skip cleanly when unset — same convention as
 * `lib/apply-saga-runner.test.ts`), the SAME `buildApp()` this service
 * boots in production, and Fastify's own `.inject()` for HTTP-shaped
 * assertions with no listening socket. A fake query-builder mock cannot
 * exercise these routes' authz (`requireStaffOnLearner`/
 * `requireGuardianOnLearner` call the REAL cross-service `resolveLearnerAccess`,
 * which reads `learners`/`learner_access_grants`), so real Postgres is the
 * only way to test them honestly.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createDb, learnerAccessGrants, learners, schools, tenants, users, type Database } from "@aivo/db";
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
 */
export async function setupTestStack(): Promise<TestStack | null> {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return null;
  const db = createDb(url);
  const app = await buildApp(db);
  await app.ready();
  return { db, app };
}

export interface SeededIdentity {
  tenantId: string;
  schoolId: string;
  learnerId: string;
  guardian: { id: string; token: string };
  caseManager: { id: string; token: string };
  provider: { id: string; token: string };
}

/**
 * Seeds the base-platform tables (tenants/schools/users/learners/
 * learner_access_grants) this service never writes — the SAME rows
 * `e2e/iep-canonical/client.ts` seeds for the real-infra suite, at unit-test
 * scale. `caseManager` holds a `district_teacher` ACCEPTED grant (matching
 * the e2e fixture) so `requireStaffOnLearner` treats it as staff WITHOUT
 * already holding a `sped_team_memberships` row — exercising the exact
 * team-roster bootstrap path `routes/team.ts` documents.
 */
export async function seedIdentity(db: Database): Promise<SeededIdentity> {
  const [tenant] = await db.insert(tenants).values({ name: `test-tenant-${crypto.randomUUID()}`, type: "B2B_DISTRICT" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant!.id, name: `test-school-${crypto.randomUUID()}` }).returning();

  const [guardianUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Guardian", role: "PARENT", email: `guardian-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [caseManagerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Case Manager", role: "TEACHER", email: `cm-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();
  const [providerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Provider", role: "THERAPIST", email: `provider-${crypto.randomUUID()}@test.local`, emailVerified: true, schoolId: school!.id }).returning();

  const [learnerUser] = await db.insert(users).values({ tenantId: tenant!.id, name: "Test Learner (user)", role: "LEARNER", email: `learner-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant!.id, userId: learnerUser!.id, parentId: guardianUser!.id, name: "Test Learner", gradeLevel: "5", schoolId: school!.id })
    .returning();

  await db.insert(learnerAccessGrants).values({
    tenantId: tenant!.id,
    learnerId: learner!.id,
    grantedBy: guardianUser!.id,
    userId: caseManagerUser!.id,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
    schoolId: school!.id,
  });
  await db.insert(learnerAccessGrants).values({
    tenantId: tenant!.id,
    learnerId: learner!.id,
    grantedBy: guardianUser!.id,
    userId: providerUser!.id,
    relationship: "district_therapist",
    invitationSource: "district",
    status: "ACCEPTED",
    schoolId: school!.id,
  });

  const guardianToken = await signJWT({ sub: guardianUser!.id, tenantId: tenant!.id, role: "PARENT" }, "30m");
  const caseManagerToken = await signJWT({ sub: caseManagerUser!.id, tenantId: tenant!.id, role: "CASE_MANAGER" }, "30m");
  const providerToken = await signJWT({ sub: providerUser!.id, tenantId: tenant!.id, role: "OCCUPATIONAL_THERAPIST" }, "30m");

  return {
    tenantId: tenant!.id,
    schoolId: school!.id,
    learnerId: learner!.id,
    guardian: { id: guardianUser!.id, token: guardianToken },
    caseManager: { id: caseManagerUser!.id, token: caseManagerToken },
    provider: { id: providerUser!.id, token: providerToken },
  };
}

/** POST /api/iep/plans, then POST .../versions — returns both ids. */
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
