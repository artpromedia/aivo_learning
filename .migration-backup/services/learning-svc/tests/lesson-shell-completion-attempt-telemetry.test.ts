/**
 * D-A — completion reads the REAL attempt rows for its captured telemetry.
 *
 * The completion route aggregated `input_mode` / `response_latency_ms` for
 * `adaptive_mastery_evidence` from `lesson_shell_events` rows of type
 * `answer_graded` — a type nothing writes. Every evidence row therefore
 * carried NULL for both. Answers are stored as `response_submitted` attempt
 * rows (payload `{result, inputMode, clientMs, …}`); this suite walks a real
 * prepared lesson through the mounted routes against a migrated Postgres and
 * proves the evidence rows now carry the client-witnessed input mode and the
 * mean latency of the skill's GRADED attempts only:
 *
 *   - ungraded acceptances (welcome / teach / reflect …) are sent with a huge
 *     clientMs and must not move the mean (they are reading time, not a
 *     response to an item);
 *   - the input mode is the one the learner actually answered with (an
 *     alternative-access mode here, never scored differently).
 *
 * The pure aggregation (access-barrier and runtime-row exclusion, per-skill
 * keying) is pinned in tests/attempt-telemetry.test.ts.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// buildApp starts the real unclaimed-completion cron unless NODE_ENV=test.
process.env.NODE_ENV = "test";

let app: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
const realFetch = globalThis.fetch;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // Downstream services are best-effort in prepare; refuse them so the test
  // never depends on a live network.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family {
  tenantId: string;
  learnerId: string;
  learnerToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `da-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Telemetry Parent", email: `da-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Tess Telemetry", email: `da-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Tess Telemetry", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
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
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
  };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body as string };
}

const UNGRADED_KINDS = new Set(["welcome", "checkin", "teach", "reflect", "intake"]);
/** Reading time on an ungraded step — must never reach the latency mean. */
const UNGRADED_MS = 59_000;
const WRONG_MS = 3_000;
const RIGHT_MS = 1_000;
const INPUT_MODE = "switch";

test("completion writes the captured input mode and graded-attempt latency onto every mastery-evidence row", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true,
  });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;

  // Walk to the final verdict: one wrong try on each graded choice step
  // (WRONG_MS), then the server's own correct response (RIGHT_MS); ungraded
  // steps are acknowledged with UNGRADED_MS.
  const [sessionRow] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));
  const steps = (sessionRow.sessionData as any).lessonShell.lesson.steps as Step[];
  let i = 0;
  let finished = false;
  for (let guard = 0; guard < 80 && i < steps.length && !finished; guard++) {
    const step = steps[i]!;
    const ungraded = UNGRADED_KINDS.has(step.kind);
    const wrongIndex = Array.isArray((step as any).choices)
      ? (step as any).choices.findIndex((c: { correct?: boolean }) => !c.correct)
      : -1;
    let verdict: any = null;
    if (!ungraded && wrongIndex >= 0) {
      const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
        stepId: step.id, response: { choiceIndex: wrongIndex }, hintsUsed: 0, inputMode: INPUT_MODE,
        clientMs: WRONG_MS, clientEventId: `da-w-${sessionId}-${step.id}`,
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      verdict = r.body;
    }
    if (!verdict || verdict.result === "incorrect") {
      const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
        stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: INPUT_MODE,
        clientMs: ungraded ? UNGRADED_MS : RIGHT_MS, clientEventId: `da-c-${sessionId}-${step.id}`,
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      verdict = r.body;
    }
    if (verdict.completed) finished = true;
    else i = verdict.nextStepIndex ?? i + 1;
  }
  assert.ok(finished, "the walk reached the final verdict");

  // The attempts really landed as response_submitted rows with the telemetry.
  const attempts = await db
    .select({ payload: dbm.lessonShellEvents.payload })
    .from(dbm.lessonShellEvents)
    .where(orm.and(
      orm.eq(dbm.lessonShellEvents.lessonSessionId, sessionId),
      orm.eq(dbm.lessonShellEvents.eventType, "response_submitted"),
    ));
  assert.ok(
    attempts.some((a: any) => a.payload?.inputMode === INPUT_MODE && a.payload?.clientMs === RIGHT_MS),
    "graded attempt rows carry inputMode + clientMs",
  );

  const done = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, done.raw.slice(0, 300));

  const evidence = await db
    .select({
      skillId: dbm.adaptiveMasteryEvidence.skillId,
      inputMode: dbm.adaptiveMasteryEvidence.inputMode,
      responseLatencyMs: dbm.adaptiveMasteryEvidence.responseLatencyMs,
    })
    .from(dbm.adaptiveMasteryEvidence)
    .where(orm.eq(dbm.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  assert.ok(evidence.length > 0, "completion wrote mastery evidence");
  for (const row of evidence) {
    assert.equal(row.inputMode, INPUT_MODE, `input_mode captured for ${row.skillId}`);
    assert.equal(typeof row.responseLatencyMs, "number", `response_latency_ms captured for ${row.skillId}`);
    // Mean over graded attempts only: bounded by the graded clientMs values,
    // never pulled toward the ungraded reading time.
    assert.ok(
      row.responseLatencyMs >= RIGHT_MS && row.responseLatencyMs <= WRONG_MS,
      `latency ${row.responseLatencyMs} for ${row.skillId} is the graded-attempt mean (ungraded acceptances excluded)`,
    );
  }
});
