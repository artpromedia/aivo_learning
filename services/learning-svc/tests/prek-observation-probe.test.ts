/**
 * B07 — PreK first-lesson probe: ladder derivation from server facts, the
 * pack → probe binding, the completion hook's outbox rows and the drain's
 * assessment-svc routing.
 *
 * Pure (run anywhere):
 *   - derivePrekProbeLevel: no outcome → not_observed; partner input mode →
 *     partner_assisted; support / guided practice → prompted; correct →
 *     independent; incorrect and unscored kinds → no ladder record;
 *   - prekProbeBindingFromPack on the real `math-prek-fall-2026` pack binds
 *     exactly the activities carrying the observation-ladder rubric, to
 *     `k12w5-prek-math` skills, and binds nothing for a K pack;
 *   - deliverLearningOutboxRow routes audience assessment-svc to
 *     ASSESSMENT_SVC_URL with service auth and the row payload.
 *
 * DB-backed (needs DATABASE_URL, dbSuiteSkip):
 *   - a completed lesson-shell session carrying a probe binding enqueues ONE
 *     outbox row per observed skill with the right ladder level per step —
 *     independent, prompted (guided practice), not_observed (no outcome),
 *     partner_assisted (partner response in the event ledger) — and a replayed
 *     completion adds nothing.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { getSeededPack } from "@aivo/content-pack";
import { correctAnswerFor, isScoredKind, type Step, type StepOutcome } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  PREK_PROBE_AUDIENCE,
  PREK_PROBE_EVENT_TYPE,
  PREK_PROBE_INTAKE_PATH,
  collectPrekProbeObservations,
  derivePrekProbeLevel,
  prekProbeBindingFromPack,
  prekProbeBindingOf,
  prekProbeObservationKey,
  prekProbeOutboxKey,
  type PrekProbeBinding,
} from "../src/services/prek-observation-probe.js";
import { deliverLearningOutboxRow } from "../src/services/mastery-signal-emitter.js";

const SKIP = dbSuiteSkip();
process.env.NODE_ENV = "test";

const MATH = {
  subitize: "aivo.math.prek.subitize-to-three",
  oneEach: "aivo.math.prek.give-one-each",
  touchCount: "aivo.math.prek.count-three-by-touch",
};

// ── pure: derivation ───────────────────────────────────────────────────────

test("derivation: the ladder level comes only from server facts, in support order", () => {
  assert.equal(derivePrekProbeLevel({ outcome: null, partnerAssisted: false }), "not_observed");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "correct" }, partnerAssisted: true }), "partner_assisted", "partner mode outranks a correct answer");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "support" }, partnerAssisted: false }), "prompted");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "correct", practice: "guided" }, partnerAssisted: false }), "prompted", "a narrated key is a prompt, never independence");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "correct" }, partnerAssisted: false }), "independent");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "incorrect" }, partnerAssisted: false }), null, "an incorrect attempt has no ladder state");
  assert.equal(derivePrekProbeLevel({ outcome: { result: "accepted" }, partnerAssisted: false }), null);
  assert.equal(derivePrekProbeLevel({ outcome: { result: "recorded" }, partnerAssisted: false }), null);
});

const outcome = (stepId: string, result: StepOutcome["result"], answeredAt: string, practice?: "guided"): StepOutcome =>
  ({ stepId, kind: "mcq", stage: "practice", result, attempts: 1, hintsUsed: 0, masteryDelta: 0, starsDelta: 0, response: {}, isCheck: false, skillCode: "x", answeredAt, ...(practice ? { practice } : {}) }) as StepOutcome;

test("collect: one observation per bound step from its latest outcome; stepless levels are left out", () => {
  const binding: PrekProbeBinding = {
    contentPackId: "math-prek-fall-2026",
    contentPackVersion: "1.0.0",
    gradeBand: "PRE_K",
    probes: [
      { stepId: "a", skillId: MATH.subitize, graphId: "k12w5-prek-math", activityId: "act-a", criterionId: "observation" },
      { stepId: "b", skillId: MATH.oneEach, graphId: "k12w5-prek-math", activityId: "act-b", criterionId: "observation" },
      { stepId: "c", skillId: MATH.touchCount, graphId: "k12w5-prek-math", activityId: "act-c", criterionId: "observation" },
      { stepId: "d", skillId: MATH.subitize, graphId: "k12w5-prek-math", activityId: "act-d", criterionId: "observation" },
      { stepId: "e", skillId: MATH.subitize, graphId: "k12w5-prek-math", activityId: "act-e", criterionId: "observation" },
    ],
  };
  const completedAt = new Date("2026-11-08T12:00:00Z");
  const got = collectPrekProbeObservations(
    binding,
    [
      outcome("a", "incorrect", "2026-11-08T11:00:00Z"),
      outcome("a", "correct", "2026-11-08T11:01:00Z"),
      outcome("b", "correct", "2026-11-08T11:02:00Z", "guided"),
      outcome("d", "correct", "2026-11-08T11:03:00Z"),
      outcome("e", "incorrect", "2026-11-08T11:04:00Z"),
    ],
    new Set(["d"]),
    completedAt,
  );
  assert.deepEqual(
    got.map((o) => [o.stepId, o.skillId, o.level, o.observedAt]),
    [
      ["a", MATH.subitize, "independent", "2026-11-08T11:01:00.000Z"],
      ["b", MATH.oneEach, "prompted", "2026-11-08T11:02:00.000Z"],
      ["c", MATH.touchCount, "not_observed", "2026-11-08T12:00:00.000Z"],
      ["d", MATH.subitize, "partner_assisted", "2026-11-08T11:03:00.000Z"],
    ],
  );
  assert.equal(prekProbeObservationKey("s", "a", MATH.subitize), `s:step:a:${MATH.subitize}`);
  assert.equal(prekProbeOutboxKey("s", MATH.subitize), `prek-probe:s:${MATH.subitize}`);
});

test("binding: the real PRE_K Nova pack binds exactly its observation-ladder checks; a K pack binds nothing", () => {
  const pack = getSeededPack("math-prek-fall-2026");
  assert.ok(pack, "K12-5 seeded the PRE_K pack");
  const rubricActivities = pack!.activities.filter((a) => a.rubric?.criteria.some((c) => c.id === "observation"));
  assert.ok(rubricActivities.length >= 6, "formative + summative checks per skill carry the ladder");
  const stepIdByActivityId = Object.fromEntries(pack!.activities.map((a, i) => [a.id, `step-${i + 1}`]));
  const binding = prekProbeBindingFromPack(pack!, stepIdByActivityId);
  assert.ok(binding);
  assert.equal(binding.gradeBand, "PRE_K");
  assert.equal(binding.contentPackId, "math-prek-fall-2026");
  assert.equal(binding.probes.length, rubricActivities.length);
  for (const probe of binding.probes) {
    assert.equal(probe.graphId, "k12w5-prek-math");
    assert.ok(probe.skillId.startsWith("aivo.math.prek."));
    assert.equal(probe.criterionId, "observation");
  }
  const orientation = pack!.activities.find((a) => a.id === "math-prek-orient")!;
  assert.ok(!binding.probes.some((p) => p.activityId === orientation.id), "a narration without a rubric is not a probe");
  // Only mapped activities bind.
  const partial = prekProbeBindingFromPack(pack!, { [rubricActivities[0]!.id]: "only-step" });
  assert.equal(partial?.probes.length, 1);
  // A K pack never binds.
  const kPack = getSeededPack("math-k");
  if (kPack) assert.equal(prekProbeBindingFromPack(kPack, Object.fromEntries(kPack.activities.map((a) => [a.id, "s"]))), null);
  // The persisted shape round-trips; malformed shapes read as "no binding".
  assert.deepEqual(prekProbeBindingOf({ prekObservationProbes: binding }), binding);
  assert.equal(prekProbeBindingOf({ prekObservationProbes: { ...binding, gradeBand: "K" } }), null);
  assert.equal(prekProbeBindingOf({ prekObservationProbes: { ...binding, probes: [] } }), null);
  assert.equal(prekProbeBindingOf({ prekObservationProbes: { ...binding, probes: [{ stepId: "s", skillId: "x", graphId: "ccss-math-k" }] } }), null);
  assert.equal(prekProbeBindingOf({}), null);
  assert.equal(prekProbeBindingOf(null), null);
});

test("drain: audience assessment-svc routes to ASSESSMENT_SVC_URL with service auth and the row payload", async () => {
  const realFetch = globalThis.fetch;
  const urlBefore = process.env.ASSESSMENT_SVC_URL;
  process.env.ASSESSMENT_SVC_URL = "https://assessment.test.local/";
  const calls: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ recorded: 1 }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const payload = { tenantId: "t", learnerId: "l", source: "first_lesson_probe", sessionRef: "s", observations: [] };
    const result = await deliverLearningOutboxRow({
      id: "row-1",
      tenantId: "11111111-1111-4111-8111-111111111111",
      learnerId: "22222222-2222-4222-8222-222222222222",
      eventType: PREK_PROBE_EVENT_TYPE,
      audience: PREK_PROBE_AUDIENCE,
      targetPath: PREK_PROBE_INTAKE_PATH,
      payload,
      idempotencyKey: "prek-probe:s:skill",
      correlationId: null,
      causationId: null,
    } as any);
    assert.deepEqual(result, { ok: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, `https://assessment.test.local${PREK_PROBE_INTAKE_PATH}`);
    assert.ok(calls[0]!.headers["x-service-token"], "service auth travels with the delivery");
    assert.equal(calls[0]!.headers["x-internal-service"], "learning-svc");
    assert.deepEqual(calls[0]!.body, payload);
  } finally {
    globalThis.fetch = realFetch;
    if (urlBefore === undefined) delete process.env.ASSESSMENT_SVC_URL;
    else process.env.ASSESSMENT_SVC_URL = urlBefore;
  }
});

// ── DB-backed ───────────────────────────────────────────────────────────────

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
  const [t] = await db.insert(tenants).values({ name: `b07-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `b07-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Pia Probe", email: `b07-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Pia Probe", gradeLevel: "3" } as any)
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
  return { tenantId: t.id, learnerId: learner.id, learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }) };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}`, "x-aivo-surface": "mobile" }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

async function sessionRow(sessionId: string) {
  const [row] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));
  return row;
}

/** Answer every step with the server's own correct response (the key is read server-side by this test only). */
async function walkAllCorrect(fam: Family, sessionId: string): Promise<void> {
  const { steps } = (await sessionRow(sessionId)).sessionData.lessonShell.lesson as { steps: Step[] };
  let i = 0;
  for (let guard = 0; guard < 80 && i < steps.length; guard++) {
    const step = steps[i]!;
    const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap",
      clientEventId: `b07-${sessionId}-${step.id}`,
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    if (r.body.completed) return;
    i = r.body.nextStepIndex ?? i + 1;
  }
  assert.fail("the walk never reached the final verdict");
}

async function probeOutboxRows(sessionId: string) {
  const { adaptiveEventOutbox } = dbm;
  const { and, eq } = orm;
  return db
    .select()
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.aggregateId, sessionId), eq(adaptiveEventOutbox.eventType, PREK_PROBE_EVENT_TYPE)));
}

test("db: a completed PRE_K probe lesson enqueues one outbox row per observed skill with server-derived levels, once", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;

  // Bind four scored steps as PreK probes (the composer's job once a PRE_K
  // pack is composed through the shell; the completion reads only the
  // persisted binding, never the pack).
  const { steps } = (await sessionRow(sessionId)).sessionData.lessonShell.lesson as { steps: Step[] };
  const scored = steps.filter((s) => isScoredKind(s.kind));
  assert.ok(scored.length >= 4, `need four scored steps, got ${scored.length}`);
  const [stepA, stepB, stepC, stepD] = scored.map((s) => s.id) as [string, string, string, string];
  const binding: PrekProbeBinding = {
    contentPackId: "math-prek-fall-2026",
    contentPackVersion: "1.0.0",
    gradeBand: "PRE_K",
    probes: [
      { stepId: stepA, skillId: MATH.subitize, graphId: "k12w5-prek-math", activityId: "math-prek-subitize-formative", criterionId: "observation" },
      { stepId: stepB, skillId: MATH.oneEach, graphId: "k12w5-prek-math", activityId: "math-prek-oneeach-formative", criterionId: "observation" },
      { stepId: stepC, skillId: MATH.touchCount, graphId: "k12w5-prek-math", activityId: "math-prek-touchcount-formative", criterionId: "observation" },
      { stepId: stepD, skillId: MATH.subitize, graphId: "k12w5-prek-math", activityId: "math-prek-subitize-summative", criterionId: "observation" },
    ],
  };
  await db.execute(
    orm.sql`update lesson_sessions set session_data = jsonb_set(session_data, '{lessonShell,prekObservationProbes}', ${JSON.stringify(binding)}::jsonb) where id = ${sessionId}`,
  );

  await walkAllCorrect(fam, sessionId);

  // Server facts for the derivation: step B's key was narrated (guided
  // practice), step C has no outcome (no opportunity today), step D's
  // response was submitted in partner mode.
  const row = await sessionRow(sessionId);
  const outcomes = (row.sessionData.lessonShell.state.outcomes as StepOutcome[])
    .filter((o) => o.stepId !== stepC)
    .map((o) => (o.stepId === stepB ? { ...o, practice: "guided", practiceReason: "worked_example_narrated" } : o));
  await db.execute(
    orm.sql`update lesson_sessions set session_data = jsonb_set(session_data, '{lessonShell,state,outcomes}', ${JSON.stringify(outcomes)}::jsonb) where id = ${sessionId}`,
  );
  await db.insert(dbm.lessonShellEvents).values({
    lessonSessionId: sessionId,
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSlug: "nova",
    eventType: "response_submitted",
    stepId: stepD,
    payload: { result: "correct", inputMode: "partner", hintsUsed: 0 },
    clientEventId: `b07-partner-${sessionId}`,
  });

  const done = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));

  const rows = await probeOutboxRows(sessionId);
  assert.equal(rows.length, 3, "one row per observed skill (subitize carries two steps)");
  for (const r of rows) {
    assert.equal(r.audience, PREK_PROBE_AUDIENCE);
    assert.equal(r.targetPath, PREK_PROBE_INTAKE_PATH);
    assert.equal(r.sourceService, "learning-svc");
    assert.equal(r.payload.source, "first_lesson_probe");
    assert.equal(r.payload.sessionRef, sessionId);
    assert.equal(r.payload.tenantId, fam.tenantId);
    assert.equal(r.payload.learnerId, fam.learnerId);
    assert.equal(r.payload.contentPackId, "math-prek-fall-2026");
  }
  const bySkill = Object.fromEntries(rows.map((r: any) => [r.payload.observations[0].skillId, r]));
  assert.deepEqual(Object.keys(bySkill).sort(), [MATH.touchCount, MATH.oneEach, MATH.subitize].sort());
  const subitize = bySkill[MATH.subitize].payload.observations;
  assert.deepEqual(
    subitize.map((o: any) => [o.activityRef, o.level]),
    [[stepA, "independent"], [stepD, "partner_assisted"]],
  );
  assert.equal(subitize[0].idempotencyKey, prekProbeObservationKey(sessionId, stepA, MATH.subitize));
  assert.deepEqual(bySkill[MATH.oneEach].payload.observations.map((o: any) => o.level), ["prompted"]);
  assert.deepEqual(bySkill[MATH.touchCount].payload.observations.map((o: any) => o.level), ["not_observed"]);
  assert.equal(bySkill[MATH.subitize].idempotencyKey, prekProbeOutboxKey(sessionId, MATH.subitize));

  // The mastery observation path is untouched by the probe rows.
  const mastery = await db
    .select()
    .from(dbm.adaptiveEventOutbox)
    .where(orm.and(orm.eq(dbm.adaptiveEventOutbox.aggregateId, sessionId), orm.eq(dbm.adaptiveEventOutbox.eventType, "learning.mastery_observations")));
  for (const m of mastery) {
    assert.ok(!JSON.stringify(m.payload).includes("partner_assisted"), "ladder levels never enter the mastery observations");
  }

  // A replayed completion adds nothing.
  const again = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.ok(again.status === 200 || again.status === 409, JSON.stringify(again.body));
  assert.equal((await probeOutboxRows(sessionId)).length, 3);
});

test("db: a session without a PRE_K binding enqueues no probe rows", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  await walkAllCorrect(fam, sessionId);
  const done = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal((await probeOutboxRows(sessionId)).length, 0);
});
