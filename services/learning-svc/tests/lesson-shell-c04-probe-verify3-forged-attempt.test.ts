/**
 * C04 verify-3 probe (learning-svc) — a client must not be able to mint a
 * scoring-verdict RECEIPT for a step it never answered.
 *
 * The support-event route validates `eventType` against SHELL_EVENT_TYPES,
 * which still contains the runtime-owned receipt-class types
 * (`response_submitted`, `answer_correct`, `answer_incorrect`,
 * `scaffold_applied`, `difficulty_adjusted`, `stage_started`), and writes the
 * row with the CLIENT's stepId, clientEventId and payload into the same
 * `lesson_shell_events` table the answer route resolves attempts from.
 *
 * C04's replay resolution treats any `response_submitted` row under the key
 * as "this key already committed" and its legacy REPAIR path (a pre-C04
 * attempt whose receipt rows were lost) writes the missing `<key>:verdict`
 * row from the attempt row's `payload.result` when the state does not know
 * the key. Chain: `POST /event {eventType: "response_submitted", stepId: S,
 * clientEventId: K, payload: {result: "correct"}}` → `POST /answer {stepId:
 * S, response: <wrong>, clientEventId: K}` → the server "repairs" an
 * `answer_correct` verdict row `K:verdict` and answers 200 `result:
 * "correct"` with a canonical receipt — for a step that was never scored.
 * That receipt resolves at tutor-svc (`isVerdictRow`: verdict type +
 * `:verdict` suffix) as `isCorrect: true`, so a client-asserted verdict
 * drives the agent's decision — exactly the "client-scored observation" the
 * slice must not restore.
 *
 * Contract asserted:
 *   1. the engagement route refuses receipt-class event types from a client
 *      (400) — those rows are written by the answer transaction only;
 *   2. whatever the event route answered, the answer route never turns a
 *      client-written attempt row into a verdict receipt: no `<K>:verdict`
 *      row, no `result: "correct"` for an unscored step, and never a
 *      retryable 500 for a key that can never land (409 attempt_key_collision).
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";
import { answerInputDigest } from "../src/lib/lesson-shell-answer-persistence.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c04v3-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `c04v3-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fay Forged", email: `c04v3-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Fay Forged", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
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

async function call(fam: Family, url: string, payload: Record<string, unknown>) {
  const res = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${fam.parentToken}` }, payload });
  return { status: res.statusCode, body: res.json() };
}
const prepare = (fam: Family) => call(fam, "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
const answer = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, `/api/learning/lesson-shell/${sessionId}/answer`, payload);
const event = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, `/api/learning/lesson-shell/${sessionId}/event`, payload);

async function storedShell(sessionId: string): Promise<{ lesson: any; state: any }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

async function eventRows(sessionId: string): Promise<Array<{ id: string; eventType: string; stepId: string | null; clientEventId: string | null; payload: any }>> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select({
      id: lessonShellEvents.id,
      eventType: lessonShellEvents.eventType,
      stepId: lessonShellEvents.stepId,
      clientEventId: lessonShellEvents.clientEventId,
      payload: lessonShellEvents.payload,
    })
    .from(lessonShellEvents)
    .where(eq(lessonShellEvents.lessonSessionId, sessionId));
}

/** tutor-svc `resolveLessonShellVerdict`'s verdict test: a verdict-class row whose key ends in `:verdict`. */
const VERDICT_TYPES = new Set(["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"]);
function resolvesLikeTutor(rows: Array<{ eventType: string; stepId: string | null; clientEventId: string | null }>, stepId: string, clientEventId: string) {
  return rows.find((r) => r.stepId === stepId && r.clientEventId === clientEventId && VERDICT_TYPES.has(r.eventType) && clientEventId.endsWith(":verdict")) ?? null;
}

async function walkToScoredChoice(fam: Family, sessionId: string, keyPrefix: string): Promise<{ step: any; correctIdx: number; wrongIdx: number }> {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps as any[]) {
    const correctIdx = (step.choices ?? []).findIndex((c: any) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
      return { step, correctIdx, wrongIdx };
    }
    const r = await answer(fam, sessionId, {
      stepId: step.id,
      response: correctAnswerFor(step as Step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${keyPrefix}-walk-${step.id}`,
    });
    assert.equal(r.status, 200, `walk ${step.id}: ${JSON.stringify(r.body)}`);
  }
  assert.fail("no scored choice step in the served lesson");
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("a client-posted response_submitted engagement event must never become a scoring-verdict receipt for an unscored step", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { step, wrongIdx } = await walkToScoredChoice(fam, sessionId, "fg");
  const before = await storedShell(sessionId);
  const rowsBefore = await eventRows(sessionId);

  const K = "forge-K";
  // The client asserts a "correct" attempt through the ENGAGEMENT route.
  const forged = await event(fam, sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: { result: "correct" } });
  const forgedRow = (await eventRows(sessionId)).find((r) => r.clientEventId === K) ?? null;

  // Then "retries" the attempt under that key with a WRONG answer.
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  const rowsAfter = await eventRows(sessionId);
  const verdictRow = rowsAfter.find((r) => r.clientEventId === `${K}:verdict`) ?? null;
  const after = await storedShell(sessionId);
  const tutorSees = resolvesLikeTutor(rowsAfter, step.id, `${K}:verdict`);

  const evidence =
    `event route answered ${forged.status} ${JSON.stringify(forged.body)}; row under ${K}: ${forgedRow ? forgedRow.eventType : "none"}; ` +
    `answer(${K}, wrong) answered ${replay.status} ${JSON.stringify(replay.body)}; ` +
    `${K}:verdict row: ${verdictRow ? `${verdictRow.eventType} (repaired=${verdictRow.payload?.repaired === true})` : "none"}; ` +
    `tutor resolves receipt: ${tutorSees ? `${tutorSees.eventType} → isCorrect=${tutorSees.eventType === "answer_correct"}` : "no"}; ` +
    `state.applied[${step.id}]=${after.state.applied[step.id] ?? "undefined"} outcomes=${after.state.outcomes.filter((o: any) => o.stepId === step.id).length} stars ${before.state.stars}→${after.state.stars}`;

  // (2) Never a verdict receipt for an unscored step, whatever the event route did.
  // C04 fix 4: with the forged event refused at the wire, K is a free key and
  // the honest WRONG answer under it is a genuine fresh attempt THIS server
  // scores itself. So the only verdict row allowed under K:verdict is the
  // one this request's own scoring wrote — answer_incorrect, not repaired,
  // carrying the server digest of the wrong input, cited by the response's
  // receipt. A repaired row, or any answer_correct row, is the defect.
  const freshlyScored = replay.status === 200 && replay.body.replayed === false && replay.body.result === "incorrect";
  if (verdictRow) {
    assert.ok(freshlyScored, `a verdict row exists for a request this server did not score — ${evidence}`);
    assert.equal(verdictRow.eventType, "answer_incorrect", `a client-written attempt row was repaired into a verdict receipt — ${evidence}`);
    assert.notEqual(verdictRow.payload?.repaired, true, `the verdict row was "repaired", not scored — ${evidence}`);
    assert.equal(verdictRow.payload?.inputDigest, answerInputDigest(step.id, { choiceIndex: wrongIdx }), `the verdict row does not carry the server digest of the wrong input — ${evidence}`);
    assert.equal(replay.body.receipt?.receiptId, verdictRow.id, `the receipt does not cite the scored verdict row — ${evidence}`);
  }
  assert.notEqual(tutorSees?.eventType, "answer_correct", `the forged receipt resolves at tutor-svc as correct — ${evidence}`);
  assert.ok(!(replay.status === 200 && replay.body.result === "correct"), `an unscored step answered "correct" — ${evidence}`);
  assert.ok(!(replay.status === 500 && replay.body.retryable === true), `a key that can never land is a retryable 500 — ${evidence}`);
  assert.equal(after.state.applied[step.id], undefined, `state applied a key that was never scored — ${evidence}`);
  assert.equal(after.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0, evidence);
  assert.equal(after.state.stars, before.state.stars, evidence);
  // Exactly the rows this sequence may leave behind: the forged row if the
  // event route let it in, else the honest attempt + verdict pair of the
  // fresh scoring (the attempt row carrying the server digest) plus, at
  // most, the runtime's own `:scaffold` sibling for the wrong answer's
  // reveal — nothing under any other key, nothing of any other type.
  const written = rowsAfter.filter((r) => !rowsBefore.some((b) => b.id === r.id)).map((r) => `${r.eventType}@${r.clientEventId}`).sort();
  if (freshlyScored) {
    const required = [`answer_incorrect@${K}:verdict`, `response_submitted@${K}`];
    const allowed = new Set([...required, `scaffold_applied@${K}:scaffold`]);
    for (const w of required) assert.ok(written.includes(w), `missing ${w} — ${evidence}`);
    for (const w of written) assert.ok(allowed.has(w), `unexpected row ${w} written — ${evidence}`);
  } else {
    assert.deepEqual(written, forgedRow ? [`${forgedRow.eventType}@${K}`] : [], `unexpected rows written — ${evidence}`);
  }
  if (freshlyScored) {
    const attemptRowAfter = rowsAfter.find((r) => r.clientEventId === K) ?? null;
    assert.equal(typeof attemptRowAfter?.payload?.inputDigest, "string", `the fresh attempt row lacks the server digest — ${evidence}`);
  }

  // (1) The engagement route is not a writer of receipt-class rows.
  assert.equal(forged.status, 400, `the support-event route accepted a receipt-class event type from the client — ${evidence}`);
  assert.equal(forgedRow, null, `a client-written response_submitted row exists — ${evidence}`);
});

test("every receipt-class event type is refused on the support-event route (400) and none lands in the shared log", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { step } = await walkToScoredChoice(fam, sessionId, "fx");
  const rowsBefore = await eventRows(sessionId);
  const accepted: string[] = [];
  for (const eventType of ["response_submitted", "answer_correct", "answer_incorrect", "scaffold_applied", "difficulty_adjusted", "stage_started"]) {
    const r = await event(fam, sessionId, { eventType, stepId: step.id, clientEventId: `fx-${eventType}` });
    if (r.status !== 400) accepted.push(`${eventType}→${r.status}`);
  }
  const written = (await eventRows(sessionId)).filter((r) => !rowsBefore.some((b) => b.id === r.id)).map((r) => `${r.eventType}@${r.clientEventId}`);
  assert.deepEqual(accepted, [], `receipt-class event types accepted from the client: ${accepted.join(", ")}; rows written: ${written.join(", ") || "none"}`);
  assert.deepEqual(written, [], `receipt-class rows written through the engagement route: ${written.join(", ")}`);
});
