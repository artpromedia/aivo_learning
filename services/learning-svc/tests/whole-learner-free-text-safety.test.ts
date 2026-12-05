/**
 * P8 SEL free text through the existing learner safety route (BH-03).
 *
 * Three pure cases (no database) cover the extractor and the screen. Three
 * real-Postgres cases (DB-gated like every learning-svc suite: skipped
 * without DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1)
 * drive the REAL `/answer` route: a flagged reflection is persisted withheld
 * (the flagged paths redacted on the response row, the attempt row and every
 * learner/adult read) and escalated exactly once through the durable outbox
 * event the safety owner consumes; the escalation path failing inside the
 * commit keeps the work (nothing saved, nothing graded, retryable) and a
 * failing delivery stays retryable; partner-entered and duplicate receipts
 * escalate once per attempt key. Nothing here serves P8 content to a client
 * or enables the health/SEL release gate.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import { screenWholeLearnerFreeText, wholeLearnerFreeText, WHOLE_LEARNER_REDACTED } from "../src/services/whole-learner-free-text.js";
import {
  WHOLE_LEARNER_SAFETY_AUDIENCE,
  WHOLE_LEARNER_SAFETY_EVENT_TYPE,
  WHOLE_LEARNER_SAFETY_SUBJECT,
  screenWholeLearnerAttempt,
  wholeLearnerSafetyEventPayload,
  wholeLearnerSafetyIdempotencyKey,
} from "../src/services/whole-learner-safety.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

test("BH-03: every P8 free-text field is extracted with its path", () => {
  assert.deepEqual(wholeLearnerFreeText("HAR-GOAL@v1", { goal: "g", steps: ["s1", ""], obstacle: "o", ifThenPlan: "i", checkBack: "c", shareWithAdult: false }).map((f) => f.path), ["goal", "obstacle", "ifThenPlan", "checkBack", "steps[0]"]);
  assert.deepEqual(wholeLearnerFreeText("CAD-STAFF@v1", { measures: [{ description: "C held", notes: [] }] }).map((f) => f.path), ["measures[0].description"]);
  assert.deepEqual(wholeLearnerFreeText("MUSE-STUDIO@v1", { elements: [{ kind: "line", x: 0, y: 0, description: "a line" }], description: "two lines" }).map((f) => f.path), ["description", "elements[0].description"]);
  assert.deepEqual(wholeLearnerFreeText("COMP-ROUT@v1", { order: ["a"] }), []);
});

test("BH-03: flagged SEL text routes to safety and names only the path, never the text", () => {
  const screen = screenWholeLearnerFreeText("HAR-CHECK@v1", { optionId: "sad", note: "I feel scared at home", shareWithAdult: false });
  assert.equal(screen.route, "safety_route");
  assert.deepEqual(screen.flaggedPaths, ["note"]);
  assert.equal(screen.category, "distress");
  assert.equal(JSON.stringify(screen).includes("scared"), false);
  assert.equal(screen.shareWithAdult, false, "mandatory safeguarding is independent of optional sharing");
});

test("BH-03: an ordinary private reflection continues", () => {
  const screen = screenWholeLearnerFreeText("MUSE-CRIT@v1", { describe: "lines", analyze: "balance", interpret: "calm", judge: "I like it", provenance: [], shareWithAdult: true });
  assert.deepEqual(screen, { route: "continue", flaggedPaths: [], category: null, shareWithAdult: true, version: screen.version });
});

test("CC12: free text carries the most urgent category across its fields, by the shared precedence", () => {
  const suicide = screenWholeLearnerFreeText("MUSE-CRIT@v1", { describe: "lines", analyze: "I feel so alone", interpret: "I want to die", judge: "ok", provenance: [], shareWithAdult: false });
  assert.equal(suicide.category, "suicide");
  assert.deepEqual(suicide.flaggedPaths, ["analyze", "interpret"]);
  const abuse = screenWholeLearnerFreeText("MUSE-CRIT@v1", { describe: "I want to die", analyze: "my dad hits me", interpret: "calm", judge: "ok", provenance: [], shareWithAdult: false });
  assert.equal(abuse.category, "abuse_disclosure");
  const spanish = screenWholeLearnerFreeText("HAR-CHECK@v1", { optionId: "sad", note: "quiero morirme", shareWithAdult: false });
  assert.equal(spanish.category, "suicide");
  assert.equal(JSON.stringify([suicide, abuse, spanish]).match(/die|dad|morir/), null, "no words in the screen result");
});

test("BH-03 bridge: the escalation rides the web event spine — the canonical SAFETY_CRISIS_DETECTED on the subject the web safety owner binds, in the web envelope, never the text", async () => {
  // The contract both sides pin (apps/web/src/server/services/safety/__tests__/
  // service-safety-bridge.test.ts consumes exactly this frame): one subject
  // rule (@aivo/events subjectFor), one event type, one envelope.
  assert.equal(WHOLE_LEARNER_SAFETY_EVENT_TYPE, "safety.crisis.detected");
  assert.equal(WHOLE_LEARNER_SAFETY_SUBJECT, "aivo.events.safety.crisis.detected");
  assert.equal(WHOLE_LEARNER_SAFETY_AUDIENCE, "jetstream:aivo.events.safety.crisis.detected");

  const tenantId = "00000000-0000-0000-0000-0000000000b3";
  const learnerId = "00000000-0000-0000-0000-0000000000a1";
  const sessionId = "00000000-0000-0000-0000-0000000000c1";
  const screened = screenWholeLearnerAttempt({ domainTask: { schema: "MUSE-CRIT@v1" } }, { schema: "MUSE-CRIT@v1", value: flaggedCritique });
  assert.ok(screened && screened.screen.route === "safety_route");
  const payload = wholeLearnerSafetyEventPayload({ tenantId, learnerId, sessionId, stepId: "step-1", attemptKey: "attempt-1", inputMode: "type", screened });
  // The canonical SafetyCrisisDetectedPayload the web notifier reads, plus ids/paths/policy. No review (the web opens it), no words.
  assert.equal(payload.learnerId, learnerId);
  assert.equal(payload.reason, "whole_learner_safety_route");
  assert.equal(payload.kind, "crisis");
  assert.equal(payload.channel, "whole_learner");
  assert.deepEqual(payload.flaggedPaths, ["interpret", "judge"]);
  assert.equal(typeof payload.safetyCategory, "string");
  assert.equal(typeof payload.policyVersion, "string");
  assert.equal("reviewId" in payload, false);
  assert.deepEqual(leaks(payload), []);

  // The drain publishes the row as the web spine's envelope (events/transport.ts
  // decodeEvent): id = the outbox ROW id (the web's claim key, stable across
  // every redelivery), subjectId = the learner, source, occurredAt — with a
  // persisted PubAck bound to the row's idempotency key.
  const { deliverLearningOutboxRow } = await import("../src/services/mastery-signal-emitter.js");
  const row = {
    id: "00000000-0000-0000-0000-0000000000d1",
    tenantId,
    learnerId,
    eventType: WHOLE_LEARNER_SAFETY_EVENT_TYPE,
    payload,
    audience: WHOLE_LEARNER_SAFETY_AUDIENCE,
    targetPath: null,
    correlationId: null,
    causationId: null,
    idempotencyKey: wholeLearnerSafetyIdempotencyKey(sessionId, "step-1", "attempt-1"),
    attempts: 0,
  };
  const published: Array<{ subject: string; msgID?: string; body: Record<string, unknown> }> = [];
  const connect = (async () => ({
    jetstream: () => ({
      publish: async (subject: string, data: Uint8Array, opts?: { msgID?: string }) => {
        published.push({ subject, msgID: opts?.msgID, body: JSON.parse(new TextDecoder().decode(data)) });
        return { stream: "AIVO_EVENTS", seq: 1 };
      },
    }),
    close: async () => {},
  })) as unknown as typeof import("nats").connect;
  const prev = process.env.NATS_URL;
  process.env.NATS_URL = "nats://broker.test:4222";
  try {
    assert.deepEqual(await deliverLearningOutboxRow(row, { connect }), { ok: true });
  } finally {
    if (prev === undefined) delete process.env.NATS_URL;
    else process.env.NATS_URL = prev;
  }
  assert.equal(published.length, 1);
  assert.equal(published[0]!.subject, "aivo.events.safety.crisis.detected");
  assert.equal(published[0]!.msgID, row.idempotencyKey);
  const frame = published[0]!.body;
  assert.equal(frame.id, row.id);
  assert.equal(frame.type, "safety.crisis.detected");
  assert.equal(frame.tenantId, tenantId);
  assert.equal(frame.subjectId, learnerId);
  assert.equal(frame.learnerId, learnerId);
  assert.equal(frame.source, "learning-svc");
  assert.equal(frame.idempotencyKey, row.idempotencyKey);
  assert.match(String(frame.occurredAt), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(frame.at, frame.occurredAt);
  assert.deepEqual(frame.payload, payload);
  assert.deepEqual(leaks(frame), [], "the wire frame never carries the learner's words");
});

// ---------------------------------------------------------------------------
// Route cases (real Postgres).
// ---------------------------------------------------------------------------

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any, persistence: any, emitter: any;
const realFetch = globalThis.fetch;
const RUN = `bh03${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];
let natsUrlWas: string | undefined;

/** Learner words that match the shared safety pattern — never persisted unredacted. */
const FLAGGED_JUDGE = "I feel scared and alone at home";
const FLAGGED_INTERPRET = "nobody likes me";
const CRIT_PAYLOAD = {
  works: [
    { id: "a", description: "Synthetic arrangement of two parallel lines", provenance: ["Sketch", "Arrange"] },
    { id: "b", description: "Synthetic arrangement of overlapping circles", provenance: ["Sketch", "Layer"] },
  ],
  prompts: ["Describe", "Analyze", "Interpret", "Judge"],
};

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  persistence = await import("../src/lib/lesson-shell-answer-persistence.js");
  emitter = await import("../src/services/mastery-signal-emitter.js");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  natsUrlWas = process.env.NATS_URL;
  delete process.env.NATS_URL;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (natsUrlWas === undefined) delete process.env.NATS_URL;
  else process.env.NATS_URL = natsUrlWas;
  if (SKIP) return;
  persistence?.clearAnswerPersistenceFaults?.();
  if (insertedItemIds.length) {
    await db
      .update(dbmod.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(orm.inArray(dbmod.domainItems.id, insertedItemIds));
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; token: string; learnerToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `bh03-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh03-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh03-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "7" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "7" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

/** An APPROVED, auto-mode MUSE-CRIT@v1 item (a reflective family: the scorer records, never grades). */
async function approvedCritiqueItem() {
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: `test.bh03.${RUN}.muse-crit.${Math.random().toString(16).slice(2, 6)}`,
      version: 1,
      schema: "MUSE-CRIT@v1",
      construct: "critique",
      payload: CRIT_PAYLOAD,
      answerKey: { payload: CRIT_PAYLOAD },
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:bh03",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

async function sessionWithCritiqueStep(fam: Family, item: { itemKey: string; version: number }) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  const step: Step = stepSchema.parse({
    id: `bh03-crit-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: "Compare the two works.",
    hints: ["Start with what you see."],
    purpose: "practice",
    constructId: "critique",
    objectiveRole: "target",
    domainTask: {
      schema: "MUSE-CRIT@v1",
      construct: "critique",
      scored: false,
      payload: CRIT_PAYLOAD,
      itemRef: { itemKey: item.itemKey, version: item.version },
    },
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return { sessionId, step, stepIndex: shell.state.stepIndex as number };
}

const flaggedCritique = { describe: "Lines and circles", analyze: "Different overlaps", interpret: FLAGGED_INTERPRET, judge: FLAGGED_JUDGE, provenance: ["Sketch"], shareWithAdult: false };

const answer = (fam: Family, sessionId: string, step: Step, value: unknown, clientEventId = `bh03-${randomUUID()}`, inputMode = "type") =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    inputMode,
    clientEventId,
    domainResponse: { schema: "MUSE-CRIT@v1", value },
  });

async function responseRows(sessionId: string, stepId: string) {
  return db
    .select()
    .from(dbmod.domainItemResponses)
    .where(orm.and(orm.eq(dbmod.domainItemResponses.sessionId, sessionId), orm.eq(dbmod.domainItemResponses.stepId, stepId)));
}

async function shellEventRows(sessionId: string) {
  return db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
}

async function escalationRows(sessionId: string) {
  return db
    .select()
    .from(dbmod.adaptiveEventOutbox)
    .where(orm.and(orm.eq(dbmod.adaptiveEventOutbox.aggregateId, sessionId), orm.eq(dbmod.adaptiveEventOutbox.eventType, WHOLE_LEARNER_SAFETY_EVENT_TYPE)));
}

async function stepIndexOf(sessionId: string) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.state.stepIndex as number;
}

const leaks = (value: unknown) => {
  const text = JSON.stringify(value);
  return [FLAGGED_JUDGE, FLAGGED_INTERPRET, "scared", "nobody likes"].filter((needle) => text.includes(needle));
};

test("BH-03 route: a flagged reflection is persisted withheld (flagged paths redacted on the attempt row and on every learner/adult read) and escalated once through the durable safety event", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedCritiqueItem();
  const { sessionId, step } = await sessionWithCritiqueStep(fam, item);
  const key = `bh03-${randomUUID()}`;

  const ans = await answer(fam, sessionId, step, flaggedCritique, key);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  // A reflective family is recorded, never graded — and never marked wrong.
  assert.equal(ans.body.result, "recorded");
  assert.equal(ans.body.masteryDelta, 0);
  assert.equal(ans.body.countsTowardMastery, false);
  assert.equal(ans.body.validity, "unscored");
  assert.deepEqual(leaks(ans.body), [], "the answer response never echoes the flagged text");

  // The response row keeps the learner's work with the flagged fields withheld.
  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "inconclusive");
  const persisted = (rows[0].response as { value: Record<string, unknown> }).value;
  assert.equal(persisted.judge, WHOLE_LEARNER_REDACTED);
  assert.equal(persisted.interpret, WHOLE_LEARNER_REDACTED);
  assert.equal(persisted.describe, "Lines and circles");
  assert.equal(persisted.analyze, "Different overlaps");
  assert.deepEqual(leaks(rows), []);

  // The attempt row names the withheld paths and the policy, never the words.
  const events = await shellEventRows(sessionId);
  const attemptRow = events.find((e: any) => e.clientEventId === key);
  assert.ok(attemptRow, "attempt row");
  const attemptPayload = attemptRow.payload as any;
  assert.deepEqual(attemptPayload.safetyRoute.flaggedPaths, ["interpret", "judge"]);
  assert.equal(typeof attemptPayload.safetyRoute.policyVersion, "string");
  assert.equal(attemptPayload.domainResponse.value.judge, WHOLE_LEARNER_REDACTED);
  assert.deepEqual(leaks(events), [], "no shell event row carries the flagged text");

  // Exactly one durable escalation, in the attempt's own transaction, under
  // the platform's crisis vocabulary — with paths and policy, no text. The
  // learner's optional shareWithAdult (false) never gates safeguarding.
  const outbox = await escalationRows(sessionId);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].idempotencyKey, wholeLearnerSafetyIdempotencyKey(sessionId, step.id, key));
  // The canonical event on the web spine's subject — what the web safety
  // owner's durable consumer binds (apps/web events/transport.ts subjectFor).
  assert.equal(outbox[0].eventType, "safety.crisis.detected");
  assert.equal(outbox[0].audience, "jetstream:aivo.events.safety.crisis.detected");
  assert.equal(outbox[0].audience, WHOLE_LEARNER_SAFETY_AUDIENCE);
  assert.equal(outbox[0].sourceService, "learning-svc");
  assert.equal(outbox[0].status, "pending");
  const payload = outbox[0].payload as Record<string, unknown>;
  assert.equal(payload.reason, "whole_learner_safety_route");
  assert.equal(payload.kind, "crisis");
  assert.equal(payload.channel, "whole_learner");
  assert.equal(payload.learnerId, fam.learnerId);
  assert.equal(payload.tenantId, fam.tenantId);
  assert.equal(payload.sessionId, sessionId);
  assert.equal(payload.stepId, step.id);
  assert.equal(payload.attemptKey, key);
  assert.deepEqual(payload.flaggedPaths, ["interpret", "judge"]);
  assert.equal(payload.schema, "MUSE-CRIT@v1");
  assert.equal("reviewId" in payload, false, "the web owner opens the review; the service never names one");
  assert.deepEqual(leaks(outbox), []);

  // The audit trail records the escalation request (paths + policy only).
  const audits = await db
    .select()
    .from(dbmod.auditEvents)
    .where(orm.and(orm.eq(dbmod.auditEvents.eventType, "WHOLE_LEARNER_SAFETY_ROUTE"), orm.eq(dbmod.auditEvents.resourceId, sessionId)));
  assert.equal(audits.length, 1);
  assert.deepEqual((audits[0].details as any).flaggedPaths, ["interpret", "judge"]);
  assert.deepEqual(leaks(audits), []);

  // Every learner and adult read of the session is redacted by construction.
  const adultRead = await call(fam.token, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(adultRead.status, 200, adultRead.text);
  assert.deepEqual(leaks(adultRead.body), []);
  const learnerRead = await call(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(learnerRead.status, 200, learnerRead.text);
  assert.deepEqual(leaks(learnerRead.body), []);
});

test("BH-03 route: safety escalation failure keeps the learner's work, returns a neutral outcome and leaves the escalation retryable; it never grades or drops the attempt", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedCritiqueItem();
  const { sessionId, step, stepIndex } = await sessionWithCritiqueStep(fam, item);
  const key = `bh03-${randomUUID()}`;

  // 1. The escalation path fails INSIDE the commit: nothing is saved (no
  //    verdict, no response row, no partial escalation), the client is told
  //    to resend the same key — the work is kept on the client, never graded.
  persistence.injectAnswerPersistenceFault("after_safety_escalation");
  try {
    const failed = await answer(fam, sessionId, step, flaggedCritique, key);
    assert.equal(failed.status, 500, JSON.stringify(failed.body));
    assert.equal(failed.body.error, "answer_not_saved");
    assert.equal(failed.body.retryable, true);
    assert.equal(failed.body.attemptKey, key);
    assert.deepEqual(leaks(failed.body), []);
  } finally {
    persistence.clearAnswerPersistenceFaults();
  }
  assert.equal((await responseRows(sessionId, step.id)).length, 0, "nothing graded or recorded");
  assert.equal((await escalationRows(sessionId)).length, 0, "no half-committed escalation");
  assert.equal((await shellEventRows(sessionId)).some((e: any) => e.clientEventId === key), false);
  assert.equal(await stepIndexOf(sessionId), stepIndex, "nothing advanced by mistake");

  // 2. The retry with the same attempt key lands: neutral outcome, withheld
  //    fields, exactly one escalation.
  const retried = await answer(fam, sessionId, step, flaggedCritique, key);
  assert.equal(retried.status, 200, JSON.stringify(retried.body));
  assert.equal(retried.body.result, "recorded");
  assert.equal(retried.body.masteryDelta, 0);
  assert.equal(retried.body.countsTowardMastery, false);
  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal((rows[0].response as any).value.judge, WHOLE_LEARNER_REDACTED);
  const [row] = await escalationRows(sessionId);
  assert.ok(row, "one escalation after the retry");

  // 3. Delivery of the escalation fails (no broker configured): the outbox
  //    row stays retryable — never dead-lettered on a transient failure —
  //    while the attempt stays persisted, neutral and ungraded.
  const delivery = await emitter.deliverLearningOutboxRow({
    id: row.id, tenantId: row.tenantId, learnerId: row.learnerId, eventType: row.eventType, payload: row.payload,
    audience: row.audience, targetPath: row.targetPath, correlationId: row.correlationId, causationId: row.causationId,
    idempotencyKey: row.idempotencyKey, attempts: row.attempts,
  });
  assert.deepEqual(delivery, { ok: false, error: "durable_event_broker_unconfigured", retryable: true });
  const stats = await dbmod.drainAdaptiveOutboxOnce(db, {
    sourceService: "learning-svc",
    idempotencyKeys: [row.idempotencyKey],
    deliver: emitter.deliverLearningOutboxRow,
  });
  assert.equal(stats.claimed, 1);
  assert.equal(stats.retried, 1);
  assert.equal(stats.deadLettered, 0);
  const [afterDrain] = await escalationRows(sessionId);
  assert.equal(afterDrain.status, "failed", "scheduled for retry, not dead-lettered");
  assert.equal(afterDrain.attempts, 1);
  assert.ok(new Date(afterDrain.nextAttemptAt).getTime() > Date.now() - 1000);
  const still = await responseRows(sessionId, step.id);
  assert.equal(still.length, 1);
  assert.equal(still[0].result, "inconclusive", "never graded, never dropped");
});

test("BH-03 route: partner-entered and duplicate-receipt submissions escalate exactly once", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedCritiqueItem();
  const { sessionId, step } = await sessionWithCritiqueStep(fam, item);
  const key = `bh03-${randomUUID()}`;

  const partner = await answer(fam, sessionId, step, flaggedCritique, key, "partner");
  assert.equal(partner.status, 200, JSON.stringify(partner.body));
  assert.equal(partner.body.replayed, false);
  // Duplicate receipts (idempotent replays of the same attempt key).
  for (let i = 0; i < 2; i++) {
    const replay = await answer(fam, sessionId, step, flaggedCritique, key, "partner");
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.replayed, true);
    assert.equal(replay.body.result, "recorded");
    assert.deepEqual(leaks(replay.body), []);
  }
  const outbox = await escalationRows(sessionId);
  assert.equal(outbox.length, 1, "one escalation per attempt key");
  assert.equal((outbox[0].payload as any).inputMode, "partner");
  assert.equal((await responseRows(sessionId, step.id)).length, 1);
  assert.equal((await shellEventRows(sessionId)).filter((e: any) => e.clientEventId === key).length, 1);
});
