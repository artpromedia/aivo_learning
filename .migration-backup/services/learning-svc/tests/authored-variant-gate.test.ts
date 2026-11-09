/**
 * Certified authored-variant gate (migration 0232) — authored_only keeps the
 * enrolled-grade target while reading demand honestly adapts:
 *
 *   1. (unit) the planner passes accessProfile through to the access
 *      resolver: readingAccessLevel shapes plan.accessPlan.readingDemand and
 *      the reading_demand_variant explanation, and the approved revision is
 *      pinned as INPUT on the plan;
 *   2. (unit) the serve/refuse decision and band-coverage helpers;
 *   3. (DB) an ordinary authored serve persists MEASURED readability +
 *      content provenance on the adaptive_lesson_plans row;
 *   4. (DB) a certified variant is selected for a below-target reading
 *      demand and served as contentSource=authored_variant;
 *   5. (DB) no certified variant + a measured breach → typed
 *      content_variant_unavailable refusal with ONE queued (idempotent)
 *      content_variant_requests row, no session created, target unchanged;
 *   6. (DB) the internal certification upsert measures readability
 *      server-side and enforces reviewer attribution;
 *   7. (DB) scaffold_end regression: completion records the LESSON skill's
 *      rung, never an arbitrary first key of the ladder object.
 *
 * DB-gated like lesson-shell.test.ts; brain-svc/audit fetches are stubbed.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, getTemplateById, type Step } from "@aivo/lesson-shell";
import { extractProseFromLesson, fleschKincaidGrade, readabilityBandFor } from "@aivo/pedagogy";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import {
  authoredServeDecision,
  bandCoversGrade,
  gradeNumberOf,
  selectCertifiedVariant,
} from "../src/services/content-variant-gate.js";

process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
// The gate under test is the authored_only path; the kill switch pins the
// mode regardless of ambient env.
process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
process.env.AIVO_FEATURE_GENERATED_LESSONS = "false";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // brain-svc adaptation + audit hops are best-effort in the routes; a 503
  // for everything exercises the deterministic fallbacks without network.
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(opts: {
  gradeLevel: string;
  alignment: Record<string, unknown>;
  scaffoldLevels?: Record<string, unknown> | null;
  accessProfile?: Record<string, unknown> | null;
  profileVersion?: number;
}): Promise<Family & { profileRevisionId: string | null }> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles } =
    await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `variant-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Variant Parent", email: `var-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Vera Variant", email: `var-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: t.id, userId: child.id, parentId: parent.id, name: "Vera Variant",
      gradeLevel: opts.gradeLevel, curriculumAlignment: opts.alignment,
    } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.55 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: opts.alignment,
    scaffoldLevels: opts.scaffoldLevels ?? null,
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id, tenantId: t.id,
    thetaPlacement: -0.2, subjectThetas: { math: -0.2 },
    baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  let profileRevisionId: string | null = null;
  if (opts.accessProfile) {
    const [rev] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: t.id,
        learnerId: learner.id,
        profileVersion: opts.profileVersion ?? 3,
        enrolledGrade: opts.gradeLevel,
        targetCurriculumGrade: opts.gradeLevel,
        accessProfile: opts.accessProfile,
        cognitiveProfile: {},
        reviewStatus: "approved",
      } as any)
      .returning();
    profileRevisionId = rev.id;
  }
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken, profileRevisionId };
}

async function prepare(fam: Family, tutorSlug: string, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug, mode: "lesson", startFresh: true, ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function planRowFor(sessionId: string) {
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  return row;
}

/** Hygiene: this file owns its matrix keys across reruns of the same DB. */
async function cleanMatrixKey(tutorSlug: string, skillCode: string) {
  const { authoredVariantCertifications, contentVariantRequests } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  await db.delete(authoredVariantCertifications).where(and(
    eq(authoredVariantCertifications.tutorSlug, tutorSlug),
    eq(authoredVariantCertifications.skillCode, skillCode),
  ));
  await db.delete(contentVariantRequests).where(and(
    eq(contentVariantRequests.tutorSlug, tutorSlug),
    eq(contentVariantRequests.skillCode, skillCode),
  ));
}

before(async () => { if (!SKIP) await boot(); });
after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

// ---------------------------------------------------------------------------
// 1. Planner unit: accessProfile is an INPUT, not dead data
// ---------------------------------------------------------------------------

test("planner: accessProfile.readingAccessLevel shapes readingDemand + the reading_demand_variant explanation", () => {
  const base = {
    learnerId: "00000000-0000-0000-0000-000000000001",
    tenantId: "00000000-0000-0000-0000-000000000002",
    tutorSlug: "nova",
    subject: "Mathematics",
    alignment: { grade_band: "4", delivery_level: "4" },
    learnerGradeLevel: "4",
    functioningLevel: "STANDARD",
    activeAccommodations: [] as string[],
    scaffoldLevels: null,
    baseline: null,
    masteredSkillIds: new Set<string>(),
    recentSkillIds: new Set<string>(),
  };

  const withoutProfile = planAdaptiveLesson(base);
  assert.ok(withoutProfile);
  assert.equal(withoutProfile.accessPlan.readingDemand, "4", "no profile → delivery band");
  assert.equal(withoutProfile.profileRevision, null);
  assert.ok(!withoutProfile.explanations.some((e) => e.decision === "reading_demand_variant"));

  const withProfile = planAdaptiveLesson({
    ...base,
    accessProfile: { readingAccessLevel: "2" },
    profileRevision: { id: "11111111-1111-1111-1111-111111111111", profileVersion: 7 },
  });
  assert.ok(withProfile);
  assert.equal(withProfile.accessPlan.readingDemand, "2", "readingAccessLevel floors the reading demand");
  assert.deepEqual(withProfile.profileRevision, {
    id: "11111111-1111-1111-1111-111111111111",
    profileVersion: 7,
  });
  const explanation = withProfile.explanations.find((e) => e.decision === "reading_demand_variant");
  assert.ok(explanation, "reading_demand_variant explanation emitted when demand differs from target");
  assert.equal(
    explanation.parentFacingSummary,
    "Target: Grade 4 standards. Independent reading access: Grade 2. AIVO kept the Grade 4 learning goal and adjusted language, chunking, examples, and supports.",
  );
});

// ---------------------------------------------------------------------------
// 2. Gate helpers unit
// ---------------------------------------------------------------------------

test("authoredServeDecision: refuses only a MEASURED breach below the target", () => {
  // Demand below target + measured breach (> demand + 1.5) → refuse.
  assert.equal(authoredServeDecision({ readingDemand: "2", targetGrade: "4", measuredReadability: 3.6 }), "refuse");
  // Within tolerance → serve.
  assert.equal(authoredServeDecision({ readingDemand: "2", targetGrade: "4", measuredReadability: 3.5 }), "serve");
  // Unmeasurable → serve (the gate never blocks on its own failure).
  assert.equal(authoredServeDecision({ readingDemand: "2", targetGrade: "4", measuredReadability: null }), "serve");
  // Demand at/above target → the gate does not apply.
  assert.equal(authoredServeDecision({ readingDemand: "4", targetGrade: "4", measuredReadability: 12 }), "serve");
  // Unparseable bands → serve (never refuse on garbage).
  assert.equal(authoredServeDecision({ readingDemand: "??", targetGrade: "4", measuredReadability: 12 }), "serve");
});

test("bandCoversGrade + gradeNumberOf: exact bands, ranges, K, garbage", () => {
  assert.equal(gradeNumberOf("K"), 0);
  assert.equal(gradeNumberOf("7"), 7);
  assert.equal(gradeNumberOf("nope"), null);
  assert.equal(bandCoversGrade("2", "2"), true);
  assert.equal(bandCoversGrade("2", "3"), false);
  assert.equal(bandCoversGrade("2-4", "3"), true);
  assert.equal(bandCoversGrade("K-2", "K"), true);
  assert.equal(bandCoversGrade("K-2", "3"), false);
  assert.equal(bandCoversGrade("gibberish", "2"), false);
});

// ---------------------------------------------------------------------------
// 3. Measured readability persisted on the plan row (authored serve)
// ---------------------------------------------------------------------------

test("authored serve persists measured readability + content provenance on the plan row", { skip: SKIP }, async () => {
  // Grade 3, no delivery split: readingDemand == targetGrade → no gate.
  const fam = await seedFamily({ gradeLevel: "3", alignment: { grade_band: "3" } });
  const { status, body } = await prepare(fam, "nova");
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.status, "ready", JSON.stringify(body));
  assert.equal(body.contentSource, "authored");

  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [session] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
  const servedLesson = (session.sessionData as any).lessonShell.lesson;
  const expectedFk = fleschKincaidGrade(extractProseFromLesson(servedLesson));
  assert.ok(expectedFk > 0, "the served nova script has measurable prose");

  const plan = await planRowFor(body.sessionId);
  assert.ok(plan, "plan row persisted");
  assert.equal(plan.readingDemand, "3");
  assert.ok(plan.actualReadability != null, "measured readability persisted");
  assert.ok(Math.abs(plan.actualReadability - expectedFk) < 0.01, `persisted ${plan.actualReadability} ≈ measured ${expectedFk}`);
  assert.equal(plan.readabilityBand, readabilityBandFor(expectedFk));
  assert.equal(plan.contentSource, "authored");
  assert.equal(plan.contentLocale, "en");
  assert.ok(plan.contentVersion, "content version recorded");
  // No approved revision seeded → the pins stay honestly null/legacy.
  assert.equal(plan.profileRevisionId, null);
});

// ---------------------------------------------------------------------------
// 4. Certified variant selected + served
// ---------------------------------------------------------------------------

test("certified variant is selected for below-target reading demand and served as authored_variant", { skip: SKIP }, async () => {
  await cleanMatrixKey("atlas", "GEO.3.W1");
  const { authoredVariantCertifications } = await import("@aivo/db");

  // The variant template must be servable from the registry.
  const variantTemplate = getTemplateById("atlas.all-tutors.v1");
  assert.ok(variantTemplate, "fixture template exists in the registry");

  await db.insert(authoredVariantCertifications).values({
    tutorSlug: "atlas",
    skillCode: "GEO.3.W1",
    targetGrade: "4",
    readingDemandBand: "2",
    locale: "en",
    responseMode: "any",
    contentVersion: "cert-v1",
    templateId: "atlas.all-tutors.v1",
    actualReadability: 2.1,
    answerKeyPreserved: true,
    certificationStatus: "certified",
    reviewedBy: "content-review",
    reviewedAt: new Date(),
  } as any);

  // Also prove selectCertifiedVariant directly: certified + covering wins,
  // pending/uncovering rows never serve.
  const picked = await selectCertifiedVariant(db, {
    tutorSlug: "atlas", skillCode: "GEO.3.W1", targetGrade: "4",
    readingDemand: "2", locale: "en", responseMode: "touch",
  });
  assert.ok(picked, "certified covering row resolves");
  assert.equal(picked.template.id, "atlas.all-tutors.v1");
  const missed = await selectCertifiedVariant(db, {
    tutorSlug: "atlas", skillCode: "GEO.3.W1", targetGrade: "4",
    readingDemand: "5", locale: "en", responseMode: "touch",
  });
  assert.equal(missed, null, "a band not covering the demand does not serve");

  const fam = await seedFamily({
    gradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "2" },
    accessProfile: { readingAccessLevel: "2" },
    profileVersion: 5,
  });
  const { status, body } = await prepare(fam, "atlas");
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.status, "ready", JSON.stringify(body));
  assert.equal(body.contentSource, "authored_variant");
  assert.equal(body.lesson.title, variantTemplate!.lesson.title, "the CERTIFIED template is what serves");

  const plan = await planRowFor(body.sessionId);
  assert.ok(plan);
  assert.equal(plan.contentSource, "authored_variant");
  assert.equal(plan.contentVersion, "cert-v1");
  assert.equal(plan.readingDemand, "2");
  // The certification's measured value is the persisted readability.
  assert.ok(Math.abs(plan.actualReadability - 2.1) < 0.01);
  assert.equal(plan.readabilityBand, readabilityBandFor(2.1));
  // The enrolled-grade target is NEVER lowered by the variant serve.
  assert.equal((plan.targetStandard as any).targetGrade, "4");
  // The approved revision that shaped the plan is pinned as input.
  assert.equal(plan.profileRevisionId, fam.profileRevisionId);
  assert.equal(plan.profileVersion, 5);

  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [session] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
  assert.equal(session.contentSource, "authored_variant");
});

// ---------------------------------------------------------------------------
// 5. Missing variant + measured breach → typed refusal + idempotent queue
// ---------------------------------------------------------------------------

test("missing certified variant + measured breach → content_variant_unavailable, one queued request, no session", { skip: SKIP }, async () => {
  await cleanMatrixKey("sage", "ELA.3.R.1");

  // The lesson the grade-4 walk serves: since skill-sequencer/4's
  // authored-lesson preference the walk lands on a skill sage's authored
  // reading-for-meaning template binds (ELA.3.R.1), not the unbound default.
  // It measures well above a grade-2 demand + 1.5 tolerance — assert that
  // premise so the fixture can never rot silently.
  const servedTemplate = getTemplateById("sage.reading-for-meaning.v1");
  assert.ok(servedTemplate);
  const servedFk = fleschKincaidGrade(extractProseFromLesson(servedTemplate!.lesson));
  assert.ok(servedFk > 3.5, `fixture premise: sage served FK ${servedFk} breaches 2 + 1.5`);

  // Grade-4 learner, delivered ON grade — ONLY the approved revision's
  // readingAccessLevel pulls the demand below target, proving the profile
  // actually flows through planning (it was dead data before).
  const fam = await seedFamily({
    gradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "4" },
    accessProfile: { readingAccessLevel: "2" },
  });

  const first = await prepare(fam, "sage");
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.status, "content_variant_unavailable");
  assert.equal(first.body.state, "content_variant_preparing");
  assert.equal(first.body.tutorSlug, "sage");
  assert.equal(first.body.skillCode, "ELA.3.R.1");
  assert.equal(first.body.targetGrade, "4", "the curriculum target is reported, never lowered");
  assert.equal(first.body.readingDemand, "2");
  assert.ok(first.body.measuredReadability > 3.5);
  assert.match(first.body.reference, /^AIVO-CV-[0-9a-f]{8}$/);

  // No session/lesson may exist for a refusal.
  const { lessonSessions, contentVariantRequests } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  const sessions = await db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId));
  assert.equal(sessions.length, 0, "a refusal creates no session row");

  const openRows = async () =>
    db.select().from(contentVariantRequests).where(and(
      eq(contentVariantRequests.tutorSlug, "sage"),
      eq(contentVariantRequests.skillCode, "ELA.3.R.1"),
      eq(contentVariantRequests.targetGrade, "4"),
      eq(contentVariantRequests.readingDemandBand, "2"),
      inArray(contentVariantRequests.status, ["queued", "generating", "review"]),
    ));
  const afterFirst = await openRows();
  assert.equal(afterFirst.length, 1, "exactly one open request row queued");
  assert.equal(afterFirst[0].reason, "missing_certified_variant");
  assert.equal(afterFirst[0].learnerId, fam.learnerId);
  assert.equal(first.body.reference, `AIVO-CV-${afterFirst[0].id.slice(0, 8)}`);

  // Retry: same refusal, same open row — never a duplicate.
  const second = await prepare(fam, "sage");
  assert.equal(second.body.status, "content_variant_unavailable");
  assert.equal(second.body.reference, first.body.reference);
  assert.equal((await openRows()).length, 1, "retry does not duplicate the queue row");

  // Parent-facing honesty read lists the open request.
  const list = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${fam.learnerId}/content-variant-requests`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(list.statusCode, 200);
  const listed = list.json();
  assert.equal(listed.requests.length, 1);
  assert.equal(listed.requests[0].status, "queued");
  assert.equal(listed.requests[0].reference, first.body.reference);
});

// ---------------------------------------------------------------------------
// 6. Internal certification upsert
// ---------------------------------------------------------------------------

test("internal variant-certification upsert: server-measured readability, reviewer gate, service-token only", { skip: SKIP }, async () => {
  await cleanMatrixKey("chrono", "SS.3.H1");
  const payload = {
    tutorSlug: "chrono",
    skillCode: "SS.3.H1",
    targetGrade: "4",
    readingDemandBand: "2-3",
    contentVersion: "route-v1",
    templateId: "chrono.life-long-ago-vs-today.v1",
    certificationStatus: "certified",
    reviewedBy: "content-review",
    answerKeyPreserved: true,
  };

  // Non-service callers are refused.
  const fam = await seedFamily({ gradeLevel: "3", alignment: { grade_band: "3" } });
  const denied = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  assert.equal(denied.statusCode, 403);

  // certified requires a reviewer.
  const unreviewed = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { "x-service-token": "test-internal-token" },
    payload: { ...payload, reviewedBy: undefined },
  });
  assert.equal(unreviewed.statusCode, 400);
  assert.equal(unreviewed.json().error, "certified_requires_reviewer");

  // Happy path: readability measured SERVER-SIDE from the template.
  const created = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { "x-service-token": "test-internal-token" },
    payload,
  });
  assert.equal(created.statusCode, 200, created.body);
  const cert = created.json().certification;
  const template = getTemplateById("chrono.life-long-ago-vs-today.v1")!;
  const expected = fleschKincaidGrade(extractProseFromLesson(template.lesson));
  assert.ok(Math.abs(cert.actualReadability - expected) < 0.01, "measured server-side, not asserted");
  assert.equal(cert.certificationStatus, "certified");
  assert.ok(cert.reviewedAt, "review decision is timestamped");

  // Upsert: same matrix key updates in place (no duplicate row).
  const updated = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { "x-service-token": "test-internal-token" },
    payload: { ...payload, certificationStatus: "retired" },
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().certification.id, cert.id);
  assert.equal(updated.json().certification.certificationStatus, "retired");

  // Unresolvable template: an explicit measurement is required.
  const external = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { "x-service-token": "test-internal-token" },
    payload: { ...payload, templateId: "external.not-in-registry.v1", contentVersion: "route-v2", certificationStatus: "pending_review", reviewedBy: undefined },
  });
  assert.equal(external.statusCode, 400);
  assert.equal(external.json().error, "actual_readability_required");
  const externalWithMeasure = await app.inject({
    method: "POST",
    url: "/api/learning/internal/variant-certifications",
    headers: { "x-service-token": "test-internal-token" },
    payload: { ...payload, templateId: "external.not-in-registry.v1", contentVersion: "route-v2", certificationStatus: "pending_review", reviewedBy: undefined, actualReadability: 2.4 },
  });
  assert.equal(externalWithMeasure.statusCode, 200);
  assert.ok(Math.abs(externalWithMeasure.json().certification.actualReadability - 2.4) < 0.01);
});

// ---------------------------------------------------------------------------
// 7. scaffold_end regression — the LESSON skill's rung, not an arbitrary key
// ---------------------------------------------------------------------------

test("completion persists scaffold_end for the lesson's skill, not the ladder's first key", { skip: SKIP }, async () => {
  const nowIso = new Date().toISOString();
  const fam = await seedFamily({
    gradeLevel: "3",
    alignment: { grade_band: "3" },
    // Decoy FIRST in the object: the old Object.values(...)[0] read this 3.
    scaffoldLevels: {
      "zzz.unrelated-skill": { level: 3, streak: 0, updatedAt: nowIso },
    },
  });

  const prep = await prepare(fam, "nova");
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;

  const { lessonSessions, brainStates } = await import("@aivo/db");
  const { eq, desc } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  const serverLesson = shell.lesson;
  // BX01: scaffold evidence is keyed on the lesson's GRAPH skill (the id the
  // planner reads the ladder back by); the display skillCode is the legacy
  // fallback for sessions with no graph annotation.
  const lessonSkill = (shell.graphSkillIds?.[0] ?? serverLesson.skillCode) as string;
  assert.notEqual(lessonSkill, "zzz.unrelated-skill");

  for (const step of serverLesson.steps) {
    const res = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/answer`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: {
        stepId: step.id,
        response: correctAnswerFor(step as Step) as Record<string, unknown>,
        hintsUsed: 0,
        inputMode: "tap",
        clientEventId: `avg-${sessionId}-${step.id}`,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    if (res.json().completed) break;
  }
  const done = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(done.statusCode, 200, done.body);

  // CC-08: brain-svc OWNS the ladder — learning-svc no longer writes it.
  // The stored row is untouched by completion (decoy AND lesson skill), and
  // the session's evidence + proposed ladder went to the owner's inbox as a
  // typed command in the transactional outbox.
  const [brainNow] = await db
    .select({ scaffoldLevels: brainStates.scaffoldLevels, stateSeq: brainStates.stateSeq })
    .from(brainStates)
    .where(eq(brainStates.learnerId, fam.learnerId))
    .orderBy(desc(brainStates.version))
    .limit(1);
  const stored = (brainNow.scaffoldLevels ?? {}) as Record<string, { level: number }>;
  assert.equal(stored["zzz.unrelated-skill"].level, 3, "decoy untouched");
  assert.equal(stored[lessonSkill], undefined, "learning-svc must not write the ladder");
  assert.equal(brainNow.stateSeq, 0, "no owner apply happened in this process");

  const { adaptiveEventOutbox } = await import("@aivo/db");
  const [command] = await db
    .select({ payload: adaptiveEventOutbox.payload, audience: adaptiveEventOutbox.audience })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:scaffold:${sessionId}`));
  assert.ok(command, "scaffold evidence command enqueued for brain-svc");
  assert.equal(command.audience, "brain-svc");
  const envelope = command.payload as {
    commandType: string;
    payload: { evidence: Array<{ skillCode: string }>; proposedNext: Record<string, { level: number }> };
  };
  assert.equal(envelope.commandType, "brain.scaffold.apply_evidence");
  assert.ok(envelope.payload.evidence.some((e) => e.skillCode === lessonSkill), "evidence names the LESSON skill");
  assert.ok(!envelope.payload.evidence.some((e) => e.skillCode === "zzz.unrelated-skill"), "no evidence for the decoy");
  const proposed = envelope.payload.proposedNext;
  assert.ok(proposed[lessonSkill], "the lesson skill is in the proposed ladder");
  assert.equal(proposed["zzz.unrelated-skill"].level, 3, "proposal keeps the decoy at rung 3");

  const plan = await planRowFor(sessionId);
  assert.ok(plan);
  assert.equal(plan.scaffoldEnd, proposed[lessonSkill].level, "scaffold_end = the LESSON skill's proposed rung");
  assert.notEqual(plan.scaffoldEnd, 3, "regression: never the decoy first-key rung");
});
