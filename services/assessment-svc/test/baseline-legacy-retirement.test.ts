/**
 * ADR 0014 Decision 5 — batch-LLM baseline retirement.
 *
 * The legacy batch generation entry points —
 *   GET  /api/assessments/learner/baseline/:learnerId
 *   POST /api/ai/generate-baseline
 * — answer 410 Gone unless AIVO_FEATURE_LEGACY_CLIENT_BASELINE is on. With
 * the flag ON they keep working AND stay behind the Wave-1 readiness gate
 * (the GET consults the same canonical resolver as the adaptive baseline).
 * The discovery status route REMAINS live in both states (it is the active
 * fallback experience, not a batch-LLM entry point).
 *
 * Skips cleanly without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let db: any;
let app: any;
let token = "";
let tenant: any;
let parent: any;
let learner: any;
let aiApp: any;
let envPrev: Record<string, string | undefined> = {};

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, parentAssessments } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  db = createDb(URL);

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  [tenant] = await db
    .insert(tenants)
    .values({ name: `blr-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "P", role: "PARENT", email: `blr-p-${stamp}@t.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "K", role: "LEARNER", email: `blr-k-${stamp}@t.local` } as any)
    .returning();
  [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "K",
      gradeLevel: "3",
    } as any)
    .returning();
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  // Requirement-grade parent assessment so the flag-ON path clears the
  // readiness gate and exercises the actual generation branch.
  await db.insert(parentAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    diagnoses: [],
    responses: {},
    completedAt: new Date(),
  } as any);

  // Fake ai-svc for the flag-ON proxy passthrough.
  aiApp = Fastify({ logger: false });
  aiApp.post("/api/ai/generate-baseline", async () => ({
    questions: [],
    subjects: [],
    model: "fake",
    note: "proxied",
  }));
  await aiApp.listen({ port: 0, host: "127.0.0.1" });
  envPrev = {
    AI_SVC_URL: process.env.AI_SVC_URL,
    AIVO_FEATURE_LEGACY_CLIENT_BASELINE: process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE,
  };
  process.env.AI_SVC_URL = `http://127.0.0.1:${(aiApp.server.address() as any).port}`;
  delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;

  // Imported AFTER AI_SVC_URL is set — the route module binds the URL at
  // import time (requireUrl).
  const { registerLearnerBaselineRoutes } = await import("../src/routes/learner-baseline.js");

  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerBaselineRoutes(app);
  await app.ready();
  token = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any, "10m");
});

after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(envPrev)) {
    if (v === undefined) delete (process.env as any)[k];
    else (process.env as any)[k] = v;
  }
  const {
    tenants,
    users,
    learners,
    parentAssessments,
    baselineReadinessSnapshots,
    baselineRequirementSets,
    adaptiveEventOutbox,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .delete(baselineReadinessSnapshots)
    .where(eq(baselineReadinessSnapshots.tenantId, tenant.id));
  await db.delete(baselineRequirementSets).where(eq(baselineRequirementSets.tenantId, tenant.id));
  await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, tenant.id));
  await db.delete(parentAssessments).where(eq(parentAssessments.tenantId, tenant.id));
  await db.delete(learners).where(eq(learners.tenantId, tenant.id));
  await db.delete(users).where(eq(users.tenantId, tenant.id));
  await db.delete(tenants).where(eq(tenants.id, tenant.id));
  await app?.close();
  await aiApp?.close();
  await (db as any)?.$client?.end?.({ timeout: 2 });
});

test("flag OFF: both batch-LLM entry points answer 410 Gone", { skip: SKIP }, async () => {
  delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;

  const get = await app.inject({
    method: "GET",
    url: `/api/assessments/learner/baseline/${learner.id}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(get.statusCode, 410, get.body);
  const getBody = get.json() as any;
  assert.equal(getBody.error, "gone");
  assert.equal(getBody.replacement, "/api/baseline/:learnerId");

  const post = await app.inject({
    method: "POST",
    url: "/api/ai/generate-baseline",
    headers: { authorization: `Bearer ${token}` },
    payload: { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learner.id },
  });
  assert.equal(post.statusCode, 410, post.body);
  assert.equal((post.json() as any).error, "gone");
});

test("flag OFF: the discovery status route (active fallback experience) stays live", { skip: SKIP }, async () => {
  delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/learner/discovery/${learner.id}/status`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.learnerId, learner.id);
  assert.equal(body.parentAssessmentCompleted, true);
});

test("flag ON: routes work AND stay behind the readiness gate", { skip: SKIP }, async () => {
  process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";
  try {
    // Readiness satisfied → the GET reaches generation (fake ai returns too
    // few questions → the curated-bank fallback envelope, which is a 200 —
    // the tested legacy behavior, not a 410).
    const get = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/baseline/${learner.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(get.statusCode, 200, get.body);
    const getBody = get.json() as any;
    assert.notEqual(getBody.error, "gone");

    // The proxy passes through to ai-svc.
    const post = await app.inject({
      method: "POST",
      url: "/api/ai/generate-baseline",
      headers: { authorization: `Bearer ${token}` },
      payload: { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learner.id },
    });
    assert.equal(post.statusCode, 200, post.body);
    assert.equal((post.json() as any).note, "proxied");

    // Wave-1 readiness gate still governs the flag-ON path: demand an
    // impossible extra requirement, then expect the typed 409.
    const { baselineRequirements, baselineRequirementSets } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    const [activeSet] = await db
      .select()
      .from(baselineRequirementSets)
      .where(
        and(
          eq(baselineRequirementSets.learnerId, learner.id),
          eq(baselineRequirementSets.status, "active"),
        ),
      );
    assert.ok(activeSet, "the readiness resolver provisioned an active set");
    await db.insert(baselineRequirements).values({
      requirementSetId: activeSet.id,
      learnerId: learner.id,
      evidenceType: "teacher_assessment",
      relationshipRole: "teacher",
      requirementScope: "role_any",
      required: true,
      source: "parent",
      waiverAllowed: true,
    } as any);
    const blocked = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/baseline/${learner.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(blocked.statusCode, 409, blocked.body);
    assert.equal((blocked.json() as any).code, "baseline_prerequisites_incomplete");
    await db
      .delete(baselineRequirements)
      .where(
        and(
          eq(baselineRequirements.requirementSetId, activeSet.id),
          eq(baselineRequirements.evidenceType, "teacher_assessment"),
        ),
      );
  } finally {
    delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
  }
});
