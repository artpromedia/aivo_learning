/**
 * B6.7 (Gate B, regulation-supports delivery) against a real Postgres, on
 * the same harness as pv-supports.integration.test.ts:
 *
 *   1. a confirmed first_then / visual_timer meets a client that does not
 *      declare it (an app built before the widgets) → recoverable
 *      `support_unavailable`, no session: never a lesson without the support;
 *   2. a client that declares both is served `firstThen` / `visualTimer`;
 *   3. a learner without these supports is untouched on the same older app.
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

async function seedFamily(opts: { brainAccommodations?: string[]; grade?: string } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `pv-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "PV Parent", email: `pv-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "PV Learner", email: `pv-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "PV Learner", gradeLevel: opts.grade ?? "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: opts.brainAccommodations ?? [],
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
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const learnerToken = await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken, learnerToken };
}

async function approveRevision(fam: Family, version: number, accommodations: Array<{ accommodation: string; required: boolean; source?: string }>) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      profileVersion: version,
      enrolledGrade: "3",
      targetCurriculumGrade: "3",
      accessProfile: {},
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations,
    } as any)
    .returning();
  return row;
}

async function call(fam: Family, method: string, url: string, payload?: unknown, token?: string) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token ?? fam.parentToken}` }, ...(payload !== undefined ? { payload } : {}) });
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

async function planRow(sessionId: string) {
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  return row;
}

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

const REGULATION = [
  { accommodation: "first_then", required: true, source: "iep" },
  { accommodation: "visual_timer", required: true, source: "parent" },
];

async function sessionCount(fam: Family): Promise<number> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  return Number((await db.select({ n: sql<number>`count(*)` }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId)))[0].n);
}

test("B6.7: an older app that does not declare the widgets is refused, with no session", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, REGULATION);
  const before = await sessionCount(fam);
  for (const extra of [{}, { clientCapabilities: { tts: true, audio_output: true } }]) {
    const r = await prepare(fam, extra);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, "support_unavailable", JSON.stringify(extra));
    assert.equal(r.body.sessionId, undefined);
    const readiness = r.body.supports.readiness;
    assert.equal(readiness.status, "blocked_recoverable");
    assert.ok(readiness.reasonCodes.includes("client_capability_missing"));
    assert.deepEqual(readiness.recoveryActions, ["retry", "save_and_exit"]);
    const states = r.body.supports.supports
      .filter((s: any) => s.key === "first_then" || s.key === "visual_timer")
      .map((s: any) => [s.key, s.level, s.state]);
    assert.deepEqual(states.sort(), [
      ["first_then", "required", "unavailable"],
      ["visual_timer", "required", "unavailable"],
    ]);
    // Learner payload never carries authority or raw tokens.
    assert.equal(JSON.stringify(r.body.supports).includes("iep"), false);
  }
  // An adult attestation is no stand-in: the proposal names no equivalent.
  const attested = await prepare(fam, { clientCapabilities: {}, supportAttestations: ["first_then", "visual_timer"] });
  assert.equal(attested.body.status, "support_unavailable");
  assert.equal(await sessionCount(fam), before, "no half-served session");
});

test("B6.7: a client that declares both widgets is served them", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, REGULATION);
  const r = await prepare(fam, { clientCapabilities: { first_then: true, visual_timer: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, "ready");
  assert.equal(r.body.renderProfile.firstThen, true);
  assert.equal(r.body.renderProfile.visualTimer, true);
  assert.equal(r.body.supports.readiness.status, "ready");
  for (const key of ["first_then", "visual_timer"]) {
    const s = r.body.supports.supports.find((x: any) => x.key === key);
    assert.deepEqual({ level: s.level, state: s.state, verification: s.verification }, {
      level: "required",
      state: "available",
      verification: "client_declared",
    });
  }
  // One declared, one not: refused, naming the missing one.
  const half = await prepare(fam, { clientCapabilities: { first_then: true } });
  assert.equal(half.body.status, "support_unavailable");
  const missing = half.body.supports.supports.filter((s: any) => s.state === "unavailable").map((s: any) => s.key);
  assert.deepEqual(missing, ["visual_timer"]);
});

test("B6.7: a learner without these supports is untouched on an older app", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, [{ accommodation: "large_text", required: true, source: "iep" }]);
  const r = await prepare(fam, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, "ready");
  assert.equal("firstThen" in r.body.renderProfile, false);
  assert.equal("visualTimer" in r.body.renderProfile, false);
});
