/**
 * BX02 item 5 — placement probe, against the real prepare/complete routes:
 * a tutor whose subject the baseline could not measure (Pixel / coding — the
 * bank has 0 items) is NOT blocked. Its first lesson serves as a labelled
 * probe (lessonGoal.kind "probe", typed placementProbe payload) and the
 * completion writes delivery_levels.coding with source placement_probe.
 *
 * Pure band-rule cases run without a database; the route loop skips cleanly
 * when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  probeBandFromAccuracy,
  probeDeliveryLevel,
  placementProbeFor,
} from "../src/services/placement-probe.js";

const SKIP = dbSuiteSkip();

test("probeDeliveryLevel picks the tutor's nearest entry band at or below the enrolled grade", () => {
  assert.equal(probeDeliveryLevel(["K-2", "3", "K-2"], "3"), "3");
  assert.equal(probeDeliveryLevel(["K-2", "3", "K-2"], "7"), "3");
  assert.equal(probeDeliveryLevel(["K-2"], "7"), "K");
  assert.equal(probeDeliveryLevel(["6-8"], "3"), "6", "nothing at/below → the lowest available");
  assert.equal(probeDeliveryLevel([undefined, "nonsense"], "3"), null);
});

test("probeBandFromAccuracy: coarse, clamped, and refuses thin evidence", () => {
  const base = { templateGradeBand: "3-5", enrolledBand: "7" };
  assert.equal(probeBandFromAccuracy({ ...base, independentCorrect: 5, independentAttempted: 5 }), "5");
  assert.equal(probeBandFromAccuracy({ ...base, independentCorrect: 3, independentAttempted: 5 }), "3");
  assert.equal(probeBandFromAccuracy({ ...base, independentCorrect: 1, independentAttempted: 5 }), "2");
  // Fewer than 3 graded items decide nothing.
  assert.equal(probeBandFromAccuracy({ ...base, independentCorrect: 2, independentAttempted: 2 }), null);
  // The band never exceeds the enrolled grade, never sinks below K.
  assert.equal(probeBandFromAccuracy({ independentCorrect: 5, independentAttempted: 5, templateGradeBand: "9-12", enrolledBand: "7" }), "7");
  assert.equal(probeBandFromAccuracy({ independentCorrect: 0, independentAttempted: 5, templateGradeBand: "K-2", enrolledBand: "3" }), "K");
});

test("placementProbeFor fires only on status-marked backfills, in lesson mode", () => {
  const alignment = {
    delivery_levels: { coding: "3", math: "2", writing: "4", science: "3" },
    delivery_levels_status: {
      coding: "not_measured",
      math: "sufficient",
      writing: "provisional",
      science: "deferred",
    },
  };
  assert.deepEqual(placementProbeFor(alignment, "coding", "lesson"), { subjectKey: "coding", reason: "not_measured" });
  assert.equal(placementProbeFor(alignment, "math", "lesson"), null);
  assert.equal(placementProbeFor(alignment, "writing", "lesson"), null);
  assert.equal(placementProbeFor(alignment, "science", "lesson"), null);
  assert.equal(placementProbeFor(alignment, "coding", "homework"), null);
  assert.equal(placementProbeFor({}, "coding", "lesson"), null, "pre-BX02 learners (no status map) get no probe");
});

// ---------------------------------------------------------------------------
// Route loop (DB-backed)
// ---------------------------------------------------------------------------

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

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("Pixel (coding, 0 bank items) serves a labelled probe; completion requests placement consent for the band", { skip: SKIP }, async () => {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const grade = "3";
  // The alignment the BX02 finalizer writes for an unmeasured subject: the
  // enrolled-grade backfill, honestly labelled.
  const alignment = {
    grade_band: grade,
    delivery_level: grade,
    delivery_levels: { coding: grade },
    delivery_levels_status: { coding: "not_measured" },
  };
  const [t] = await db.insert(tenants).values({ name: `probe-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Probe Parent", email: `probe-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Probe Learner", email: `probe-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Probe Learner", gradeLevel: grade, curriculumAlignment: alignment } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, tutorSlug: "pixel", mode: "lesson", startFresh: true },
  });
  assert.equal(prep.statusCode, 200, prep.body);
  const body = prep.json();
  assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
  assert.equal(body.lessonGoal?.kind, "probe", "a probe serve claims no objective and no plain practice");
  assert.deepEqual(body.placementProbe, { subjectKey: "coding", reason: "not_measured", tutorSlug: "pixel" });
  const sessionId = body.sessionId as string;

  // Answer every step correctly (server answer keys).
  const { lessonSessions } = await import("@aivo/db");
  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const lesson = (row.sessionData as any).lessonShell.lesson;
  for (const step of lesson.steps) {
    const r = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/answer`,
      headers: { authorization: `Bearer ${token}` },
      payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `probe-${sessionId}-${step.id}` },
    });
    assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
  }
  const done = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });
  assert.equal(done.statusCode, 200, done.body);

  const [learnerNow] = await db.select({ curriculumAlignment: learners.curriculumAlignment }).from(learners).where(eq(learners.id, learner.id));
  const now = (learnerNow.curriculumAlignment ?? {}) as Record<string, any>;
  // J4 / D2: the band waits for consent — the slot keeps its backfill and a
  // pending marker stops the probe being served again.
  assert.equal(now.delivery_levels_status?.coding, "not_measured", JSON.stringify(now));
  assert.equal(now.delivery_levels?.coding, grade);
  const pending = now.placement_probe_pending?.coding;
  assert.equal(typeof pending?.band, "string", JSON.stringify(now));
  assert.equal(pending?.sessionId, sessionId);

  const { adaptiveEventOutbox } = await import("@aivo/db");
  const outbox = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, `placement_probe_consent:${sessionId}:coding`));
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].audience, "recommendation-svc");
  assert.equal(outbox[0].targetPath, "/api/recommendations/internal/placement-consent");
  assert.deepEqual((outbox[0].payload as any).probe, { subjectKey: "coding", band: pending.band, currentBand: grade, reason: "not_measured", sessionId });

  const again = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, tutorSlug: "pixel", mode: "lesson", startFresh: true },
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.notEqual(again.json().lessonGoal?.kind, "probe", "a probe waiting for consent is not served again");
});
