/**
 * task-support@v1 — real-Postgres integration (Part F acceptance cases).
 *
 * Drives the ACTUAL routes (prepare → task-support → task-draft → answer →
 * complete, plus the capability and adult-evidence reads) against migrated
 * Postgres. DB-gated like every learning-svc suite (skips without
 * DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Content: the engineering-authored set ships `in_review`. These tests
 * insert APPROVED copies under run-unique item keys (a test fixture of the
 * scoring path, not a review claim) and retire them afterwards.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, taskSupportKeyPaths, stepCopyPaths, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { TASK_SUPPORT_ITEMS } from "../src/services/task-support/index.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;
const RUN = `t${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];

/**
 * TASK_SUPPORT_CAPTURE_DIR=<dir>: write the REAL route envelopes this suite
 * receives as handoff fixtures (ids / timestamps scrubbed). This is how
 * docs/learning-experience/task-support/envelopes/ is produced.
 */
function capture(name: string, body: unknown) {
  const dir = process.env.TASK_SUPPORT_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const scrubbed = JSON.stringify(body, null, 2)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<uuid>")
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, "<timestamp>")
    .replace(new RegExp(`test\\.ts\\.${RUN}\\.([a-z0-9.-]+?)\\.[0-9a-f]{4}`, "g"), "$1")
    .replace(/"(ts|trap|read|vocab|m|x|r|adv)-<uuid>"/g, '"<client-key>"');
  writeFileSync(join(dir, `${name}.json`), `${scrubbed}\n`);
}

before(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_TASK_SUPPORT_BINDING = "true";
  process.env.AIVO_MASTERY_MODEL_ENABLED = "1";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  // Earlier runs' approved fixtures must not bind into this run's lessons.
  await db
    .update(dbmod.domainItems)
    .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
    .where(orm.and(orm.like(dbmod.domainItems.itemKey, "test.ts.%"), orm.eq(dbmod.domainItems.status, "approved")));
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  if (insertedItemIds.length) {
    await db
      .update(dbmod.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(orm.inArray(dbmod.domainItems.id, insertedItemIds));
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; parentId: string; parentToken: string; learnerToken: string }

async function seedFamily(grade = "1"): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ts-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `ts-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `ts-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: grade }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentId: parent.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
  };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

const contentItem = (key: string) => {
  const found = TASK_SUPPORT_ITEMS.find((i) => i.itemKey === key);
  assert.ok(found, `content item ${key}`);
  return JSON.parse(JSON.stringify(found));
};

/** Insert an APPROVED test copy of a content item (run-unique key). */
async function approvedCopy(key: string, patch: (item: any) => void = () => {}, status = "approved") {
  const item = contentItem(key);
  item.itemKey = `test.ts.${RUN}.${key}.${Math.random().toString(16).slice(2, 6)}`;
  patch(item);
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: item.itemKey, version: 1, schema: item.schema, construct: item.construct,
      payload: item.payload, answerKey: item.answerKey, scoringMode: item.scoringMode,
      status, authoredBy: "engineering:task-support", reviewedBy: status === "approved" ? "test-reviewer" : null,
      approvedAt: status === "approved" ? new Date() : null,
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

async function storedShell(sessionId: string) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

/** Make `step` the current step of the session (direct binding for focused cases). */
async function injectCurrentStep(sessionId: string, step: Step) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
}

async function prepare(fam: Family, tutorSlug: string) {
  const prep = await call(fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug, startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  return prep.body;
}

/** Answer the current step correctly until `stepId` is current (or the lesson ends). */
async function advanceTo(fam: Family, sessionId: string, stepId: string | null) {
  for (let guard = 0; guard < 30; guard++) {
    const shell = await storedShell(sessionId);
    const step = shell.lesson.steps[shell.state.stepIndex];
    if (!step || shell.state.completedAt || step.id === stepId) return;
    const r = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, clientEventId: `adv-${randomUUID()}`,
    });
    assert.equal(r.status, 200, `advance ${step.id}: ${JSON.stringify(r.body)}`);
    if (r.body.completed) return;
  }
}

async function bindingFor(sessionId: string) {
  const shell = await storedShell(sessionId);
  const step = shell.lesson.steps.find((s: Step) => s.domainTask?.taskSupport);
  return { step, planVersion: shell.state.adaptive?.planVersion ?? 0 };
}

const answer = (fam: Family, sessionId: string, step: Step, value: unknown, extra: Record<string, unknown> = {}, token = fam.parentToken) =>
  call(token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    clientEventId: (extra.clientEventId as string) ?? `ts-${randomUUID()}`,
    domainResponse: { schema: step.domainTask!.schema, value },
    taskBinding: { itemKey: step.domainTask!.itemRef!.itemKey, itemVersion: step.domainTask!.itemRef!.version, planVersion: 0 },
    ...extra,
  });

test("word problem: prepare binds an approved aligned item; keyword trap, supports, drafts, retry, receipts, summary (T01 T03 T06 T18 T20 T23 T24)", { skip: SKIP }, async () => {
  const fam = await seedFamily("1");
  // Learn which objective the authored nova lesson serves a learner at this
  // grade, then approve an item aligned with exactly that objective. The
  // authored lesson is read through a second, identical learner with studio
  // practice lessons off: with them on (the default) this learner's
  // off-target authored pick is replaced by an unscored practice lesson.
  const scout = await seedFamily("1");
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  const first = await prepare(scout, "nova").finally(() => { delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS; });
  const skillCode = first.lesson.skillCode as string;
  assert.doesNotMatch(skillCode, /^SP\./, "the authored lesson, not a practice lesson");
  // Control: with no item yet, this learner is served a practice lesson. If
  // this stops holding (an authored lesson now teaches the target), the
  // serve below no longer exercises the yield to the item.
  const withoutItem = await prepare(fam, "nova");
  assert.match(withoutItem.lesson.skillCode as string, /^SP\./, "with no approved item, the off-target authored pick is replaced by a practice lesson");
  // Once the item exists, the serve keeps the authored lesson because it
  // carries the item: a scored, reviewed task is not traded for practice.
  const row = await approvedCopy("nova.wp.compare-smaller.k2-001", (i) => { i.answerKey.alignment = [skillCode]; });

  const prep = await prepare(fam, "nova");
  assert.equal(prep.lesson.skillCode, skillCode, "the authored lesson that carries the item is served, not the practice lesson");
  const sessionId = prep.sessionId as string;
  const { step } = await bindingFor(sessionId);
  assert.ok(step, `a task-support step must be bound for ${skillCode}`);
  assert.equal(step.domainTask.itemRef.itemKey, row.itemKey);
  assert.equal(step.domainTask.schema, "NOVA-WP@v1");
  assert.equal(step.domainTask.taskSupport.capability, "usable");
  // T23: the wire lesson carries the stimulus but no key / server-held copy.
  const wireStep = prep.lesson.steps.find((s: any) => s.id === step.id);
  assert.ok(wireStep, "bound step reaches the client");
  capture("prepare.bound-task-step", wireStep);
  assert.deepEqual(taskSupportKeyPaths(prep.lesson), []);
  assert.deepEqual(stepCopyPaths(prep.lesson), []);
  assert.equal(JSON.stringify(prep.lesson).includes("keyword_more_means_add"), false);
  assert.equal(JSON.stringify(prep.lesson).includes("acceptedForms"), false);

  await advanceTo(fam, sessionId, step.id);

  // T23: schema / key smuggling and binding enforcement — nothing is saved.
  const smuggled = await answer(fam, sessionId, step, { method: "text", solve: { value: 7 }, independence: "independent" });
  assert.equal(smuggled.status, 400);
  assert.equal(smuggled.body.error, "invalid_task_response");
  capture("answer.400.invalid_task_response", smuggled.body);
  const noBinding = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id, response: {}, hintsUsed: 0, clientEventId: `ts-${randomUUID()}`, domainResponse: { schema: "NOVA-WP@v1", value: { method: "text", solve: { value: 7 } } },
  });
  assert.equal(noBinding.status, 400);
  assert.equal(noBinding.body.error, "task_binding_required");
  capture("answer.400.task_binding_required", noBinding.body);
  const stale = await answer(fam, sessionId, step, { method: "text", solve: { value: 7 } }, { taskBinding: { itemKey: row.itemKey, itemVersion: 1, planVersion: 9 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error, "stale_task_binding");
  assert.equal(stale.body.current.planVersion, 0);
  capture("answer.409.stale_task_binding", stale.body);
  const wrongSchema = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id, response: {}, hintsUsed: 0, clientEventId: `ts-${randomUUID()}`,
    domainResponse: { schema: "LANG-SENT@v1", value: { method: "text", text: "x" } },
    taskBinding: { itemKey: row.itemKey, itemVersion: 1, planVersion: 0 },
  });
  assert.equal(wrongSchema.status, 400);
  assert.equal(wrongSchema.body.error, "domain_schema_mismatch");
  capture("answer.400.domain_schema_mismatch", wrongSchema.body);
  const method = await answer(fam, sessionId, step, { method: "dictation", solve: { value: 7 } });
  assert.equal(method.status, 422);
  assert.equal(method.body.error, "response_method_not_permitted");
  assert.ok(method.body.permitted.includes("text"));
  capture("answer.422.response_method_not_permitted", method.body);

  // T20: drafts — optimistic concurrency, replay, never overwritten by a stale writer.
  const binding = { itemKey: row.itemKey, itemVersion: 1, planVersion: 0 };
  const d1 = await call(fam.parentToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, { stepId: step.id, binding, baseRevision: 0, stage: "understand", draft: { understand: { choiceId: "q1" } } });
  assert.equal(d1.status, 200, JSON.stringify(d1.body));
  assert.equal(d1.body.revision, 1);
  capture("task-draft.200.saved", d1.body);
  const dReplay = await call(fam.parentToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, { stepId: step.id, binding, baseRevision: 0, stage: "understand", draft: { understand: { choiceId: "q1" } } });
  assert.equal(dReplay.status, 200);
  assert.equal(dReplay.body.replayed, true);
  capture("task-draft.200.replayed", dReplay.body);
  const dStale = await call(fam.parentToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, { stepId: step.id, binding, baseRevision: 0, stage: "facts", draft: { understand: { choiceId: "q2" } } });
  assert.equal(dStale.status, 409);
  assert.equal(dStale.body.error, "draft_conflict");
  assert.deepEqual(dStale.body.current.draft, { understand: { choiceId: "q1" } });
  capture("task-draft.409.draft_conflict", dStale.body);
  const dOtherStep = await call(fam.parentToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, { stepId: "not-current", binding, baseRevision: 1, stage: null, draft: {} });
  assert.equal(dOtherStep.status, 409);
  assert.equal(dOtherStep.body.error, "stale_cursor");
  capture("task-draft.409.stale_cursor", dOtherStep.body);
  const resumed = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.planVersion, 0);
  assert.equal(resumed.body.taskSupport.drafts[step.id].revision, 1);
  assert.deepEqual(resumed.body.taskSupport.drafts[step.id].draft, { understand: { choiceId: "q1" } });
  capture("session.get.task-support-resume", { planVersion: resumed.body.planVersion, taskSupport: resumed.body.taskSupport });

  // T23: another tenant can neither read nor write this session's task work
  // (uniform 404 not_found from requireLearnerAccess, B03).
  const intruder = await seedFamily("1");
  const foreign = await call(intruder.parentToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, { stepId: step.id, binding, baseRevision: 1, stage: null, draft: {} });
  assert.equal(foreign.status, 404);
  const foreignSupport = await call(intruder.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/task-support`, { stepId: step.id, supportId: "sp-read", requestId: `r-${randomUUID()}`, binding });
  assert.equal(foreignSupport.status, 404);

  // Supports: read-aloud is ACCESS (no hint charge), the vocabulary cue is
  // a linguistic cue on the relationship (one rung). Replays never re-charge.
  const readReq = `read-${randomUUID()}`;
  const read = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/task-support`, { stepId: step.id, supportId: "sp-read", requestId: readReq, binding });
  assert.equal(read.status, 200, JSON.stringify(read.body));
  assert.equal(read.body.assistance.kind, "accommodation");
  assert.equal(read.body.assistance.supportClass, "access");
  assert.equal(read.body.shellState.hintsUsed, 0);
  capture("task-support.200.accommodation", read.body);
  const readAgain = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/task-support`, { stepId: step.id, supportId: "sp-read", requestId: readReq, binding });
  assert.equal(readAgain.body.replayed, true);
  capture("task-support.200.replayed", readAgain.body);
  const vocab = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/task-support`, { stepId: step.id, supportId: "sp-vocab", requestId: `vocab-${randomUUID()}`, binding });
  assert.equal(vocab.status, 200);
  assert.equal(vocab.body.assistance.kind, "linguistic_cue");
  assert.equal(vocab.body.shellState.hintsUsed, 1);
  capture("task-support.200.linguistic_cue", vocab.body);
  const unknownSupport = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/task-support`, { stepId: step.id, supportId: "sp-nope", requestId: `x-${randomUUID()}`, binding });
  assert.equal(unknownSupport.status, 404);
  capture("task-support.404.support_unknown", unknownSupport.body);

  // T01: "more" does not trigger addition; relationship evidence is separate.
  const trapKey = `trap-${randomUUID()}`;
  const trap = await answer(fam, sessionId, step, { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } }, { clientEventId: trapKey });
  assert.equal(trap.status, 200, JSON.stringify(trap.body));
  assert.equal(trap.body.result, "incorrect");
  assert.equal(trap.body.advance, false);
  const rel = trap.body.taskEvidence.dimensions.find((d: any) => d.dimension === "relationship");
  assert.equal(rel.status, "not_demonstrated");
  assert.equal(rel.feedbackCode, "relationship.keyword_more_means_add");
  assert.equal(trap.body.taskEvidence.nextStage, "understand", "a skip-ahead miss probes the earliest skipped stage");
  assert.match(trap.body.revealHint, /doesn't always mean add/);
  capture("answer.200.word-problem-incorrect-retry", trap.body);
  // T20: the same attempt key replays the committed verdict verbatim.
  const trapReplay = await answer(fam, sessionId, step, { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } }, { clientEventId: trapKey });
  assert.equal(trapReplay.status, 200);
  assert.equal(trapReplay.body.replayed, true);
  assert.equal(trapReplay.body.advance, false);
  assert.deepEqual(trapReplay.body.taskEvidence, trap.body.taskEvidence);
  capture("answer.200.replayed", trapReplay.body);

  // Retry with a full, correct model: credited, but the relationship was
  // cued (vocabulary) and the verdict's feedback touched it — supported,
  // never independent. Read-aloud stays an access condition only (T03).
  const good = await answer(fam, sessionId, step, {
    method: "choice",
    understand: { choiceId: "q1" },
    facts: { quantities: [{ segmentId: "s1", value: 12, unit: "cards" }, { segmentId: "s2", value: 5, unit: "cards" }] },
    represent: { kind: "equation", equations: ["12 - 5 = ?"] },
    strategy: { choiceId: "st1" },
    solve: { value: 7, unit: "cards" },
    check: { choiceId: "c1" },
  });
  assert.equal(good.status, 200, JSON.stringify(good.body));
  assert.equal(good.body.result, "correct");
  assert.equal(good.body.practice, "guided");
  assert.equal(good.body.validity, "valid");
  assert.equal(good.body.reasonCode, "task_support_assistance");
  assert.equal(good.body.countsTowardMastery, false);
  const dims = Object.fromEntries(good.body.taskEvidence.dimensions.map((d: any) => [d.dimension, d]));
  assert.equal(dims.relationship.status, "demonstrated");
  assert.equal(dims.relationship.independence, "supported");
  assert.equal(dims.question.independence, "independent", "the question dimension had no instructional help");
  assert.deepEqual(dims.question.accessConditions, ["read_aloud"]);
  assert.ok(dims.relationship.reasonCodes.includes("assistance_linguistic_cue"));
  capture("answer.200.word-problem-correct-supported", good.body);

  // Durable receipts: one row per attempt, with evidence + plan binding.
  const rows = await db.select().from(dbmod.domainItemResponses).where(orm.eq(dbmod.domainItemResponses.sessionId, sessionId));
  const mine = rows.filter((r: any) => r.stepId === step.id);
  assert.equal(mine.length, 2, "exactly-once: the replay wrote nothing new");
  assert.ok(mine.every((r: any) => r.evidence?.contractVersion === "task-support@v1" && r.planVersion === 0));
  assert.deepEqual(mine.map((r: any) => r.result).sort(), ["correct", "incorrect"]);
  const served = await db.select().from(dbmod.lessonShellEvents).where(orm.and(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId), orm.eq(dbmod.lessonShellEvents.eventType, "task_support_served")));
  assert.equal(served.length, 2, "one runtime-owned row per served support (replay excluded)");

  // T24: completion → summary distinguishes the task evidence; the mastery
  // observation is supported (assisted), carries the receipt summary.
  await advanceTo(fam, sessionId, null);
  const done = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  const summary = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}/summary`);
  assert.equal(summary.status, 200, JSON.stringify(summary.body));
  const s = summary.body.summary ?? summary.body;
  assert.ok(s.taskEvidence, `summary carries the task rollup: ${JSON.stringify(s)}`);
  assert.ok(s.flagsUsed.some((f: string) => /story problem/.test(f)), JSON.stringify(s.flagsUsed));
  capture("summary.task-evidence", { flagsUsed: s.flagsUsed, scaffoldsUsed: s.scaffoldsUsed, independent: s.independent, taskEvidence: s.taskEvidence });
  const outbox = await db.select().from(dbmod.adaptiveEventOutbox).where(orm.and(orm.eq(dbmod.adaptiveEventOutbox.aggregateId, sessionId), orm.eq(dbmod.adaptiveEventOutbox.eventType, "learning.mastery_observations")));
  assert.equal(outbox.length, 1);
  const obs = (outbox[0].payload as any).observations.find((o: any) => String(o.event_id).endsWith(`:step:${step.id}`));
  assert.ok(obs, "the task step is observed through the ONE existing emitter");
  assert.equal(obs.supported, true);
  assert.equal(obs.task_evidence.schema, "NOVA-WP@v1");
  assert.equal(obs.item_id, row.id);

  // Authorized adult view: guardian sees receipts; the learner token and a
  // stranger do not.
  const adult = await call(fam.parentToken, "GET", `/api/learning/task-support/learners/${fam.learnerId}/evidence`);
  assert.equal(adult.status, 200, JSON.stringify(adult.body));
  assert.ok(adult.body.receipts.length >= 2);
  assert.equal(adult.body.receipts[0].evidence.contractVersion, "task-support@v1");
  capture("adult-evidence.200", { ...adult.body, receipts: adult.body.receipts.slice(0, 1) });
  const asLearner = await call(fam.learnerToken, "GET", `/api/learning/task-support/learners/${fam.learnerId}/evidence`);
  assert.equal(asLearner.status, 403);
  capture("adult-evidence.403.learner-token", asLearner.body);
  const asStranger = await call(intruder.parentToken, "GET", `/api/learning/task-support/learners/${fam.learnerId}/evidence`);
  assert.equal(asStranger.status, 404);
});

test("tense production: model shown then hidden, dictation, overregularisation, unrelated 'went', handwriting (T10 T18 T19 T21)", { skip: SKIP }, async () => {
  const fam = await seedFamily("2");
  const { taskSupportStepFor } = await import("../src/services/task-support/runtime.js");
  const row = await approvedCopy("sage.tense.past-produce.k2-002");
  const stepFor = () => {
    const s = taskSupportStepFor(row as any)!;
    return { ...s, id: `${s.id}~${randomUUID().slice(0, 6)}` };
  };

  // T18: a complete model shown before submission limits the claim even
  // though the client no longer shows it at submit time.
  let prep = await prepare(fam, "sage");
  let step = stepFor();
  await injectCurrentStep(prep.sessionId, step);
  const binding = { itemKey: row.itemKey, itemVersion: 1, planVersion: 0 };
  const model = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${prep.sessionId}/task-support`, { stepId: step.id, supportId: "sp-model", requestId: `m-${randomUUID()}`, binding });
  assert.equal(model.status, 200, JSON.stringify(model.body));
  assert.equal(model.body.assistance.kind, "complete_model");
  assert.equal(model.body.assistance.exposesAnswer, true);
  const afterModel = await answer(fam, prep.sessionId, step, { method: "text", text: "Yesterday I went to the park." });
  assert.equal(afterModel.status, 200, JSON.stringify(afterModel.body));
  assert.equal(afterModel.body.result, "correct");
  assert.equal(afterModel.body.practice, "guided");
  assert.equal(afterModel.body.countsTowardMastery, false);
  assert.equal(afterModel.body.taskEvidence.evidencedDemand, "reconstruction");
  for (const d of afterModel.body.taskEvidence.dimensions) {
    if (d.role === "target") assert.equal(d.independence, "guided");
  }
  capture("task-support.200.complete_model", model.body);
  capture("answer.200.tense-after-model", afterModel.body);

  // T19: dictation may normalise the inflection — no verb-form verdict.
  prep = await prepare(fam, "sage");
  step = stepFor();
  await injectCurrentStep(prep.sessionId, step);
  const dictated = await answer(fam, prep.sessionId, step, { method: "dictation", text: "Yesterday I went to the park." });
  assert.equal(dictated.status, 200, JSON.stringify(dictated.body));
  assert.equal(dictated.body.result, "recorded");
  assert.equal(dictated.body.validity, "unscored");
  assert.equal(dictated.body.reasonCode, "recognition_may_normalize_form");
  const vf = dictated.body.taskEvidence.dimensions.find((d: any) => d.dimension === "verb_form");
  assert.equal(vf.status, "uncertain");
  capture("answer.200.tense-dictation-uncertain", dictated.body);

  // T10: overregularised past → targeted feedback, the learner retries;
  // an unrelated sentence containing "went" is never credited.
  prep = await prepare(fam, "sage");
  step = stepFor();
  await injectCurrentStep(prep.sessionId, step);
  const goed = await answer(fam, prep.sessionId, step, { method: "text", text: "I goed to the park." });
  assert.equal(goed.body.result, "incorrect");
  assert.match(goed.body.revealHint, /went/);
  const goedDims = Object.fromEntries(goed.body.taskEvidence.dimensions.map((d: any) => [d.dimension, d.status]));
  assert.equal(goedDims.verb_form, "not_demonstrated");
  assert.equal(goedDims.time_meaning, "demonstrated");
  capture("answer.200.tense-overregularised", goed.body);
  const nonsense = await answer(fam, prep.sessionId, step, { method: "text", text: "The moon went blue tomorrow." });
  assert.equal(nonsense.status, 200);
  assert.notEqual(nonsense.body.result, "correct");
  assert.equal(nonsense.body.countsTowardMastery, false);
  const stored = await db.select().from(dbmod.domainItemResponses).where(orm.eq(dbmod.domainItemResponses.sessionId, prep.sessionId));
  assert.ok(stored.some((r: any) => (r.response as any)?.value?.text === "I goed to the park."), "the original draft is preserved verbatim");

  // T19 handwriting: unconfirmed recognition is not a knowledge attempt.
  prep = await prepare(fam, "sage");
  step = stepFor();
  await injectCurrentStep(prep.sessionId, step);
  const before = (await storedShell(prep.sessionId)).state.attempts;
  const unconfirmed = await answer(fam, prep.sessionId, step, { method: "handwriting", text: "Yesterday I went to the park.", recognition: { confirmedByLearner: false } });
  assert.equal(unconfirmed.status, 200, JSON.stringify(unconfirmed.body));
  assert.equal(unconfirmed.body.advance, false);
  assert.equal(unconfirmed.body.validity, "inconclusive");
  assert.equal(unconfirmed.body.reasonCode, "recognition_unconfirmed");
  assert.equal((await storedShell(prep.sessionId)).state.attempts, before, "clarification does not consume an attempt");
  capture("answer.200.needs-clarification", unconfirmed.body);
  const confirmed = await answer(fam, prep.sessionId, step, { method: "handwriting", text: "Yesterday I went to the park.", recognition: { confirmedByLearner: true } });
  assert.equal(confirmed.body.result, "correct");
  assert.equal(confirmed.body.countsTowardMastery, true, "unassisted, confirmed, qualified: counts");
});

test("unavailable content and recovery; unapproved items are practice only (T21 T22)", { skip: SKIP }, async () => {
  const fam = await seedFamily("6");
  const { taskSupportStepFor } = await import("../src/services/task-support/runtime.js");

  // Approved item whose stored key became unreadable: work kept, no verdict.
  const broken = await approvedCopy("sage.sent.combine-because.6-8-004");
  await db.update(dbmod.domainItems).set({ answerKey: { corrupted: true } }).where(orm.eq(dbmod.domainItems.id, broken.id));
  const prep = await prepare(fam, "nova");
  const step = { ...taskSupportStepFor({ ...broken, answerKey: contentItem("sage.sent.combine-because.6-8-004").answerKey } as any)!, id: `ts-broken-${randomUUID().slice(0, 6)}` };
  await injectCurrentStep(prep.sessionId, step);
  const value = { method: "text", text: "We postponed the recording because the fire alarm went off." };
  const down = await answer(fam, prep.sessionId, step, value);
  assert.equal(down.status, 200, JSON.stringify(down.body));
  assert.equal(down.body.advance, false);
  assert.equal(down.body.reasonCode, "scorer_unavailable");
  capture("answer.200.scorer-unavailable", down.body);
  const kept = await db.select().from(dbmod.domainItemResponses).where(orm.eq(dbmod.domainItemResponses.sessionId, prep.sessionId));
  assert.equal(kept.length, 1, "the learner's work is persisted while scoring is unavailable");
  // Recovery: the key is restored; a new attempt is scored, once.
  await db.update(dbmod.domainItems).set({ answerKey: contentItem("sage.sent.combine-because.6-8-004").answerKey }).where(orm.eq(dbmod.domainItems.id, broken.id));
  const up = await answer(fam, prep.sessionId, step, value);
  assert.equal(up.body.result, "correct");
  const shell = await storedShell(prep.sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "no duplicate credit");

  // T17: a connector-only answer to the full-combination task is connector
  // evidence only; the sentence was not elicited.
  const prep2 = await prepare(fam, "nova");
  const step2 = { ...taskSupportStepFor(broken as any)!, id: `ts-conn-${randomUUID().slice(0, 6)}` };
  await injectCurrentStep(prep2.sessionId, step2);
  const conn = await answer(fam, prep2.sessionId, step2, { method: "choice", connectiveId: "k1" });
  assert.equal(conn.status, 200, JSON.stringify(conn.body));
  assert.equal(conn.body.result, "recorded");
  assert.equal(conn.body.taskEvidence.evidencedDemand, "recognition");
  const cdims = Object.fromEntries(conn.body.taskEvidence.dimensions.map((d: any) => [d.dimension, d.status]));
  assert.equal(cdims.connective, "demonstrated");
  assert.equal(cdims.completeness, "not_assessed");
  capture("answer.200.connector-only", conn.body);

  // In-review (unapproved) content: practice only, never a scored claim.
  const pending = await approvedCopy("sage.sent.connector-select.6-8-005", () => {}, "in_review");
  const prep3 = await prepare(fam, "nova");
  const step3 = { ...taskSupportStepFor(pending as any)!, id: `ts-pending-${randomUUID().slice(0, 6)}` };
  assert.equal(step3.domainTask!.taskSupport!.capability, "practice_only");
  await injectCurrentStep(prep3.sessionId, step3);
  const practice = await answer(fam, prep3.sessionId, step3, { method: "choice", choiceId: "k1" });
  assert.equal(practice.body.result, "recorded");
  assert.equal(practice.body.reasonCode, "item_not_approved");
  assert.equal(practice.body.countsTowardMastery, false);
  capture("answer.200.item-not-approved", practice.body);

  // T22: explicit availability states, never a silent substitute.
  const french = await call(fam.parentToken, "GET", "/api/learning/task-support/capabilities?subject=world-languages&targetLanguage=fr");
  assert.equal(french.status, 200);
  const wl = french.body.subjects[0];
  assert.equal(wl.families.find((f: any) => f.family === "tense").state, "unavailable_language");
  capture("capabilities.world-languages-fr", french.body);
  const music = await call(fam.parentToken, "GET", "/api/learning/task-support/capabilities?subject=music");
  assert.ok(music.body.subjects[0].families.every((f: any) => f.state === "not_applicable"));
  const all = await call(fam.parentToken, "GET", "/api/learning/task-support/capabilities");
  assert.equal(all.body.subjects.length, 16, "every canonical subject resolves to a policy row");
  capture("capabilities.all-subjects", all.body);
  const bad = await call(fam.parentToken, "GET", "/api/learning/task-support/capabilities?subject=astrology");
  assert.equal(bad.status, 400);
});

test("governance: the authoring validator gates create/submit/approve for task-support schemas", { skip: SKIP }, async () => {
  const admin = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" });
  const item = contentItem("sage.tense.past-produce.k2-002");
  // Falsely generative: the model sentence is shown on a generation item.
  const falsely = JSON.parse(JSON.stringify(item));
  falsely.payload.model = { text: "Yesterday I went to the park.", shownAs: "instructional_model" };
  const refused = await call(admin, "POST", "/api/learning/domain-items", {
    itemKey: `test.ts.${RUN}.gov.${randomUUID().slice(0, 6)}`, schema: item.schema, construct: item.construct,
    payload: falsely.payload, answerKey: falsely.answerKey, scoringMode: "auto",
  });
  assert.equal(refused.status, 400, JSON.stringify(refused.body));
  assert.equal(refused.body.error, "invalid_task_support_item");
  assert.ok(refused.body.issues.some((i: any) => i.code === "model_overclaims_demand"));
  const ok = await call(admin, "POST", "/api/learning/domain-items", {
    itemKey: `test.ts.${RUN}.gov.${randomUUID().slice(0, 6)}`, schema: item.schema, construct: item.construct,
    payload: item.payload, answerKey: item.answerKey, scoringMode: "auto",
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  insertedItemIds.push(ok.body.itemId);
  assert.equal("answerKey" in ok.body, false);
});

test("usable cell qualification: learner required responseMethod, unscored scoringMode, and tenant override / kill switch", { skip: SKIP }, async () => {
  const { bindTaskSupportStep, taskSupportStepFor } = await import("../src/services/task-support/runtime.js");
  const { invalidateLearningTenantFlags } = await import("../src/lib/tenant-flags.js");

  // Discover Grade 2 sage authored skillCode.
  const scout = await seedFamily("2");
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  const baseLesson = (await prepare(scout, "sage").finally(() => {
    delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  })).lesson;
  const skillCode = baseLesson.skillCode as string;

  // 1) Approved item with scoringMode === "unscored" is practice_only, never usable, and never binds for scored use.
  const unscoredItem = await approvedCopy("sage.tense.past-produce.k2-002", (i) => {
    i.scoringMode = "unscored";
    i.answerKey.alignment = [`test.unscored.${RUN}`];
  });
  const unscoredBind = await bindTaskSupportStep(db, {
    lesson: { ...baseLesson, skillCode: `test.unscored.${RUN}` },
    subjects: ["writing", "reading"],
    gradeLevel: "2",
    tenantId: scout.tenantId,
    learnerId: scout.learnerId,
    enabled: true,
  });
  assert.equal(unscoredBind.bound, null, "unscored item must never bind as a scored task-support step");
  const unscoredStep = taskSupportStepFor(unscoredItem as any)!;
  assert.equal(unscoredStep.domainTask?.taskSupport?.capability, "practice_only");
  assert.equal(unscoredStep.domainTask?.scored, false);

  // 2) Required AAC accommodation refuses binding an item that excludes AAC, then binds once an AAC-capable item exists.
  const aacLearner = await seedFamily("2");
  await db
    .update(dbmod.brainStates)
    .set({ activeAccommodations: ["aac"] })
    .where(orm.eq(dbmod.brainStates.learnerId, aacLearner.learnerId));

  const textOnlySkill = `test.aac.${RUN}`;
  const textOnlyItem = await approvedCopy("sage.tense.past-produce.k2-002", (i) => {
    i.payload.responseMethods = ["text", "dictation"];
    i.answerKey.alignment = [textOnlySkill];
  });
  const blockedForAac = await bindTaskSupportStep(db, {
    lesson: { ...baseLesson, skillCode: textOnlySkill },
    subjects: ["writing", "reading"],
    gradeLevel: "2",
    tenantId: aacLearner.tenantId,
    learnerId: aacLearner.learnerId,
    enabled: true,
    preferredResponseMethod: "aac",
  });
  assert.equal(blockedForAac.bound, null, "item lacking AAC responseMethod must not bind for an AAC-requiring learner");

  // Also verify prepare route end-to-end with only a non-AAC item aligned to sage's skillCode:
  await db.update(dbmod.domainItems).set({ answerKey: { ...(textOnlyItem.answerKey as any), alignment: [skillCode] } }).where(orm.eq(dbmod.domainItems.id, textOnlyItem.id));
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  const prepNoAac = await prepare(aacLearner, "sage").finally(() => {
    delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  });
  assert.equal(
    prepNoAac.lesson.steps.some((s: any) => s.domainTask?.itemRef?.itemKey === textOnlyItem.itemKey),
    false,
    "prepare must pass learner AAC preference into bindTaskSupportStep and skip non-AAC items",
  );

  const aacCapable = await approvedCopy("sage.tense.past-produce.k2-002", (i) => {
    i.payload.responseMethods = ["aac", "tokens", "text"];
    i.answerKey.alignment = [skillCode];
  });
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  const prepWithAac = await prepare(aacLearner, "sage").finally(() => {
    delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  });
  assert.equal(
    prepWithAac.lesson.steps.some((s: any) => s.domainTask?.itemRef?.itemKey === aacCapable.itemKey),
    true,
    "prepare binds an AAC-capable item for an AAC learner",
  );

  // 3) Tenant override + kill switch: default-off env with district_settings override enables tenant, kill switch overrides immediately.
  const prevEnv = process.env.AIVO_FEATURE_TASK_SUPPORT_BINDING;
  process.env.AIVO_FEATURE_TASK_SUPPORT_BINDING = "false";
  invalidateLearningTenantFlags(db);
  try {
    const defaultOffCap = await call(scout.parentToken, "GET", "/api/learning/task-support/capabilities?subject=writing");
    assert.equal(defaultOffCap.body.bindingEnabled, false);

    await db.insert(dbmod.districtSettings).values({
      tenantId: scout.tenantId,
      featureOverrides: { taskSupportBinding: true },
    } as any);
    invalidateLearningTenantFlags(db);
    const tenantOnCap = await call(scout.parentToken, "GET", "/api/learning/task-support/capabilities?subject=writing");
    assert.equal(tenantOnCap.body.bindingEnabled, true);

    process.env.AIVO_KILL_TASK_SUPPORT_BINDING = "true";
    invalidateLearningTenantFlags(db);
    const killedBind = await bindTaskSupportStep(db, {
      lesson: { ...baseLesson, skillCode },
      subjects: ["writing", "reading"],
      gradeLevel: "2",
      tenantId: scout.tenantId,
      learnerId: scout.learnerId,
    });
    assert.equal(killedBind.bound, null);
    assert.equal(killedBind.reason, "binding_flag_off");
  } finally {
    delete process.env.AIVO_KILL_TASK_SUPPORT_BINDING;
    if (prevEnv === undefined) delete process.env.AIVO_FEATURE_TASK_SUPPORT_BINDING;
    else process.env.AIVO_FEATURE_TASK_SUPPORT_BINDING = prevEnv;
    invalidateLearningTenantFlags(db);
  }
});

