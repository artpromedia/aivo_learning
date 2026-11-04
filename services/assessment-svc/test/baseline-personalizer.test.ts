/**
 * LLM personalization of the adaptive baseline (baselineLlmPersonalization).
 *
 * Pure units: generated-question validation, blueprint mapping (difficulty
 * anchoring, ai- id namespace, answer-key preservation), and pool composition
 * (bank-subject scoping, per-subject top-up, dedupe).
 *
 * DB-backed (skips without DATABASE_URL): personalizeBaselineSnapshot serves
 * a generated pool when a parent assessment + ai-svc exist, and returns null
 * (bank fallback) when either is missing or generation fails. End-to-end:
 * /api/baseline/start serves ai- items whose render payload leaks nothing,
 * respond scores against the generated key, and the personalized pool
 * survives the respond-time snapshot rebuild (the regression this guards:
 * a generated pool that respond/finalize cannot rebuild from bankParams).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MIN_GENERATED_QUESTIONS,
  composePersonalizedPool,
  mapGeneratedToScored,
  personalizeBaselineSnapshot,
  validateGeneratedQuestion,
  type GeneratedQuestion,
} from "../src/services/baseline-personalizer.js";
import { buildBaselineSnapshot } from "../src/services/baseline-bank-provider.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP_DB = dbSuiteSkip();

const q = (over: Partial<GeneratedQuestion> = {}): GeneratedQuestion => ({
  id: "m1",
  subject: "math",
  questionText: "A box has 6 rows of 4 crayons. How many crayons in total?",
  options: [
    { value: "a", label: "10" },
    { value: "b", label: "18" },
    { value: "c", label: "24" },
    { value: "d", label: "64" },
  ],
  correctAnswer: "c",
  difficulty: 1,
  ...over,
});

test("validateGeneratedQuestion enforces the output contract", () => {
  assert.equal(validateGeneratedQuestion(q()), true);
  assert.equal(validateGeneratedQuestion(null), false);
  assert.equal(validateGeneratedQuestion(q({ questionText: "  " })), false);
  assert.equal(validateGeneratedQuestion(q({ correctAnswer: "z" })), false, "key must be an option");
  assert.equal(
    validateGeneratedQuestion(
      q({ options: [{ value: "a", label: "10" }, { value: "a", label: "18" }] }),
    ),
    false,
    "duplicate option values",
  );
  assert.equal(validateGeneratedQuestion(q({ options: [{ value: "a", label: "10" }] })), false, "needs >= 2 options");
});

test("mapGeneratedToScored anchors difficulty to the blueprint and namespaces ids", () => {
  const easy = mapGeneratedToScored(q({ difficulty: 1 }), "3");
  const moderate = mapGeneratedToScored(q({ id: "m2", difficulty: 2 }), "3");
  assert.equal(easy.baseline.id, "ai-m1");
  assert.ok(easy.baseline.difficulty < moderate.baseline.difficulty, "easy < moderate");
  assert.equal(easy.answerKey, "c");
  assert.equal(easy.choices.length, 4);
  // Skill-anchored items use the same grade-band proxy as the bank: a grade-5
  // skill is harder for a grade-3 learner than a grade-3 skill.
  const g5 = mapGeneratedToScored(q({ id: "m3", skillId: "MATH.5.multiplication" }), "3");
  const g3 = mapGeneratedToScored(q({ id: "m4", skillId: "MATH.3.multiplication" }), "3");
  assert.ok(g5.baseline.difficulty > g3.baseline.difficulty, "grade-band proxy applies");
  // Reading-heavy subjects carry the reading modality; others stay visual.
  assert.deepEqual(mapGeneratedToScored(q({ id: "e1", subject: "ela" }), "3").baseline.modalities, ["reading"]);
  assert.deepEqual(easy.baseline.modalities, ["visual"]);
});

test("composePersonalizedPool scopes to bank subjects and tops up coverage", () => {
  const bank = buildBaselineSnapshot({ learnerId: "learner-compose", gradeBand: "3", countPerSubject: 4 });
  const bankSubjects = new Set(bank.items.map((i) => i.baseline.subjectId));
  const [subjectA] = [...bankSubjects];

  const aiItems = [
    mapGeneratedToScored(q({ id: "a1", subject: subjectA! }), "3"),
    mapGeneratedToScored(q({ id: "a1", subject: subjectA! }), "3"), // duplicate id → dropped
    mapGeneratedToScored(q({ id: "x1", subject: "not-a-bank-subject" }), "3"), // outside blueprint → dropped
  ];
  const { items, bankTopUpCount } = composePersonalizedPool(aiItems, bank);

  const ids = items.map((i) => i.baseline.id);
  assert.equal(ids.filter((id) => id === "ai-a1").length, 1, "deduped");
  assert.ok(!ids.includes("ai-x1"), "unmeasured subject excluded");
  // Every bank subject keeps at least its bank-level coverage.
  for (const s of bankSubjects) {
    const count = items.filter((i) => i.baseline.subjectId === s).length;
    const bankCount = bank.items.filter((i) => i.baseline.subjectId === s).length;
    assert.ok(count >= bankCount, `${s}: ${count} >= ${bankCount}`);
  }
  assert.ok(bankTopUpCount > 0, "under-filled subjects topped up from the bank");
});

// ── DB-backed ──────────────────────────────────────────────────────────────

async function seedLearner(db: any, withParentAssessment: boolean) {
  const { tenants, users, learners, parentAssessments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [t] = await db.insert(tenants).values({ name: `bp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Parent", role: "PARENT", email: `bp-parent-${stamp}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `bp-kid-${stamp}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid", gradeLevel: "3" } as any)
    .returning();
  if (withParentAssessment) {
    // Requirement-grade canonical row (ADR 0014): completed + access trio +
    // primary-parent respondent, so the care-team readiness start gate
    // evaluates canStart=true for these runs.
    await db.insert(parentAssessments).values({
      tenantId: t.id,
      learnerId: learner.id,
      submittedBy: parent.id,
      submitterRelationship: "parent",
      verifiedEducationDecisionAuthority: true,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      attentionSpan: "medium",
      diagnoses: [],
      responses: { interests: ["dinosaurs", "space"] },
      completedAt: new Date(),
    } as any);
  }
  return { tenant: t, parent, learner };
}

async function cleanup(db: any, tenantId: string) {
  const {
    tenants,
    users,
    learners,
    parentAssessments,
    adaptiveBaselineSessions,
    baselineGeneratedItems,
    baselineItemAudits,
    baselineReadinessSnapshots,
    baselineRequirementSets,
    adaptiveEventOutbox,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    await db.delete(baselineItemAudits).where(eq(baselineItemAudits.tenantId, tenantId));
  } catch {
    /* audits table optional in some branches */
  }
  // Readiness snapshots reference sessions + requirement sets (no cascade);
  // requirement rows + evidence links cascade from their set.
  await db
    .delete(baselineReadinessSnapshots)
    .where(eq(baselineReadinessSnapshots.tenantId, tenantId));
  // Frozen serving instances FK-reference sessions (ADR 0014 Decision 5).
  await db.delete(baselineGeneratedItems).where(eq(baselineGeneratedItems.tenantId, tenantId));
  await db.delete(adaptiveBaselineSessions).where(eq(adaptiveBaselineSessions.tenantId, tenantId));
  await db.delete(baselineRequirementSets).where(eq(baselineRequirementSets.tenantId, tenantId));
  await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, tenantId));
  await db.delete(parentAssessments).where(eq(parentAssessments.tenantId, tenantId));
  await db.delete(learners).where(eq(learners.tenantId, tenantId));
  await db.delete(users).where(eq(users.tenantId, tenantId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
}

// These suites exercise personalization, not responsible-AI: the gate's
// fail-closed behaviour (SEC-3) is covered by baseline-safety-gate.test.ts.
// The harness runs no responsible-ai-svc, so state the explicit operator
// kill-switch (an UNSET flag now means guardrails ON).
process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "false";

/** A fetch stub returning per-bank-subject generated questions. */
function aiStub(bankSubjects: string[], perSubject: number): typeof fetch {
  const questions = bankSubjects.flatMap((s, si) =>
    Array.from({ length: perSubject }, (_, i) => ({
      id: `${s}-${i + 1}`,
      subject: s,
      questionText: `Personalized ${s} question ${i + 1} about dinosaurs`,
      options: [
        { value: "a", label: "One" },
        { value: "b", label: "Two" },
        { value: "c", label: "Three" },
        { value: "d", label: "Four" },
      ],
      correctAnswer: ["a", "b", "c", "d"][(si + i) % 4],
      difficulty: (i % 2) + 1,
    })),
  );
  return (async () =>
    new Response(JSON.stringify({ questions, model: "stub-model-1" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as unknown as typeof fetch;
}

test("personalizeBaselineSnapshot: generated pool with provenance; null without a parent assessment", { skip: SKIP_DB }, async () => {
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const prevUrl = process.env.AI_SVC_URL;
  process.env.AI_SVC_URL = "http://ai-stub.local";
  const { tenant, learner } = await seedLearner(db, true);
  const { tenant: bareTenant, learner: bareLearner } = await seedLearner(db, false);
  try {
    const bank = buildBaselineSnapshot({ learnerId: learner.id, gradeBand: "3", countPerSubject: 6 });
    const subjects = [...new Set(bank.items.map((i) => i.baseline.subjectId!))];

    const result = await personalizeBaselineSnapshot(db, {
      learner: { id: learner.id, tenantId: tenant.id, gradeLevel: "3", functioningLevel: "STANDARD" },
      bankSnapshot: bank,
      fetchImpl: aiStub(subjects, 3),
    });
    assert.ok(result, "personalization succeeded");
    assert.equal(result.snapshot.bankId, "baseline-llm-personalized");
    assert.ok(result.provenance.aiItemCount >= MIN_GENERATED_QUESTIONS);
    assert.ok(result.provenance.bankTopUpCount > 0, "3/subject generated vs 6/subject bank → top-up");
    assert.equal(result.provenance.model, "stub-model-1");
    const aiIds = result.snapshot.items.filter((i) => i.baseline.id.startsWith("ai-"));
    assert.ok(aiIds.length >= MIN_GENERATED_QUESTIONS, "pool is personalized");

    // No parent assessment → nothing to personalize from → bank fallback.
    const none = await personalizeBaselineSnapshot(db, {
      learner: { id: bareLearner.id, tenantId: bareTenant.id, gradeLevel: "3", functioningLevel: "STANDARD" },
      bankSnapshot: bank,
      fetchImpl: aiStub(subjects, 3),
    });
    assert.equal(none, null);

    // ai-svc down → null (bank fallback), never a throw.
    const down = await personalizeBaselineSnapshot(db, {
      learner: { id: learner.id, tenantId: tenant.id, gradeLevel: "3", functioningLevel: "STANDARD" },
      bankSnapshot: bank,
      fetchImpl: (async () => {
        throw new Error("ECONNREFUSED");
      }) as unknown as typeof fetch,
    });
    assert.equal(down, null);
  } finally {
    process.env.AI_SVC_URL = prevUrl;
    if (prevUrl === undefined) delete process.env.AI_SVC_URL;
    await cleanup(db, tenant.id);
    await cleanup(db, bareTenant.id);
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("e2e: personalized pool is HELD (uncalibrated) — serving and theta stay on the reviewed bank", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerBaselineRunRoutes } = await import("../src/routes/baseline-run.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const { tenant, parent, learner } = await seedLearner(db, true);

  // Live ai-svc stub — the personalizer calls global fetch on AI_SVC_URL.
  const bank = buildBaselineSnapshot({ learnerId: learner.id, gradeBand: "3", countPerSubject: 6 });
  const subjects = [...new Set(bank.items.map((i) => i.baseline.subjectId!))];
  const ai = Fastify({ logger: false });
  ai.post("/api/ai/generate-baseline", async () => {
    const res = await (aiStub(subjects, 6) as any)();
    return res.json();
  });
  await ai.listen({ port: 0, host: "127.0.0.1" });
  const aiPort = (ai.server.address() as any).port;
  const prevUrl = process.env.AI_SVC_URL;
  process.env.AI_SVC_URL = `http://127.0.0.1:${aiPort}`;
  // WS4: pool generation requires the explicit dev/test opt-in (never
  // available in production-like envs).
  const prevPoolEnv = process.env.AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL;
  process.env.AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL = "true";

  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBaselineRunRoutes(app);
  await app.ready();

  try {
    const token = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id }, "5m");
    const start = await app.inject({
      method: "POST",
      url: `/api/baseline/${learner.id}/start`,
      headers: { authorization: `Bearer ${token}` },
      payload: { accessPreferences: { responseMode: "touch", readAloud: "onRequest" } },
    });
    assert.equal(start.statusCode, 200, start.body);
    const startBody = start.json() as any;
    assert.equal(startBody.bank.bankId, "baseline-llm-personalized", "personalized pool pinned");
    // WS4 CONTRACT: the pool may HOLD generated items (for offline
    // calibration), but every SERVED item comes from the calibrated bank —
    // an uncalibrated ai-* item can never serve and can never move theta.
    assert.ok(
      !String(startBody.item.servedActivityId ?? "").startsWith("ai-"),
      `uncalibrated item served: ${startBody.item.servedActivityId}`,
    );
    // Session-level disclosure: scored measurement source is the reviewed
    // bank even though a generated pool exists.
    assert.equal(startBody.personalization?.scoredSource, "reviewed_bank");
    assert.ok(startBody.personalization?.uncalibratedExcludedFromTheta >= MIN_GENERATED_QUESTIONS);
    const { adaptiveBaselineSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [sessionRow] = await db
      .select({ state: adaptiveBaselineSessions.state })
      .from(adaptiveBaselineSessions)
      .where(eq(adaptiveBaselineSessions.id, startBody.sessionId));
    const sessionState = sessionRow.state as any;
    assert.ok(sessionState.generatedBank, "session carries the personalized pool");
    const aiPoolItems = sessionState.generatedBank.items.filter((i: any) =>
      String(i.baseline?.id ?? "").startsWith("ai-"),
    );
    assert.ok(aiPoolItems.length >= MIN_GENERATED_QUESTIONS, `pool holds ${aiPoolItems.length} generated items`);
    // Every generated pool member is marked uncalibrated (theta-excluded).
    for (const item of aiPoolItems) {
      assert.equal(item.uncalibrated, true, `generated item ${item.baseline.id} not flagged uncalibrated`);
    }
    assert.equal(sessionState.personalization?.source, "llm_personalized");
    assert.equal(sessionState.personalization?.scoredEligible, false);
    // Render safety: the served item must not leak psychometrics or the key.
    for (const k of ["difficulty", "discrimination", "answerKey", "skillId", "subjectId"]) {
      assert.ok(!(k in startBody.item), `render leak: ${k}`);
    }

    // Respond — a fresh request, so the snapshot is REBUILT from the session
    // state (the personalized pool cannot come from bankParams).
    const respond = await app.inject({
      method: "POST",
      url: `/api/baseline/${learner.id}/respond`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        sessionId: startBody.sessionId,
        servedActivityId: startBody.item.servedActivityId,
        // Frozen-instance echo (ADR 0014 Decision 5).
        ...(startBody.item.servedItemId ? { servedItemId: startBody.item.servedItemId } : {}),
        response: startBody.item.choices[0].id,
        responseTimeMs: 1200,
      },
    });
    assert.equal(respond.statusCode, 200, respond.body);
    const respondBody = respond.json() as any;
    assert.equal(typeof respondBody.itemsAnswered, "number");
    assert.ok(respondBody.item === null || typeof respondBody.item.prompt === "string");

    // Resume path (start again) re-serves from the SAME personalized pool.
    const resume = await app.inject({
      method: "POST",
      url: `/api/baseline/${learner.id}/start`,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(resume.statusCode, 200, resume.body);
    const resumeBody = resume.json() as any;
    assert.equal(resumeBody.resumed, true);
    assert.equal(resumeBody.bank.bankId, "baseline-llm-personalized");
  } finally {
    process.env.AI_SVC_URL = prevUrl;
    if (prevUrl === undefined) delete process.env.AI_SVC_URL;
    process.env.AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL = prevPoolEnv;
    if (prevPoolEnv === undefined) delete process.env.AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL;
    await app.close();
    await ai.close();
    await cleanup(db, tenant.id);
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("e2e: flag OFF serves the reviewed bank unchanged", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerBaselineRunRoutes } = await import("../src/routes/baseline-run.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const { tenant, parent, learner } = await seedLearner(db, true);
  process.env.AIVO_FEATURE_BASELINE_LLM_PERSONALIZATION = "false";
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBaselineRunRoutes(app);
  await app.ready();
  try {
    const token = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id }, "5m");
    const start = await app.inject({
      method: "POST",
      url: `/api/baseline/${learner.id}/start`,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(start.statusCode, 200, start.body);
    const body = start.json() as any;
    assert.notEqual(body.bank.bankId, "baseline-llm-personalized");
    assert.ok(!body.item?.servedActivityId?.startsWith("ai-"), "bank item served");
  } finally {
    delete process.env.AIVO_FEATURE_BASELINE_LLM_PERSONALIZATION;
    await app.close();
    await cleanup(db, tenant.id);
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
