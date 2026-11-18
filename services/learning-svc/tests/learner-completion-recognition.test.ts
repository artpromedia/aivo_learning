import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initKeys, signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";
import { LearnerRecognitionProjectionSchema, deriveCompletionId } from "@aivo/tutor-surface-protocol";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { learnerMasteryStatus } from "../src/services/learner-completion-projection.js";

process.env.NODE_ENV = "test";
const SKIP = dbSuiteSkip();
let app: any, engagement: any, db: any, schema: any, orm: any;
let transportMode = "ok";
const echoes: any[] = [];
const realFetch = globalThis.fetch;

before(async () => {
  if (SKIP) return;
  await initKeys();
  schema = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = schema.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  const { buildApp: buildEngagement } = await import("../../engagement-svc/src/index.js");
  app = await buildApp();
  engagement = await buildEngagement(db);
  globalThis.fetch = (async (url: any, init: any) => {
    if (!String(url).endsWith("/api/engagement/internal/lesson-completed")) return new Response("{}", { status: 503 });
    const payload = JSON.parse(init.body);
    echoes.push(payload);
    if (transportMode === "failure") return new Response("{}", { status: 503 });
    if (transportMode === "timeout") return new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Timed out", "AbortError")), { once: true });
    });
    if (transportMode === "invalid" || transportMode === "foreign") return new Response(JSON.stringify({
      recognitionGrant: { completionId: transportMode === "foreign" ? randomUUID() : payload.completionId,
        grantedAt: new Date().toISOString(), effortStars: transportMode === "invalid" ? 99 : 3, earnedCardIds: [], avatarUnlockIds: [] },
    }), { status: 200, headers: { "content-type": "application/json" } });
    const response = await engagement.inject({ method: "POST", url: "/api/engagement/internal/lesson-completed", headers: init.headers, payload });
    return new Response(response.body, { status: response.statusCode, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  await app?.close();
  await engagement?.close();
  if (db) await schema.closeDb(db);
});

async function family() {
  const suffix = randomUUID();
  const [tenant] = await db.insert(schema.tenants).values({ name: suffix, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(schema.users).values({ tenantId: tenant.id, name: "Parent", role: "PARENT", email: `p-${suffix}@test.local` }).returning();
  const [user] = await db.insert(schema.users).values({ tenantId: tenant.id, name: "Learner", role: "LEARNER", email: `l-${suffix}@test.local` }).returning();
  const [learner] = await db.insert(schema.learners).values({ tenantId: tenant.id, userId: user.id, parentId: parent.id, name: "Learner", gradeLevel: "3" }).returning();
  await db.insert(schema.brainStates).values({ tenantId: tenant.id, learnerId: learner.id, masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [], curriculumAlignment: { grade_band: "3" }, approvalStatus: "approved", version: 1 });
  await db.insert(schema.learnerProfiles).values({ tenantId: tenant.id, learnerId: learner.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 }, baselineCompletedAt: new Date() });
  await db.insert(schema.subscriptions).values({ tenantId: tenant.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 86400000 * 30) });
  return { tenantId: tenant.id, learnerId: learner.id, token: await signJWT({ sub: user.id, tenantId: tenant.id, role: "LEARNER" }) };
}

async function call(token: string, method: string, path: string, payload?: unknown) {
  const result = await app.inject({ method, url: `/api/learning/lesson-shell/${path}`, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: result.statusCode, body: result.json() };
}

async function row(sessionId: string) {
  const [session] = await db.select().from(schema.lessonSessions).where(orm.eq(schema.lessonSessions.id, sessionId));
  return session;
}

async function prepare(fam: Awaited<ReturnType<typeof family>>, answer = true) {
  const prepared = await call(fam.token, "POST", "prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
  assert.equal(prepared.body.status, "ready", JSON.stringify(prepared.body));
  const sessionId = prepared.body.sessionId;
  if (answer) for (const step of (await row(sessionId)).sessionData.lessonShell.lesson.steps as Step[]) {
    const result = await call(fam.token, "POST", `${sessionId}/answer`, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: randomUUID() });
    assert.equal(result.status, 200, JSON.stringify(result.body));
  }
  return sessionId as string;
}

const complete = (fam: Awaited<ReturnType<typeof family>>, id: string) => call(fam.token, "POST", `${id}/complete`, {});
const recognition = (fam: Awaited<ReturnType<typeof family>>, id: string) => call(fam.token, "GET", `${id}/recognition`);

test("mastery status uses independent durable evidence, not stars or supported-only movement", () => {
  const outcome = { result: "correct", practice: "independent" } as any;
  assert.equal(learnerMasteryStatus({ masteryFrom: 20, masteryTo: 80 }, []), "practice-completed");
  assert.equal(learnerMasteryStatus({ masteryFrom: 20, masteryTo: 80 }, [{ ...outcome, practice: "guided" }]), "practice-completed");
  assert.equal(learnerMasteryStatus({ masteryFrom: 20, masteryTo: 80, masteryDerived: false }, [outcome]), "practice-completed");
  assert.equal(learnerMasteryStatus({ masteryFrom: 20 }, [outcome]), "pending");
  assert.equal(learnerMasteryStatus({ masteryFrom: 20, masteryTo: 80 }, [outcome]), "mastered");
  assert.equal(learnerMasteryStatus({ masteryFrom: 80, masteryTo: 20 }, [outcome]), "practice-completed");
});

test("completion echo grants a validated projection; replay and another device read the identical durable receipt", { skip: SKIP }, async () => {
  transportMode = "ok";
  const fam = await family();
  const sessionId = await prepare(fam);
  const result = await complete(fam, sessionId);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const projection = LearnerRecognitionProjectionSchema.parse(result.body.learnerRecognition);
  assert.equal(typeof projection.grant, "object");
  assert.equal(projection.receipt.completionId, deriveCompletionId(fam.tenantId, fam.learnerId, sessionId));
  assert.equal(projection.receipt.completedAt, (await row(sessionId)).completedAt.toISOString());
  assert.equal(projection.receipt.masteryStatus, "mastered");
  const [outbox] = await db.select().from(schema.adaptiveEventOutbox).where(orm.eq(schema.adaptiveEventOutbox.idempotencyKey, `lesson-completed:${sessionId}`));
  assert.equal(outbox.payload.completionId, projection.receipt.completionId);
  assert.equal(outbox.payload.masteryStatus, projection.receipt.masteryStatus);
  assert.deepEqual(echoes.at(-1), outbox.payload);
  for (const replay of await Promise.all([complete(fam, sessionId), complete(fam, sessionId), recognition(fam, sessionId)])) {
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.deepEqual(replay.body.learnerRecognition ?? replay.body, projection);
  }
});

for (const mode of ["failure", "timeout"]) test(`${mode} echo stays pending; real outbox drain makes GET granted without changing receipt`, { skip: SKIP }, async () => {
  transportMode = mode;
  const fam = await family();
  const sessionId = await prepare(fam);
  const result = await complete(fam, sessionId);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const pending = result.body.learnerRecognition;
  assert.equal(pending.grant, "pending");
  assert.equal(result.body.rewards, undefined);
  transportMode = "ok";
  const { learningOutboxDeliverer } = await import("../src/services/whole-learner-share.js");
  const drained = await schema.drainAdaptiveOutboxOnce(db, { sourceService: "learning-svc", idempotencyKeys: [`lesson-completed:${sessionId}`],
    deliver: learningOutboxDeliverer(db), log: { info() {}, warn() {}, error() {} } });
  assert.equal(drained.delivered, 1, JSON.stringify(drained));
  const read = await recognition(fam, sessionId);
  assert.equal(read.status, 200, JSON.stringify(read.body));
  assert.equal(typeof read.body.grant, "object");
  assert.deepEqual(read.body.receipt, pending.receipt);
  assert.deepEqual((await complete(fam, sessionId)).body.learnerRecognition, read.body);
});

for (const mode of ["invalid", "foreign"]) test(`${mode} echo grant is rejected, not rendered as an award`, { skip: SKIP }, async () => {
  transportMode = mode;
  const fam = await family();
  const result = await complete(fam, await prepare(fam));
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.learnerRecognition.grant, "pending");
});

test("quarantined completion is durably practice/ineligible, emits no award and never changes on replay", { skip: SKIP }, async () => {
  transportMode = "ok";
  const fam = await family();
  const sessionId = await prepare(fam);
  const session = await row(sessionId);
  const { servedContentVersion } = await import("../src/services/mastery-observation-contract.js");
  const steps = session.sessionData.lessonShell.lesson.steps;
  const sharedVersion = servedContentVersion(steps);
  steps[0] = { ...steps[0], prompt: `${steps[0].prompt} (${sessionId})` };
  await db.update(schema.lessonSessions).set({ sessionData: session.sessionData }).where(orm.eq(schema.lessonSessions.id, sessionId));
  const version = servedContentVersion(steps);
  assert.notEqual(version, sharedVersion);
  const [incident] = await db.insert(schema.learningCorrectionIncidents).values({ incidentKey: randomUUID(), kind: "wrong_answer_key", status: "identified",
    affectedRef: { contentVersion: version }, servingWindowStart: new Date(), reason: "test", openedBy: "test", openedByRole: "PLATFORM_ADMIN" }).returning();
  const [quarantine] = await db.insert(schema.contentServingQuarantines).values({ incidentId: incident.id, scopeKind: "content_version", scopeValue: version,
    status: "active", reason: "test", createdBy: "test", savedWorkPolicy: "keep_saved_work" }).returning();
  try {
    await prepare(await family(), false);
    const echoCount = echoes.length;
    const result = await complete(fam, sessionId);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const projection = result.body.learnerRecognition;
    assert.equal(projection.grant, "ineligible");
    assert.equal(projection.receipt.masteryStatus, "practice-completed");
    assert.equal(echoes.length, echoCount);
    assert.deepEqual((await recognition(fam, sessionId)).body, projection);
    assert.deepEqual((await complete(fam, sessionId)).body.learnerRecognition, projection);
    assert.deepEqual(await db.select().from(schema.learnerRecognitionGrants).where(orm.eq(schema.learnerRecognitionGrants.completionId, projection.receipt.completionId)), []);
    assert.deepEqual(await db.select().from(schema.adaptiveEventOutbox).where(orm.eq(schema.adaptiveEventOutbox.idempotencyKey, `lesson-completed:${sessionId}`)), []);
  } finally {
    await db.update(schema.contentServingQuarantines).set({ status: "lifted" }).where(orm.eq(schema.contentServingQuarantines.id, quarantine.id));
  }
});

test("legacy XP without grant is ineligible; missing/suppressed/old outbox cannot invent eligibility", { skip: SKIP }, async () => {
  const fam = await family();
  const sessionId = await prepare(fam);
  const completedAt = new Date("2026-01-01T12:00:00Z");
  await db.update(schema.lessonSessions).set({ status: "COMPLETED", completedAt }).where(orm.eq(schema.lessonSessions.id, sessionId));
  await db.insert(schema.xpEvents).values({ tenantId: fam.tenantId, learnerId: fam.learnerId, eventType: "lesson_completed", sourceSessionId: sessionId, xpAmount: 10 });
  const read = await recognition(fam, sessionId);
  assert.equal(read.status, 200);
  assert.equal(read.body.grant, "ineligible");
  assert.equal(read.body.receipt.completedAt, completedAt.toISOString());
  assert.deepEqual((await complete(fam, sessionId)).body.learnerRecognition, read.body);
  const suppressed = await prepare(fam);
  await db.update(schema.lessonSessions).set({ status: "COMPLETED", completedAt }).where(orm.eq(schema.lessonSessions.id, suppressed));
  assert.equal((await recognition(fam, suppressed)).body.grant, "ineligible");
  assert.equal((await db.select().from(schema.learnerRecognitionGrants).where(orm.eq(schema.learnerRecognitionGrants.learnerId, fam.learnerId))).length, 0);
});

test("nonterminal sessions have typed 409 and neither a receipt nor a grant; other learners cannot read them", { skip: SKIP }, async () => {
  const fam = await family();
  const sessionId = await prepare(fam, false);
  const read = await recognition(fam, sessionId);
  assert.equal(read.status, 409);
  assert.deepEqual(read.body, { error: "completion_not_committed", sessionId });
  const other = await family();
  assert.ok([403, 404].includes((await recognition(other, sessionId)).status));
  const [sibling] = await db.insert(schema.users).values({ tenantId: fam.tenantId, role: "LEARNER", name: "Sibling", email: `${randomUUID()}@test.local` }).returning();
  const siblingToken = await signJWT({ sub: sibling.id, tenantId: fam.tenantId, role: "LEARNER" });
  assert.ok([403, 404].includes((await call(siblingToken, "GET", `${sessionId}/recognition`)).status));
  assert.equal((await recognition(fam, randomUUID())).status, 404);
  assert.equal((await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}/recognition` })).statusCode, 401);
});

test("G3 governed classifier: sub-criterion 20->21, retained_learning, supported_practice, construct-preserving, and participation_only", async () => {
  const { deriveCompletionEvidenceOutcome } = await import("../src/services/learner-completion-projection.js");
  const soloOutcome = { stepId: "s1", result: "correct", practice: "independent", hintsUsed: 0 } as any;

  // 20 -> 21 sub-criterion estimate increase -> progress / practice-completed (never mastered)
  const subCriterion = deriveCompletionEvidenceOutcome({ masteryFrom: 20, masteryTo: 21 }, [soloOutcome]);
  assert.equal(subCriterion.evidenceOutcome, "progress");
  assert.equal(subCriterion.masteryStatus, "practice-completed");
  assert.equal(subCriterion.masteryCriterionMet, false);

  // Qualifying independent check meeting criterion -> mastered
  const mastered = deriveCompletionEvidenceOutcome(
    { masteryFrom: 40, masteryTo: 65 },
    [soloOutcome],
    {
      objectiveId: "3.NF.A.1",
      graphSkillId: "ccss-math.3.NF.A.1",
      targetSkillIds: ["ccss-math.3.NF.A.1"],
      totalTargetScoredSteps: 4,
      targetIndependentAttempted: 4,
      hasQualifyingCheck: true,
      targetMasteryOutcome: "mastered_independent",
      targetStandardTaught: true,
      alreadyMasteredBeforeSession: false,
    },
  );
  assert.equal(mastered.evidenceOutcome, "mastered");
  assert.equal(mastered.masteryStatus, "mastered");
  assert.equal(mastered.masteryCriterionMet, true);

  // Practicing an already-attained skill -> retained_learning (practice-completed on v1, no duplicate mastery card)
  const retained = deriveCompletionEvidenceOutcome(
    { masteryFrom: 82, masteryTo: 88 },
    [soloOutcome],
    {
      objectiveId: "3.NF.A.1",
      graphSkillId: "ccss-math.3.NF.A.1",
      targetSkillIds: ["ccss-math.3.NF.A.1"],
      totalTargetScoredSteps: 4,
      targetIndependentAttempted: 4,
      hasQualifyingCheck: true,
      targetMasteryOutcome: "mastered_independent",
      targetStandardTaught: true,
      alreadyMasteredBeforeSession: true,
    },
  );
  assert.equal(retained.evidenceOutcome, "retained_learning");
  assert.equal(retained.masteryStatus, "practice-completed");
  assert.equal(retained.masteryCriterionMet, true);

  // Assisted-only completion -> supported_practice
  const assisted = deriveCompletionEvidenceOutcome(
    { masteryFrom: 40, masteryTo: 78 },
    [{ ...soloOutcome, hintsUsed: 1 }],
    {
      totalTargetScoredSteps: 4,
      targetIndependentAttempted: 4,
      hasQualifyingCheck: false,
      targetMasteryOutcome: "mastered_with_support",
      targetHints: 1,
    },
  );
  assert.equal(assisted.evidenceOutcome, "supported_practice");
  assert.equal(assisted.masteryStatus, "practice-completed");

  // Construct-preserving accommodation -> still eligible for mastered
  const preserved = deriveCompletionEvidenceOutcome(
    { masteryFrom: 40, masteryTo: 65 },
    [soloOutcome],
    {
      accommodationTreatment: "construct_preserving",
      totalTargetScoredSteps: 4,
      targetIndependentAttempted: 4,
      hasQualifyingCheck: true,
      targetMasteryOutcome: "mastered_independent",
      targetStandardTaught: true,
    },
  );
  assert.equal(preserved.evidenceOutcome, "mastered");
  assert.equal(preserved.accommodationTreatment, "construct_preserving");

  // Unscored reflective / studio work -> participation_only
  const reflective = deriveCompletionEvidenceOutcome(
    { masteryFrom: 50, masteryTo: 50 },
    [],
    { practiceOnly: true, scoringMode: "unscored_reflective" },
  );
  assert.equal(reflective.evidenceOutcome, "participation_only");
  assert.equal(reflective.masteryStatus, "practice-completed");
});

test("G3 integration: schemaVersion=2 cross-device receipt, retained_learning on second mastery, assisted practice, construct-preserving accommodation, and retracted grant", { skip: SKIP }, async () => {
  const { LearnerRecognitionProjectionV2Schema } = await import("@aivo/tutor-surface-protocol");
  transportMode = "ok";
  const fam = await family();
  // Enable construct-preserving dyslexiaFont preference on the learner
  await db
    .insert(schema.learnerAccessibilityPrefs)
    .values({ learnerId: fam.learnerId, prefs: { dyslexiaFont: true, highContrast: false } })
    .onConflictDoNothing();

  // 1. First qualifying check -> mastered + card unlocked once + schemaVersion=2 valid
  const firstSessionId = await prepare(fam);
  const firstDone = await call(fam.token, "POST", `${firstSessionId}/complete`, {});
  assert.equal(firstDone.status, 200, JSON.stringify(firstDone.body));
  LearnerRecognitionProjectionSchema.parse(firstDone.body.learnerRecognition);
  const v2First = LearnerRecognitionProjectionV2Schema.parse(firstDone.body.learnerRecognitionV2);
  assert.equal(v2First.receipt.evidenceOutcome, "mastered");
  assert.equal(v2First.receipt.accommodationTreatment, "construct_preserving");
  assert.equal(v2First.receipt.masteryCardEligible, true);
  assert.equal(typeof v2First.grant, "object");
  if (typeof v2First.grant === "object") {
    assert.deepEqual(v2First.grant.earnedCardIds, ["unit-fractions"]);
  }
  const v2CrossDevice = await call(fam.token, "GET", `${firstSessionId}/recognition?schemaVersion=2`);
  assert.equal(v2CrossDevice.status, 200);
  assert.deepEqual(v2CrossDevice.body, v2First);

  // 2. Practicing the already-attained skill -> retained_learning, effort stars granted, no duplicate mastery card
  const secondSessionId = await prepare(fam);
  const secondDone = await call(fam.token, "POST", `${secondSessionId}/complete`, {});
  assert.equal(secondDone.status, 200, JSON.stringify(secondDone.body));
  const v2Second = LearnerRecognitionProjectionV2Schema.parse(secondDone.body.learnerRecognitionV2);
  assert.equal(v2Second.receipt.evidenceOutcome, "retained_learning");
  assert.equal(v2Second.receipt.masteryCardEligible, false);
  assert.equal(typeof v2Second.grant, "object");
  if (typeof v2Second.grant === "object") {
    assert.ok(v2Second.grant.effortStars >= 1);
    assert.deepEqual(v2Second.grant.earnedCardIds, []);
  }

  // 3. Assisted completion (with hints) -> supported_practice, effort stars granted, no mastery card
  const famAssisted = await family();
  const assistedPrepared = await call(famAssisted.token, "POST", "prepare", { learnerId: famAssisted.learnerId, tutorSlug: "nova", startFresh: true });
  const assistedId = assistedPrepared.body.sessionId as string;
  for (const step of (await row(assistedId)).sessionData.lessonShell.lesson.steps as Step[]) {
    const res = await call(famAssisted.token, "POST", `${assistedId}/answer`, {
      stepId: step.id,
      response: correctAnswerFor(step),
      hintsUsed: step.isCheck ? 1 : 0,
      inputMode: "tap",
      clientEventId: randomUUID(),
    });
    assert.equal(res.status, 200);
  }
  const assistedDone = await call(famAssisted.token, "POST", `${assistedId}/complete`, {});
  assert.equal(assistedDone.status, 200);
  const v2Assisted = LearnerRecognitionProjectionV2Schema.parse(assistedDone.body.learnerRecognitionV2);
  assert.equal(v2Assisted.receipt.evidenceOutcome, "supported_practice");
  assert.equal(v2Assisted.receipt.masteryCardEligible, false);
  assert.equal(typeof v2Assisted.grant, "object");
  if (typeof v2Assisted.grant === "object") {
    assert.ok(v2Assisted.grant.effortStars >= 1);
    assert.deepEqual(v2Assisted.grant.earnedCardIds, []);
  }

  // 4. Retracted grant -> recognition re-read reports grant: "ineligible"
  await db
    .update(schema.learnerRecognitionGrants)
    .set({ retractedAt: new Date(), retractionReason: "wrong_answer_key", retractionIncidentId: "inc-test-1" })
    .where(orm.eq(schema.learnerRecognitionGrants.completionId, v2First.receipt.completionId));
  const afterRetract = await call(fam.token, "GET", `${firstSessionId}/recognition?schemaVersion=2`);
  assert.equal(afterRetract.status, 200);
  assert.equal(afterRetract.body.grant, "ineligible");
});

