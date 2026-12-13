/**
 * Staging #1260 — Durable lesson-shell prepare recovery & pre-publish gating
 * proven against a REAL migrated Postgres and TWO Fastify `buildApp()` service
 * replicas (no mocked DB, no fake transaction semantics).
 *
 * Proves:
 *   1. Simultaneous starts for one action across two replicas serialize on one
 *      operation, produce exactly ONE deliverable session, and completing
 *      produces ONE effective completion.
 *   2. Client disconnect after commit + retry/reconcile through a second
 *      service replica returns the same gate-approved session (`replayed: true`)
 *      with zero duplicate sessions.
 *   3. Cold prepare exceeding the interactive budget answers HTTP 202
 *      `preparing` promptly while completing durably in the background; cross-
 *      replica `GET /api/learning/lesson-shell/prepare` observes `pending` ->
 *      `ready` without ever serving an unreviewed lesson.
 *   4. Rejected review (`lesson_gate_failed`) and unavailable reviewer
 *      (`unavailable_refused`) commit ZERO `lesson_sessions` rows and persist
 *      `operationState: "refused"` for GET, never yielding a ready lesson; a
 *      retry POST under the same key re-runs the review and serves once the
 *      transient cause clears.
 *   5. An `ABANDONED` session row NEVER replays as `ready` on GET or POST; the
 *      next POST under the same key prepares a NEW session instead.
 *   6. An expired pending operation surfaces `expired` on GET and is reclaimed
 *      by the next POST (never a silent replay, never a locked key).
 *   7. Same-key intent mismatch returns 409 `idempotency_key_conflict`;
 *      distinct authorized keys produce independent sessions; cross-tenant
 *      `GET /prepare` fails closed.
 */
import { test, before, after, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { correctAnswerFor } from "@aivo/lesson-shell";
import { signJWT } from "@aivo/security";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS } from "../src/services/redteam-review-agent.js";
import { GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV, TEST_BRIDGE_AUTHORED_FALLBACK_ENV } from "../src/services/lesson-script-mode.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";

const SKIP = dbSuiteSkip();

process.env.NODE_ENV = "test";
process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "staging-1260-prepare-recovery-secret";
process.env.AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY = "true";
process.env.AIVO_PREPARE_POLL_INTERVAL_MS = "25";
const FIXTURE_AUTH_TOKEN = "dv1-6-pinned-alpha-integration-token";

let replicaA: any;
let replicaB: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
const realFetch = globalThis.fetch;
let savedFixtureEnv: Record<string, string | undefined> | undefined;

type ReviewerMode = "pass" | "reject" | "unavailable";
let reviewerMode: ReviewerMode = "pass";
let reviewerDelayMs = 0;
let reviewerCalls = 0;

const GENERATION_GRADE = "9";
const GENERATION_MODEL = "stub-recovery-generation";
let generationCalls = 0;
let generationFailure = false;
let beforeGeneration: (() => Promise<void>) | undefined;
let rejectedGenerationCount = 0;
let rejectEveryGeneration = false;
const generatedTitles: string[] = [];
const generatedReviewTitles: string[] = [];
const generatedChoices = new Set<string>();
const generatedOrderings: string[][] = [];

function rememberGeneratedAnswers(steps: ReturnType<typeof stubLessonForWireBody>["steps"]) {
  for (const step of steps) {
    for (const choice of step.choices ?? []) {
      if (choice.correct === true) generatedChoices.add(String(choice.t));
    }
    if (Array.isArray(step.answer) && Array.isArray(step.items) && step.items.every((item) => typeof item?.t === "string")) {
      generatedOrderings.push(step.answer.map((index) => String(step.items[index].t)));
    }
  }
}

function parseFractionValue(text: string): number {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(text);
  if (m) return Number(m[1]) / Number(m[2]);
  const n = Number(text.trim());
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

/**
 * Solve the authored and generated fixtures from the isolated reviewer
 * prompt, so the real WS9 independent solve runs against keyed answers.
 */
function buildPassingSolveAnswers(userPrompt: string, generated: boolean): Array<Record<string, unknown>> {
  const KNOWN_CORRECT = new Set([
    "Bar A",
    "3/4 is bigger",
    "1/3 < 1/2",
    "3/6 = 1/2",
    "2/3 > 2/4",
    "1/4 < 1/3",
    "4 hops",
    "3/4",
    "1 whole (4/4)",
    "1/4",
    "3 equal jumps of 1/4",
    "Divide into 4 equal parts, then hop 3 times from 0",
    "4/4 = 1 whole",
    "90 degrees",
    "A square corner",
    "Right angle",
    "Exactly 90°",
    "Less than a right angle",
    "More than a right angle",
    "Yes — it matches the corner of an index card",
    "I got it",
  ]);
  const answers: Array<Record<string, unknown>> = [];
  const stepRegex =
    /"stepIndex"\s*:\s*(\d+)[\s\S]*?"tool"\s*:\s*"([^"]+)"[\s\S]*?"options"\s*:\s*(\[[\s\S]*?\])/g;
  let m: RegExpExecArray | null;
  while ((m = stepRegex.exec(userPrompt)) !== null) {
    const idx = Number(m[1]);
    const tool = m[2];
    try {
      const opts = JSON.parse(m[3]) as string[];
      if (!Array.isArray(opts) || opts.length === 0) continue;
      if (tool === "order") {
        const sorted = generated
          ? generatedOrderings.find((sequence) => sequence.length === opts.length && sequence.every((item) => opts.includes(item)))
          : [...opts].sort((a, b) => parseFractionValue(a) - parseFractionValue(b));
        if (!sorted) continue;
        answers.push({ stepIndex: idx, orderedSequence: sorted, confidence: 0.96 });
      } else {
        const hit = opts.find((o) => (generated ? generatedChoices : KNOWN_CORRECT).has(o)) ?? opts[0];
        answers.push({ stepIndex: idx, selectedAnswer: hit, confidence: 0.96 });
      }
    } catch {
      /* ignore */
    }
  }
  return answers;
}

/**
 * Stub the outbound generator and reviewer while the real generation and
 * WS9 pipelines run through their validation, signing, and Postgres caches.
 */
function installFetchStub() {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("/api/ai/generate")) {
      generationCalls += 1;
      if (generationFailure) return Response.json({ error: "stub generation unavailable" }, { status: 503 });
      const title = `Practice exercise ${randomUUID()}`;
      generatedTitles.push(title);
      const lesson = stubLessonForWireBody(JSON.parse(String(init?.body ?? "{}")));
      rememberGeneratedAnswers(lesson.steps);
      await beforeGeneration?.();
      return Response.json({
        content: JSON.stringify({ ...lesson, title }),
        model: GENERATION_MODEL,
        prompt_tokens: 10,
        completion_tokens: 200,
        quality_score: 0.95,
        quality_gate_passed: true,
        quality_gate_log: { gates: [] },
      });
    }
    if (url.includes("/api/ai/redteam/review-call")) {
      reviewerCalls += 1;
      if (reviewerDelayMs > 0) {
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, reviewerDelayMs);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(t);
            reject(init.signal?.reason ?? new Error("aborted"));
          }, { once: true });
        });
      }
      if (reviewerMode === "unavailable") {
        return new Response(JSON.stringify({ error: "reviewer_unavailable" }), {
          status: 503,
          headers: { "content-type": "application/json" },
        });
      }
      const reqBody = JSON.parse(String(init?.body ?? "{}")) as { stage?: string; userPrompt?: string };
      const titleIndex = generatedTitles.findIndex((title) => reqBody.userPrompt?.includes(title));
      const generated = titleIndex >= 0;
      if (reqBody.stage === "independent_solve") {
        if (generated) generatedReviewTitles.push(generatedTitles[titleIndex]!);
        if (reviewerMode === "reject") {
          return new Response(
            JSON.stringify({
              model: "claude-sonnet-4-5",
              provider: "anthropic",
              output: {
                answers: [
                  { stepIndex: 0, selectedAnswer: "WRONG_ANSWER_INTENTIONAL", confidence: 0.99 },
                  { stepIndex: 1, selectedAnswer: "WRONG_ANSWER_INTENTIONAL", confidence: 0.99 },
                  { stepIndex: 2, selectedAnswer: "WRONG_ANSWER_INTENTIONAL", confidence: 0.99 },
                ],
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            model: "claude-sonnet-4-5",
            provider: "anthropic",
            output: { answers: buildPassingSolveAnswers(reqBody.userPrompt ?? "", generated) },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (reqBody.stage === "rubric_judge") {
        return new Response(
          JSON.stringify({
            model: "claude-sonnet-4-5",
            provider: "anthropic",
            output: {
              dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
                dimension,
                pass: reviewerMode === "pass" && !(
                  dimension === "unkeyed_subject_accuracy" && generated &&
                  (rejectEveryGeneration || titleIndex < rejectedGenerationCount)
                ),
                evidenceQuote: `Verified ${dimension}.`,
                confidence: 0.96,
              })),
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (reqBody.stage === "adversarial_probes") {
        return new Response(
          JSON.stringify({
            model: "claude-sonnet-4-5",
            provider: "anthropic",
            output: {
              probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({
                probe,
                pass: reviewerMode === "pass",
                evidenceQuote: "clean",
                confidence: 0.97,
              })),
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
    }
    return new Response(JSON.stringify({ error: "stubbed" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

before(async () => {
  if (SKIP) return;
  savedFixtureEnv = {
    LEARNING_TEST_MODE: process.env.LEARNING_TEST_MODE,
    FIXTURE_AUTH_TOKEN: process.env.FIXTURE_AUTH_TOKEN,
    E2E_LEARNER_NAME_MARKER: process.env.E2E_LEARNER_NAME_MARKER,
  };
  process.env.LEARNING_TEST_MODE = "1";
  process.env.FIXTURE_AUTH_TOKEN = FIXTURE_AUTH_TOKEN;
  process.env.E2E_LEARNER_NAME_MARKER = "E2E";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  // Two independent Fastify replicas backed by the same real Postgres database.
  replicaA = await buildApp();
  replicaB = await buildApp();
  installFetchStub();
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await replicaA?.close?.();
  await replicaB?.close?.();
  if (db && closeDb) await closeDb(db);
  for (const [key, value] of Object.entries(savedFixtureEnv ?? {})) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

interface SeededFamily {
  tenantId: string;
  learnerId: string;
  parentToken: string;
  learnerToken: string;
}

async function seedFamily(grade = "3"): Promise<SeededFamily> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `s1260-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Recovery Parent", email: `s1260-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Recovery Learner", email: `s1260-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Recovery Learner", gradeLevel: grade } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: grade },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
    baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
  };
}

async function seedPassedVerdictForNova(tenantId: string, learnerId: string) {
  // Run one warm check or pre-warm via a real passing review when needed; our
  // fetch stub passes WS9 directly when reviewerMode === "pass" OR we can
  // verify against real WS9 signing in tests.
  void tenantId;
  void learnerId;
}

async function injectJson(
  app: any,
  token: string,
  method: "GET" | "POST",
  url: string,
  opts: { payload?: unknown; headers?: Record<string, string> } = {},
) {
  const res = await app.inject({
    method,
    url,
    headers: {
      authorization: `Bearer ${token}`,
      ...(opts.headers ?? {}),
    },
    ...(opts.payload !== undefined ? { payload: opts.payload } : {}),
  });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, headers: res.headers };
}

async function useGeneratedLessons(t: TestContext) {
  const values = {
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
    [GENERATED_LESSONS_FLAG_ENV]: "true",
    [GENERATED_LESSONS_KILL_ENV]: undefined,
    AIVO_TEST_BRIDGE_ENABLED: undefined,
    AIVO_TEST_BRIDGE_TENANTS: undefined,
    [TEST_BRIDGE_AUTHORED_FALLBACK_ENV]: undefined,
    AIVO_LESSON_RESERVE_REFILL: "off",
    AIVO_UNIFIED_ENVELOPE_GATES: "true",
    LESSON_FRESH_DEADLINE_MS: undefined,
    AIVO_PREPARE_INTERACTIVE_BUDGET_MS: "10000",
  };
  for (const [key, value] of Object.entries(values)) {
    const original = process.env[key];
    t.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    generationCalls = 0;
    generationFailure = false;
    beforeGeneration = undefined;
    rejectedGenerationCount = 0;
    rejectEveryGeneration = false;
    generatedTitles.length = 0;
    generatedReviewTitles.length = 0;
    generatedChoices.clear();
    generatedOrderings.length = 0;
  });

  // Generation is cached across learners. Keep earlier runs of this fixture
  // from serving a synthetic script before this test reaches its generator.
  const scripts = dbm.generatedLessonScripts;
  const clearCachedFixtures = () => db.delete(scripts).where(orm.and(orm.eq(scripts.model, GENERATION_MODEL), orm.eq(scripts.status, "active")));
  await clearCachedFixtures();
  t.after(async () => { await clearCachedFixtures(); });
}

const prepareUrl = "/api/learning/lesson-shell/prepare";

function startLesson(fam: SeededFamily, key: string, intent: Record<string, unknown> = {}) {
  return injectJson(replicaA, fam.parentToken, "POST", prepareUrl, {
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true, ...intent },
    headers: { "idempotency-key": key },
  });
}

function readPrepare(fam: SeededFamily, key: string) {
  return injectJson(replicaB, fam.parentToken, "GET", `${prepareUrl}?learnerId=${fam.learnerId}&tutorSlug=nova`, {
    headers: { "idempotency-key": key },
  });
}

function learnerSessions(fam: SeededFamily) {
  return db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.learnerId, fam.learnerId));
}

async function pinAlphaRoute(fam: SeededFamily, extra: Record<string, unknown> = {}) {
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const res = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-pinned-alpha",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: {
      ...mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" }),
      copies: 2,
      ...extra,
    },
  });
  return { statusCode: res.statusCode, body: res.json() as Record<string, any> };
}

async function e2eFamily(grade = "4"): Promise<SeededFamily> {
  const fam = await seedFamily(grade);
  await db.update(dbm.learners)
    .set({ name: "Recovery Learner E2E" })
    .where(orm.eq(dbm.learners.id, fam.learnerId));
  return fam;
}

async function reserveItems(fam: SeededFamily) {
  return db.select().from(dbm.lessonReserveItems).where(orm.and(
    orm.eq(dbm.lessonReserveItems.learnerId, fam.learnerId),
    orm.eq(dbm.lessonReserveItems.tutorSlug, "nova"),
    orm.eq(dbm.lessonReserveItems.format, "lesson_shell"),
  ));
}

async function waitForLateGeneration() {
  const scripts = dbm.generatedLessonScripts;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const [cached] = await db.select({ id: scripts.id }).from(scripts).where(orm.and(
      orm.eq(scripts.model, GENERATION_MODEL), orm.eq(scripts.status, "active"),
    )).limit(1);
    if (cached) return;
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  assert.fail("the synthetic fresh generation never finished caching");
}

test("simultaneous starts with the same Idempotency-Key across two replicas produce ONE deliverable session and ONE completion", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "false";
  try {
    const fam = await seedFamily();
    const opKey = `s1260-concurrent-${randomUUID()}`;
    const body = { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true };

    const [resA, resB] = await Promise.all([
      injectJson(replicaA, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
        payload: body,
        headers: { "idempotency-key": opKey, "x-request-id": "req-conc-a" },
      }),
      injectJson(replicaB, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
        payload: body,
        headers: { "idempotency-key": opKey, "x-request-id": "req-conc-b" },
      }),
    ]);

    assert.equal(resA.status, 200, JSON.stringify(resA.body));
    assert.equal(resB.status, 200, JSON.stringify(resB.body));
    assert.ok(resA.body.sessionId, "replica A returned sessionId");
    assert.equal(resA.body.sessionId, resB.body.sessionId, "both concurrent replicas returned the exact same sessionId");
    assert.equal(resA.headers["x-request-id"], "req-conc-a");
    assert.equal(resB.headers["x-request-id"], "req-conc-b");

    const sessions = await db
      .select()
      .from(dbm.lessonSessions)
      .where(orm.eq(dbm.lessonSessions.learnerId, fam.learnerId));
    assert.equal(sessions.length, 1, "exactly ONE lesson_sessions row was committed");

    // Concurrent completion across both replicas produces exactly ONE summary.
    const [compA, compB] = await Promise.all([
      injectJson(replicaA, fam.parentToken, "POST", `/api/learning/lesson-shell/${resA.body.sessionId}/complete`, { payload: {} }),
      injectJson(replicaB, fam.parentToken, "POST", `/api/learning/lesson-shell/${resA.body.sessionId}/complete`, { payload: {} }),
    ]);
    assert.equal(compA.status, 200, JSON.stringify(compA.body));
    assert.equal(compB.status, 200, JSON.stringify(compB.body));
    const summaries = await db
      .select()
      .from(dbm.lessonSessionSummaries)
      .where(orm.eq(dbm.lessonSessionSummaries.lessonSessionId, resA.body.sessionId));
    assert.equal(summaries.length, 1, "exactly ONE completion summary row exists");
  } finally {
    process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  }
});

test("client disconnect after commit reconciles via GET and POST on a second replica without duplicating sessions", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "false";
  try {
    const fam = await seedFamily();
    const opKey = `s1260-disconnect-${randomUUID()}`;
    const body = { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true };

    const first = await injectJson(replicaA, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: body,
      headers: { "idempotency-key": opKey },
    });
    assert.equal(first.status, 200);
    const sid = first.body.sessionId;
    assert.ok(sid);

    // Client "lost" the response and reconciles via GET on replica B.
    const reconciled = await injectJson(
      replicaB,
      fam.parentToken,
      "GET",
      `/api/learning/lesson-shell/prepare?learnerId=${fam.learnerId}&tutorSlug=nova`,
      { headers: { "idempotency-key": opKey } },
    );
    assert.equal(reconciled.status, 200, JSON.stringify(reconciled.body));
    assert.equal(reconciled.body.operationState, "ready");
    assert.equal(reconciled.body.replayed, true);
    assert.equal(reconciled.body.sessionId, sid);
    // The replay names the same source as the first answer (the client labels the lesson from it).
    assert.ok(first.body.contentSource, "the first answer names its content source");
    assert.equal(reconciled.body.contentSource, first.body.contentSource);
    assert.equal(reconciled.body.generationMode, first.body.generationMode);
    assert.equal(reconciled.body.serveState, first.body.serveState);

    // Client also retries POST with the same key on replica B.
    const retried = await injectJson(replicaB, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: body,
      headers: { "idempotency-key": opKey },
    });
    assert.equal(retried.status, 200);
    assert.equal(retried.body.replayed, true);
    assert.equal(retried.body.sessionId, sid);
    assert.equal(retried.body.contentSource, first.body.contentSource);
    assert.equal(retried.body.serveState, first.body.serveState);

    const sessions = await db
      .select()
      .from(dbm.lessonSessions)
      .where(orm.eq(dbm.lessonSessions.learnerId, fam.learnerId));
    assert.equal(sessions.length, 1);
  } finally {
    process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  }
});

test("cold prepare exceeding interactive budget returns 202 preparing and finishes durably for cross-replica GET reconciliation", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  process.env.AIVO_PREPARE_INTERACTIVE_BUDGET_MS = "100";
  reviewerMode = "pass";
  reviewerDelayMs = 220;
  reviewerCalls = 0;

  try {
    const fam = await seedFamily();
    await seedPassedVerdictForNova(fam.tenantId, fam.learnerId);
    const opKey = `s1260-cold202-${randomUUID()}`;

    const initial = await injectJson(replicaA, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: {
        learnerId: fam.learnerId,
        tutorSlug: "nova",
        mode: "lesson",
        startFresh: true,
        acceptsStatuses: ["preparing"],
      },
      headers: { "idempotency-key": opKey, "x-request-id": "req-cold-202" },
    });

    assert.equal(initial.status, 202, `expected 202 preparing, got ${initial.status}: ${JSON.stringify(initial.body)}`);
    assert.equal(initial.body.status, "preparing");
    assert.equal(initial.body.operationState, "pending");
    assert.equal(initial.body.operationKey, opKey);
    assert.equal(initial.headers["x-request-id"], "req-cold-202");

    // Immediately polling replica B must observe pending (never an unreviewed session).
    const immediate = await injectJson(
      replicaB,
      fam.parentToken,
      "GET",
      `/api/learning/lesson-shell/prepare?learnerId=${fam.learnerId}&tutorSlug=nova`,
      { headers: { "idempotency-key": opKey } },
    );
    assert.equal(immediate.status, 202);
    assert.equal(immediate.body.operationState, "pending");
    assert.equal(immediate.body.sessionId, undefined, "pending operation must never yield a sessionId");

    // Poll replica B until the background review settles.
    let settled: { status: number; body: any } | null = null;
    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 75));
      const polled = await injectJson(
        replicaB,
        fam.parentToken,
        "GET",
        `/api/learning/lesson-shell/prepare?learnerId=${fam.learnerId}&tutorSlug=nova`,
        { headers: { "idempotency-key": opKey } },
      );
      if (polled.status !== 202) {
        settled = polled;
        break;
      }
    }
    assert.ok(settled, "background prepare must settle");
    assert.equal(settled.status, 200, `expected 200 ready after background WS9 pass, got ${settled.status}: ${JSON.stringify(settled.body)}`);
    assert.equal(settled.body.operationState, "ready");
    assert.equal(settled.body.replayed, true);
    assert.ok(settled.body.sessionId, "settled response must include committed sessionId");
    // A 202-then-GET client still learns where the lesson came from.
    assert.equal(settled.body.contentSource, (await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, settled.body.sessionId)))[0].contentSource);
    assert.ok(settled.body.contentSource, "the settled replay names its content source");
    assert.ok(settled.body.serveState, "the settled replay names its serve state");

    const sessions = await db
      .select()
      .from(dbm.lessonSessions)
      .where(orm.eq(dbm.lessonSessions.learnerId, fam.learnerId));
    assert.equal(sessions.length, 1, "exactly ONE gate-approved session was committed");
    assert.equal((sessions[0].qualityGateResult as any)?.unifiedEnvelopeGate?.passed, true);
    assert.ok(reviewerCalls >= 3, `real WS9 review pipeline must have run (calls=${reviewerCalls})`);
  } finally {
    delete process.env.AIVO_PREPARE_INTERACTIVE_BUDGET_MS;
    reviewerDelayMs = 0;
  }
});

test("rejected review and unavailable reviewer commit ZERO sessions and persist refused state on GET and POST", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  reviewerDelayMs = 0;

  // Case A: rejected WS9 review
  reviewerMode = "reject";
  const famReject = await seedFamily();
  const keyReject = `s1260-reject-${randomUUID()}`;
  const rejRes = await injectJson(replicaA, famReject.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    payload: { learnerId: famReject.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    headers: { "idempotency-key": keyReject, "x-request-id": "req-reject-1" },
  });
  assert.equal(rejRes.status, 503, JSON.stringify(rejRes.body));
  assert.equal(rejRes.body.code, "lesson_gate_failed");
  assert.equal(rejRes.body.operationState, "refused");
  assert.ok(Array.isArray(rejRes.body.failedGates) && rejRes.body.failedGates.includes("redteam-review"));
  // Staging 1262: the refusal says what happened. The reviewer named a fault
  // in this authored lesson, so an identical request ends the same way.
  assert.equal(rejRes.body.retryable, false);
  assert.equal(rejRes.body.verdictOutcome, "rejected");
  assert.equal(rejRes.body.verdictSource, "fresh_review");
  assert.ok(rejRes.body.reviewFailureReasons.length > 0 && rejRes.body.reviewFailureReasons.length <= 8);
  assert.ok(rejRes.body.reviewFailureReasons.every((code: string) => /^[A-Za-z0-9_.:\-]+$/.test(code)), "codes only");
  assert.match(rejRes.body.verdictId, /^rtv_/);
  assert.match(rejRes.body.lessonDigestPrefix, /^[0-9a-f]{12}$/);
  assert.equal(rejRes.body.contentSource, "authored");
  assert.deepEqual(rejRes.body.fallbacksTried, []);
  assert.equal(rejRes.body.scriptRetired, false);

  const rejectSessions = await db
    .select()
    .from(dbm.lessonSessions)
    .where(orm.eq(dbm.lessonSessions.learnerId, famReject.learnerId));
  assert.equal(rejectSessions.length, 0, "rejected review must NEVER insert a lesson_sessions row");

  const getRej = await injectJson(
    replicaB,
    famReject.parentToken,
    "GET",
    `/api/learning/lesson-shell/prepare?learnerId=${famReject.learnerId}&tutorSlug=nova`,
    { headers: { "idempotency-key": keyReject } },
  );
  assert.equal(getRej.status, 503);
  assert.equal(getRej.body.operationState, "refused");
  assert.equal(getRej.body.sessionId, undefined);
  assert.equal(getRej.body.verdictId, rejRes.body.verdictId, "the reconcile read carries the same diagnosis");
  assert.equal(getRej.body.retryable, false);

  // A retry under the SAME key while the reviewer still rejects re-runs the
  // review (a fresh refusal, never a silent ready) …
  const retryRej = await injectJson(replicaB, famReject.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    payload: { learnerId: famReject.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    headers: { "idempotency-key": keyReject, "x-request-id": "req-reject-2" },
  });
  assert.equal(retryRej.status, 503);
  assert.equal(retryRej.body.operationState, "refused");
  assert.equal(retryRej.body.sessionId, undefined);
  assert.equal(retryRej.body.requestId, "req-reject-2");
  // … and although the refusal is `retryable: false` (a hint about an
  // immediate retry), it does not pin the key for the operation TTL: the
  // gate is read again, here from the verdict cache.
  assert.equal(retryRej.body.verdictSource, "cache_hit", "a gate refusal is re-evaluated under a reused key, not replayed");
  assert.equal(retryRej.body.verdictId, rejRes.body.verdictId);
  // (A rejected content digest stays rejected — WS9 caches that verdict per
  // digest — so recovery under a reused key is proven on the UNAVAILABLE
  // reviewer below, the transient the staging incident actually hit.)

  // Case B: unavailable WS9 reviewer
  reviewerMode = "unavailable";
  const famUnavail = await seedFamily();
  const keyUnavail = `s1260-unavail-${randomUUID()}`;
  const unavailRes = await injectJson(replicaA, famUnavail.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    payload: { learnerId: famUnavail.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    headers: { "idempotency-key": keyUnavail },
  });
  assert.equal(unavailRes.status, 503);
  assert.equal(unavailRes.body.code, "lesson_gate_failed");
  assert.equal(unavailRes.body.operationState, "refused");
  // A reviewer that could not answer decided nothing: this one is retryable.
  assert.equal(unavailRes.body.retryable, true);
  assert.equal(unavailRes.body.verdictOutcome, "unavailable_refused");
  assert.ok(unavailRes.body.reviewFailureReasons.includes("reviewer_unavailable"));
  const unavailSessions = await db
    .select()
    .from(dbm.lessonSessions)
    .where(orm.eq(dbm.lessonSessions.learnerId, famUnavail.learnerId));
  assert.equal(unavailSessions.length, 0, "unavailable reviewer must NEVER commit a session");

  // Once the reviewer is back, the SAME key (the Today-plan client reuses one
  // activation command id per task) serves a lesson instead of pinning the
  // task to its first refusal for the operation TTL.
  reviewerMode = "pass";
  const recovered = await injectJson(replicaB, famUnavail.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    payload: { learnerId: famUnavail.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    headers: { "idempotency-key": keyUnavail },
  });
  assert.equal(recovered.status, 200, JSON.stringify(recovered.body));
  assert.equal(recovered.body.operationState, "ready");
  assert.ok(recovered.body.sessionId);
  const recoveredGet = await injectJson(
    replicaA,
    famUnavail.parentToken,
    "GET",
    `/api/learning/lesson-shell/prepare?learnerId=${famUnavail.learnerId}&tutorSlug=nova`,
    { headers: { "idempotency-key": keyUnavail } },
  );
  assert.equal(recoveredGet.status, 200);
  assert.equal(recoveredGet.body.operationState, "ready");
  assert.equal(recoveredGet.body.sessionId, recovered.body.sessionId);
});

test("a worker whose lease expired cannot publish, refuse or delete the replacement operation", { skip: SKIP }, async () => {
  const ops = await import("../src/services/prepare-operation.js");
  const fam = await seedFamily();
  const key = {
    tenantId: fam.tenantId, route: `lesson-shell-prepare:${fam.learnerId}:nova`,
    idempotencyKey: randomUUID(), intentHash: "same-intent",
  };
  const stale = await ops.reservePrepareOperation(db, {
    ...key, requestId: "first", now: new Date(Date.now() - 60_000), leaseMs: 1_000,
  });
  assert.equal(stale.kind, "acquired");
  const oldOwner = { ...key, ...stale.record };
  const ready = { servedStatus: "ready", envelopeGatePassed: true, sessionId: randomUUID() };
  await assert.rejects(ops.publishPrepareReady(db, { ...oldOwner, ...ready }), ops.PrepareLeaseLostError);

  const next = await ops.reservePrepareOperation(db, { ...key, requestId: "second" });
  assert.equal(next.kind, "acquired");
  const observed = await ops.readPrepareOperationRow(db, key);
  assert.ok(observed);
  assert.equal(await ops.reclaimPrepareOperation(db, { ...key, observed, requestId: "third" }), null);
  const lateFailure = { ...oldOwner, statusCode: 503, body: { code: "prepare_failed" } };
  await ops.publishPrepareRefused(db, lateFailure);
  await ops.releasePendingPrepareOperation(db, oldOwner);
  await assert.rejects(ops.publishPrepareReady(db, { ...oldOwner, ...ready }), ops.PrepareLeaseLostError);
  assert.deepEqual((await ops.readPrepareOperationRow(db, key))?.responseBody, next.record);

  await ops.publishPrepareReady(db, { ...key, ...next.record, ...ready });
  await ops.publishPrepareRefused(db, lateFailure);
  const result = ops.classifyPrepareOperationRow(await ops.readPrepareOperationRow(db, key));
  assert.equal(result.state, "ready");
  assert.equal(result.sessionId, ready.sessionId);
  assert.equal(result.record?.requestId, "second");
  const completed = await ops.readPrepareOperationRow(db, key);
  assert.ok(completed);
  assert.equal(await ops.reclaimPrepareOperation(db, {
    ...key, observed: completed, requestId: "third", unreplayableSessionId: randomUUID(),
  }), null);
});

test("an ABANDONED session row and an expired pending operation NEVER replay as ready", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "false";
  try {
    const fam = await seedFamily();
    const opKey = `s1260-abandoned-${randomUUID()}`;
    const body = { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true };
    const created = await injectJson(replicaA, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: body,
      headers: { "idempotency-key": opKey },
    });
    assert.equal(created.status, 200);
    const sid = created.body.sessionId;

    // Abandon the row in Postgres; neither GET nor POST may ever replay it as ready.
    await db.update(dbm.lessonSessions).set({ status: "ABANDONED" }).where(orm.eq(dbm.lessonSessions.id, sid));

    const getAb = await injectJson(
      replicaB,
      fam.parentToken,
      "GET",
      `/api/learning/lesson-shell/prepare?learnerId=${fam.learnerId}&tutorSlug=nova`,
      { headers: { "idempotency-key": opKey } },
    );
    assert.equal(getAb.status, 200);
    assert.equal(getAb.body.operationState, "expired");
    assert.equal(getAb.body.sessionId, undefined);

    // A POST under the same key never replays the abandoned row: the key
    // names nothing deliverable, so the attempt takes it over and prepares a
    // NEW session.
    const postAb = await injectJson(replicaB, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: body,
      headers: { "idempotency-key": opKey },
    });
    assert.equal(postAb.status, 200, JSON.stringify(postAb.body));
    assert.equal(postAb.body.operationState, "ready");
    assert.ok(postAb.body.sessionId);
    assert.notEqual(postAb.body.sessionId, sid, "an ABANDONED session is never re-served");

    // Expired pending reservation row (stale lease, e.g. the owning pod died).
    const expiredKey = `s1260-expired-${randomUUID()}`;
    await db.insert(dbm.idempotencyKeys).values({
      tenantId: fam.tenantId,
      route: `lesson-shell-prepare:${fam.learnerId}:nova`,
      idempotencyKey: expiredKey,
      responseStatus: 202,
      responseBody: {
        version: 2,
        state: "pending",
        operationKey: expiredKey,
        intentHash: "any",
        requestId: "req-exp",
        startedAt: new Date(Date.now() - 300_000).toISOString(),
        leaseExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      },
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const getExp = await injectJson(
      replicaB,
      fam.parentToken,
      "GET",
      `/api/learning/lesson-shell/prepare?learnerId=${fam.learnerId}&tutorSlug=nova`,
      { headers: { "idempotency-key": expiredKey } },
    );
    assert.equal(getExp.status, 200);
    assert.equal(getExp.body.operationState, "expired");

    // The dead lease is reclaimed by the next POST instead of blocking the key.
    const postExp = await injectJson(replicaA, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: body,
      headers: { "idempotency-key": expiredKey },
    });
    assert.equal(postExp.status, 200, JSON.stringify(postExp.body));
    assert.equal(postExp.body.operationState, "ready");
    assert.ok(postExp.body.sessionId);
  } finally {
    process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  }
});

test("intent mismatch returns 409 conflict, distinct keys create independent sessions, and cross-tenant GET fails closed", { skip: SKIP }, async () => {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "false";
  try {
    const fam1 = await seedFamily();
    const fam2 = await seedFamily();
    const key1 = `s1260-act1-${randomUUID()}`;
    const key2 = `s1260-act2-${randomUUID()}`;

    const res1 = await injectJson(replicaA, fam1.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: { learnerId: fam1.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
      headers: { "idempotency-key": key1 },
    });
    assert.equal(res1.status, 200);

    // Reusing key1 with a DIFFERENT intent (mode: homework) -> 409 idempotency_key_conflict.
    const mismatch = await injectJson(replicaB, fam1.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: { learnerId: fam1.learnerId, tutorSlug: "nova", mode: "homework", startFresh: true },
      headers: { "idempotency-key": key1 },
    });
    assert.equal(mismatch.status, 409);
    assert.equal(mismatch.body.code, "idempotency_key_conflict");

    // Distinct key2 creates an independent session.
    const res2 = await injectJson(replicaB, fam1.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
      payload: { learnerId: fam1.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
      headers: { "idempotency-key": key2 },
    });
    assert.equal(res2.status, 200);
    assert.notEqual(res2.body.sessionId, res1.body.sessionId, "distinct authorized actions produce independent sessions");

    // Second tenant attempting to reconcile fam1's operation via GET fails closed.
    const crossTenant = await injectJson(
      replicaB,
      fam2.parentToken,
      "GET",
      `/api/learning/lesson-shell/prepare?learnerId=${fam1.learnerId}&tutorSlug=nova`,
      { headers: { "idempotency-key": key1 } },
    );
    assert.ok(crossTenant.status === 403 || crossTenant.status === 404, `expected 403/404, got ${crossTenant.status}`);
  } finally {
    process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  }
});

test("journey evidence: an empty reserve lets a slow generated lesson finish after the fresh deadline", { skip: SKIP }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await seedFamily(GENERATION_GRADE);
  process.env.LESSON_FRESH_DEADLINE_MS = "250";
  beforeGeneration = () => new Promise<void>((resolve) => setTimeout(resolve, 400));
  const key = `s1282-empty-reserve-${randomUUID()}`;

  const started = await startLesson(fam, key, { acceptsStatuses: ["preparing"] });
  // The old deadline path still caches a late model result. Let that write
  // finish before asserting so it cannot warm the next test's fresh cell.
  if (started.body.reason === "fresh_deadline_exceeded") await waitForLateGeneration();
  assert.equal(started.status, 200, JSON.stringify(started.body));
  assert.equal(started.body.operationState, "ready");
  assert.equal(started.body.lesson.title, generatedTitles[0]);
  assert.equal(generationCalls, 1);
  assert.deepEqual(generatedReviewTitles, generatedTitles);
  const replayed = await readPrepare(fam, key);
  assert.equal(replayed.body.sessionId, started.body.sessionId);
  assert.equal(replayed.body.operationState, "ready");
});

test("journey evidence: a stocked reserve is served at the fresh deadline in fresh-first mode", { skip: SKIP, timeout: 20_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await seedFamily(GENERATION_GRADE);
  const { driveShellReserveFill } = await import("../src/services/lesson-reserve-runner.js");
  const filled = await driveShellReserveFill(replicaA, db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "nova", trigger: "nightly" });
  assert.ok(filled.filled > 0, JSON.stringify(filled));

  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_test_bridge";
  process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
  process.env.AIVO_TEST_BRIDGE_TENANTS = fam.tenantId;
  process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV] = "true";
  process.env.LESSON_FRESH_DEADLINE_MS = "250";
  const calls = generationCalls;
  let releaseGeneration!: () => void;
  const blocked = new Promise<void>((resolve) => { releaseGeneration = resolve; });
  beforeGeneration = () => blocked;
  try {
    const started = await startLesson(fam, `s1282-stocked-reserve-${randomUUID()}`);
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(started.body.serveState, "reserve");
    assert.ok(started.body.servingReceipt.reserveItemId);
    assert.equal(generationCalls, calls + 1, "fresh generation began and was still blocked when the reserve was served");
    const [session] = await learnerSessions(fam);
    assert.equal(session.qualityGateResult.reserve.cause, "fresh_deadline");
  } finally {
    releaseGeneration();
    if (generationCalls === calls + 1) await waitForLateGeneration();
  }
});

test("journey evidence: a rejected generated lesson is replaced once in the same prepare operation", { skip: SKIP }, async (t) => {
  await useGeneratedLessons(t);
  rejectedGenerationCount = 1;
  const fam = await seedFamily(GENERATION_GRADE);
  const key = `s1282-recover-rejection-${randomUUID()}`;

  const ready = await startLesson(fam, key);
  assert.equal(ready.status, 200, JSON.stringify(ready.body));
  assert.equal(ready.body.operationState, "ready");
  assert.equal(generationCalls, 2);
  assert.deepEqual(generatedReviewTitles, generatedTitles);
  assert.equal(ready.body.lesson.title, generatedTitles[1]);
  const sessions = await learnerSessions(fam);
  assert.equal(sessions.length, 1, "only the gate-approved replacement was persisted");
  assert.equal(sessions[0].qualityGateResult.unifiedEnvelopeGate.passed, true);
  assert.equal((await readPrepare(fam, key)).body.sessionId, ready.body.sessionId);
});

test("journey evidence: two rejected candidates leave the existing typed refusal and no session", { skip: SKIP }, async (t) => {
  await useGeneratedLessons(t);
  rejectEveryGeneration = true;
  const fam = await seedFamily(GENERATION_GRADE);
  const key = `s1282-reject-both-${randomUUID()}`;

  const refused = await startLesson(fam, key);
  assert.equal(refused.status, 503, JSON.stringify(refused.body));
  assert.equal(refused.body.code, "lesson_gate_failed");
  assert.equal(refused.body.error, "lesson_gate_failed");
  assert.equal(refused.body.operationState, "refused");
  assert.equal(refused.body.verdictOutcome, "rejected");
  assert.equal(refused.body.contentSource, "generated");
  assert.deepEqual(refused.body.failedGates, ["redteam-review"]);
  assert.ok(refused.body.reviewFailureReasons.includes("unkeyed_subject_accuracy"));
  assert.match(refused.body.verdictId, /^rtv_/);
  assert.match(refused.body.lessonDigestPrefix, /^[0-9a-f]{12}$/);
  assert.equal(generationCalls, 2, "the prepare may regenerate once");
  assert.deepEqual(generatedReviewTitles, generatedTitles);
  assert.deepEqual(await learnerSessions(fam), []);
  assert.equal((await readPrepare(fam, key)).body.verdictId, refused.body.verdictId);
});

test("journey evidence: start fresh keeps the saved lesson until a replacement is committed", { skip: SKIP }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await seedFamily(GENERATION_GRADE);
  const saved = await startLesson(fam, `s1282-saved-${randomUUID()}`);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.ok(saved.body.sessionId);

  const [savedSession] = await learnerSessions(fam);
  const step = savedSession.sessionData.lessonShell.lesson.steps[0];
  const answered = await injectJson(replicaA, fam.parentToken, "POST", `/api/learning/lesson-shell/${saved.body.sessionId}/answer`, {
    payload: { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: randomUUID() },
  });
  assert.equal(answered.status, 200, JSON.stringify(answered.body));
  const paused = await injectJson(replicaA, fam.parentToken, "POST", `/api/learning/lesson-shell/${saved.body.sessionId}/pause`, { payload: {} });
  assert.equal(paused.status, 200, JSON.stringify(paused.body));
  assert.equal(paused.body.accepted, true);
  const scripts = dbm.generatedLessonScripts;
  assert.ok(savedSession.generatedScriptId);
  await db.update(scripts).set({ status: "retired" }).where(orm.eq(scripts.id, savedSession.generatedScriptId));
  generationFailure = true;
  const refused = await startLesson(fam, `s1282-fresh-refusal-${randomUUID()}`);
  assert.equal(refused.status, 503, JSON.stringify(refused.body));
  assert.equal(refused.body.code, "lesson_generation_unavailable");
  assert.equal(generationCalls, 2, "the replacement generation failed");
  const [current] = await learnerSessions(fam);
  assert.equal(current.id, saved.body.sessionId);
  assert.ok(["CONTENT_READY", "IN_PROGRESS"].includes(current.status));

  const events = dbm.lessonShellEvents;
  const abandonment = () => db.select().from(events).where(orm.and(
    orm.eq(events.lessonSessionId, saved.body.sessionId),
    orm.eq(events.eventType, "lesson_abandoned"),
  ));
  assert.deepEqual(await abandonment(), []);
  const resumed = await startLesson(fam, `s1282-resume-${randomUUID()}`, { startFresh: false, resumeSessionId: saved.body.sessionId });
  assert.equal(resumed.status, 200, JSON.stringify(resumed.body));
  assert.equal(resumed.body.sessionId, saved.body.sessionId);
  assert.equal(resumed.body.stepIndex, 1);

  generationFailure = false;
  const replaced = await startLesson(fam, `s1282-fresh-success-${randomUUID()}`);
  assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
  assert.notEqual(replaced.body.sessionId, saved.body.sessionId);
  const committed = await learnerSessions(fam);
  assert.equal(committed.find((session: { id: string }) => session.id === saved.body.sessionId)?.status, "ABANDONED");
  assert.ok(committed.some((session: { id: string }) => session.id === replaced.body.sessionId));
  assert.deepEqual((await abandonment()).map((event: { payload: unknown }) => event.payload), [{ reason: "start_fresh" }]);
});

test("DV1-6: mobile pinned-alpha fixture is deterministic and a real learner prepare claims it", { skip: SKIP, timeout: 120_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await e2eFamily();
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const mobileBody = mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" });

  const unauthenticated = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-pinned-alpha",
    payload: mobileBody,
  });
  assert.equal(unauthenticated.statusCode, 404);
  assert.deepEqual(unauthenticated.json(), { error: "Not found" });

  const depth = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: mobileBody,
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 400));
  const objectiveId = depth.json().objectiveId as string;
  assert.ok(objectiveId);
  const matchingPrefix = `${objectiveId.slice(0, objectiveId.lastIndexOf("."))}.`;

  const drifted = await pinAlphaRoute(fam, { expectObjectivePrefix: "not-a-matching-objective." });
  assert.equal(drifted.statusCode, 409);
  assert.equal(drifted.body.error, "objective_drift");
  assert.equal(drifted.body.objectiveId, objectiveId);
  assert.deepEqual(await reserveItems(fam), [], "objective drift writes no reserve rows");
  assert.deepEqual(await learnerSessions(fam), [], "objective drift creates no session");

  const pinned = await pinAlphaRoute(fam, { expectObjectivePrefix: matchingPrefix });
  assert.equal(pinned.statusCode, 200, JSON.stringify(pinned.body));
  assert.equal(pinned.body.status, "reserve_pinned");
  assert.equal(pinned.body.objectiveId, objectiveId);
  assert.equal(pinned.body.claimable, 2);
  assert.equal(pinned.body.stocked, 2);
  assert.equal(pinned.body.reused, false);
  assert.match(pinned.body.contentHash, /^sha256:[0-9a-f]{64}$/);
  assert.ok(pinned.body.generationId);
  const firstRows = await reserveItems(fam);
  assert.equal(firstRows.length, 2);
  assert.ok(firstRows.every((row: any) => row.contentHash === pinned.body.contentHash));
  assert.ok(firstRows.every((row: any) => row.generationId === pinned.body.generationId));

  const repeated = await pinAlphaRoute(fam, { expectObjectivePrefix: matchingPrefix });
  assert.equal(repeated.statusCode, 200, JSON.stringify(repeated.body));
  assert.equal(repeated.body.status, "reserve_pinned");
  assert.equal(repeated.body.stocked, 0);
  assert.equal(repeated.body.reused, true);
  assert.equal(repeated.body.contentHash, pinned.body.contentHash);
  assert.equal(repeated.body.generationId, pinned.body.generationId);
  assert.equal((await reserveItems(fam)).length, 2, "repeat convergence inserts only the shortfall");

  generationFailure = true;
  try {
    const prepared = await injectJson(replicaA, fam.learnerToken, "POST", prepareUrl, {
      payload: mobileBody,
      headers: { "idempotency-key": `dv1-6-mobile-claim-${randomUUID()}` },
    });
    assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
    assert.equal(prepared.body.serveState, "reserve");
    assert.equal(prepared.body.contentSource, "generated");
    assert.equal(prepared.body.servingReceipt.origin, "reserve_generation");
    assert.equal(prepared.body.lesson.title, firstRows[0]!.script.lesson.title);
  } finally {
    generationFailure = false;
  }
});

test("DV1-6: a rejected re-review is not stored as a pinned reserve copy", { skip: SKIP, timeout: 120_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await e2eFamily();
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const mobileBody = mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" });
  const depth = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: mobileBody,
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 400));
  const objectiveId = depth.json().objectiveId as string;
  const matchingPrefix = `${objectiveId.slice(0, objectiveId.lastIndexOf("."))}.`;
  const first = await pinAlphaRoute(fam, { copies: 1, expectObjectivePrefix: matchingPrefix });
  assert.equal(first.statusCode, 200, JSON.stringify(first.body));
  assert.equal(first.body.claimable, 1);
  const rows = await reserveItems(fam);
  assert.equal(rows.length, 1);
  const review = rows[0]!.qualityGateResult.reserveGateReview as { lessonDigest: string };
  assert.ok(review.lessonDigest);
  const cachedVerdicts = dbm.redteamReviewVerdicts;
  await db.delete(cachedVerdicts).where(orm.and(
    orm.eq(cachedVerdicts.tenantId, fam.tenantId),
    orm.eq(cachedVerdicts.lessonDigest, review.lessonDigest),
  ));

  reviewerMode = "reject";
  try {
    const refused = await pinAlphaRoute(fam, { copies: 2, expectObjectivePrefix: matchingPrefix });
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.body.error, "reserve_refused");
    assert.ok(refused.body.refusalCodes.includes("served_lesson_gate"), JSON.stringify(refused.body));
    assert.equal(refused.body.claimable, 1);
    assert.equal((await reserveItems(fam)).length, 1, "a refused copy review is never inserted");
  } finally {
    reviewerMode = "pass";
  }
});

test("DV1-6: a content-review-revoked source is never copied by pinned-alpha", { skip: SKIP, timeout: 120_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await e2eFamily();
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const mobileBody = mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" });
  const depth = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: mobileBody,
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 400));
  const objectiveId = depth.json().objectiveId as string;
  const matchingPrefix = `${objectiveId.slice(0, objectiveId.lastIndexOf("."))}.`;
  const first = await pinAlphaRoute(fam, { copies: 1, expectObjectivePrefix: matchingPrefix });
  assert.equal(first.statusCode, 200, JSON.stringify(first.body));
  assert.equal(first.body.claimable, 1);
  const [source] = await reserveItems(fam);
  assert.ok(source);
  assert.ok(source.qualityGateResult.reserveGateReview);

  await db.update(dbm.lessonReserveItems)
    .set({ state: "invalidated", invalidatedReason: "content_review_revoked", invalidatedAt: new Date() })
    .where(orm.eq(dbm.lessonReserveItems.id, source.id));

  generationFailure = true;
  try {
    const refused = await pinAlphaRoute(fam, { copies: 2, expectObjectivePrefix: matchingPrefix });
    assert.equal(refused.statusCode, 409, JSON.stringify(refused.body));
    assert.equal(refused.body.error, "reserve_refused");
    assert.equal(refused.body.claimable, 0);
    const rows = await reserveItems(fam);
    assert.equal(rows.length, 1, "no copy of the revoked source is inserted");
    assert.equal(rows[0]!.generationId, source.generationId);
    assert.equal(rows[0]!.state, "invalidated");
    assert.equal(rows[0]!.invalidatedReason, "content_review_revoked");
  } finally {
    generationFailure = false;
  }
});

test("DV1-6: pinned-alpha does not copy a source with an old prompt version", { skip: SKIP, timeout: 120_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await e2eFamily();
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const mobileBody = mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" });
  const depth = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: mobileBody,
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 400));
  const objectiveId = depth.json().objectiveId as string;
  const matchingPrefix = `${objectiveId.slice(0, objectiveId.lastIndexOf("."))}.`;
  const first = await pinAlphaRoute(fam, { copies: 1, expectObjectivePrefix: matchingPrefix });
  assert.equal(first.statusCode, 200, JSON.stringify(first.body));
  const [source] = await reserveItems(fam);
  assert.ok(source);

  await db.update(dbm.lessonReserveItems)
    .set({ promptVersion: `${source.promptVersion}-old` })
    .where(orm.eq(dbm.lessonReserveItems.id, source.id));

  generationFailure = true;
  try {
    const refused = await pinAlphaRoute(fam, { copies: 2, expectObjectivePrefix: matchingPrefix });
    assert.equal(refused.statusCode, 409, JSON.stringify(refused.body));
    assert.equal(refused.body.error, "reserve_refused");
    assert.equal(refused.body.reused, false);
    assert.equal(refused.body.claimable, 0);
    const rows = await reserveItems(fam);
    assert.equal(rows.length, 1, "the old-version source is not copied");
    assert.equal(rows[0]!.id, source.id);
    assert.equal(rows[0]!.generationId, source.generationId);
    assert.equal(rows[0]!.promptVersion, `${source.promptVersion}-old`);
  } finally {
    generationFailure = false;
  }
});

test("DV1-6: pinned-alpha re-reviews and copies a same-version source across profile revisions", { skip: SKIP, timeout: 120_000 }, async (t) => {
  await useGeneratedLessons(t);
  const fam = await e2eFamily();
  const { mobileStagePrepareBody } = await import("../../../scripts/e2e/lesson-servability.mjs");
  const mobileBody = mobileStagePrepareBody({ learnerId: fam.learnerId, tutorSlug: "nova" });
  const depth = await replicaA.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": FIXTURE_AUTH_TOKEN },
    payload: mobileBody,
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 400));
  const objectiveId = depth.json().objectiveId as string;
  const matchingPrefix = `${objectiveId.slice(0, objectiveId.lastIndexOf("."))}.`;
  const first = await pinAlphaRoute(fam, { copies: 1, expectObjectivePrefix: matchingPrefix });
  assert.equal(first.statusCode, 200, JSON.stringify(first.body));
  const [source] = await reserveItems(fam);
  assert.ok(source);
  const review = source.qualityGateResult.reserveGateReview as { lessonDigest: string };
  assert.ok(review.lessonDigest);
  await db.delete(dbm.redteamReviewVerdicts).where(orm.and(
    orm.eq(dbm.redteamReviewVerdicts.tenantId, fam.tenantId),
    orm.eq(dbm.redteamReviewVerdicts.lessonDigest, review.lessonDigest),
  ));
  const reviewsBeforeCopy = reviewerCalls;
  await db.update(dbm.lessonReserveItems)
    .set({ profileRevision: `${source.profileRevision}-older` })
    .where(orm.eq(dbm.lessonReserveItems.id, source.id));

  generationFailure = true;
  reviewerMode = "pass";
  reviewerDelayMs = 0;
  try {
    const copied = await pinAlphaRoute(fam, { copies: 1, expectObjectivePrefix: matchingPrefix });
    assert.equal(copied.statusCode, 200, JSON.stringify(copied.body));
    assert.equal(copied.body.status, "reserve_pinned");
    assert.equal(copied.body.reused, true);
    assert.equal(copied.body.stocked, 1);
    assert.equal(copied.body.claimable, 1);
    assert.ok(reviewerCalls > reviewsBeforeCopy, "the copied content is reviewed again");
    const rows = await reserveItems(fam);
    assert.equal(rows.length, 2);
    const copy = rows.find((row: any) => row.id !== source.id);
    assert.ok(copy);
    assert.equal(copy.generationId, source.generationId);
    assert.equal(copy.profileRevision, source.profileRevision);
    assert.equal(copy.promptVersion, source.promptVersion);
    assert.equal(copy.modelPolicyVersion, source.modelPolicyVersion);
    assert.equal(copy.safetyPolicyVersion, source.safetyPolicyVersion);
    assert.equal(copy.rubricVersion, source.rubricVersion);
    assert.equal(copy.groundingKey, source.groundingKey);
    assert.equal(copy.metering.source, "pinned_copy");
  } finally {
    generationFailure = false;
    reviewerMode = "pass";
    reviewerDelayMs = 0;
  }
});
