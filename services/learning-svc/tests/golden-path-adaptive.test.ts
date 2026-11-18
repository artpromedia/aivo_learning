/**
 * GOLDEN PATH — the executable definition of the product promise.
 *
 * A learner enrolled in grade 4 with math delivered at grade 2:
 *   1. prepare serves a GENERATED lesson: a skill from the math prerequisite
 *      graph inside [2..4], requested from ai-svc with grade_target=4 and
 *      delivery_level=2 (grade-level objectives, ability-level language);
 *   2. sessions rotate through DISTINCT skills as mastery accrues (the walk,
 *      not the same script forever);
 *   3. after three strong sessions, the completion signal carries >= 3
 *      distinct skills at on-grade mastery plus the learner's real placement
 *      profile — exactly what the recommendation service's upward rule needs
 *      to propose raising the delivery level for parent approval.
 *
 * DB-gated like lesson-shell.test.ts; ai-svc and recommendation-svc are
 * stubbed at the fetch seam so the test proves learning-svc's side of every
 * contract without network dependencies.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

/** Captured cross-service traffic. */
const aiRequests: any[] = [];
const candidatePayloads: any[] = [];
const realFetch = globalThis.fetch;

function generatedLessonFor(skillCode: string, topic: string) {
  return {
    title: `Lesson: ${topic}`.slice(0, 60),
    objective: `Grade-4 objective for ${skillCode}.`,
    why: "This helps you every day.",
    already: ["You know how to count.", "You know bigger and smaller."],
    byEnd: "By the end you'll get it.",
    skillCode,
    steps: [
      { id: "g1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "g2", stage: "guided", kind: "guided", prompt: "Try one with me.",
        simplePrompt: "Try with me.",
        choices: [{ t: "Right", correct: true }, { t: "Not this" }],
        hints: ["Look again."], masteryDelta: 12,
      },
      {
        id: "g3", stage: "practice", kind: "mcq", prompt: "Pick the answer.",
        simplePrompt: "Pick one.",
        choices: [{ t: "Yes", correct: true }, { t: "No" }],
        hints: ["Think about it."], difficultyTier: "core", masteryDelta: 12,
      },
      {
        id: "g4", stage: "show", kind: "mcq", prompt: "Show what you know.",
        simplePrompt: "Show me.",
        choices: [{ t: "This one", correct: true }, { t: "Other" }],
        hints: ["You know this."], isCheck: true, masteryDelta: 12,
      },
      { id: "g5", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
    ],
    nextUp: "More next time.",
    homeworkTie: null,
  };
}

function stubFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      aiRequests.push(body);
      const skill = /\(skill ([^)]+)\)/.exec(body.topic ?? "")?.[1] ?? "unknown-skill";
      return new Response(
        JSON.stringify({
          content: JSON.stringify(generatedLessonFor(skill, body.topic ?? "topic")),
          model: "stub-model",
          prompt_tokens: 10,
          completion_tokens: 200,
          quality_score: 0.95,
          quality_gate_passed: true,
          quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/recommendations/candidates")) {
      candidatePayloads.push(JSON.parse(init?.body ?? "{}"));
      return new Response(JSON.stringify({ accepted: true }), { status: 200 });
    }
    // Everything else (brain-svc adaptation, audit, engagement buses) is
    // best-effort in the routes — a refusal here exercises the fallbacks.
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
}

async function boot() {
  // ADR 0014 Decision 6: AIVO_LESSON_SCRIPT_MODE is the enablement switch
  // (llm_preferred = generate, authored fallback carries a typed reason);
  // AIVO_FEATURE_GENERATED_LESSONS remains only a kill switch (an explicit
  // false forces authored_only) — setting it true enables nothing by itself.
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "true";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  // Cell cache hygiene: generated scripts are cached per (tutor, skill,
  // grade, delivery) GLOBALLY — a warm cache from a previous run would
  // legitimately skip generation and break the "generation requested"
  // assertion. The test owns a clean cache for ITS cells only (gradeTarget
  // 4): test files run in parallel processes against the same database, and
  // lesson-source-provenance.test.ts owns the gradeTarget-3 cells.
  const { eq, inArray, and } = await import("drizzle-orm");
  await db
    .delete(dbmod.generatedLessonScripts)
    .where(eq(dbmod.generatedLessonScripts.gradeTarget, "4"));
  // Outbox hygiene: drainAdaptiveOutboxOnce claims the OLDEST due rows
  // table-wide (batchSize 25, ordered by next_attempt_at). Undelivered rows
  // accumulated by previous local runs would fill the batch and starve THIS
  // run's signal rows, failing the delivery assertions for environmental
  // reasons. The drain semantics are correct in production (a resident
  // worker loops until the backlog clears); the test drains exactly once,
  // so it owns a clean backlog the same way it owns clean script cells.
  await db
    .delete(dbmod.adaptiveEventOutbox)
    .where(
      and(
        eq(dbmod.adaptiveEventOutbox.sourceService, "learning-svc"),
        inArray(dbmod.adaptiveEventOutbox.status, ["pending", "failed", "delivering"]),
      ),
    );
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  stubFetch();
}

interface Family { tenantId: string; learnerId: string; parentToken: string }

/** Grade-4 learner, math delivered at grade 2 — the canonical promise case. */
async function seedCanonicalLearner(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `golden-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Golden Parent", email: `golden-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Leo Golden", email: `golden-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({
    tenantId: t.id, userId: child.id, parentId: parent.id, name: "Leo Golden", gradeLevel: "4",
    curriculumAlignment: { grade_band: "4", delivery_level: "2", delivery_levels: { math: "2" } },
  } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id,
    masteryLevels: { math: 0.55 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "4", delivery_level: "2", delivery_levels: { math: "2" } },
    approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id, tenantId: t.id,
    thetaPlacement: -0.6, subjectThetas: { math: -0.6 },
    baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any).returning();
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function inject(fam: Family, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

/** A correct answer, from the shell's own inverse of its scoring rules. */
function responseFor(step: any): Record<string, unknown> {
  return correctAnswerFor(step as Step) as Record<string, unknown>;
}

/** One full strong session: prepare → all-correct answers → complete. */
async function playStrongSession(fam: Family): Promise<{ skillCode: string }> {
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true,
  });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const { sessionId, lesson } = prep.body;

  // The correct choice flags are server-side; read the composed script.
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const serverLesson = (row.sessionData as any).lessonShell.lesson;

  for (const step of serverLesson.steps) {
    const { status, body } = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response: responseFor(step), hintsUsed: 0, inputMode: "tap",
      clientEventId: `gp-${sessionId}-${step.id}`,
    });
    assert.equal(status, 200, `answer ${step.id}: ${JSON.stringify(body)}`);
    if (body.completed) break;
  }
  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return { skillCode: lesson.skillCode };
}

before(async () => { if (!SKIP) await boot(); });
after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

/**
 * Hold the outbox drain's leader lock for the span in which this file's rows
 * exist, the way a production replica does while it drains.
 *
 * The service's own drain worker runs inside every test process that builds
 * the app: `node:test` does not set NODE_ENV=test, which is what turns it off
 * (`src/index.ts`). It is a second fleet worker with a different delivery
 * path. It claims the oldest due rows table-wide, and after the hygiene
 * delete in `boot()` this learner's are the oldest. A signal row it claims
 * is `delivering` (then `failed`) in a process whose fetch this file did not
 * stub, so the pass below claims nothing and the payload is never captured
 * here. CI run 44378065788 failed exactly so: "drain stalled with this
 * learner's rows undelivered: delivered,delivered,delivering". Every other
 * suite drains by its own idempotency keys; this one drains as the fleet
 * worker, so it has to hold the fleet worker's lock.
 *
 * Replicas serialise on this lock, so while it is held no other replica can
 * start a drain, and it cannot be taken while one is mid-drain.
 */
async function leadOutboxDrain(): Promise<() => Promise<void>> {
  const { createDrizzleAdvisoryLock } = await import("@aivo/scheduling");
  const { LEARNING_OUTBOX_DRAIN_JOB } = await import("../src/index.js");
  const lock = createDrizzleAdvisoryLock(db as never);
  const deadline = Date.now() + 120_000;
  for (;;) {
    const release = await lock.tryAcquire(LEARNING_OUTBOX_DRAIN_JOB);
    if (release) return release;
    assert.ok(Date.now() < deadline, "another replica held the outbox drain's leader lock for two minutes");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

test("the promise, end to end: leveled generation → skill walk → upward evidence", { skip: SKIP }, async () => {
  const fam = await seedCanonicalLearner();
  const stopLeading = await leadOutboxDrain();
  try {
    await thePromise(fam);
  } finally {
    await stopLeading();
  }
});

async function thePromise(fam: Family): Promise<void> {

  // ---- Session 1: grade-4 objectives, grade-2 language, graph skill -------
  const s1 = await playStrongSession(fam);
  assert.ok(aiRequests.length >= 1, "generation must be requested");
  const gen = aiRequests[0];
  assert.equal(gen.grade_target, "4", "objectives anchored to the ENROLLED grade");
  assert.equal(gen.delivery_level, "2", "language written at the DELIVERY level");
  assert.equal(gen.content_type, "LESSON_SHELL");
  assert.ok(s1.skillCode.startsWith("ccss-math."), `graph skill expected, got ${s1.skillCode}`);
  const band = /ccss-math\.(\d+|K)\./.exec(s1.skillCode)?.[1];
  assert.ok(["2", "3", "4"].includes(band ?? ""), `skill band ${band} outside [2..4]`);

  // ---- Sessions 2-3: the walk advances through DISTINCT skills ------------
  const s2 = await playStrongSession(fam);
  const s3 = await playStrongSession(fam);
  const distinctSkills = new Set([s1.skillCode, s2.skillCode, s3.skillCode]);
  assert.equal(distinctSkills.size, 3, `sessions must rotate skills: ${[...distinctSkills].join(", ")}`);

  // ---- The upward-ratchet evidence contract (ADR 0011: durable) -----------
  // Completions no longer fire-and-forget: each enqueues an outbox row in
  // the SAME database, and the drain worker delivers with service auth.
  // Assert the durable rows, then run a real drain pass through the
  // authenticated delivery path (the stubbed fetch captures the payloads).
  const dbmod = await import("@aivo/db");
  const outboxRows = await db
    .select()
    .from(dbmod.adaptiveEventOutbox)
    .where(
      (await import("drizzle-orm")).eq(dbmod.adaptiveEventOutbox.learnerId, fam.learnerId),
    );
  const signalRows = outboxRows.filter(
    (r: { eventType: string }) => r.eventType === "learning.mastery_signals",
  );
  assert.ok(
    signalRows.length >= 3,
    `every completion enqueues a durable signal row; got ${signalRows.length}`,
  );
  // A7 closed loop (GL-A7-3): every completion joins its applied decision to
  // a measured outcome with evidence-derived reward signals.
  const outcomes = await db
    .select()
    .from(dbmod.adaptivePolicyOutcomes)
    .where(
      (await import("drizzle-orm")).eq(dbmod.adaptivePolicyOutcomes.learnerId, fam.learnerId),
    );
  assert.ok(outcomes.length >= 3, `every completion writes a policy outcome; got ${outcomes.length}`);
  for (const outcome of outcomes as any[]) {
    assert.equal(outcome.outcomeKind, "completed");
    assert.ok(outcome.decisionId, "the outcome links its applied decision");
    for (const signal of outcome.rewardSignals as Array<{ kind: string; value: number }>) {
      assert.equal(signal.kind, "mastery-gain", "reward signals are evidence-derived only");
      assert.ok(signal.value >= -1 && signal.value <= 1);
    }
  }
  const decisions = await db
    .select()
    .from(dbmod.adaptiveNextActionDecisions)
    .where(
      (await import("drizzle-orm")).eq(dbmod.adaptiveNextActionDecisions.learnerId, fam.learnerId),
    );
  const decisionIds = new Set(decisions.map((d: any) => d.id));
  for (const outcome of outcomes as any[]) {
    assert.ok(decisionIds.has(outcome.decisionId), "outcome decisionId resolves to a persisted decision");
  }
  const { deliverLearningOutboxRow } = await import(
    "../src/services/mastery-signal-emitter.js"
  );
  // The drain is a REAL fleet worker: one pass claims a bounded batch (25)
  // of the oldest due rows for the whole service — not this learner's. Test
  // files run in parallel against this database and rows survive a run, so a
  // single pass can be consumed entirely by other learners and never reach
  // ours. Asserting on a global `delivered >= 3` hid that: the count was
  // satisfied by strangers' rows while this learner's stayed pending, and
  // `candidatePayloads[last]` then read a DIFFERENT learner's profile.
  // Drain until THIS learner's rows are delivered, and assert on them.
  const { inArray } = await import("drizzle-orm");
  const signalIds = signalRows.map((r: { id: string }) => r.id);
  const statusOfSignalRows = async (): Promise<string[]> =>
    (
      await db
        .select({ status: dbmod.adaptiveEventOutbox.status })
        .from(dbmod.adaptiveEventOutbox)
        .where(inArray(dbmod.adaptiveEventOutbox.id, signalIds))
    ).map((r: { status: string }) => r.status);

  const MAX_PASSES = 20; // 20 × 25-row batches ≫ any plausible backlog
  let passes = 0;
  let statuses = await statusOfSignalRows();
  while (!statuses.every((s) => s === "delivered")) {
    assert.ok(
      passes < MAX_PASSES,
      `this learner's signal rows never drained after ${passes} passes: ${statuses.join(",")}`,
    );
    const stats = await dbmod.drainAdaptiveOutboxOnce(db, {
      sourceService: "learning-svc",
      deliver: deliverLearningOutboxRow,
    });
    assert.ok(
      stats.claimed > 0,
      `drain stalled with this learner's rows undelivered: ${statuses.join(",")}`,
    );
    passes += 1;
    statuses = await statusOfSignalRows();
  }

  // Only THIS learner's payloads are evidence about this learner.
  const mine = candidatePayloads.filter((p) => p.learnerId === fam.learnerId);
  assert.ok(
    mine.length >= 3,
    `every completion emits candidate signals; got ${mine.length} for this learner`,
  );
  const last = mine[mine.length - 1];

  // Placement profile: the generator's upward rule needs the real bands.
  assert.equal(last.currentProfile.gradeBand, "4");
  assert.equal(last.currentProfile.deliveryLevels.math, "2");
  assert.ok(last.currentProfile.baselineCompletedAt, "baseline age travels with the signals");

  // >= 3 distinct skills at on-grade-or-better mastery with enough score —
  // exactly the buildUpwardDeliveryCandidates qualifying conditions.
  const qualifying = (last.signals as any[]).filter(
    (s) =>
      s.metric === "mastery_signal" &&
      s.value >= 0.65 &&
      ["on_grade_level", "stretching"].includes(s.metadata?.levelAfter),
  );
  const qualifyingSkills = new Set(qualifying.map((s) => s.metadata.skillId));
  assert.ok(
    qualifyingSkills.size >= 3,
    `upward rule needs >= 3 distinct on-grade skills; got ${qualifyingSkills.size}: ${[...qualifyingSkills].join(", ")}`,
  );
  // Snapshot peers are flagged so rebaseline math ignores them.
  assert.ok(
    (last.signals as any[]).some((s) => s.metadata?.kind === "snapshot"),
    "snapshot peers must ride along for single-skill lessons",
  );
}
