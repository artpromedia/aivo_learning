/**
 * learner-work/v1: real-Postgres route tests (C5 acceptance cases).
 *
 * Drives the ACTUAL routes (prepare, task-draft, answer, the session read,
 * task-work) against migrated Postgres. DB-gated like every learning-svc
 * suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Cases the order names, by test:
 *   identical retry, changed-input replay ........ "retry and replay"
 *   two devices editing, authorized resume ....... "two devices"
 *   stale plan ................................... "stale plan"
 *   wrong learner ................................ "wrong learner"
 *   partial failure .............................. "partial failure"
 *   denied capture ............................... "denied capture"
 *   old rows ..................................... "old rows"
 *   one durable verdict per accepted submission .. "retry and replay", "revision"
 * Plus: a draft never awards mastery, an unconfirmed interpretation stays
 * editable, the source stimulus is kept apart from the response, original
 * and revised work stay linked, and no learner text reaches a log line or
 * the event outbox.
 *
 * Steps are placed at the cursor directly (the same technique as
 * task-support-runtime.test.ts) so each case runs on a known step.
 * Synthetic identities and synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, outboxRows, seedFamily, shellEvents, storedShell, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const V = "learner-work/v1";
const realFetch = globalThis.fetch;

let h: Harness;
let restoreLogger: () => void = () => {};
/** Every route log line written while the suite runs, serialized. */
const logLines: string[] = [];
/** Recorded speech attempts the stubbed speech-eval client answers with. */
const speechAttempts = new Map<string, any>();
let speechDown = false;

/** Text a learner typed in this suite. None of it may reach a log line or the outbox. */
const SECRET = {
  original: "zebra-original-working-1717",
  revised: "zebra-revised-working-2828",
  ink: "zebra-ink-reading-3939",
  source: "zebra-source-question-4040",
  denied: "zebra-kept-while-denied-5151",
};

before(async () => {
  if (SKIP) return;
  // The authored lesson, not a practice-only studio lesson: receipts on a
  // practice-only lesson are `unassessed` by design (asserted below).
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;

  const { learningRouteLog } = await import("../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  restoreLogger = () => {
    learningRouteLog.logger = real;
  };

  const { setSpeechEvalClientForTests } = await import("../src/services/speech-response.js");
  setSpeechEvalClientForTests({
    async getAttempt({ attemptId }) {
      if (speechDown) return { ok: false, code: "speech_eval_unavailable" };
      const attempt = speechAttempts.get(attemptId);
      return attempt ? { ok: true, attempt } : { ok: false, code: "attempt_not_found" };
    },
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  if (SKIP) return;
  restoreLogger();
  const { setSpeechEvalClientForTests } = await import("../src/services/speech-response.js");
  setSpeechEvalClientForTests(null);
  const { clearAnswerPersistenceFaults } = await import("../src/lib/lesson-shell-answer-persistence.js");
  clearAnswerPersistenceFaults();
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;

async function newSession(fam: Family): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  return prep.body.sessionId as string;
}

/** Make `step` the current step of the session. */
async function placeAtCursor(sessionId: string, step: Step): Promise<void> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

async function patchShell(sessionId: string, patch: (shell: any) => void): Promise<void> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  patch(data.lessonShell);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

const uid = () => randomUUID().slice(0, 8);

/** A graded choice step: index 0 is the keyed answer. */
const gradedStep = (): Step =>
  ({
    id: `lw-mcq-${uid()}`,
    stage: "practice",
    kind: "mcq",
    prompt: "What is 12 - 5?",
    choices: [{ t: "7", correct: true }, { t: "17" }, { t: "6" }],
    hints: ["Count back from 12."],
    masteryDelta: 8,
  }) as unknown as Step;

/** An ungraded reflection step. */
const reflectStep = (): Step => ({ id: `lw-reflect-${uid()}`, stage: "reflect", kind: "reflect", prompt: "What did you notice?", hints: [] }) as unknown as Step;

const typed = (id: string, text: string) => ({ kind: "typed_step", id, text });
const work = (parts: unknown[], over: Record<string, unknown> = {}) => ({ contractVersion: V, parts, ...over });

const putDraft = (token: string, sessionId: string, step: Step, baseRevision: number, value: unknown, over: Record<string, unknown> = {}) =>
  call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: step.id, binding: { planVersion: 0 }, baseRevision, work: value, ...over });

const submit = (token: string, sessionId: string, step: Step, response: unknown, attemptKey: string, baseRevision: number, value: unknown, over: Record<string, unknown> = {}) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, {
    stepId: step.id,
    response,
    hintsUsed: 0,
    clientEventId: attemptKey,
    work: { binding: { planVersion: 0 }, baseRevision, value },
    ...over,
  });

const key = (label: string) => `lw-${label}-${uid()}`;

async function rowsFor(sessionId: string, attemptKey: string) {
  const events = await shellEvents(h, sessionId);
  return {
    attempts: events.filter((e) => e.clientEventId === attemptKey),
    verdicts: events.filter((e) => e.clientEventId === `${attemptKey}:verdict`),
  };
}

/** A scratch-pad session with one artifact revision (and optionally a recognition) owned by `fam`. */
async function seedInk(fam: Family, opts: { lessonSessionId?: string; confirmed?: boolean; recognition?: boolean } = {}) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  const recognitionId = `rec-${randomUUID()}`;
  await h.db.insert(h.dbm.scratchPadSessions).values({ id: padId, tenantId: fam.tenantId, learnerId: fam.learnerId, mode: "math_grid", template: "blank" } as any);
  await h.db.insert(h.dbm.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: fam.tenantId, artifactRevision: 1, storageKey: `private/${artifactId}.json` } as any);
  if (opts.lessonSessionId) {
    await h.db.insert(h.dbm.scratchPadActivityLinks).values({ id: `link-${randomUUID()}`, sessionId: padId, tenantId: fam.tenantId, lessonSessionId: opts.lessonSessionId } as any);
  }
  if (opts.recognition) {
    await h.db.insert(h.dbm.scratchPadRecognitionResults).values({
      id: recognitionId, sessionId: padId, tenantId: fam.tenantId, artifactId, artifactRevision: 1, recognitionType: "math_expression",
      learnerConfirmed: Boolean(opts.confirmed),
    } as any);
  }
  return { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1, ...(opts.recognition ? { recognitionId } : {}) };
}

/** An uploaded homework page owned by `fam`. */
async function seedPhoto(fam: Family) {
  const [row] = await h.db
    .insert(h.dbm.homeworkArtifacts)
    .values({ learnerId: fam.learnerId, mimeType: "image/png", sha256: "sha256:synthetic", byteSize: 4, contentBase64: "c3ludGhldGlj" } as any)
    .returning({ id: h.dbm.homeworkArtifacts.id });
  return { kind: "photo" as const, artifactId: row.id as string };
}

/** A recorded speech attempt the stub answers with. */
function seedVoice(fam: Family, sessionId: string, stepId: string) {
  const attemptId = randomUUID();
  const digest = "b".repeat(64);
  speechAttempts.set(attemptId, {
    attemptId,
    status: "uncertain",
    transcript: null,
    confidence: 0.4,
    quality: { flags: [] },
    binding: { learnerId: fam.learnerId, sessionId, stepId, attemptKey: `sp-${uid()}`, targetLang: "en" },
    receipt: { version: "speech-attempt-receipt@v1", digest },
  });
  return { kind: "voice" as const, attemptId, digest };
}

const artifact = (id: string, ref: unknown, status: "confirmed" | "unconfirmed", text: string | null) => ({ kind: "artifact", id, ref, interpretation: { status, text } });

/* ---------------------------------- tests --------------------------------- */

test("retry and replay: an identical draft retry is a replay, a changed one is a conflict; one submission, one durable verdict; a draft never awards mastery", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-retry" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const before = (await storedShell(h, sessionId)).state;
  const outboxBefore = (await outboxRows(h, sessionId)).length;

  // --- Draft: identical retry.
  const first = work([typed("s1", SECRET.original)]);
  const d1 = await putDraft(fam.learnerToken, sessionId, step, 0, first);
  assert.equal(d1.status, 200, d1.raw);
  assert.equal(d1.body.revision, 1);
  assert.equal(d1.body.replayed, false);
  assert.equal(d1.body.receipt.status, "draft");
  assert.equal(d1.body.receipt.countsTowardMastery, false);
  assert.equal(d1.body.receipt.revision, 1);
  assert.match(d1.body.receipt.workDigest, /^sha256:[0-9a-f]{64}$/);
  const d1Retry = await putDraft(fam.learnerToken, sessionId, step, 0, first);
  assert.equal(d1Retry.status, 200, d1Retry.raw);
  assert.equal(d1Retry.body.replayed, true);
  assert.equal(d1Retry.body.revision, 1);
  assert.equal(d1Retry.body.savedAt, d1.body.savedAt, "the replay wrote nothing");
  assert.deepEqual(d1Retry.body.receipt, d1.body.receipt);

  // --- Draft: the same base revision with different work is never applied.
  const d1Changed = await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", "something else")]));
  assert.equal(d1Changed.status, 409);
  assert.equal(d1Changed.body.error, "draft_conflict");
  assert.equal(d1Changed.body.receipt.status, "conflict");
  assert.equal(d1Changed.body.receipt.reasonCode, "newer_revision_saved");
  assert.equal(d1Changed.body.current.revision, 1);
  assert.equal(d1Changed.body.current.work.parts[0].text, SECRET.original, "the stored work is what the refused writer is shown");

  // --- A draft never awards mastery, never scores, never writes an attempt.
  for (let rev = 1; rev <= 3; rev++) {
    const r = await putDraft(fam.learnerToken, sessionId, step, rev, work([typed("s1", SECRET.original), typed("s2", `line ${rev}`)]));
    assert.equal(r.status, 200, r.raw);
  }
  const afterDrafts = (await storedShell(h, sessionId)).state;
  assert.equal(afterDrafts.masteryEst, before.masteryEst);
  assert.equal(afterDrafts.stars, before.stars);
  assert.equal(afterDrafts.attempts, before.attempts);
  assert.equal(afterDrafts.stepIndex, before.stepIndex);
  assert.equal(afterDrafts.outcomes.length, before.outcomes.length);
  assert.equal(afterDrafts.taskSupport.drafts[step.id].revision, 4);
  const draftOnlyEvents = (await shellEvents(h, sessionId)).filter((e) => e.stepId === step.id);
  assert.equal(draftOnlyEvents.length, 0, "saving a draft writes no attempt, verdict or evidence row");
  const outboxAfterDrafts = await outboxRows(h, sessionId);
  assert.equal(outboxAfterDrafts.length, outboxBefore, "saving a draft emits nothing");
  assert.equal(outboxAfterDrafts.filter((r: any) => /mastery/.test(r.eventType)).length, 0, "and certainly no mastery observation");

  // --- Submission: the correct choice, first try, with the work.
  const final = work([typed("s1", SECRET.original), typed("s2", "line 3")]);
  const attemptKey = key("ok");
  // Two deliveries of the same attempt at once: they serialize behind the lock.
  const [a, b] = await Promise.all([
    submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 4, final),
    submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 4, final),
  ]);
  assert.equal(a.status, 200, a.raw);
  assert.equal(b.status, 200, b.raw);
  assert.deepEqual([a.body.replayed, b.body.replayed].sort(), [false, true], "one commit, one replay");
  const original = a.body.replayed ? b.body : a.body;
  assert.equal(original.result, "correct");
  assert.equal(original.workReceipt.status, "independent");
  assert.equal(original.workReceipt.countsTowardMastery, true);
  assert.equal(original.workReceipt.attemptKey, attemptKey);
  assert.equal(original.workReceipt.revision, 4, "submitting exactly the saved work mints no revision");
  assert.equal(original.workReceipt.revisedFrom, null);
  // The replay carries the receipt verbatim.
  const replay = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 4, final);
  assert.equal(replay.status, 200, replay.raw);
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.workReceipt, original.workReceipt);
  assert.deepEqual(replay.body.receipt, original.receipt);

  // --- Exactly one durable verdict for the accepted submission.
  const rows = await rowsFor(sessionId, attemptKey);
  assert.equal(rows.attempts.length, 1);
  assert.equal(rows.verdicts.length, 1);
  assert.equal(rows.verdicts[0].id, original.receipt.receiptId);
  assert.deepEqual(rows.verdicts[0].payload.verdict.workReceipt, original.workReceipt);
  assert.deepEqual(rows.attempts[0].payload.work.value.parts, final.parts, "the attempt row keeps the work as submitted");
  const afterSubmit = (await storedShell(h, sessionId)).state;
  assert.equal(afterSubmit.outcomes.filter((o: any) => o.stepId === step.id).length, 1);
  assert.equal(afterSubmit.taskSupport.drafts[step.id].submission.attemptKey, attemptKey);

  // --- Changed-input replay: the same attempt key with different work is refused.
  const reused = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 4, work([typed("s1", "not what was submitted")]));
  assert.equal(reused.status, 409, reused.raw);
  assert.equal(reused.body.error, "idempotency_key_reused");
  const rowsAfter = await rowsFor(sessionId, attemptKey);
  assert.equal(rowsAfter.attempts.length, 1);
  assert.equal(rowsAfter.verdicts.length, 1);
  assert.deepEqual(rowsAfter.attempts[0].payload.work.value.parts, final.parts);
});

test("two devices: the second writer is refused with the saved work, restores it with its revision, and continues from there", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-devices" });
  const stranger = await seedFamily(h, { grade: "3", label: "lw-stranger" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);

  // Device A saves. Device B, which has not seen it, saves different work.
  const fromA = work([typed("a1", "A: 12 - 5"), { kind: "placement", id: "p1", surfaceId: "number-line", operations: [{ kind: "place", objectId: "dot", targetId: "tick-7" }] }], { responseMode: "type", focusPartId: "p1" });
  const a1 = await putDraft(fam.learnerToken, sessionId, step, 0, fromA);
  assert.equal(a1.status, 200, a1.raw);
  const b1 = await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("b1", "B: started over")]));
  assert.equal(b1.status, 409);
  assert.equal(b1.body.error, "draft_conflict");
  assert.equal(b1.body.receipt.status, "conflict");
  assert.equal(b1.body.current.revision, 1);
  assert.deepEqual(b1.body.current.work.parts, fromA.parts);

  // Authorized resume on device B: the latest saved work and its revision.
  const resumed = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  const record = resumed.body.taskSupport.drafts[step.id];
  assert.equal(record.revision, 1);
  assert.deepEqual(record.work.parts, fromA.parts);
  assert.equal(record.work.responseMode, "type", "the mode the work was being given in is restored");
  assert.equal(record.work.focusPartId, "p1", "the focus position is restored");
  assert.equal(resumed.body.taskSupport.work[step.id].status, "draft");
  assert.equal(resumed.body.taskSupport.work[step.id].revision, 1);
  assert.equal(resumed.body.planVersion, 0);
  // The learner's authorized adult reads the same; another family reads nothing.
  const asParent = await call(h, fam.parentToken, "GET", base(sessionId));
  assert.equal(asParent.body.taskSupport.drafts[step.id].revision, 1);
  assert.equal((await call(h, stranger.parentToken, "GET", base(sessionId))).status, 404);
  // The prepare-time resume returns the same saved work.
  const viaPrepare = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(viaPrepare.status, 200, viaPrepare.raw.slice(0, 300));
  assert.equal(viaPrepare.body.sessionId, sessionId, "prepare resumed the same session");
  assert.equal(viaPrepare.body.taskSupport.drafts[step.id].revision, 1);
  assert.deepEqual(viaPrepare.body.taskSupport.drafts[step.id].work.parts, fromA.parts);
  assert.equal(viaPrepare.body.taskSupport.work[step.id].status, "draft");

  // Device B continues from revision 1; device A's next save is now the stale one.
  const fromB = work([...fromA.parts, typed("b2", "B: = 7")]);
  const b2 = await putDraft(fam.learnerToken, sessionId, step, 1, fromB);
  assert.equal(b2.status, 200, b2.raw);
  assert.equal(b2.body.revision, 2);
  const a2 = await putDraft(fam.learnerToken, sessionId, step, 1, work([typed("a1", "A: a later edit")]));
  assert.equal(a2.status, 409);
  assert.equal(a2.body.current.revision, 2);
  assert.deepEqual(a2.body.current.work.parts, fromB.parts, "device B's work was not overwritten");

  // A submission composed from the stale revision is refused too; nothing is scored.
  const staleKey = key("stale");
  const staleSubmit = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, staleKey, 1, work([typed("a1", "A: a later edit")]));
  assert.equal(staleSubmit.status, 409, staleSubmit.raw);
  assert.equal(staleSubmit.body.error, "draft_conflict");
  assert.equal(staleSubmit.body.receipt.status, "conflict");
  assert.equal(staleSubmit.body.current.revision, 2);
  const none = await rowsFor(sessionId, staleKey);
  assert.equal(none.attempts.length + none.verdicts.length, 0);
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0);
  assert.equal(shell.state.taskSupport.drafts[step.id].revision, 2);
});

test("stale plan: work bound to a superseded plan or another item is refused, and a saved record is reported as a conflict on resume", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-plan" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);

  const value = work([typed("s1", "12 - 5 = 7")]);
  const stalePlan = await putDraft(fam.learnerToken, sessionId, step, 0, value, { binding: { planVersion: 9 } });
  assert.equal(stalePlan.status, 409);
  assert.equal(stalePlan.body.error, "stale_task_binding");
  assert.deepEqual(stalePlan.body.current, { itemKey: null, itemVersion: null, planVersion: 0 });
  // A binding that names an item on a step that has none is for another item.
  const otherItem = await putDraft(fam.learnerToken, sessionId, step, 0, value, { binding: { itemKey: "some.other.item", itemVersion: 1, planVersion: 0 } });
  assert.equal(otherItem.status, 409);
  assert.equal(otherItem.body.error, "stale_task_binding");
  // A draft for a step that is not current.
  const otherStep = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { stepId: "not-current", binding: { planVersion: 0 }, baseRevision: 0, work: value });
  assert.equal(otherStep.status, 409);
  assert.equal(otherStep.body.error, "stale_cursor");
  assert.equal((await storedShell(h, sessionId)).state.taskSupport?.drafts?.[step.id], undefined, "nothing was saved");

  // The same rule on a submission: refused before anything is scored.
  const staleKey = key("plan");
  const staleSubmit = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, {
    stepId: step.id, response: { choiceIndex: 0 }, hintsUsed: 0, clientEventId: staleKey, work: { binding: { planVersion: 9 }, baseRevision: 0, value },
  });
  assert.equal(staleSubmit.status, 409, staleSubmit.raw);
  assert.equal(staleSubmit.body.error, "stale_task_binding");
  assert.equal((await rowsFor(sessionId, staleKey)).attempts.length, 0);
  assert.equal((await storedShell(h, sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id).length, 0);

  // Work saved under plan 0, then the plan moves on (an adaptive change).
  const saved = await putDraft(fam.learnerToken, sessionId, step, 0, value);
  assert.equal(saved.status, 200, saved.raw);
  await patchShell(sessionId, (shell) => {
    shell.state.adaptive = { ...(shell.state.adaptive ?? {}), planVersion: 1 };
  });
  const resumed = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.planVersion, 1);
  assert.equal(resumed.body.taskSupport.work[step.id].status, "conflict");
  assert.equal(resumed.body.taskSupport.work[step.id].reasonCode, "stale_task_binding");
  assert.equal(resumed.body.taskSupport.work[step.id].countsTowardMastery, false);
  assert.deepEqual(resumed.body.taskSupport.drafts[step.id].work.parts, value.parts, "the saved work is still returned, never dropped");
  // The old binding no longer saves; the current one does and keeps the revision line.
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 1, value)).status, 409);
  const rebound = await putDraft(fam.learnerToken, sessionId, step, 1, value, { binding: { planVersion: 1 } });
  assert.equal(rebound.status, 200, rebound.raw);
  assert.equal(rebound.body.revision, 2);
  assert.equal((await call(h, fam.learnerToken, "GET", base(sessionId))).body.taskSupport.work[step.id].status, "draft");

  // The served step changing under the same id is reported too.
  await patchShell(sessionId, (shell) => {
    shell.lesson.steps[shell.state.stepIndex].prompt = "What is 13 - 5?";
  });
  const changed = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(changed.body.taskSupport.work[step.id].status, "conflict");
  assert.equal(changed.body.taskSupport.work[step.id].reasonCode, "served_step_changed");
});

test("wrong learner: another family can neither read nor write the work, and nobody can reference another learner's artifact", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-own" });
  const other = await seedFamily(h, { grade: "3", label: "lw-other" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const mine = work([typed("s1", "mine")]);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, mine)).status, 200);

  // Session authorization (uniform 404, as for every learner route).
  assert.equal((await putDraft(other.parentToken, sessionId, step, 1, work([typed("x", "theirs")]))).status, 404);
  assert.equal((await putDraft(other.learnerToken, sessionId, step, 1, work([typed("x", "theirs")]))).status, 404);
  assert.equal((await submit(other.learnerToken, sessionId, step, { choiceIndex: 0 }, key("x"), 1, mine)).status, 404);
  assert.equal((await call(h, other.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${encodeURIComponent(step.id)}`)).status, 404);

  // Artifact authorization: the other learner's ink, photo and voice.
  const theirInk = await seedInk(other);
  const theirPhoto = await seedPhoto(other);
  const otherSession = await newSession(other);
  const theirVoice = seedVoice(other, otherSession, step.id);
  const missingInk = { kind: "ink", scratchPadSessionId: `pad-${randomUUID()}`, artifactId: `art-${randomUUID()}`, artifactRevision: 1 };
  const missingPhoto = { kind: "photo", artifactId: randomUUID() };
  const missingVoice = { kind: "voice", attemptId: randomUUID(), digest: "c".repeat(64) };
  const refusals: any[] = [];
  for (const ref of [theirInk, missingInk, theirPhoto, missingPhoto, theirVoice, missingVoice]) {
    const r = await putDraft(fam.learnerToken, sessionId, step, 1, work([typed("s1", "mine"), artifact("a1", ref, "unconfirmed", null)]));
    assert.equal(r.status, 403, `${ref.kind}: ${r.raw}`);
    assert.equal(r.body.error, "work_artifact_not_authorized");
    refusals.push(r.body);
  }
  // Another learner's artifact and one that does not exist are answered identically.
  for (const body of refusals) assert.deepEqual(body, refusals[0]);
  // The same on a submission, and as a source stimulus.
  const asStimulus = await putDraft(fam.learnerToken, sessionId, step, 1, work([typed("s1", "mine")], { stimulus: { revision: 1, ref: theirPhoto, interpretation: { status: "confirmed", text: "q" } } }));
  assert.equal(asStimulus.status, 403);
  assert.equal(asStimulus.body.where, "stimulus");
  const submitKey = key("foreign");
  const onSubmit = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, submitKey, 1, work([artifact("a1", theirInk, "confirmed", "7")]));
  assert.equal(onSubmit.status, 403, onSubmit.raw);
  assert.equal((await rowsFor(sessionId, submitKey)).attempts.length, 0);
  // Nothing of it was stored.
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.state.taskSupport.drafts[step.id].revision, 1);
  assert.deepEqual(shell.state.taskSupport.drafts[step.id].work.parts, mine.parts);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0);

  // An artifact that IS the learner's, but bound to another session or step.
  const mineElsewhere = await seedInk(fam, { lessonSessionId: randomUUID() });
  const elsewhere = await putDraft(fam.learnerToken, sessionId, step, 1, work([artifact("a1", mineElsewhere, "unconfirmed", null)]));
  assert.equal(elsewhere.status, 409);
  assert.equal(elsewhere.body.error, "work_artifact_session_mismatch");
  const voiceOtherStep = seedVoice(fam, sessionId, "another-step");
  const wrongStep = await putDraft(fam.learnerToken, sessionId, step, 1, work([artifact("a1", voiceOtherStep, "unconfirmed", null)]));
  assert.equal(wrongStep.status, 409);
  assert.equal(wrongStep.body.error, "work_artifact_step_mismatch");
});

test("partial failure: one refused reference refuses the whole save; a commit that fails midway leaves nothing, and its retry commits once", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-partial" });
  const other = await seedFamily(h, { grade: "3", label: "lw-partial-o" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const { injectAnswerPersistenceFault, clearAnswerPersistenceFaults } = await import("../src/lib/lesson-shell-answer-persistence.js");

  // A save with one good reference and one refused reference stores neither.
  const goodInk = await seedInk(fam, { lessonSessionId: sessionId });
  const badPhoto = await seedPhoto(other);
  const mixed = await putDraft(fam.learnerToken, sessionId, step, 0, work([typed("s1", "kept?"), artifact("ink", goodInk, "unconfirmed", null), artifact("photo", badPhoto, "unconfirmed", null)]));
  assert.equal(mixed.status, 403);
  assert.equal(mixed.body.where, "photo");
  assert.equal((await storedShell(h, sessionId)).state.taskSupport?.drafts?.[step.id], undefined, "no partial record");

  // The verifier being unreachable is not an authorization: nothing is saved, and the save is retryable.
  const voice = seedVoice(fam, sessionId, step.id);
  speechDown = true;
  const down = await putDraft(fam.learnerToken, sessionId, step, 0, work([artifact("v", voice, "unconfirmed", null)]));
  speechDown = false;
  assert.equal(down.status, 503);
  assert.equal(down.body.error, "work_artifact_verification_unavailable");
  assert.equal(down.body.retryable, true);
  assert.equal((await storedShell(h, sessionId)).state.taskSupport?.drafts?.[step.id], undefined);
  const up = await putDraft(fam.learnerToken, sessionId, step, 0, work([artifact("v", voice, "unconfirmed", null)]));
  assert.equal(up.status, 200, up.raw);
  assert.equal(up.body.revision, 1);

  // A submission whose commit fails after the attempt row was written.
  const value = work([typed("s1", "12 - 5 = 7")]);
  const attemptKey = key("fault");
  for (const point of ["after_state_write", "after_attempt_event", "after_verdict_event", "before_commit"] as const) {
    injectAnswerPersistenceFault(point);
    const failed = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 1, value);
    clearAnswerPersistenceFaults();
    assert.equal(failed.status, 500, `${point}: ${failed.raw}`);
    assert.equal(failed.body.error, "answer_not_saved");
    assert.equal(failed.body.retryable, true);
    const rows = await rowsFor(sessionId, attemptKey);
    assert.equal(rows.attempts.length + rows.verdicts.length, 0, `${point}: no attempt or verdict row survives`);
    const shell = await storedShell(h, sessionId);
    assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0, `${point}: nothing was scored`);
    assert.equal(shell.state.taskSupport.drafts[step.id].revision, 1, `${point}: the saved draft is untouched`);
    assert.equal(shell.state.taskSupport.drafts[step.id].submission, undefined, `${point}: no submission link without a verdict`);
  }
  // The retry with the same key and the same work commits exactly once.
  const retried = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 1, value);
  assert.equal(retried.status, 200, retried.raw);
  assert.equal(retried.body.replayed, false);
  assert.equal(retried.body.workReceipt.status, "independent");
  assert.equal(retried.body.workReceipt.revision, 2);
  const rows = await rowsFor(sessionId, attemptKey);
  assert.equal(rows.attempts.length, 1);
  assert.equal(rows.verdicts.length, 1);
  assert.equal((await storedShell(h, sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id).length, 1);
});

test("denied capture: recorded with the work, never scored and never a miss; the learner answers another way", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-denied" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const before = (await storedShell(h, sessionId)).state;

  // A draft may record the denial beside work that was kept.
  const denied = work([typed("s1", SECRET.denied), { kind: "capture_denied", id: "d1", mode: "voice", reason: "permission_denied" }], { disposition: "capture_denied" });
  const draft = await putDraft(fam.learnerToken, sessionId, step, 0, denied);
  assert.equal(draft.status, 200, draft.raw);
  assert.equal(draft.body.receipt.status, "draft");

  const deniedKey = key("denied");
  const r = await submit(fam.learnerToken, sessionId, step, {}, deniedKey, 1, denied);
  assert.equal(r.status, 200, r.raw);
  assert.equal(r.body.result, "recorded");
  assert.equal(r.body.advance, false);
  assert.equal(r.body.masteryDelta, 0);
  assert.equal(r.body.starsDelta, 0);
  assert.equal(r.body.revealHint, null);
  assert.equal(r.body.validity, "unscored");
  assert.equal(r.body.reasonCode, "capture_denied");
  assert.equal(r.body.countsTowardMastery, false);
  assert.equal(r.body.workReceipt.status, "unassessed");
  assert.equal(r.body.workReceipt.reasonCode, "capture_denied");
  assert.equal(r.body.workReceipt.countsTowardMastery, false);
  const after = (await storedShell(h, sessionId)).state;
  assert.equal(after.stepIndex, before.stepIndex, "the learner stays on the step");
  assert.equal(after.attempts, before.attempts, "no attempt was counted");
  assert.equal(after.hintLevel, before.hintLevel, "no hint was charged");
  assert.equal(after.masteryEst, before.masteryEst);
  assert.equal(after.phase, before.phase, "it is not a wrong answer");
  assert.equal(after.outcomes.length, before.outcomes.length);
  assert.equal(after.taskSupport.drafts[step.id].work.parts[0].text, SECRET.denied, "the work that was sent is kept");
  // Durable and replayable: one attempt row, one verdict row; the replay does not advance.
  const rows = await rowsFor(sessionId, deniedKey);
  assert.equal(rows.attempts.length, 1);
  assert.equal(rows.verdicts.length, 1);
  assert.equal(rows.verdicts[0].eventType, "response_recorded");
  const replay = await submit(fam.learnerToken, sessionId, step, {}, deniedKey, 1, denied);
  assert.equal(replay.status, 200, replay.raw);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.advance, false);
  assert.equal(replay.body.result, "recorded");
  assert.deepEqual(replay.body.workReceipt, r.body.workReceipt);
  assert.equal((await rowsFor(sessionId, deniedKey)).verdicts.length, 1);
  // A denied capture with no capture_denied part is not a valid envelope.
  const invalid = await submit(fam.learnerToken, sessionId, step, {}, key("bad"), 1, work([typed("s1", "x")], { disposition: "capture_denied" }));
  assert.equal(invalid.status, 400);

  // The learner answers another way: scored on its own, first try, linked to the earlier record.
  const typedAnswer = work([typed("s1", SECRET.denied), typed("s2", "= 7")]);
  const typedKey = key("typed");
  const scored = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, typedKey, 1, typedAnswer);
  assert.equal(scored.status, 200, scored.raw);
  assert.equal(scored.body.result, "correct");
  assert.ok(scored.body.masteryDelta > 0);
  assert.equal(scored.body.workReceipt.status, "independent", "the denied capture cost nothing");
  assert.deepEqual(scored.body.workReceipt.revisedFrom, { attemptKey: deniedKey, revision: 1, workDigest: r.body.workReceipt.workDigest });

  // The other access failure, a REQUIRED support reported unavailable: the
  // attempt is an access barrier as before, and the work sent with it is kept.
  const barred = gradedStep();
  await placeAtCursor(sessionId, barred);
  await patchShell(sessionId, (shell) => {
    shell.supportLedger = { ...(shell.supportLedger ?? {}), activeBarriers: ["read_aloud"] };
  });
  const barredKey = key("barrier");
  const barrier = await submit(fam.learnerToken, sessionId, barred, { choiceIndex: 0 }, barredKey, 0, work([typed("s1", "7, I think")]));
  assert.equal(barrier.status, 200, barrier.raw);
  assert.equal(barrier.body.validity, "access_barrier");
  assert.equal(barrier.body.advance, false);
  assert.equal(barrier.body.masteryDelta, 0);
  assert.equal(barrier.body.workReceipt.status, "unassessed");
  assert.equal(barrier.body.workReceipt.reasonCode, "required_support_unavailable");
  assert.equal(barrier.body.workReceipt.countsTowardMastery, false);
  const barredShell = await storedShell(h, sessionId);
  assert.equal(barredShell.state.taskSupport.drafts[barred.id].revision, 1, "the work is saved");
  assert.equal(barredShell.state.taskSupport.drafts[barred.id].submission.attemptKey, barredKey);
  assert.equal(barredShell.state.outcomes.filter((o: any) => o.stepId === barred.id).length, 0, "nothing was scored");
  const barredRows = await rowsFor(sessionId, barredKey);
  assert.equal(barredRows.attempts.length, 1);
  assert.equal(barredRows.verdicts.length, 1);
  assert.equal(barredRows.attempts[0].payload.work.value.parts[0].text, "7, I think");
});

test("revision: original and revised work stay linked across a miss, feedback and a correction; an explicit skip is never scored", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-revise" });
  const stranger = await seedFamily(h, { grade: "3", label: "lw-revise-s" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  const reflect = reflectStep();
  // The graded step is current; the reflection follows it.
  await placeAtCursor(sessionId, reflect);
  await placeAtCursor(sessionId, step);
  assert.notEqual((await storedShell(h, sessionId)).evidenceRole, "practice_only");

  // A skip on a graded step is not available: it would be scored as a miss.
  const noSkip = await submit(fam.learnerToken, sessionId, step, { acknowledged: true }, key("skip"), 0, work([], { disposition: "skipped" }));
  assert.equal(noSkip.status, 409, noSkip.raw);
  assert.equal(noSkip.body.error, "work_skip_not_available");
  assert.equal((await storedShell(h, sessionId)).state.attempts, 0);

  // First submission: the wrong choice with the original working.
  const original = work([typed("s1", SECRET.original)]);
  const k1 = key("first");
  const miss = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 1 }, k1, 0, original);
  assert.equal(miss.status, 200, miss.raw);
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.advance, false);
  assert.equal(miss.body.workReceipt.status, "submitted");
  assert.equal(miss.body.workReceipt.countsTowardMastery, false);
  assert.equal(miss.body.workReceipt.revision, 1, "the submitted work became the saved revision");
  assert.equal(miss.body.workReceipt.revisedFrom, null);

  // The learner revises. The draft is linked to the submission it revises.
  const revised = work([typed("s1", SECRET.original), { kind: "edit", id: "e1", targetId: "s1", text: SECRET.revised }]);
  const d2 = await putDraft(fam.learnerToken, sessionId, step, 1, revised);
  assert.equal(d2.status, 200, d2.raw);
  assert.equal(d2.body.receipt.status, "draft");
  assert.deepEqual(d2.body.receipt.revisedFrom, { attemptKey: k1, revision: 1, workDigest: miss.body.workReceipt.workDigest });
  assert.equal((await call(h, fam.learnerToken, "GET", base(sessionId))).body.taskSupport.work[step.id].status, "draft");

  // Second submission: correct after feedback is supported, never independent.
  const k2 = key("second");
  const fixed = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, k2, 2, revised);
  assert.equal(fixed.status, 200, fixed.raw);
  assert.equal(fixed.body.result, "correct");
  assert.equal(fixed.body.workReceipt.status, "supported");
  assert.equal(fixed.body.workReceipt.revision, 2);
  assert.deepEqual(fixed.body.workReceipt.revisedFrom, { attemptKey: k1, revision: 1, workDigest: miss.body.workReceipt.workDigest });
  assert.notEqual(fixed.body.workReceipt.workDigest, miss.body.workReceipt.workDigest);

  // One durable verdict per accepted submission.
  for (const k of [k1, k2]) {
    const rows = await rowsFor(sessionId, k);
    assert.equal(rows.attempts.length, 1, k);
    assert.equal(rows.verdicts.length, 1, k);
  }

  // Both versions are readable side by side by an authorized reader.
  const history = await call(h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${encodeURIComponent(step.id)}`);
  assert.equal(history.status, 200, history.raw);
  assert.deepEqual(history.body.submissions.map((s: any) => s.attemptKey), [k1, k2]);
  assert.deepEqual(history.body.submissions.map((s: any) => s.receipt.status), ["submitted", "supported"]);
  assert.equal(history.body.submissions[0].work.parts[0].text, SECRET.original);
  assert.equal(history.body.submissions[1].work.parts[1].text, SECRET.revised);
  assert.deepEqual(history.body.submissions[1].revisedFrom, { attemptKey: k1, revision: 1, workDigest: miss.body.workReceipt.workDigest });
  assert.equal(history.body.saved.revision, 2);
  assert.equal(history.body.receipt.status, "supported", "the resume receipt of an answered step is its last submission's");
  assert.equal((await call(h, stranger.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${encodeURIComponent(step.id)}`)).status, 404);
  assert.equal((await call(h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=nope`)).status, 404);
  const resumed = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(resumed.body.taskSupport.work[step.id].status, "supported");
  assert.equal(resumed.body.taskSupport.work[step.id].attemptKey, k2);

  // The state's own response snapshot names digests only, never the work.
  const shell = await storedShell(h, sessionId);
  const outcome = shell.state.outcomes.find((o: any) => o.stepId === step.id);
  assert.deepEqual(Object.keys(outcome.response.workRef).sort(), ["contractVersion", "stimulusDigest", "workDigest"]);
  assert.equal(JSON.stringify(outcome).includes(SECRET.revised), false);

  // The reflection step is now current: an explicit skip is recorded, never scored.
  assert.equal(shell.lesson.steps[shell.state.stepIndex].id, reflect.id);
  const masteryBefore = shell.state.masteryEst;
  const skipKey = key("skip");
  const skipped = await submit(fam.learnerToken, sessionId, reflect, { acknowledged: true }, skipKey, 0, work([], { disposition: "skipped" }));
  assert.equal(skipped.status, 200, skipped.raw);
  assert.equal(skipped.body.masteryDelta, 0);
  assert.equal(skipped.body.workReceipt.status, "skipped");
  assert.equal(skipped.body.workReceipt.countsTowardMastery, false);
  assert.equal((await storedShell(h, sessionId)).state.masteryEst, masteryBefore);

  // On a practice-only lesson a correct answer is not reported as independent.
  const practice = gradedStep();
  await placeAtCursor(sessionId, practice);
  await patchShell(sessionId, (s) => {
    s.evidenceRole = "practice_only";
  });
  const onPractice = await submit(fam.learnerToken, sessionId, practice, { choiceIndex: 0 }, key("practice"), 0, work([typed("s1", "7")]));
  assert.equal(onPractice.status, 200, onPractice.raw);
  assert.equal(onPractice.body.workReceipt.status, "unassessed");
  assert.equal(onPractice.body.workReceipt.reasonCode, "practice_only");
  assert.equal(onPractice.body.workReceipt.countsTowardMastery, false);
});

test("artifacts and stimulus: an unconfirmed interpretation stays editable and is not submitted; the confirmed source is kept apart from the response", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "lw-art" });
  const sessionId = await newSession(fam);
  const step = gradedStep();
  await placeAtCursor(sessionId, step);
  const ink = await seedInk(fam, { lessonSessionId: sessionId });
  const photo = await seedPhoto(fam);
  const voice = seedVoice(fam, sessionId, step.id);

  // Unconfirmed interpretations are saved, and stay editable across saves.
  const guess = work(
    [artifact("ink1", ink, "unconfirmed", "1"), artifact("voice1", voice, "unconfirmed", "sven")],
    { stimulus: { revision: 1, ref: photo, interpretation: { status: "unconfirmed", text: "What is 12 + 5?" } } },
  );
  const d1 = await putDraft(fam.learnerToken, sessionId, step, 0, guess);
  assert.equal(d1.status, 200, d1.raw);
  assert.deepEqual((await storedShell(h, sessionId)).state.taskSupport.drafts[step.id].confirmations, {}, "nothing is confirmed yet");
  const edited = work(
    [artifact("ink1", ink, "unconfirmed", SECRET.ink), artifact("voice1", voice, "unconfirmed", "seven")],
    { stimulus: { revision: 1, ref: photo, interpretation: { status: "unconfirmed", text: SECRET.source } } },
  );
  const d2 = await putDraft(fam.learnerToken, sessionId, step, 1, edited);
  assert.equal(d2.status, 200, d2.raw);
  assert.equal(d2.body.receipt.stimulus.confirmed, false);

  // A response with a guess in it is not submitted; nothing is scored and the draft is untouched.
  const earlyKey = key("early");
  const early = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, earlyKey, 2, edited);
  assert.equal(early.status, 409, early.raw);
  assert.equal(early.body.error, "work_interpretation_unconfirmed");
  assert.deepEqual(early.body.where, ["ink1", "voice1", "stimulus"]);
  assert.equal((await rowsFor(sessionId, earlyKey)).attempts.length, 0);
  assert.equal((await storedShell(h, sessionId)).state.taskSupport.drafts[step.id].revision, 2);

  // The learner confirms. The runtime stamps who confirmed, and when.
  const confirmed = work(
    [artifact("ink1", ink, "confirmed", SECRET.ink), artifact("voice1", voice, "confirmed", "seven")],
    { stimulus: { revision: 1, ref: photo, interpretation: { status: "confirmed", text: SECRET.source } } },
  );
  const d3 = await putDraft(fam.learnerToken, sessionId, step, 2, confirmed);
  assert.equal(d3.status, 200, d3.raw);
  const record3 = (await storedShell(h, sessionId)).state.taskSupport.drafts[step.id];
  assert.deepEqual(Object.keys(record3.confirmations).sort(), ["ink1", "stimulus", "voice1"]);
  assert.equal(record3.confirmations.ink1.by, "learner");
  assert.match(record3.confirmations.stimulus.digest, /^sha256:/);
  // The source has its own digest; the response digest does not move when only the source does.
  assert.notEqual(record3.stimulusDigest, record3.workDigest);
  assert.equal(d3.body.receipt.stimulus.revision, 1);
  assert.equal(d3.body.receipt.stimulus.confirmed, true);
  assert.equal(d3.body.receipt.stimulus.digest, record3.stimulusDigest);

  // A confirmed source is not rewritten in place: a correction is a new revision, and a lower one is stale.
  const rewritten = work(confirmed.parts, { stimulus: { revision: 1, ref: photo, interpretation: { status: "confirmed", text: "What is 12 x 5?" } } });
  const inPlace = await putDraft(fam.learnerToken, sessionId, step, 3, rewritten);
  assert.equal(inPlace.status, 409);
  assert.equal(inPlace.body.error, "work_stimulus_revision_reused");
  const corrected = work(confirmed.parts, { stimulus: { revision: 2, ref: photo, interpretation: { status: "confirmed", text: `${SECRET.source} (corrected)` } } });
  const d4 = await putDraft(fam.parentToken, sessionId, step, 3, corrected);
  assert.equal(d4.status, 200, d4.raw);
  const record4 = (await storedShell(h, sessionId)).state.taskSupport.drafts[step.id];
  assert.equal(record4.workDigest, record3.workDigest, "the learner's work is the same work after the source was corrected");
  assert.notEqual(record4.stimulusDigest, record3.stimulusDigest);
  assert.equal(record4.confirmations.stimulus.by, "adult", "the corrected source was confirmed by the adult who saved it");
  assert.equal(record4.confirmations.ink1.at, record3.confirmations.ink1.at, "an unchanged confirmation keeps its stamp");
  const back = await putDraft(fam.learnerToken, sessionId, step, 4, confirmed);
  assert.equal(back.status, 409);
  assert.equal(back.body.error, "stale_work_stimulus");
  assert.equal(back.body.current.stimulusRevision, 2);

  // Submit: the attempt keeps the source and the response in separate fields.
  const attemptKey = key("art");
  const done = await submit(fam.learnerToken, sessionId, step, { choiceIndex: 0 }, attemptKey, 4, corrected);
  assert.equal(done.status, 200, done.raw);
  assert.equal(done.body.result, "correct");
  assert.deepEqual(done.body.workReceipt.stimulus, { revision: 2, digest: record4.stimulusDigest, confirmed: true });
  assert.equal(done.body.workReceipt.workDigest, record4.workDigest);
  const rows = await rowsFor(sessionId, attemptKey);
  const stored = rows.attempts[0].payload.work;
  assert.equal(stored.stimulusDigest, record4.stimulusDigest);
  assert.equal(stored.workDigest, record4.workDigest);
  assert.equal(stored.value.stimulus.revision, 2);
  assert.equal(JSON.stringify(stored.value.parts).includes(SECRET.source), false, "the source is not part of the response");
  // The verdict row holds the receipt: identifiers and digests, no text.
  const verdictText = JSON.stringify(rows.verdicts[0].payload);
  for (const text of [SECRET.ink, SECRET.source, "seven"]) assert.equal(verdictText.includes(text), false);

  // A recognition the scratch pad has not recorded as confirmed cannot be called confirmed.
  const session2 = await newSession(fam);
  const step2 = gradedStep();
  await placeAtCursor(session2, step2);
  const pending = await seedInk(fam, { lessonSessionId: session2, recognition: true, confirmed: false });
  const claimed = await putDraft(fam.learnerToken, session2, step2, 0, work([artifact("ink1", pending, "confirmed", "7")]));
  assert.equal(claimed.status, 409);
  assert.equal(claimed.body.error, "work_interpretation_unconfirmed");
  assert.equal((await putDraft(fam.learnerToken, session2, step2, 0, work([artifact("ink1", pending, "unconfirmed", "7")]))).status, 200);
  // A stale artifact revision is refused.
  const staleRev = await putDraft(fam.learnerToken, session2, step2, 1, work([artifact("ink1", { ...pending, artifactRevision: 2 }, "unconfirmed", "7")]));
  assert.equal(staleRev.status, 409);
  assert.equal(staleRev.body.error, "work_artifact_revision_mismatch");

  // Raw media has no way in, and the envelope is bounded.
  const media = await call(h, fam.learnerToken, "PUT", `${base(session2)}/task-draft`, {
    stepId: step2.id, binding: { planVersion: 0 }, baseRevision: 1,
    work: work([{ kind: "artifact", id: "a", ref: { ...photo, contentBase64: "AAAA" }, interpretation: { status: "unconfirmed", text: null } }]),
  });
  assert.equal(media.status, 400);
  const big = await putDraft(fam.learnerToken, session2, step2, 1, work(Array.from({ length: 12 }, (_, i) => typed(`s${i}`, "x".repeat(1900)))));
  assert.equal(big.status, 413);
  assert.equal(big.body.error, "work_too_large");
  const bigSubmit = await submit(fam.learnerToken, session2, step2, { choiceIndex: 0 }, key("big"), 1, work(Array.from({ length: 12 }, (_, i) => typed(`s${i}`, "x".repeat(1900)))));
  assert.equal(bigSubmit.status, 413);
});

test("old rows: a record and a verdict saved before the contract restore, save and replay exactly as before", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "2", label: "lw-old" });
  const sessionId = await newSession(fam);
  const { TASK_SUPPORT_ITEMS } = await import("../src/services/task-support/index.js");
  const { taskSupportStepFor } = await import("../src/services/task-support/runtime.js");
  const content = JSON.parse(JSON.stringify(TASK_SUPPORT_ITEMS.find((i) => i.itemKey === "sage.tense.past-produce.k2-002")));
  const itemKey = `test.lw.${uid()}.${content.itemKey}`;
  const [item] = await h.db
    .insert(h.dbm.domainItems)
    .values({
      itemKey, version: 1, schema: content.schema, construct: content.construct, payload: content.payload, answerKey: content.answerKey,
      scoringMode: content.scoringMode, status: "approved", authoredBy: "engineering:task-support", reviewedBy: "test-reviewer", approvedAt: new Date(),
    })
    .returning();
  try {
    const step = { ...taskSupportStepFor(item as any)!, id: `lw-old-${uid()}` } as Step;
    await placeAtCursor(sessionId, step);
    const binding = { itemKey, itemVersion: 1, planVersion: 0 };

    // A record exactly as the contract before learner-work/v1 wrote it.
    const legacy = { itemKey, itemVersion: 1, planVersion: 0, revision: 3, stage: null, draft: { method: "text", text: "Yesterday I go" }, savedAt: "2026-01-05T10:00:00.000Z" };
    await patchShell(sessionId, (shell) => {
      shell.state.taskSupport = { drafts: { [step.id]: legacy }, assistance: {} };
    });
    const resumed = await call(h, fam.learnerToken, "GET", base(sessionId));
    assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
    assert.deepEqual(resumed.body.taskSupport.drafts[step.id], legacy, "the old record is returned verbatim");
    assert.equal(resumed.body.taskSupport.work[step.id].status, "draft");
    assert.equal(resumed.body.taskSupport.work[step.id].revision, 3);
    assert.equal(resumed.body.taskSupport.work[step.id].workDigest, null);

    // The old request shape (no `work`) keeps saving on the same revision line.
    const oldSave = { stepId: step.id, binding, baseRevision: 3, stage: null, draft: { method: "text", text: "Yesterday I went" } };
    const saved = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, oldSave);
    assert.equal(saved.status, 200, saved.raw);
    assert.equal(saved.body.revision, 4);
    assert.equal(saved.body.replayed, false);
    const savedAgain = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, oldSave);
    assert.equal(savedAgain.body.replayed, true);
    assert.equal(savedAgain.body.revision, 4);
    // A stale old-shape writer is still refused with the stored draft.
    const stale = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { ...oldSave, baseRevision: 2, draft: { method: "text", text: "x" } });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error, "draft_conflict");
    assert.deepEqual(stale.body.current.draft, { method: "text", text: "Yesterday I went" });
    // A step with no task workspace still refuses an old-shape draft, as before.
    const plain = gradedStep();
    const session2 = await newSession(fam);
    await placeAtCursor(session2, plain);
    const noWork = await call(h, fam.learnerToken, "PUT", `${base(session2)}/task-draft`, { stepId: plain.id, binding: { itemKey: "k", itemVersion: 1, planVersion: 0 }, baseRevision: 0, stage: null, draft: {} });
    assert.equal(noWork.status, 409);
    assert.equal(noWork.body.error, "not_a_task_support_step");

    // A new client adds work to the old record; an old client's next save keeps it.
    const added = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { ...oldSave, baseRevision: 4, work: work([typed("s1", "went, not goed")]) });
    assert.equal(added.status, 200, added.raw);
    const oldAgain = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { ...oldSave, baseRevision: 5, draft: { method: "text", text: "Yesterday I went to" } });
    assert.equal(oldAgain.status, 200, oldAgain.raw);
    const record = (await storedShell(h, sessionId)).state.taskSupport.drafts[step.id];
    assert.equal(record.revision, 6);
    assert.equal(record.work.parts[0].text, "went, not goed", "a client that does not know the envelope does not erase it");

    // The old answer shape (no `work`) is scored as before and gets a receipt linked to the saved revision.
    const attemptKey = key("old");
    const answered = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, {
      stepId: step.id, response: {}, hintsUsed: 0, clientEventId: attemptKey,
      domainResponse: { schema: step.domainTask!.schema, value: { method: "text", text: "Yesterday I went to the park." } },
      taskBinding: binding,
    });
    assert.equal(answered.status, 200, answered.raw);
    assert.equal(answered.body.result, "correct");
    assert.equal(answered.body.workReceipt.revision, 6);
    assert.equal(answered.body.workReceipt.attemptKey, attemptKey);
    assert.equal(answered.body.workReceipt.status, answered.body.countsTowardMastery ? "independent" : "supported");

    // A verdict row from before the field existed: replayed as stored, no receipt invented.
    const rows = await rowsFor(sessionId, attemptKey);
    assert.equal(rows.verdicts.length, 1);
    const { workReceipt: _dropped, ...oldVerdict } = rows.verdicts[0].payload.verdict;
    await h.db.update(h.dbm.lessonShellEvents).set({ payload: { ...rows.verdicts[0].payload, verdict: oldVerdict } }).where(h.orm.eq(h.dbm.lessonShellEvents.id, rows.verdicts[0].id));
    const replay = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, {
      stepId: step.id, response: {}, hintsUsed: 0, clientEventId: attemptKey,
      domainResponse: { schema: step.domainTask!.schema, value: { method: "text", text: "Yesterday I went to the park." } },
      taskBinding: binding,
    });
    assert.equal(replay.status, 200, replay.raw);
    assert.equal(replay.body.replayed, true);
    assert.equal(replay.body.result, "correct");
    assert.equal("workReceipt" in replay.body, false);
    const after = await call(h, fam.learnerToken, "GET", base(sessionId));
    assert.equal(after.status, 200);
    assert.equal(after.body.taskSupport.drafts[step.id].revision, 6, "the saved record is still readable");
    assert.equal(after.body.taskSupport.work[step.id], undefined, "no receipt is made up for a verdict that has none");
  } finally {
    await h.db.update(h.dbm.domainItems).set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" }).where(h.orm.eq(h.dbm.domainItems.id, item.id));
  }
});

test("telemetry: no learner text, artifact id or digest reaches a log line, and no learner text reaches the outbox", { skip: SKIP }, async () => {
  // Runs last: every save and submission above has written its lines.
  const workLines = logLines.filter((l) => l.includes("learner_work."));
  assert.ok(workLines.some((l) => l.includes("learner_work.saved")), "draft saves are logged");
  assert.ok(workLines.some((l) => l.includes("learner_work.submitted")), "submissions are logged");
  const all = logLines.join("\n");
  for (const text of Object.values(SECRET)) assert.equal(all.includes(text), false, `log lines must not carry learner text (${text})`);
  for (const line of workLines) {
    assert.equal(/sha256:/.test(line), false, "a work log line carries no digest");
    assert.equal(/pad-|art-|rec-/.test(line), false, "a work log line carries no artifact reference");
    const fields = JSON.parse(line)[0];
    assert.deepEqual(
      Object.keys(fields).filter((k) => !["event", "sessionId", "stepId", "revision", "status", "disposition", "responseMode", "partCount", "partKinds", "artifactModes", "captureDenied", "unconfirmed", "hasStimulus"].includes(k)),
      [],
      "a work log line is ids, revision, status and shape",
    );
  }
  const outbox = await h.db.select().from(h.dbm.adaptiveEventOutbox);
  const outboxText = JSON.stringify(outbox);
  for (const text of Object.values(SECRET)) assert.equal(outboxText.includes(text), false, `the outbox must not carry learner text (${text})`);

  const { learnerWorkStepGate } = await import("../src/services/learner-work.js");
  // A whole-learner step screens free text through its own safety route; the envelope is not accepted beside it.
  const { WHOLE_LEARNER_SCHEMAS } = await import("@aivo/lesson-shell");
  const gate = learnerWorkStepGate({ id: "wl", domainTask: { schema: WHOLE_LEARNER_SCHEMAS[0] } } as any);
  assert.equal(gate?.status, 409);
  assert.equal(gate?.body.error, "work_not_available_for_step");
  assert.equal(learnerWorkStepGate(gradedStep()), null);
});
