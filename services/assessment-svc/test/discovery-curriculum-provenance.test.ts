/**
 * GEN-ED Phase 7 (ASSESSMENT) — curriculum-grounded baseline provenance.
 *
 * The discovery-complete path must pin WHAT grounded each attempt via the
 * shared brain-svc resolver (migration-0182 columns + the honesty label
 * `metadata.curriculumGrounding`) and persist durable per-item
 * `assessment_responses` rows — while resolver failure stays non-fatal:
 *   - published resolver context → attempt carries curriculum columns;
 *   - grounding labels: standards_only / fallback derivations;
 *   - per-item responses persisted, curriculum anchors read from the
 *     submitted payload only (never fabricated);
 *   - resolver down → attempt still succeeds, labeled "unresolved".
 *
 * Fastify inject + real signed JWTs (@aivo/security dev keys) + a
 * table-aware recording fake of the Drizzle handle + a stubbed global
 * fetch (brain-svc resolver + brain clone), mirroring the
 * therapist-assessment route-test harness.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import {
  consents,
  learners,
  parentAssessments,
  assessmentAttempts,
  assessmentResponses,
  baselineRequirementSets,
  baselineRequirements,
  learnerProfiles,
} from "@aivo/db";
import {
  registerLearnerBaselineRoutes,
  extractDiscoveryItemResults,
} from "../src/routes/learner-baseline.js";
import {
  deriveCurriculumGrounding,
  attemptCurriculumColumns,
  chapterCurriculumEnrichment,
  baselineCurriculumEnrichment,
} from "../src/lib/curriculum-context.js";

// Every test here exercises the legacy client-counted Discovery completion,
// which BX02 retires (410 Gone — see baseline-legacy-retirement.test.ts for
// that contract) unless the migration-window escape hatch is on. The
// provenance behaviour under test is the FLAG-ON path.
process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";
const ATTEMPT_ID = "55555555-5555-4555-8555-555555555555";
const VERSION_ID = "66666666-6666-4666-8666-666666666666";
const OBJ_1 = "77777777-7777-4777-8777-777777777777";
const OBJ_2 = "88888888-8888-4888-8888-888888888888";

const LEARNER_ROW = {
  id: LEARNER,
  userId: USER,
  parentId: PARENT,
  tenantId: TENANT,
  functioningLevel: "STANDARD",
  gradeLevel: "3",
  curriculumAlignment: {},
  zipCode: "94110",
};

/** A resolver context whose winning source is a PUBLISHED assignment. */
function publishedContext(subject: string): Record<string, unknown> {
  return {
    learnerId: LEARNER,
    subject,
    curriculumSource: "district_curriculum",
    sourceStatus: "published",
    curriculumVersionId: VERSION_ID,
    activeUnit: "Multiplication & Division",
    activeUnitId: "unit-3",
    objectives: ["Multiply within 100"],
    objectiveDetails: [
      { id: OBJ_1, text: "Multiply within 100", standardCodes: ["3.OA.C.7"] },
      { id: OBJ_2, text: "Divide within 100", standardCodes: ["3.OA.C.7"] },
    ],
    standards: ["3.OA.C.7"],
    provenance: { objectiveIds: [OBJ_1, OBJ_2], curriculumVersionId: VERSION_ID },
    degradationReason: null,
    fallbackUsed: false,
  };
}

function standardsOnlyContext(subject: string): Record<string, unknown> {
  return {
    learnerId: LEARNER,
    subject,
    curriculumSource: "jurisdictional_curriculum",
    sourceStatus: "standards_catalogue",
    curriculumVersionId: null,
    objectiveDetails: [],
    standards: ["CCSS.ELA-LITERACY.RL.3.1"],
    provenance: {},
    fallbackUsed: false,
  };
}

// ---- fakes ---------------------------------------------------------------

interface Inserted {
  table: unknown;
  values: unknown;
}

/** Thenable query chain resolving the table's rows; records every insert. */
function fakeDb() {
  const inserted: Inserted[] = [];
  const updated: Inserted[] = [];
  /** `onConflictDoUpdate({ set })` of every upsert (table + the conflict SET). */
  const upserted: Inserted[] = [];
  const rowsFor = (table: unknown): Array<Record<string, unknown>> => {
    if (table === learners) return [LEARNER_ROW];
    if (table === consents) {
      // Active guardian consent — readiness fails closed without it (BD-1
      // item 2); the fixture records it the way real onboarding does.
      return [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          subjectId: LEARNER_ROW.id,
          consentType: "child_data_collection",
          granted: true,
          revokedAt: null,
          effectiveFrom: null,
          effectiveUntil: null,
          createdAt: new Date(),
        },
      ];
    }
    if (table === parentAssessments) {
      // Requirement-grade canonical row (ADR 0014): completed + access trio
      // + primary-parent respondent, so the care-team readiness gate on the
      // discovery routes evaluates to canStart/canFinalize=true.
      return [
        {
          id: "99999999-9999-4999-8999-999999999999",
          submittedBy: PARENT,
          submitterRelationship: "parent",
          verifiedEducationDecisionAuthority: true,
          communicationMode: "verbal",
          deviceInteraction: "independent",
          responseMethod: "touch_select",
          completedAt: new Date(),
          responses: {},
        },
      ];
    }
    if (table === baselineRequirementSets) {
      return [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          tenantId: TENANT,
          learnerId: LEARNER,
          version: 1,
          status: "active",
          source: "system",
          startGate: "strict",
          finalizeGate: "strict",
          allowParentWaiver: true,
          policyHash: "md5:test-policy",
        },
      ];
    }
    if (table === baselineRequirements) {
      return [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          requirementSetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          learnerId: LEARNER,
          evidenceType: "parent_assessment",
          relationshipRole: "parent",
          relationshipId: null,
          assessorUserId: PARENT,
          requirementScope: "member_specific",
          discipline: null,
          subject: null,
          required: true,
          dueAt: null,
          source: "system",
          waiverAllowed: false,
          waivedAt: null,
          reinstatedAt: null,
          createdAt: new Date(),
        },
      ];
    }
    return [];
  };
  const chain = (rows: Array<Record<string, unknown>>) => {
    const c: Record<string, unknown> = {};
    c.where = () => c;
    c.orderBy = () => c;
    c.limit = () => c;
    c.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
      Promise.resolve(rows).then(resolve, reject);
    return c;
  };
  const db = {
    select: () => ({ from: (table: unknown) => chain(rowsFor(table)) }),
    insert: (table: unknown) => ({
      values: (v: unknown) => {
        inserted.push({ table, values: v });
        const c: Record<string, unknown> = {};
        c.returning = async () => [{ id: ATTEMPT_ID, ...(Array.isArray(v) ? {} : (v as object)) }];
        c.onConflictDoUpdate = (arg: { set?: unknown } | undefined) => {
          upserted.push({ table, values: arg?.set });
          return c;
        };
        c.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
          Promise.resolve([]).then(resolve, reject);
        return c;
      },
    }),
    update: (table: unknown) => ({
      set: (v: unknown) => {
        updated.push({ table, values: v });
        return { where: () => Promise.resolve([]) };
      },
    }),
  };
  return { db, inserted, updated, upserted };
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Stub the brain-svc resolver (per subject) + brain clone. `resolver` may
 * throw to simulate a network-down resolver; the clone always succeeds so
 * the completion flow proceeds past it.
 */
function stubFetch(resolver: (subject: string) => Response) {
  const aiBodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const u = String(url);
    if (u.includes("/curriculum-context")) {
      const subject = new URL(u).searchParams.get("subject") ?? "";
      return resolver(subject);
    }
    if (u.includes("/api/brain/clone")) {
      return jsonResponse({ approval_status: "PENDING", brain_state_id: "bs-1" });
    }
    if (u.includes("/api/ai/generate-discovery-chapter")) {
      aiBodies.push(JSON.parse(String(init?.body ?? "{}")));
      return jsonResponse({
        chapter_id: "nova_number_galaxy",
        activities: {
          easy: [
            {
              id: "m1",
              domain: "math",
              difficulty: "easy",
              interaction: "choice_grid",
              prompt: "Which group shows 3 x 4?",
              brainMeasures: ["numeracy"],
              scoring: { mode: "exact" },
              choices: [
                { id: "a", label: "12 dots", isCorrect: true },
                { id: "b", label: "7 dots" },
              ],
            },
          ],
          medium: [],
          hard: [],
        },
        model: "test-model",
        prompt_tokens: 1,
        completion_tokens: 1,
      });
    }
    return jsonResponse({});
  }) as typeof fetch;
  return { aiBodies };
}

async function buildApp() {
  const fake = fakeDb();
  const app = Fastify({ logger: false });
  (app as unknown as { db: unknown }).db = fake.db;
  await registerLearnerBaselineRoutes(app);
  await app.ready();
  return { app, inserted: fake.inserted, updated: fake.updated, upserted: fake.upserted };
}

async function learnerToken() {
  return signJWT({ sub: USER, role: "LEARNER", tenantId: TENANT });
}

function completePayload(chapterResults: unknown[]) {
  return {
    chapterResults,
    totalCorrect: 4,
    totalAttempts: 5,
    xpEarned: 40,
    responseLatencies: [900, 1100],
  };
}

const MATH_CHAPTER = {
  chapterId: "nova_number_galaxy",
  domain: "math",
  correct: 4,
  total: 5,
  difficulty: "medium",
  avgLatencyMs: 950,
  items: [
    {
      questionId: "m1",
      domain: "math",
      response: "a",
      correct: true,
      responseTimeMs: 850,
      skillId: "ccss-math.3.OA.C.7",
      standardRef: "3.OA.C.7",
      curriculumObjectiveId: OBJ_1,
    },
    // No curriculum anchors and only an aliased answer/id — persisted with
    // null anchors, never fabricated ones.
    { activityId: "m2", answer: "b", correct: 0, latencyMs: 1400 },
  ],
};

function attemptInsertOf(inserted: Inserted[]): Record<string, any> {
  const row = inserted.find((i) => i.table === assessmentAttempts);
  assert.ok(row, "attempt insert recorded");
  return row!.values as Record<string, any>;
}

// ---- (a) published resolver context → attempt curriculum columns ---------

test("published resolver context lands on the attempt columns + metadata label", async () => {
  stubFetch((subject) => jsonResponse(publishedContext(subject)));
  const { app, inserted } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([MATH_CHAPTER]),
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().success, true);

  const attempt = attemptInsertOf(inserted);
  assert.equal(attempt.curriculumSource, "district_curriculum");
  assert.equal(attempt.curriculumVersionId, VERSION_ID);
  assert.deepEqual(attempt.curriculumObjectiveIds, [OBJ_1, OBJ_2]);
  assert.equal(attempt.metadata.curriculumGrounding, "published");
  const prov = attempt.curriculumProvenance;
  assert.equal(prov.primarySubject, "math");
  assert.equal(prov.curriculumGrounding, "published");
  assert.equal(prov.bySubject.math.grounding, "published");
  assert.equal(prov.bySubject.math.sourceStatus, "published");
  await app.close();
});

// ---- legacy producer label (four-area contract §5.10, §9 Q8) -------------

test("the legacy chapter route stamps its delivery levels as discovery_accuracy_logit, never kernel output", async () => {
  stubFetch((subject) => jsonResponse(publishedContext(subject)));
  const { app, updated } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([MATH_CHAPTER]),
  });
  assert.equal(res.statusCode, 200, res.body);
  const alignment = updated
    .filter((u) => u.table === learners)
    .map((u) => (u.values as Record<string, any>).curriculumAlignment)
    .find((a) => a && a.delivery_level_source);
  assert.ok(alignment, "the placement was written onto the learner's alignment");
  // Global source stays the θ-recorded marker identity-svc re-projects on a
  // grade change; the producer is named by the estimator key.
  assert.equal(alignment.delivery_level_source, "baseline_theta");
  assert.equal(alignment.delivery_level_estimator, "discovery-accuracy-logit/1");
  assert.equal(alignment.delivery_levels_source, "discovery_accuracy_logit");
  assert.equal(alignment.delivery_levels_estimator, "discovery-accuracy-logit/1");
  assert.ok(alignment.delivery_levels.math, "the math chapter placed math");
  await app.close();
});

test("the legacy chapter route never writes an SEL subject θ and clears the kernel's subject_estimates (P03-W1)", async () => {
  stubFetch((subject) => jsonResponse(publishedContext(subject)));
  const { app, inserted, upserted } = await buildApp();
  const SEL_CHAPTER = { chapterId: "harmony_heart_meadow", domain: "sel", correct: 2, total: 5, difficulty: "medium", avgLatencyMs: 1200 };
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([MATH_CHAPTER, SEL_CHAPTER]),
  });
  assert.equal(res.statusCode, 200, res.body);
  const insert = inserted.find((i) => i.table === learnerProfiles)?.values as Record<string, any> | undefined;
  const set = upserted.find((i) => i.table === learnerProfiles)?.values as Record<string, any> | undefined;
  assert.ok(insert && set, "the learner_profiles upsert was recorded");
  for (const row of [insert!, set!]) {
    assert.ok(row.subjectThetas.math !== undefined, "the math chapter keeps its θ");
    assert.equal(row.subjectThetas.sel, undefined, "an SEL chapter never carries an academic θ");
    // The kernel record belongs to an earlier run — it never sits beside
    // this accuracy-logit placement.
    assert.ok("subjectEstimates" in row && row.subjectEstimates === null);
  }
  await app.close();
});

// ---- (c) per-item responses persisted ------------------------------------

test("per-item responses persist with submitted curriculum anchors only", async () => {
  stubFetch((subject) => jsonResponse(publishedContext(subject)));
  const { app, inserted } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([MATH_CHAPTER]),
  });
  assert.equal(res.statusCode, 200, res.body);

  const batch = inserted.find((i) => i.table === assessmentResponses);
  assert.ok(batch, "assessment_responses batch insert recorded");
  const rows = batch!.values as Array<Record<string, any>>;
  assert.equal(rows.length, 2);

  assert.equal(rows[0].attemptId, ATTEMPT_ID);
  assert.equal(rows[0].questionId, "m1");
  assert.equal(rows[0].domain, "math");
  assert.equal(rows[0].response, "a");
  assert.equal(rows[0].correct, 1);
  assert.equal(rows[0].responseTimeMs, 850);
  assert.equal(rows[0].skillId, "ccss-math.3.OA.C.7");
  assert.equal(rows[0].standardRef, "3.OA.C.7");
  assert.equal(rows[0].curriculumObjectiveId, OBJ_1);

  // Aliased ids/answers map through; absent anchors stay null (no fabrication).
  assert.equal(rows[1].questionId, "m2");
  assert.equal(rows[1].domain, "math", "chapter domain backfills the item domain");
  assert.equal(rows[1].response, "b");
  assert.equal(rows[1].correct, 0);
  assert.equal(rows[1].responseTimeMs, 1400);
  assert.equal(rows[1].skillId, null);
  assert.equal(rows[1].standardRef, null);
  assert.equal(rows[1].curriculumObjectiveId, null);
  await app.close();
});

// ---- (d) resolver down → attempt still succeeds, labeled unresolved ------

test("resolver down → completion still succeeds with curriculumGrounding unresolved", async () => {
  stubFetch(() => {
    throw new Error("brain-svc unreachable");
  });
  const { app, inserted } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([MATH_CHAPTER]),
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().success, true);

  const attempt = attemptInsertOf(inserted);
  assert.equal(attempt.metadata.curriculumGrounding, "unresolved");
  // Degraded-provenance convention shared with the lesson/tutor surfaces —
  // the gap is recorded, never a silent blank or an alignment claim.
  assert.equal(attempt.curriculumSource, "grade_level_fallback");
  assert.equal(attempt.curriculumVersionId, null);
  assert.deepEqual(attempt.curriculumObjectiveIds, []);
  assert.equal(attempt.curriculumProvenance.bySubject.math.grounding, "unresolved");
  assert.equal(
    attempt.curriculumProvenance.bySubject.math.degradationReason,
    "resolver_unavailable",
  );
  await app.close();
});

// ---- multi-subject: weakest label wins, typed columns stay null ----------

test("multi-subject attempt records the per-subject map and the weakest label", async () => {
  stubFetch((subject) =>
    jsonResponse(subject === "math" ? publishedContext("math") : standardsOnlyContext(subject)),
  );
  const { app, inserted } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/complete`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: completePayload([
      MATH_CHAPTER,
      { chapterId: "sage_story_garden", domain: "ela", correct: 3, total: 5, difficulty: "easy" },
    ]),
  });
  assert.equal(res.statusCode, 200, res.body);

  const attempt = attemptInsertOf(inserted);
  // Ambiguous primary — typed columns stay null/[], the map carries detail.
  assert.equal(attempt.curriculumSource, null);
  assert.equal(attempt.curriculumVersionId, null);
  assert.deepEqual(attempt.curriculumObjectiveIds, []);
  assert.equal(attempt.metadata.curriculumGrounding, "standards_only");
  assert.equal(attempt.curriculumProvenance.primarySubject, null);
  assert.equal(attempt.curriculumProvenance.bySubject.math.grounding, "published");
  assert.equal(attempt.curriculumProvenance.bySubject.ela.grounding, "standards_only");
  await app.close();
});

// ---- task 2: chapter generation forwards resolver objectives to ai-svc ----

test("chapter generation adds curriculum_objectives to the ai-svc payload (additively)", async () => {
  const { aiBodies } = stubFetch((subject) => jsonResponse(publishedContext(subject)));
  const { app } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/chapter`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: { chapter: { id: "nova_number_galaxy", domain: "math" } },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(aiBodies.length, 1);
  const body = aiBodies[0];
  assert.deepEqual(body.curriculum_objectives, [
    { id: OBJ_1, text: "Multiply within 100", standardCodes: ["3.OA.C.7"] },
    { id: OBJ_2, text: "Divide within 100", standardCodes: ["3.OA.C.7"] },
  ]);
  assert.equal(body.curriculum_version_id, VERSION_ID);
  assert.equal(body.curriculum_source, "district_curriculum");
  // Existing payload fields are untouched (additive-only contract).
  assert.ok(body.parent_assessment);
  assert.equal(body.functioning_level, "STANDARD");
  assert.equal(body.zip_code, "94110");
  await app.close();
});

test("chapter generation omits curriculum fields when the resolver degrades", async () => {
  const { aiBodies } = stubFetch(() =>
    jsonResponse({ curriculumSource: "grade_level_fallback", fallbackUsed: true }),
  );
  const { app } = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${LEARNER}/chapter`,
    headers: { authorization: `Bearer ${await learnerToken()}` },
    payload: { chapter: { id: "nova_number_galaxy", domain: "math" } },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(aiBodies.length, 1);
  assert.ok(!("curriculum_objectives" in aiBodies[0]));
  assert.ok(!("curriculum_version_id" in aiBodies[0]));
  assert.ok(!("curriculum_source" in aiBodies[0]));
  await app.close();
});

// ---- (b) grounding label derivations (pure) ------------------------------

test("deriveCurriculumGrounding maps sourceStatus honestly", () => {
  assert.equal(deriveCurriculumGrounding(publishedContext("math")), "published");
  assert.equal(deriveCurriculumGrounding(standardsOnlyContext("ela")), "standards_only");
  // Older resolver without sourceStatus: the jurisdictional catalogue is
  // still recognizably standards-only.
  assert.equal(
    deriveCurriculumGrounding({ curriculumSource: "jurisdictional_curriculum" }),
    "standards_only",
  );
  assert.equal(
    deriveCurriculumGrounding({
      curriculumSource: "grade_level_fallback",
      sourceStatus: "fallback",
      fallbackUsed: true,
    }),
    "fallback",
  );
  // Non-published resolved sources never over-claim.
  assert.equal(
    deriveCurriculumGrounding({
      curriculumSource: "teacher_uploaded_plan",
      sourceStatus: "legacy_active_upload",
    }),
    "fallback",
  );
  assert.equal(
    deriveCurriculumGrounding({
      curriculumSource: "homeschool_framework",
      sourceStatus: "parent_selected",
    }),
    "fallback",
  );
  assert.equal(deriveCurriculumGrounding(null), "unresolved");
});

test("attemptCurriculumColumns: single fallback subject keeps honest columns", () => {
  const cols = attemptCurriculumColumns({
    math: {
      curriculumSource: "grade_level_fallback",
      sourceStatus: "fallback",
      fallbackUsed: true,
      provenance: {},
    },
  });
  assert.equal(cols.curriculumGrounding, "fallback");
  assert.equal(cols.curriculumSource, "grade_level_fallback");
  assert.equal(cols.curriculumVersionId, null);
  assert.deepEqual(cols.curriculumObjectiveIds, []);
  assert.equal((cols.curriculumProvenance as any).bySubject.math.fallbackUsed, true);
});

test("attemptCurriculumColumns: no assessed subjects → unresolved, empty map", () => {
  const cols = attemptCurriculumColumns({});
  assert.equal(cols.curriculumGrounding, "unresolved");
  assert.equal(cols.curriculumSource, null);
  assert.deepEqual((cols.curriculumProvenance as any).bySubject, {});
});

// ---- flat-baseline enrichment mapping (pure) -----------------------------

test("baselineCurriculumEnrichment merges authoritative subjects, unambiguous singulars only", () => {
  const mathCtx = publishedContext("math");
  const elaCtx = {
    ...publishedContext("ela"),
    curriculumVersionId: "99999999-9999-4999-8999-999999999999",
    objectiveDetails: [{ id: OBJ_2, text: "Ask and answer questions", standardCodes: ["RL.3.1"] }],
    provenance: { objectiveIds: [OBJ_2] },
  };
  const out = baselineCurriculumEnrichment({
    math: mathCtx,
    ela: elaCtx,
    science: null, // resolver down for one subject → simply skipped
    sel: { curriculumSource: "grade_level_fallback", fallbackUsed: true },
  });
  const objectives = out.curriculum_objectives as Array<Record<string, unknown>>;
  assert.equal(objectives.length, 3);
  assert.deepEqual(
    objectives.map((o) => o.subject),
    ["math", "math", "ela"],
  );
  // Same source across subjects → unambiguous; versions differ → null.
  assert.equal(out.curriculum_source, "district_curriculum");
  assert.equal(out.curriculum_version_id, null);
});

test("baselineCurriculumEnrichment is empty without authoritative objectives", () => {
  assert.deepEqual(
    baselineCurriculumEnrichment({
      math: null,
      ela: { curriculumSource: "grade_level_fallback", fallbackUsed: true },
      science: standardsOnlyContext("science"), // authoritative but objective-less
    }),
    {},
  );
});

test("chapterCurriculumEnrichment requires an authoritative context with objectives", () => {
  assert.deepEqual(chapterCurriculumEnrichment(null), {});
  assert.deepEqual(
    chapterCurriculumEnrichment({ curriculumSource: "grade_level_fallback" }),
    {},
  );
  assert.deepEqual(chapterCurriculumEnrichment(standardsOnlyContext("ela")), {});
  const out = chapterCurriculumEnrichment(publishedContext("math"));
  assert.equal((out.curriculum_objectives as unknown[]).length, 2);
  assert.equal(out.curriculum_version_id, VERSION_ID);
  assert.equal(out.curriculum_source, "district_curriculum");
});

// ---- per-item extraction (pure) ------------------------------------------

test("extractDiscoveryItemResults reads only what the client sent", () => {
  const rows = extractDiscoveryItemResults([
    {
      domain: "math",
      items: [
        { questionId: "m1", response: { choice: "a" }, correct: true, responseTimeMs: 903.6 },
        // Malformed objective id degrades to null instead of poisoning the batch.
        { id: "m2", answer: "b", correct: 1, curriculumObjectiveId: "not-a-uuid" },
        // No id at all → cannot be keyed → skipped.
        { response: "c", correct: false },
        "garbage",
      ],
    },
    { domain: "ela", total: 5, correct: 3 }, // chapter without per-item results
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    questionId: "m1",
    domain: "math",
    response: { choice: "a" },
    correct: 1,
    responseTimeMs: 904,
    curriculumObjectiveId: null,
    standardRef: null,
    skillId: null,
  });
  assert.equal(rows[1].questionId, "m2");
  assert.equal(rows[1].response, "b");
  assert.equal(rows[1].curriculumObjectiveId, null);
  assert.equal(extractDiscoveryItemResults(undefined).length, 0);
  assert.equal(extractDiscoveryItemResults([{ domain: "math" }]).length, 0);
});
