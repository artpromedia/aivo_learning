/**
 * Honest LLM Lesson Shell delivery (ADR 0014 Decision 6) — mode parsing,
 * the certification boot gate, and DB-backed serving provenance:
 *
 *   1. AIVO_LESSON_SCRIPT_MODE parsing + the AIVO_FEATURE_GENERATED_LESSONS
 *      kill switch (unit);
 *   2. boot verifier: llm_required without a sealed scorecard REFUSES to
 *      boot in staging; a sealed, digest-bound scorecard verifies; dev
 *      forces authored_only (unit);
 *   3. llm_preferred generation failure serves the authored template AS
 *      contentSource=authored_fallback WITH its typed reason — persisted on
 *      lesson_sessions AND evented via the transactional outbox;
 *   4. llm_required generation failure returns the explicit typed 503
 *      "preparing" state and creates NO session row — an authored template
 *      is never silently substituted;
 *   5. a generated serve persists the full provenance column set + the
 *      lesson.source_served outbox event, and the cross-learner cache key
 *      (incl. locale / accessPlanClass / promptVersion) makes the second
 *      serve a cache hit;
 *   6. retired scripts (status/retired_at) never serve again;
 *   7. the outbox drain routes jetstream: audiences to the realtime bus.
 *
 * DB-backed tests are skipped when DATABASE_URL is unset (CI runs them in
 * the DB-backed job). The fake ai-svc is a local HTTP server so the REAL
 * generateLessonContent wire path is exercised.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { signJWT } from "@aivo/security";
import {
  LESSON_SCRIPT_MODE_ENV,
  GENERATED_LESSONS_FLAG_ENV,
  TEST_BRIDGE_AUTHORED_FALLBACK_ENV,
  LessonScriptModeBootError,
  assertLessonScriptModeBoot,
  lessonScriptMode,
  parseLessonScriptMode,
} from "../src/services/lesson-script-mode.js";
import {
  LessonCertificationBootError,
  REQUIRED_GATES,
  computeScorecardSha256,
  validateLessonScorecard,
  verifyLessonScorecardBoot,
} from "../src/certification/verify-lesson-scorecard.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../src/services/lesson-script-versions.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// ---------------------------------------------------------------------------
// 1. Mode parsing (pure unit — always runs)
// ---------------------------------------------------------------------------

test("mode parsing: valid values, default, and unknown", () => {
  assert.deepEqual(parseLessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required" }), {
    ok: true, mode: "llm_required", source: "env",
  });
  assert.deepEqual(parseLessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: " LLM_Preferred " }), {
    ok: true, mode: "llm_preferred", source: "env",
  });
  assert.deepEqual(parseLessonScriptMode({}), { ok: true, mode: "authored_only", source: "default" });
  assert.deepEqual(parseLessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_sometimes" }), {
    ok: false, raw: "llm_sometimes",
  });
});

test("kill switch: explicit false forces authored_only regardless of mode; unset/truthy defers to the mode", () => {
  assert.equal(
    lessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_FLAG_ENV]: "false" }),
    "authored_only",
  );
  assert.equal(
    lessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_FLAG_ENV]: "0" }),
    "authored_only",
  );
  assert.equal(lessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required" }), "llm_required");
  assert.equal(
    lessonScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_preferred", [GENERATED_LESSONS_FLAG_ENV]: "true" }),
    "llm_preferred",
  );
  // The flag never turns an llm mode ON by itself.
  assert.equal(lessonScriptMode({ [GENERATED_LESSONS_FLAG_ENV]: "true" }), "authored_only");
});

test("unknown mode: staging boot FAILS; dev warns and forces authored_only", () => {
  assert.throws(
    () => assertLessonScriptModeBoot({ NODE_ENV: "staging", [LESSON_SCRIPT_MODE_ENV]: "typo_mode" }),
    LessonScriptModeBootError,
  );
  assert.throws(
    () => assertLessonScriptModeBoot({ NODE_ENV: "production", [LESSON_SCRIPT_MODE_ENV]: "typo_mode" }),
    LessonScriptModeBootError,
  );
  const warnings: string[] = [];
  const env: Record<string, string | undefined> = { [LESSON_SCRIPT_MODE_ENV]: "typo_mode" };
  const mode = assertLessonScriptModeBoot(env, (m) => warnings.push(m));
  assert.equal(mode, "authored_only");
  assert.equal(env[LESSON_SCRIPT_MODE_ENV], "authored_only", "dev forces the env in-process");
  assert.equal(warnings.length, 1);
});

// ---------------------------------------------------------------------------
// 2. Certification boot gate (pure unit — always runs)
// ---------------------------------------------------------------------------

const DIGEST = `sha256:${"a".repeat(64)}`;

function sealedScorecard(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const card: Record<string, unknown> = {
    schemaVersion: 1,
    status: "certified",
    boundModelPolicy: MODEL_POLICY_VERSION,
    promptVersion: LESSON_PROMPT_VERSION,
    lessonSchemaVersion: LESSON_SCHEMA_VERSION,
    imageDigest: DIGEST,
    evaluatorVersion: "lesson-eval/1.0.0",
    results: Object.fromEntries(REQUIRED_GATES.map((g) => [g, { pass: true }])),
    sealedAt: "2026-07-30T00:00:00Z",
    ...overrides,
  };
  card.sha256 = computeScorecardSha256(card);
  return card;
}

test("boot verifier rejects llm_required without a scorecard in staging", () => {
  assert.throws(
    () =>
      verifyLessonScorecardBoot({
        NODE_ENV: "staging",
        [LESSON_SCRIPT_MODE_ENV]: "llm_required",
      }),
    LessonCertificationBootError,
  );
  // C10: llm_preferred is not a deployable learner mode at all — staging and
  // production refuse it before certification is even consulted (it
  // substitutes an authored template when generation fails). The full
  // matrix is in lesson-serving-mode.test.ts.
  assert.throws(
    () =>
      verifyLessonScorecardBoot({
        NODE_ENV: "staging",
        [LESSON_SCRIPT_MODE_ENV]: "llm_preferred",
      }),
    LessonScriptModeBootError,
  );
});

test("a process that generates nothing (authored_only, or an llm mode paused by the kill switch) never requires a scorecard", () => {
  assert.deepEqual(verifyLessonScorecardBoot({ NODE_ENV: "staging" }), {
    mode: "authored_only", certification: "not-required", errors: [],
  });
  assert.deepEqual(
    verifyLessonScorecardBoot({
      NODE_ENV: "production",
      [LESSON_SCRIPT_MODE_ENV]: "llm_required",
      [GENERATED_LESSONS_FLAG_ENV]: "false",
    }),
    { mode: "authored_only", certification: "not-required", errors: [] },
  );
});

test("a sealed, digest-bound scorecard verifies in staging", () => {
  const card = sealedScorecard();
  const result = verifyLessonScorecardBoot(
    {
      NODE_ENV: "staging",
      [LESSON_SCRIPT_MODE_ENV]: "llm_required",
      LESSON_SCORECARD_PATH: "/mounted/lesson-scorecard.json",
      LESSON_IMAGE_DIGEST: DIGEST,
    },
    () => JSON.stringify(card),
    () => {},
  );
  assert.equal(result.certification, "verified");
  assert.equal(result.mode, "llm_required");
});

test("scorecard violations are fatal in staging: tamper, gate failure, digest mismatch, uncertified-local", () => {
  const env = {
    NODE_ENV: "staging",
    // llm_required: the only llm mode staging/production can be configured
    // with (C10) — this test is about the scorecard, not the mode.
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
    LESSON_SCORECARD_PATH: "/mounted/lesson-scorecard.json",
    LESSON_IMAGE_DIGEST: DIGEST,
  };
  // Post-seal edit breaks the self-hash.
  const tampered = sealedScorecard();
  (tampered.results as Record<string, unknown>).safety = { pass: true, detail: "edited later" };
  assert.throws(
    () => verifyLessonScorecardBoot({ ...env }, () => JSON.stringify(tampered), () => {}),
    LessonCertificationBootError,
  );
  // A failing gate can never certify (sealed honestly, still rejected).
  const gateFailed = sealedScorecard({
    results: Object.fromEntries(
      REQUIRED_GATES.map((g) => [g, { pass: g !== "readability" }]),
    ),
  });
  assert.throws(
    () => verifyLessonScorecardBoot({ ...env }, () => JSON.stringify(gateFailed), () => {}),
    LessonCertificationBootError,
  );
  // A rebuilt image (different digest) invalidates certification.
  assert.throws(
    () =>
      verifyLessonScorecardBoot(
        { ...env, LESSON_IMAGE_DIGEST: `sha256:${"b".repeat(64)}` },
        () => JSON.stringify(sealedScorecard()),
        () => {},
      ),
    LessonCertificationBootError,
  );
  // uncertified-local certifies nothing, ever.
  const local = sealedScorecard({ status: "uncertified-local" });
  assert.throws(
    () => verifyLessonScorecardBoot({ ...env }, () => JSON.stringify(local), () => {}),
    LessonCertificationBootError,
  );
});

test("dev: certification failure logs and forces authored_only in-process", () => {
  const warnings: string[] = [];
  const env: Record<string, string | undefined> = {
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
  };
  const result = verifyLessonScorecardBoot(env, undefined, (m) => warnings.push(m));
  assert.equal(result.certification, "forced-authored-only");
  assert.equal(result.mode, "authored_only");
  assert.equal(env[LESSON_SCRIPT_MODE_ENV], "authored_only");
  assert.ok(result.errors.length > 0);
  assert.ok(warnings.length > 0);
});

test("version drift: a scorecard bound to another prompt/policy/schema version is rejected", () => {
  for (const overrides of [
    { promptVersion: "lesson-shell/0.9.0" },
    { boundModelPolicy: "lesson-model-policy/0.1.0" },
    { lessonSchemaVersion: "lesson-script/0" },
  ]) {
    const errors = validateLessonScorecard(sealedScorecard(overrides));
    assert.ok(errors.length > 0, `expected rejection for ${JSON.stringify(overrides)}`);
  }
  assert.deepEqual(validateLessonScorecard(sealedScorecard()), []);
});

// ---------------------------------------------------------------------------
// DB-backed serving provenance
// ---------------------------------------------------------------------------

// C9: this hand-written lesson is now used ONLY as an opaque payload by the
// store-level tests below (the store never validates a template). The
// ai-svc double answers a prepare with a STUB GENERATION of the activity
// plan the request carries (canned, concept-neutral content, no model).
const GENERATED_LESSON = {
  title: "Fair Shares",
  objective: "Compare fractions with unlike denominators.",
  why: "Sharing fairly uses fractions.",
  already: ["You can split things in half.", "You know bigger and smaller."],
  byEnd: "By the end you'll compare two fractions.",
  // No skillCode: this fixture is served for WHATEVER skill the planner
  // dynamically selects (varies per test), so it cannot pin one value.
  // validateGeneratedTemplate force-overwrites it to the cell's real target
  // regardless; the Workstream 8 exact-target gate cross-checks a raw
  // skillCode field ONLY when the payload declares one (see grounding-
  // gates.ts runExactTargetGate) — omitting it here is the honest "this
  // fake server doesn't know or claim a target id" case, not a mismatch.
  steps: [
    { id: "g1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "g2", stage: "practice", kind: "mcq",
      prompt: "Which is more: 1/2 or 1/4?",
      simplePrompt: "Which is more?",
      choices: [{ t: "1/2", correct: true }, { t: "1/4" }],
      hints: ["Think of a pizza."],
      masteryDelta: 10,
    },
    { id: "g3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
  ],
  nextUp: "Next we add fractions.",
  homeworkTie: null,
};

let app: any;
let db: any;
let closeDb: any;
let dbmod: any;
let aiServer: Server | null = null;
let aiMode: "ok" | "fail" | "bridge_closed" | "no_steps" = "ok";
let aiCalls = 0;
/** C9: the generate request bodies the double received. */
const aiBodies: Array<Record<string, any>> = [];

async function boot() {
  process.env.NODE_ENV = "test"; // no background drain cron; deterministic assertions
  // Fake ai-svc BEFORE any src import: AI_SVC_URL is read at module load.
  aiServer = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      aiCalls += 1;
      if (aiMode === "fail") {
        res.statusCode = 503;
        res.end("ai-svc unavailable (test)");
        return;
      }
      if (aiMode === "bridge_closed") {
        // What ai-svc answers once the hosted-vendor window has closed: the
        // bridge refuses, no owned model is bound, so the route's typed 503.
        res.statusCode = 503;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({
          detail: { error: { code: "self_hosted_unavailable", attempted: [{ model: "aivo-tutor", outcome: "self_hosted_fell_back" }] } },
        }));
        return;
      }
      aiBodies.push(JSON.parse(body || "{}"));
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          // no_steps: a payload the activity realizer refuses (L-1).
          content: aiMode === "no_steps"
            ? JSON.stringify({ title: "Unit fractions", steps: [] })
            : JSON.stringify(stubLessonForWireBody(aiBodies[aiBodies.length - 1]!, { pack: GENERAL_PACK })),
          model: "eval-fake-model",
          prompt_tokens: 12,
          completion_tokens: 240,
          quality_score: 0.92,
          quality_gate_passed: true,
          quality_gate_log: { safety: { pass: true }, readability: { fk_grade: 2.4 } },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => aiServer!.listen(0, "127.0.0.1", () => resolve()));
  const address = aiServer.address() as { port: number };
  process.env.AI_SVC_URL = `http://127.0.0.1:${address.port}`;

  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  // provisionTestDatabase applies pending migrations so a fresh database
  // carries the 0186-0188 provenance columns this suite asserts on.
  const provisioned = await dbmod.provisionTestDatabase(process.env.DATABASE_URL!);
  db = provisioned.db;
  // Cell cache hygiene: the cross-learner cache is global, so a warm cache
  // from a previous run would legitimately serve generated scripts while
  // ai-svc is "down" and break the failure-path assertions. This suite owns
  // the nova × gradeTarget-3 cells (golden-path-adaptive.test.ts owns
  // gradeTarget 4; test files run in parallel processes on one database).
  const { eq } = await import("drizzle-orm");
  await db
    .delete(dbmod.generatedLessonScripts)
    .where(eq(dbmod.generatedLessonScripts.gradeTarget, "3"));
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

/** Default grade 3: nova's planner target there (3.NF.A.1) is BOUND by an
 * authored template since BX01, and BX03's selection order serves the bound
 * authored lesson under llm_preferred WITHOUT consulting generation. Tests
 * that exercise the GENERATION path seed grade 4 instead — nova's grade-4
 * target (4.NBT.B.4) has no authored lesson, so the selection is unbound
 * and generation is consulted exactly as before. */
async function seedFamily(gradeLevel = "3"): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `prov-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Prov Parent", email: `prov-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kai Prov", email: `prov-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Kai Prov", gradeLevel } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: gradeLevel, delivery_level: gradeLevel },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
  } as any);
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

async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionRowsFor(learnerId: string) {
  const { lessonSessions } = dbmod;
  const { eq } = await import("drizzle-orm");
  return db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId));
}

async function sourceEventsFor(learnerId: string) {
  const { adaptiveEventOutbox } = dbmod;
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(adaptiveEventOutbox)
    .where(and(
      eq(adaptiveEventOutbox.learnerId, learnerId),
      eq(adaptiveEventOutbox.eventType, "lesson.source_served"),
    ));
}

/**
 * Cache rows THIS suite's route serves: nova × graph skills × one grade.
 * Scoped because test files run in parallel processes against the same
 * database (golden-path-adaptive.test.ts owns the gradeTarget-4 cells).
 * BX03 moved the generation tests to grades 7/9 — the bound grade-3 cell is
 * short-circuited to the authored template and never generates.
 */
async function generatedScriptRows(gradeTarget = "9") {
  const { generatedLessonScripts } = dbmod;
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(generatedLessonScripts)
    .where(and(
      eq(generatedLessonScripts.tutorSlug, "nova"),
      eq(generatedLessonScripts.gradeTarget, gradeTarget),
    ));
  return rows.filter((r: any) => String(r.skillCode).startsWith("ccss-"));
}

/** Shared-DB hygiene: the cross-learner cache would serve a PRIOR run's
 * script and mask the path under test, so each generation test clears its
 * own grade's nova cells first. */
async function clearNovaCells(gradeTarget: string) {
  const { generatedLessonScripts } = dbmod;
  const { and, eq } = await import("drizzle-orm");
  await db
    .delete(generatedLessonScripts)
    .where(and(
      eq(generatedLessonScripts.tutorSlug, "nova"),
      eq(generatedLessonScripts.gradeTarget, gradeTarget),
    ));
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
  await new Promise<void>((resolve) => (aiServer ? aiServer.close(() => resolve()) : resolve()));
});

test("authored_only (default) serves authored with honest provenance + source event", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
  const fam = await seedFamily();
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready", JSON.stringify(body));

  const [row] = await sessionRowsFor(fam.learnerId);
  assert.equal(row.contentSource, "authored");
  assert.equal(row.generationMode, "authored_only");
  assert.equal(row.fallbackReason, null);
  assert.equal(row.generatedScriptId, null);
  assert.equal(row.contentModel, null);
  assert.ok(row.skillId, "skillId persisted");
  assert.match(row.contentHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(row.accessPlanVersion, /^access-plan\/[0-9a-f]{16}$/);

  const events = await sourceEventsFor(fam.learnerId);
  assert.equal(events.length, 1, "every serve emits lesson.source_served");
  assert.equal(events[0].audience, "jetstream:lesson.source_served");
  assert.equal(events[0].payload.sourceMode, "authored");
  assert.equal(events[0].payload.sessionId, row.id);
  assert.equal(events[0].idempotencyKey, `lesson-source-served:${row.id}`);
});

test("llm_preferred + generation failure → authored_fallback WITH typed reason, persisted + evented (never silent)", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_preferred";
  aiMode = "fail";
  // Grade 7: nova's walk target there has no authored lesson (coverage
  // matrix: nova-7 = practice), so the selection is UNBOUND and generation
  // is consulted — BX03's selection order short-circuits BOUND authored
  // serves before generation, and nova's grade-3 selection is bound now.
  const fam = await seedFamily("7");
  await clearNovaCells("7");
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready", JSON.stringify(body));

  const [row] = await sessionRowsFor(fam.learnerId);
  assert.equal(row.contentSource, "authored_fallback");
  assert.equal(row.generationMode, "llm_preferred");
  assert.equal(row.fallbackReason, "ai_unreachable");
  assert.equal(row.generatedScriptId, null);
  assert.match(row.contentHash, /^sha256:[0-9a-f]{64}$/);

  const events = await sourceEventsFor(fam.learnerId);
  assert.equal(events.length, 1);
  assert.equal(events[0].payload.sourceMode, "authored_fallback");
  assert.equal(events[0].payload.fallbackReason, "ai_unreachable");
});

test("llm_required + generation failure → typed 503 preparing state, NO session row, NO authored serve", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  aiMode = "fail";
  const fam = await seedFamily();
  const { status, body } = await prepare(fam);
  assert.equal(status, 503);
  assert.equal(body.error, "lesson_generation_unavailable");
  assert.equal(body.code, "lesson_generation_unavailable");
  assert.equal(body.retryable, true);
  assert.equal(body.state, "preparing");
  assert.equal(body.reason, "ai_unreachable");
  assert.ok(!body.lesson, "no authored lesson may leak through a required-mode failure");

  assert.equal((await sessionRowsFor(fam.learnerId)).length, 0, "blocked prepare creates no session");
  assert.equal((await sourceEventsFor(fam.learnerId)).length, 0);
});

test("L-1: llm_required + a payload the realizer refuses → the typed 503 names the parse stage and path, never content", { skip: SKIP }, async () => {
  // Deploy run 48708540036 got `schema_invalid` and nothing to say which parse
  // step refused the payload.
  const savedMode = process.env[LESSON_SCRIPT_MODE_ENV];
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  aiMode = "no_steps";
  try {
    const fam = await seedFamily();
    const { status, body } = await prepare(fam);
    assert.equal(status, 503, JSON.stringify(body));
    assert.equal(body.code, "lesson_generation_unavailable");
    assert.equal(body.reason, "schema_invalid");
    assert.deepEqual(body.generationFailure, { stage: "activity", path: "steps.count" });
    assert.ok(!JSON.stringify(body).includes("Unit fractions"), "the refusal carries codes, never the payload");
    assert.equal((await sessionRowsFor(fam.learnerId)).length, 0, "a refused prepare creates no session");
  } finally {
    aiMode = "ok";
    if (savedMode === undefined) delete process.env[LESSON_SCRIPT_MODE_ENV];
    else process.env[LESSON_SCRIPT_MODE_ENV] = savedMode;
  }
});

test("DV-1: llm_test_bridge with AIVO_TEST_BRIDGE_AUTHORED_FALLBACK=true after the hosted-vendor window closes → bridge tenant opens an authored_fallback lesson with a typed reason; a retry opens again", { skip: SKIP }, async () => {
  const saved = {
    mode: process.env[LESSON_SCRIPT_MODE_ENV],
    enabled: process.env.AIVO_TEST_BRIDGE_ENABLED,
    tenants: process.env.AIVO_TEST_BRIDGE_TENANTS,
    fallback: process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV],
  };
  try {
    process.env[LESSON_SCRIPT_MODE_ENV] = "llm_test_bridge";
    process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
    // The earlier bridge behaviour, kept behind the flag for a deployment
    // that has not yet shown generated lessons holding up (Phase A).
    process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV] = "true";
    aiMode = "bridge_closed";
    const fam = await seedFamily("7");
    process.env.AIVO_TEST_BRIDGE_TENANTS = fam.tenantId;
    await clearNovaCells("7");
    const callsBefore = aiCalls;

    const first = await prepare(fam);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.status, "ready", JSON.stringify(first.body));
    assert.ok(aiCalls > callsBefore, "generation was attempted through ai-svc");

    const [row] = await sessionRowsFor(fam.learnerId);
    assert.equal(row.contentSource, "authored_fallback");
    assert.equal(row.generationMode, "llm_test_bridge");
    assert.equal(row.fallbackReason, "ai_unreachable");
    assert.equal(row.generatedScriptId, null);

    const events = await sourceEventsFor(fam.learnerId);
    assert.equal(events.length, 1);
    assert.equal(events[0].payload.sourceMode, "authored_fallback");
    assert.equal(events[0].payload.fallbackReason, "ai_unreachable");

    // The learner's retry is not stuck in a "preparing" loop.
    const retry = await prepare(fam);
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.status, "ready", JSON.stringify(retry.body));
  } finally {
    aiMode = "ok";
    for (const [key, value] of [
      [LESSON_SCRIPT_MODE_ENV, saved.mode],
      ["AIVO_TEST_BRIDGE_ENABLED", saved.enabled],
      ["AIVO_TEST_BRIDGE_TENANTS", saved.tenants],
      [TEST_BRIDGE_AUTHORED_FALLBACK_ENV, saved.fallback],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Phase A: llm_test_bridge with the authored fallback off (default) → generation failure answers the typed 503 preparing state, NO session row, NO authored serve; a retry answers the same", { skip: SKIP }, async () => {
  const saved = {
    mode: process.env[LESSON_SCRIPT_MODE_ENV],
    enabled: process.env.AIVO_TEST_BRIDGE_ENABLED,
    tenants: process.env.AIVO_TEST_BRIDGE_TENANTS,
    fallback: process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV],
  };
  try {
    process.env[LESSON_SCRIPT_MODE_ENV] = "llm_test_bridge";
    process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
    delete process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV];
    aiMode = "bridge_closed";
    // Same cell as DV-1 (grade 7, an unbound authored selection), so the
    // only difference from DV-1 is the flag.
    const fam = await seedFamily("7");
    process.env.AIVO_TEST_BRIDGE_TENANTS = fam.tenantId;
    await clearNovaCells("7");
    const callsBefore = aiCalls;

    const first = await prepare(fam);
    assert.equal(first.status, 503, JSON.stringify(first.body));
    assert.equal(first.body.error, "lesson_generation_unavailable");
    assert.equal(first.body.code, "lesson_generation_unavailable");
    assert.equal(first.body.retryable, true);
    assert.equal(first.body.state, "preparing");
    assert.equal(first.body.reason, "ai_unreachable");
    assert.ok(!first.body.lesson, "no authored lesson may leak through a bridge failure");
    assert.ok(aiCalls > callsBefore, "generation was attempted through ai-svc");
    assert.equal((await sessionRowsFor(fam.learnerId)).length, 0, "a refused prepare creates no session");
    assert.equal((await sourceEventsFor(fam.learnerId)).length, 0, "nothing was served, so nothing is evented");

    // The retry is refused the same way: it never degrades to a template.
    const retry = await prepare(fam);
    assert.equal(retry.status, 503, JSON.stringify(retry.body));
    assert.equal(retry.body.code, "lesson_generation_unavailable");
    assert.equal((await sessionRowsFor(fam.learnerId)).length, 0);

    // Explicit "false" behaves as unset.
    process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV] = "false";
    const explicit = await prepare(fam);
    assert.equal(explicit.status, 503, JSON.stringify(explicit.body));
    assert.equal(explicit.body.code, "lesson_generation_unavailable");
    assert.equal((await sessionRowsFor(fam.learnerId)).length, 0);
  } finally {
    aiMode = "ok";
    for (const [key, value] of [
      [LESSON_SCRIPT_MODE_ENV, saved.mode],
      ["AIVO_TEST_BRIDGE_ENABLED", saved.enabled],
      ["AIVO_TEST_BRIDGE_TENANTS", saved.tenants],
      [TEST_BRIDGE_AUTHORED_FALLBACK_ENV, saved.fallback],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("generated serve persists full provenance + source event; second learner hits the cross-learner cache", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  aiMode = "ok";
  await clearNovaCells("9");
  const before = (await generatedScriptRows()).length;
  const callsBefore = aiCalls;

  // Grade 9 — unbound selection (see the fallback test above), and a
  // DIFFERENT grade than that test so its ai-unreachable run can never hit
  // the cross-learner cache this test writes on a shared DB.
  const famA = await seedFamily("9");
  const resA = await prepare(famA);
  assert.equal(resA.status, 200);
  assert.equal(resA.body.status, "ready", JSON.stringify(resA.body));

  const [rowA] = await sessionRowsFor(famA.learnerId);
  assert.equal(rowA.contentSource, "generated");
  assert.equal(rowA.generationMode, "llm_required");
  assert.equal(rowA.contentModel, "eval-fake-model");
  assert.equal(rowA.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(rowA.modelPolicyVersion, MODEL_POLICY_VERSION);
  assert.equal(rowA.fallbackReason, null);
  assert.ok(rowA.generatedScriptId, "generated_script_id persisted");
  assert.ok(rowA.contentGeneratedAt, "content_generated_at persisted");
  assert.ok(rowA.qualityGateResult, "quality gate log persisted");
  assert.deepEqual(rowA.safetyGateResult, { pass: true });
  assert.match(rowA.contentHash, /^sha256:[0-9a-f]{64}$/);

  // Workstream 8 — the deterministic grounding receipt is persisted on the
  // REAL session row via the live route, with REAL pins (not a mock):
  const receipt = rowA.qualityGateResult.groundingReceipt;
  assert.ok(receipt, "grounding receipt persisted on the session row");
  assert.equal(receipt.hardFailure, false, "a served artifact never carries a hard-gate failure");
  assert.equal(receipt.servedArtifactHash, rowA.contentHash);
  assert.equal(receipt.gradeTarget, "9");
  assert.ok(Array.isArray(receipt.validatorVerdicts) && receipt.validatorVerdicts.length >= 5);
  const verdictKeys = receipt.validatorVerdicts.map((v: any) => v.validatorKey).sort();
  // SG13 added "objective-alignment": the content-vs-objective verdict rides
  // every receipt, and the receipt states what it established.
  // C9 added "activity-contract", "reflection-interaction" and
  // "render-capability" (grounding-gates/4). CR-E added
  // "learner-context-disclosure" (grounding-gates/5).
  assert.deepEqual(verdictKeys, ["activity-contract", "answer-key-arithmetic", "answer-key-structure", "exact-target", "learner-context-disclosure", "objective-alignment", "readability-heuristic", "reflection-interaction", "render-capability", "scaffold-rungs", "source-integrity"]);
  for (const key of ["activity-contract", "reflection-interaction", "render-capability", "scaffold-rungs"]) {
    assert.equal(receipt.validatorVerdicts.find((v: any) => v.validatorKey === key).verdict, "pass", key);
  }
  assert.ok(["consistent", "unverified"].includes(receipt.semanticAlignment), "a served receipt is consistent or honestly unverified, never a mismatch");
  // Workstream 9 — the resolved LanguageContext rides the same real row;
  // this family set no language preference, so it is the honest
  // "no preference resolved -> explicit English default" record, never a
  // value invented without a trace.
  const languageContext = rowA.qualityGateResult.languageContext;
  assert.ok(languageContext, "language context persisted on the session row");
  assert.equal(languageContext.instructionLanguage, "en");
  assert.equal(languageContext.fallbackApplied, true);
  assert.equal(languageContext.fallbackReason, "no_instruction_language_preference_resolved");

  const scripts = await generatedScriptRows();
  assert.equal(scripts.length, before + 1, "one cache row per cell");
  const cacheRow = scripts.find((s: any) => s.id === rowA.generatedScriptId);
  assert.ok(cacheRow, "session points at the cache row that served it");
  // Workstream 9: the cache row's locale is DERIVED from the resolved
  // LanguageContext (never hard-coded) — it happens to be "en" today
  // because that is the honest instructional-capability truth.
  assert.equal(cacheRow.locale, "en");
  assert.deepEqual(cacheRow.qualityLog.groundingReceipt, receipt, "the cache row's own receipt matches the session's");
  assert.equal(cacheRow.accessPlanClass, "standard");
  assert.equal(cacheRow.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(cacheRow.modelPolicyVersion, MODEL_POLICY_VERSION);
  assert.equal(cacheRow.contentHash, rowA.contentHash);
  // D1/D2: the generated serve's skill is the CELL's skill, consistently.
  assert.equal(rowA.skillId, cacheRow.skillCode);
  assert.deepEqual(Object.keys(rowA.masteryBefore), [cacheRow.skillCode]);

  const eventsA = await sourceEventsFor(famA.learnerId);
  assert.equal(eventsA.length, 1);
  assert.equal(eventsA[0].payload.sourceMode, "generated");
  assert.equal(eventsA[0].payload.model, "eval-fake-model");
  assert.equal(eventsA[0].payload.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(eventsA[0].payload.contentHash, rowA.contentHash);

  // Second learner, same cell → cache hit: no new row, no new ai-svc call.
  const callsAfterA = aiCalls;
  assert.ok(callsAfterA > callsBefore, "first serve called ai-svc");
  const famB = await seedFamily("9");
  const resB = await prepare(famB);
  assert.equal(resB.status, 200);
  assert.equal(resB.body.status, "ready");
  const [rowB] = await sessionRowsFor(famB.learnerId);
  assert.equal(rowB.contentSource, "generated");
  assert.equal(rowB.generatedScriptId, rowA.generatedScriptId, "same cache row serves learner B");

  // C9: fresh and cached are different states, on the response and on the row.
  assert.equal(resA.body.serveState, "fresh");
  assert.equal(resB.body.serveState, "cached");
  assert.equal(rowA.qualityGateResult.serveState, "fresh");
  assert.equal(rowB.qualityGateResult.serveState, "cached");
  // The serve records which templates (and versions) it realizes — no content.
  const planSummary = rowA.qualityGateResult.activityPlan;
  assert.equal(planSummary.version, "generated-activity-plan/1");
  assert.ok(planSummary.templates.length >= 6 && planSummary.templates.every((tag: string) => /^s\d:[a-z-]+@\d+/.test(tag)));
  assert.match(planSummary.digest, /^sha256:[0-9a-f]{64}$/);
  // The generate request carried the plan and the learner's de-identified
  // context: no learner id, and (no approved governing profile on file) an
  // IEP that was not read. Two learners with the same profile shared a cell.
  const sent = aiBodies[aiBodies.length - 1]!;
  assert.equal(sent.activity_plan.version, "generated-activity-plan/1");
  assert.equal(sent.learner_context.version, "generation-learner-context/3");
  assert.deepEqual(sent.learner_context.iep, { state: "not_read" });
  assert.equal(sent.learner_context.profileStatus, "none_on_file");
  assert.doesNotMatch(JSON.stringify(sent.learner_context), new RegExp(`${famA.learnerId}|${famB.learnerId}`));
  // The stored script keeps the context's digest only.
  assert.match(cacheRow.generationInputs.learnerContextFingerprint, /^sha256:[0-9a-f]{64}$/);
  assert.equal("learnerContext" in cacheRow.generationInputs, false);
  assert.doesNotMatch(JSON.stringify(cacheRow.generationInputs), /goalDomains|interestTheme|requiredByIep/);
  // The served lesson is the plan's templates, with the client projection.
  const servedSteps = resA.body.lesson.steps as Array<Record<string, any>>;
  assert.ok(servedSteps.filter((step) => step.activity).length >= 6);
  assert.ok(servedSteps.some((step) => step.studioTask?.contract === "aivo.studio-task.v1"));
  assert.doesNotMatch(JSON.stringify(resA.body.lesson), /"rubric"|"lookFor"|"correct":true/);
  assert.equal((await generatedScriptRows()).length, before + 1, "cache hit adds no row");
  assert.equal(aiCalls, callsAfterA, "cache hit makes no ai-svc call");
});

test("Workstream 9: a learner whose REAL stored preference is an unsupported instruction language gets the explicit English fallback recorded on the live session row — never silent", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
  const fam = await seedFamily();
  await db.insert(dbmod.languageProfiles).values({
    learnerId: fam.learnerId,
    primaryLanguage: "Arabic",
    preferredInstructionLanguage: "ar",
  });
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready", JSON.stringify(body));

  const [row] = await sessionRowsFor(fam.learnerId);
  const languageContext = row.qualityGateResult?.languageContext;
  assert.ok(languageContext, "language context persisted even on an authored serve");
  assert.equal(languageContext.requestedInstructionLanguage, "ar");
  assert.equal(languageContext.instructionLanguage, "en");
  assert.equal(languageContext.fallbackApplied, true);
  assert.equal(languageContext.fallbackReason, "instructional_content_unsupported_for_locale");
  assert.equal(languageContext.instructionalContentCertification, "certified", "certification of the SERVED (en) locale");
});

test("cache key discriminates on promptVersion (a stale pin never serves)", { skip: SKIP }, async () => {
  const { dbScriptStore } = await import("../src/services/lesson-script-generator.js");
  const { generatedLessonScripts } = dbmod;
  const store = dbScriptStore(db);
  const cell = {
    tutorSlug: "nova",
    subject: "Mathematics",
    skillCode: "test.cachekey.1",
    topic: "Cache keys",
    gradeTarget: "3",
    deliveryLevel: "3",
    functioningLevel: "STANDARD",
    difficultyBand: "on_grade" as const,
    locale: "en",
    accessPlanClass: "standard" as const,
    brainContext: {},
  };
  // A row under an OLD prompt version must not match.
  await db.insert(generatedLessonScripts).values({
    tutorSlug: cell.tutorSlug,
    subjectKey: "math",
    skillCode: cell.skillCode,
    gradeTarget: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel,
    template: { lesson: GENERATED_LESSON },
    model: "old-model",
    status: "active",
    locale: "en",
    accessPlanClass: "standard",
    promptVersion: "lesson-shell/0.0.1",
    modelPolicyVersion: MODEL_POLICY_VERSION,
  });
  assert.equal(await store.loadActive(cell), null, "stale promptVersion row must not serve");
  // Different locale / accessPlanClass rows must not match either.
  const saved = await store.save(cell, {
    subjectKey: "math",
    template: { id: "t", tutorSlug: "nova", version: 1, skillCode: cell.skillCode, difficultyBand: "on_grade", lesson: GENERATED_LESSON } as any,
    model: "new-model",
    qualityLog: {},
    safetyGateResult: null,
    contentHash: "sha256:" + "c".repeat(64),
  });
  assert.equal(await store.loadActive({ ...cell, locale: "es" }), null);
  assert.equal(await store.loadActive({ ...cell, accessPlanClass: "aac_first" }), null);
  const hit = await store.loadActive(cell);
  assert.ok(hit);
  assert.equal(hit!.id, saved.id);
});

test("retired scripts never serve again (status flip or retired_at stamp)", { skip: SKIP }, async () => {
  const { dbScriptStore } = await import("../src/services/lesson-script-generator.js");
  const { generatedLessonScripts } = dbmod;
  const { eq } = await import("drizzle-orm");
  const store = dbScriptStore(db);
  const cell = {
    tutorSlug: "nova",
    subject: "Mathematics",
    skillCode: "test.retire.1",
    topic: "Retiring",
    gradeTarget: "3",
    deliveryLevel: "3",
    functioningLevel: "STANDARD",
    difficultyBand: "on_grade" as const,
    locale: "en",
    accessPlanClass: "standard" as const,
    brainContext: {},
  };
  const saved = await store.save(cell, {
    subjectKey: "math",
    template: { id: "t", tutorSlug: "nova", version: 1, skillCode: cell.skillCode, difficultyBand: "on_grade", lesson: GENERATED_LESSON } as any,
    model: "m",
    qualityLog: {},
    safetyGateResult: null,
    contentHash: "sha256:" + "d".repeat(64),
  });
  assert.ok(await store.loadActive(cell), "active row serves");
  // Incident path A: retired_at stamped (status may lag).
  await db
    .update(generatedLessonScripts)
    .set({ retiredAt: new Date(), retirementReason: "reviewer retirement (test)" })
    .where(eq(generatedLessonScripts.id, saved.id));
  assert.equal(await store.loadActive(cell), null, "retired_at row must not serve");
  // Incident path B: status flip alone.
  await db
    .update(generatedLessonScripts)
    .set({ retiredAt: null, status: "retired" })
    .where(eq(generatedLessonScripts.id, saved.id));
  assert.equal(await store.loadActive(cell), null, "status=retired row must not serve");
});

test("outbox drain requires a persisted JetStream ack for jetstream: audiences", { skip: SKIP }, async () => {
  const { deliverLearningOutboxRow } = await import("../src/services/mastery-signal-emitter.js");
  const row = {
    id: "row-1",
    tenantId: "00000000-0000-0000-0000-000000000001",
    learnerId: "00000000-0000-0000-0000-000000000002",
    eventType: "lesson.source_served",
    payload: { sourceMode: "generated", sessionId: "s-1" },
    audience: "jetstream:lesson.source_served",
    targetPath: null,
    correlationId: null,
    causationId: null,
    idempotencyKey: "lesson-source-served:s-1",
    attempts: 0,
  };
  // Without a configured durable broker the row is NOT silently fanned out to
  // the realtime bus: the delivery fails honestly and stays retryable in the
  // outbox (ADR 0014 Decision 6 — a realtime fan-out is not durable delivery).
  const prev = process.env.NATS_URL;
  delete process.env.NATS_URL;
  try {
    const result = await deliverLearningOutboxRow(row);
    assert.deepEqual(result, { ok: false, error: "durable_event_broker_unconfigured", retryable: true });
  } finally {
    if (prev !== undefined) process.env.NATS_URL = prev;
  }
});

test("publishDurableEvent demands a JetStream PubAck bound to the row's idempotency key", { skip: SKIP }, async () => {
  const { publishDurableEvent } = await import("../src/services/durable-events.js");
  const prev = process.env.NATS_URL;
  process.env.NATS_URL = "nats://broker.test:4222";
  const published: Array<{ subject: string; msgID?: string; body: unknown }> = [];
  const fakeConnect = (ack: { stream?: string; seq?: number }) =>
    (async () => ({
      jetstream: () => ({
        publish: async (subject: string, data: Uint8Array, opts?: { msgID?: string }) => {
          published.push({ subject, msgID: opts?.msgID, body: JSON.parse(new TextDecoder().decode(data)) });
          return ack;
        },
      }),
      close: async () => {},
    })) as unknown as typeof import("nats").connect;
  try {
    await publishDurableEvent(
      "lesson.source_served",
      { type: "lesson.source_served", payload: { sourceMode: "generated" } },
      "lesson-source-served:s-1",
      fakeConnect({ stream: "LEARNING", seq: 7 }),
    );
    assert.equal(published.length, 1);
    assert.equal(published[0]!.subject, "lesson.source_served");
    assert.equal(published[0]!.msgID, "lesson-source-served:s-1");
    assert.equal((published[0]!.body as { type?: string }).type, "lesson.source_served");
    // A publish the broker did not durably acknowledge is a FAILED delivery.
    await assert.rejects(
      publishDurableEvent("lesson.source_served", {}, "k-2", fakeConnect({})),
      /durable_event_ack_invalid/,
    );
  } finally {
    if (prev === undefined) delete process.env.NATS_URL;
    else process.env.NATS_URL = prev;
  }
});