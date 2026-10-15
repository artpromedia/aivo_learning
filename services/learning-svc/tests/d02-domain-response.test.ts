/**
 * D02/D03 domain responses — real-Postgres test (P5). An answer carrying a
 * domainResponse for a schema with no scorer stays UNSCORED:
 * validity 'unscored', reasonCode 'scorer_pending', countsTowardMastery
 * false — persisted, never graded, never marked wrong.
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

async function call(method: string, path: string, body: any, token: string) {
  const res = await app.inject({ method, url: path, headers: { authorization: `Bearer ${token}` }, payload: body });
  return { status: res.statusCode, body: res.json() };
}

test("domainResponse with no scorer → unscored / scorer_pending / not counted", { skip: SKIP }, async () => {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `d02-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `d02-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `d02-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "4" } as any).returning();
  const { brainStates, learnerProfiles } = await import("@aivo/db");
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id,
    masteryLevels: { math: 0.62 }, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  const prep = await call("POST", "/api/learning/lesson-shell/prepare", { learnerId: learner.id, tutorSlug: "nova" }, token);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId ?? prep.body.session?.id;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  // The served lesson lives on the session row (prepare's wire may be a
  // resume envelope); read a scored step from the persisted shell.
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [srow] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const steps = (srow.sessionData as any).lessonShell.lesson.steps as any[];
  // Answer the step the server is currently expecting (step_out_of_order otherwise).
  const currentIndex = (srow.sessionData as any).lessonShell.stepIndex ?? 0;
  const step = steps[currentIndex] ?? steps.find((s) => ["mcq", "order", "speak", "draw", "type", "choice", "check"].includes(s.kind)) ?? steps[0];
  const ans = await call("POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: { choiceIndex: 0 },
    hintsUsed: 0,
    clientEventId: `d02-${randomUUID()}`,
    domainResponse: { schema: "LING-W@v1", value: { text: "hola" } },
  }, token);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.validity, "unscored");
  assert.equal(ans.body.reasonCode, "scorer_pending");
  assert.equal(ans.body.countsTowardMastery, false);
});
