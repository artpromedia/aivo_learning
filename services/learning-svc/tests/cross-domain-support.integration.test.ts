/**
 * Cross-domain learning support through the REAL prepare / answer /
 * complete routes on real Postgres.
 *
 * Synthetic learners. Source history (earlier Sage sessions) is SEEDED as
 * completed lesson_sessions rows in the exact shape the runtime persists —
 * labelled FIXTURE below; the target lessons are real prepares. The only
 * reviewed relation is a FIXTURE: the shipped catalogue has none.
 *
 *   1. Same Nova target for two learners whose Sage evidence differs: the
 *      decoding-difficulty / strong-oral learner gets construct-safe
 *      read-aloud + chunking; the fluent reader gets nothing; both get the
 *      same template and the same steps (math placement untouched).
 *   2. A FIXTURE-reviewed reading→science strategy relation: Spark prepare
 *      inserts the bridge before guided work; the learner completes the
 *      lesson; ONE `learning.transfer_trial` outbox row carries the target
 *      check's outcome; recommendation-svc's owner intake folds it into a
 *      learner-scoped `transfer_hypothesis` finding; no reading skill
 *      appears in this session's mastery outbox (nothing copied).
 *   3. Retracted source evidence (F1 adjudication) removes the bridge.
 *   4. Gate OFF: no plan, no trial.
 *
 * Skipped without DATABASE_URL.
 */
import { randomUUID } from "node:crypto";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { TUTOR_KEY_TO_SKU } from "@aivo/billing-entitlements";
import { CROSS_DOMAIN_RELATIONS, type CrossDomainRelation } from "@aivo/pedagogy";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { setCrossDomainRelationsForTests } from "../src/services/cross-domain-support.js";
import { applyTransferTrial, parseTransferTrial } from "../../recommendation-svc/src/routes/internal-transfer-trials.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const GATE = "AIVO_FEATURE_CROSS_DOMAIN_SUPPORT";
const EXPLAINER_FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

let app: any;
let db: any;
let closeDb: any;
let reviewLock: ContentReviewLockHandle | undefined;
const saved: Record<string, string | undefined> = {};

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `xd-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Parent", email: `xd-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Learner", email: `xd-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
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
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function inject(fam: Family, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, ...(payload ? { payload } : {}) });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, step: Pick<Step, "id">, response: Record<string, unknown>, clientEventId: string, hintsUsed = 0) {
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId });
}

async function stuck(fam: Family, sessionId: string, step: Pick<Step, "id">, clientEventId: string) {
  const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/event`, { eventType: "hint_requested", stepId: step.id, clientEventId });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { accepted: boolean; support: { kind: string; text: string } | null };
}



/** FIXTURE: a reviewed reading→science strategy relation between skills with authored lessons. */
const FIXTURE_RELATION: CrossDomainRelation = {
  ...CROSS_DOMAIN_RELATIONS.find((r) => r.id === "XD-ELA-SCI-002")!,
  id: "FIXTURE-ELA-SCI",
  source: { skillId: "ccss.ela.3.rl.2", subject: "reading" },
  target: { skillId: "ngss.3-ls1-1", subject: "science" },
  review: {
    status: "reviewed",
    reviewer: { reviewerId: "FIXTURE-reviewer", role: "curriculum_reviewer", decidedAt: "2026-11-01T00:00:00.000Z", rubricVersion: "FIXTURE/1" },
    reviewBy: "2027-06-01",
  },
  bridge: {
    title: "Point to the proof — in science",
    learnerCue: "Let's use the point-to-the-proof steps we practised in reading.",
    modelChunks: ["In reading, the proof was a sentence in the story.", "In science, the proof is what we observed."],
  },
};

/** Synthetic consent: the canonical ledger row that authorizes runtime personalization. */
async function grantConsent(fam: Family) {
  const { consents } = await import("@aivo/db");
  await db.insert(consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: true, method: "FIXTURE", policyVersion: "FIXTURE" } as any);
}

/** FIXTURE per-step delivery records, as the client's support report writes them. */
async function seedDeliveryEvents(fam: Family, sessionId: string, stepIds: string[], state: string) {
  const { lessonShellEvents } = await import("@aivo/db");
  for (const stepId of stepIds) {
    await db.insert(lessonShellEvents).values({
      lessonSessionId: sessionId, tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "sage",
      eventType: "support_delivery_reported", stepId, payload: { supportKey: "read_aloud", state, claim: true, stale: false },
      clientEventId: `FIXTURE-${randomUUID()}`,
    } as any);
  }
}

/** FIXTURE source history: one completed Sage session in the persisted shape. */
async function seedSageSession(fam: Family, opts: { readAloud: boolean; correct: boolean; n: number }): Promise<string> {
  const { lessonSessions } = await import("@aivo/db");
  const steps = Array.from({ length: opts.n }, (_, i) => ({ id: `s${i}`, stage: "practice", kind: "mcq", prompt: "FIXTURE", hints: [] }));
  const now = new Date(Date.now() - 3600_000);
  const outcomes = steps.map((s) => ({
    stepId: s.id, kind: "mcq", stage: "practice", result: opts.correct ? "correct" : "incorrect",
    attempts: 1, hintsUsed: 0, masteryDelta: 0, starsDelta: 0, response: { choiceIndex: 0 }, isCheck: false,
    skillCode: "3.RL.2", answeredAt: now.toISOString(),
  }));
  const [row] = await db.insert(lessonSessions).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: TUTOR_KEY_TO_SKU.sage, subject: "reading", status: "COMPLETED",
    contentType: "LESSON", startedAt: new Date(now.getTime() - 600_000), completedAt: now, durationSeconds: 600,
    sessionData: { lessonShell: {
      tutorSlug: "sage", templateId: "FIXTURE-sage", graphSkillIds: ["ccss.ela.3.rl.2"],
      lesson: { skillCode: "3.RL.2", steps }, state: { outcomes },
      renderProfile: { readAloudAuto: opts.readAloud },
    } },
  } as any).returning();
  return row.id as string;
}

async function storedRow(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return row as any;
}
async function outboxFor(sessionId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.aggregateId, sessionId))) as any[];
}
const prepare = (fam: Family, tutorSlug: string) =>
  inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug });

async function completeLesson(fam: Family, sessionId: string) {
  for (let guard = 0; guard < 40; guard++) {
    const row = await storedRow(sessionId);
    const shell = row.sessionData.lessonShell;
    if (shell.state.completedAt) break;
    const step: Step = shell.lesson.steps[shell.state.stepIndex];
    const response = (step.kind === "speak" ? { saidAloud: true } : correctAnswerFor(step) ?? { acknowledged: true }) as Record<string, unknown>;
    const r = await answer(fam, sessionId, step, response, `xd-${step.id}-${shell.state.attempts}`);
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body).slice(0, 300)}`);
  }
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
}

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  for (const k of [GATE, EXPLAINER_FLAG]) saved[k] = process.env[k];
  process.env[GATE] = "true";
  delete process.env[EXPLAINER_FLAG];
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    setCrossDomainRelationsForTests(null);
    await app?.close?.();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("same math target, different reading evidence: construct-safe access support differs, the math lesson does not", { skip: SKIP }, async () => {
  const decoder = await seedFamily();
  await grantConsent(decoder);
  await seedSageSession(decoder, { readAloud: false, correct: false, n: 3 }); // FIXTURE: decoding difficulty
  const heard = await seedSageSession(decoder, { readAloud: true, correct: true, n: 3 }); // FIXTURE: strong when heard
  await seedDeliveryEvents(decoder, heard, ["s0", "s1", "s2"], "presented");
  const fluent = await seedFamily();
  await grantConsent(fluent);
  await seedSageSession(fluent, { readAloud: false, correct: true, n: 4 }); // FIXTURE: fluent reader

  const [a, b] = await Promise.all([prepare(decoder, "nova"), prepare(fluent, "nova")]);
  assert.equal(a.body.status, "ready", JSON.stringify(a.body).slice(0, 300));
  assert.equal(b.body.status, "ready");
  const ra = await storedRow(a.body.sessionId);
  const rb = await storedRow(b.body.sessionId);
  // Math placement is governed independently: same template, same steps.
  assert.equal(ra.sessionData.lessonShell.templateId, rb.sessionData.lessonShell.templateId);
  assert.deepEqual(
    ra.sessionData.lessonShell.lesson.steps.map((s: Step) => s.id),
    rb.sessionData.lessonShell.lesson.steps.map((s: Step) => s.id),
  );
  const pa = ra.qualityGateResult.crossDomainPlan;
  const pb = rb.qualityGateResult.crossDomainPlan;
  assert.deepEqual(pa.target, pb.target);
  assert.deepEqual(pa.actions.map((x: any) => [x.kind, x.supports]), [["presentation_access", ["read_aloud", "chunking"]]]);
  assert.deepEqual(pb.actions, []);
  assert.equal(pa.creditPolicy, "none");
  // The served render profile carries the support; the fluent reader's does not change.
  assert.equal(a.body.renderProfile.readAloudAuto, true);
  assert.equal(a.body.renderProfile.chunking, true);
  assert.equal(ra.sessionData.lessonShell.renderProfile.readAloudAuto, true);
  // The shipped proposal names a different target; nothing unreviewed is served.
  assert.ok(pa.considered.every((c: any) => c.decision !== "applied"));
  // No raw source work on the wire.
  assert.ok(!JSON.stringify(a.body).includes("FIXTURE-sage"));
});

test("FIXTURE strategy relation: bridge modeled before guided work, target trial → Main Brain hypothesis, nothing copied", { skip: SKIP }, async () => {
  setCrossDomainRelationsForTests([FIXTURE_RELATION]);
  try {
    const fam = await seedFamily();
  await grantConsent(fam);
    await seedSageSession(fam, { readAloud: false, correct: true, n: 3 }); // FIXTURE: evidenced source skill
    const prep = await prepare(fam, "spark");
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body).slice(0, 300));
    const sessionId = prep.body.sessionId as string;
    const row = await storedRow(sessionId);
    const steps: Step[] = row.sessionData.lessonShell.lesson.steps;
    const bridgeAt = steps.findIndex((s) => s.id === "xd-FIXTURE-ELA-SCI");
    const guidedAt = steps.findIndex((s) => s.stage === "guided");
    assert.ok(bridgeAt >= 0 && bridgeAt === guidedAt - 1, `bridge before guided: ${steps.map((s) => s.id).join(",")}`);
    assert.equal(steps[bridgeAt]!.purpose, "teaching");
    const wire = prep.body.lesson as Lesson;
    assert.ok(wire.steps.some((s) => s.id === "xd-FIXTURE-ELA-SCI" && /point-to-the-proof/.test(s.prompt)));
    assert.equal(row.qualityGateResult.crossDomainPlan.actions[0].relationId, "FIXTURE-ELA-SCI");

    const done = await completeLesson(fam, sessionId);
    assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
    const rows = await outboxFor(sessionId);
    const trials = rows.filter((r) => r.eventType === "learning.transfer_trial");
    assert.equal(trials.length, 1, rows.map((r) => r.eventType).join(","));
    const t = trials[0];
    assert.equal(t.idempotencyKey, `transfer-trial:${sessionId}:FIXTURE-ELA-SCI`);
    assert.equal(t.audience, "recommendation-svc");
    assert.equal(t.payload.outcome, "independent_success");
    assert.equal(t.payload.targetSkillId, "ngss.3-ls1-1");
    // Completing again does not add a second trial.
    await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
    assert.equal((await outboxFor(sessionId)).filter((r) => r.eventType === "learning.transfer_trial").length, 1);
    // Nothing copied: this science session's evidence rows never name the reading skill.
    const evidenceRows = rows.filter((r) => r.eventType !== "learning.transfer_trial");
    assert.ok(evidenceRows.length > 0, "the science session emitted its own evidence");
    assert.ok(!JSON.stringify(evidenceRows.map((r) => r.payload)).includes("ccss.ela"), "no reading skill in the science evidence");

    // The owner intake accepts the outbox payload as-is and keeps a learner-scoped hypothesis.
    const parsed = parseTransferTrial(t.payload);
    assert.equal(typeof parsed, "object", String(parsed));
    const folded = await applyTransferTrial(db, parsed as never);
    assert.deepEqual({ applied: folded.applied, status: (folded as any).status }, { applied: true, status: "supported_provisional" });
    const replay = await applyTransferTrial(db, parsed as never);
    assert.equal(replay.applied, false);

  } finally {
    setCrossDomainRelationsForTests(null);
  }
});

test("retracted source evidence removes the bridge", { skip: SKIP }, async () => {
  setCrossDomainRelationsForTests([FIXTURE_RELATION]);
  try {
    const fam = await seedFamily();
  await grantConsent(fam);
    const src = await seedSageSession(fam, { readAloud: false, correct: true, n: 3 });
    const { learningCorrectionIncidents, evidenceAdjudications } = await import("@aivo/db");
    const [incident] = await db.insert(learningCorrectionIncidents).values({
      incidentKey: `FIXTURE-${randomUUID()}`, kind: "content_version", affectedRef: {}, servingWindowStart: new Date(),
      reason: "FIXTURE: retract synthetic source answers", openedBy: "fixture", openedByRole: "platform_admin",
    } as any).returning();
    for (const stepId of ["s0", "s1"]) {
      await db.insert(evidenceAdjudications).values({
        incidentId: incident.id, tenantId: fam.tenantId, learnerId: fam.learnerId, evidenceKind: "lesson_step",
        evidenceRef: `${src}:${stepId}`, adjudication: "retract", reason: "FIXTURE", actorId: "fixture", actorRole: "platform_admin", authority: "platform_admin",
      } as any);
    }
    const prep = await prepare(fam, "spark");
    assert.equal(prep.body.status, "ready");
    const row = await storedRow(prep.body.sessionId);
    assert.ok(!row.sessionData.lessonShell.lesson.steps.some((s: Step) => s.id === "xd-FIXTURE-ELA-SCI"));
    assert.deepEqual(row.qualityGateResult.crossDomainPlan.considered, [{ relationId: "FIXTURE-ELA-SCI", decision: "source_evidence_insufficient" }]);
  } finally {
    setCrossDomainRelationsForTests(null);
  }
});

test("gate OFF: no cross-domain plan, no bridge, no trial", { skip: SKIP }, async () => {
  process.env[GATE] = "false";
  setCrossDomainRelationsForTests([FIXTURE_RELATION]);
  try {
    const fam = await seedFamily();
  await grantConsent(fam);
    await seedSageSession(fam, { readAloud: false, correct: true, n: 3 });
    const prep = await prepare(fam, "spark");
    assert.equal(prep.body.status, "ready");
    const row = await storedRow(prep.body.sessionId);
    assert.equal(row.qualityGateResult?.crossDomainPlan, undefined);
    assert.ok(!row.sessionData.lessonShell.lesson.steps.some((s: Step) => s.id.startsWith("xd-")));
  } finally {
    process.env[GATE] = "true";
    setCrossDomainRelationsForTests(null);
  }
});
