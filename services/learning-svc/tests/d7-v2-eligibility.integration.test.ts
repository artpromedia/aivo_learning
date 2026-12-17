/**
 * D7 (Gate B, Learner Experience V2 eligibility & session pinning) against a
 * real Postgres, on the same harness as b67-regulation-supports.integration.test.ts:
 *
 *   1. tenant flag on + client declares BOTH learner_experience_v2: true and
 *      supported_activity_contract: "v2" → pinned "v2" with generated-activity/v2;
 *   2. tenant flag on + client declares neither key → fails closed to pinned "v1";
 *   3. tenant flag turned off mid-lesson → existing session stays pinned "v2";
 *   4. kill switch AIVO_KILL_LEARNER_EXPERIENCE_V2=true → pinned "v1".
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

interface Family {
  tenantId: string;
  learnerId: string;
  parentId: string;
  parentToken: string;
  learnerToken: string;
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily(opts: { v2Flag?: boolean; grade?: string } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, districtSettings } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `d7-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "D7 Parent", email: `d7-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "D7 Learner", email: `d7-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "D7 Learner", gradeLevel: opts.grade ?? "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: opts.grade ?? "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  if (opts.v2Flag !== undefined) {
    await db.insert(districtSettings).values({
      tenantId: t.id,
      featureOverrides: { learnerExperienceV2: opts.v2Flag },
    } as any);
  }
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const learnerToken = await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken, learnerToken };
}

async function setTenantV2Flag(tenantId: string, enabled: boolean) {
  const { districtSettings } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(districtSettings)
    .set({ featureOverrides: { learnerExperienceV2: enabled } } as any)
    .where(eq(districtSettings.tenantId, tenantId));
}

async function call(fam: Family, method: string, url: string, payload?: unknown, token?: string) {
  const res = await app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token ?? fam.learnerToken}` },
    ...(payload !== undefined ? { payload } : {}),
  });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

const prepare = (fam: Family, extra: Record<string, unknown> = {}, token?: string) =>
  call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", ...extra }, token);

async function sessionShell(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row?.sessionData as any)?.lessonShell ?? null;
}

before(async () => {
  if (SKIP) return;
  await boot();
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

const V2_CAPS = { learner_experience_v2: true, supported_activity_contract: "v2" };

test("D7-B2 (Postgres): tenant flag on + client declares both V2 keys pins v2 with generated-activity/v2", { skip: SKIP }, async () => {
  const fam = await seedFamily({ v2Flag: true });
  const res = await prepare(fam, { clientCapabilities: V2_CAPS });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, "ready");
  assert.ok(res.body.sessionId);

  const shell = await sessionShell(res.body.sessionId);
  assert.equal(shell?.experienceVersion, "v2");
  assert.equal(shell?.activityContractVersion, "generated-activity/v2");
});

test("D7-B2 (Postgres): tenant flag on + older client declaring neither key fails closed to v1", { skip: SKIP }, async () => {
  const fam = await seedFamily({ v2Flag: true });
  const res = await prepare(fam, { clientCapabilities: {} });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, "ready");
  assert.ok(res.body.sessionId);

  const shell = await sessionShell(res.body.sessionId);
  assert.equal(shell?.experienceVersion, "v1");
  assert.equal(shell?.activityContractVersion, "generated-activity/v1");
});

test("D7-B2 (Postgres): flipping tenant flag off mid-lesson keeps existing session pinned v2", { skip: SKIP }, async () => {
  const fam = await seedFamily({ v2Flag: true });
  const prep = await prepare(fam, { clientCapabilities: V2_CAPS });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  assert.ok(sessionId);

  // Flip the tenant flag OFF mid-lesson
  await setTenantV2Flag(fam.tenantId, false);

  const read = await call(fam, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(read.status, 200, JSON.stringify(read.body));
  const shell = await sessionShell(sessionId);
  assert.equal(shell?.experienceVersion, "v2");
  assert.equal(shell?.activityContractVersion, "generated-activity/v2");
});

test("D7-B2 (Postgres): kill switch AIVO_KILL_LEARNER_EXPERIENCE_V2=true forces v1 even with flag on and V2 client", { skip: SKIP }, async () => {
  const fam = await seedFamily({ v2Flag: true });
  const prev = process.env.AIVO_KILL_LEARNER_EXPERIENCE_V2;
  process.env.AIVO_KILL_LEARNER_EXPERIENCE_V2 = "true";
  try {
    const res = await prepare(fam, { clientCapabilities: V2_CAPS });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, "ready");
    const shell = await sessionShell(res.body.sessionId);
    assert.equal(shell?.experienceVersion, "v1");
    assert.equal(shell?.activityContractVersion, "generated-activity/v1");
  } finally {
    if (prev === undefined) delete process.env.AIVO_KILL_LEARNER_EXPERIENCE_V2;
    else process.env.AIVO_KILL_LEARNER_EXPERIENCE_V2 = prev;
  }
});
