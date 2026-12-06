/**
 * B10 — Lingua speaking capture through the REAL `/answer` route (real
 * Postgres; skipped without DATABASE_URL) with a STUBBED speech-eval client:
 *
 *   - a speech receipt is verified against the RECORDED attempt (learner /
 *     session / step / digest) before anything is written: a receipt for
 *     another step → 409 speech_receipt_mismatch; an unknown attempt → 409
 *     speech_receipt_not_found; speech-eval unreachable → 503
 *     speech_verification_unavailable (retryable) — and nothing commits;
 *   - a verified `accepted` attempt is scored from the RECORDED transcript
 *     against the step's expected utterance with the declared tolerance:
 *     match → correct (+mastery); a FIRST miss → inconclusive
 *     `retry_offered` (special-needs CC13, audit SL2: no verdict, the learner
 *     stays on the item, may say it again or answer without speaking; the
 *     same attempt resubmitted gets the same retry); a later, different miss
 *     → incorrect (hint); all with
 *     `speechEvidence { responseMode: "speech", acousticEvidence: true }`;
 *   - a recorded low-confidence / poor-audio attempt → inconclusive: result
 *     accepted, zero mastery, validity inconclusive — never incorrect;
 *   - a speak step answered without a receipt is a typed_fallback: result
 *     recorded, zero mastery, acousticEvidence false, assistanceLevel
 *     typed_fallback, validity unscored;
 *   - a replay of a speech attempt returns the verdict verbatim without a
 *     second verification call; a speech receipt on a non-speak step is
 *     refused.
 *
 * The client's echoed transcript is never what scores — only the stub's
 * "recorded" attempt is.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { signJWT } from "@aivo/security";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { setSpeechEvalClientForTests, type SpeechAttemptRecord, type SpeechEvalClient } from "../src/services/speech-response.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;

/** The stub's "recorded" attempts, keyed by attempt id; `calls` counts lookups. */
const recorded = new Map<string, SpeechAttemptRecord>();
let lookups = 0;
let unreachable = false;
const stubClient: SpeechEvalClient = {
  async getAttempt({ attemptId }) {
    lookups++;
    if (unreachable) return { ok: false, code: "speech_eval_unavailable", detail: "ECONNREFUSED" };
    const a = recorded.get(attemptId);
    return a ? { ok: true, attempt: a } : { ok: false, code: "attempt_not_found" };
  },
};

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  setSpeechEvalClientForTests(stubClient);
});

after(async () => {
  globalThis.fetch = realFetch;
  setSpeechEvalClientForTests(null);
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; token: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b10sp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `b10sp-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `b10sp-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "3" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "3", delivery_level: "3" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

async function lessonSession(fam: Family) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "lingua", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId);
  return sessionId;
}

/** Make a fresh speak step (expected utterance "hola lingua", tolerance 0.6) the session's current step. */
async function injectStep(sessionId: string, over: Partial<Record<string, unknown>> = {}): Promise<Step> {
  const step: Step = stepSchema.parse({
    id: `b10-spk-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "speak",
    title: "Say hello",
    prompt: "Press the button and say \"¡Hola, Lingua!\"",
    micSeed: "hola lingua",
    micLabel: "Press and say ¡Hola!",
    speechTarget: { lang: "es-ES" },
    speechTolerance: 0.6,
    hints: ["Hola sounds like OH-la."],
    masteryDelta: 10,
    purpose: "practice",
    ...over,
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return step;
}

/** Record an attempt in the stub exactly as speech-eval-svc would have: bound + digested. */
function recordAttempt(input: { learnerId: string; sessionId: string; stepId: string; status: SpeechAttemptRecord["status"]; transcript: string | null; flags?: string[]; confidence?: number | null }) {
  const attemptId = randomUUID();
  const digest = createHash("sha256").update(JSON.stringify(["speech-attempt-receipt@v1", attemptId, input.learnerId, input.sessionId, input.stepId, input.status, input.transcript])).digest("hex");
  const attempt: SpeechAttemptRecord = {
    attemptId,
    status: input.status,
    transcript: input.transcript,
    confidence: input.confidence ?? (input.status === "accepted" ? 1 : null),
    quality: { flags: input.flags ?? [] },
    binding: { learnerId: input.learnerId, sessionId: input.sessionId, stepId: input.stepId, attemptKey: `k-${attemptId.slice(0, 8)}`, targetLang: "es-ES" },
    receipt: { version: "speech-attempt-receipt@v1", digest },
  };
  recorded.set(attemptId, attempt);
  return attempt;
}

const answer = (fam: Family, sessionId: string, step: Step, extra: Record<string, unknown>, clientEventId = `b10sp-${randomUUID()}`) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: { transcript: "client echo — never scored" },
    hintsUsed: 0,
    inputMode: "voice",
    clientEventId,
    ...extra,
  });

test("B10: a verified speech receipt scores the RECORDED transcript — match → correct with acoustic evidence; replay is verbatim without re-verification", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await lessonSession(fam);
  const step = await injectStep(sessionId);
  const attempt = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: step.id, status: "accepted", transcript: "¡Hola, Lingua!" });
  const key = `b10sp-${randomUUID()}`;
  const before = lookups;
  const res = await answer(fam, sessionId, step, { speech: { attemptId: attempt.attemptId, digest: attempt.receipt.digest, transcript: "adios" } }, key);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.result, "correct");
  assert.equal(res.body.masteryDelta, 10);
  assert.equal(res.body.validity, "valid");
  assert.equal(res.body.countsTowardMastery, true);
  assert.deepEqual(res.body.speechEvidence, {
    responseMode: "speech", acousticEvidence: true, assistanceLevel: "independent", status: "scored", reason: "utterance_matched",
    attemptId: attempt.attemptId, receiptDigest: attempt.receipt.digest, coverage: 1, tolerance: 0.6,
  });
  assert.equal(res.body.responseInterpretation.version, "speech-interpretation/v2");
  assert.equal(res.body.responseInterpretation.raw, "¡Hola, Lingua!", "the recorded transcript, not the client echo");
  assert.equal(lookups, before + 1);

  const replay = await answer(fam, sessionId, step, { speech: { attemptId: attempt.attemptId, digest: attempt.receipt.digest } }, key);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.deepEqual(replay.body.speechEvidence, res.body.speechEvidence);
  assert.equal(lookups, before + 1, "a replay never re-verifies");

  // The same attempt key with a DIFFERENT receipt is a changed input → refused.
  const other = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: step.id, status: "accepted", transcript: "hola lingua" });
  const reused = await answer(fam, sessionId, step, { speech: { attemptId: other.attemptId, digest: other.receipt.digest } }, key);
  assert.equal(reused.status, 409);
  assert.equal(reused.body.error, "idempotency_key_reused");

  // The attempt row records the response mode.
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const outcome = (row.sessionData as any).lessonShell.state.outcomes.find((o: any) => o.stepId === step.id);
  assert.ok(outcome);
  assert.deepEqual(outcome.response.speechReceipt, { attemptId: attempt.attemptId, digest: attempt.receipt.digest });
});

test("B10 + CC13: a first recorded miss is a retry, never a verdict; a later different miss → incorrect with hint; low confidence / poor audio → inconclusive", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await lessonSession(fam);

  const miss = await injectStep(sessionId);
  const wrong = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: miss.id, status: "accepted", transcript: "adiós" });
  const r1 = await answer(fam, sessionId, miss, { speech: { attemptId: wrong.attemptId, digest: wrong.receipt.digest } });
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  // CC13 (SL2): the first try below tolerance is never scored incorrect.
  assert.equal(r1.body.result, "accepted");
  assert.equal(r1.body.masteryDelta, 0);
  assert.equal(r1.body.advance, false, "the learner stays on the same item");
  assert.equal(r1.body.revealHint, null);
  assert.equal(r1.body.validity, "inconclusive");
  assert.equal(r1.body.reasonCode, "retry_offered");
  assert.equal(r1.body.countsTowardMastery, false);
  assert.equal(r1.body.speechEvidence.status, "inconclusive");
  assert.equal(r1.body.speechEvidence.reason, "retry_offered");
  assert.equal(r1.body.responseInterpretation.reason, "retry_offered");
  assert.ok(r1.body.responseInterpretation.offeredResponseMethods.includes("tap"));
  assert.ok(r1.body.responseInterpretation.offeredResponseMethods.includes("aac"));
  assert.ok(!r1.body.responseInterpretation.offeredResponseMethods.includes("voice"));
  {
    const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
    const state = (row.sessionData as any).lessonShell.state;
    assert.equal(state.speechRetries?.[miss.id], wrong.attemptId);
    assert.ok(!state.outcomes.some((o: any) => o.stepId === miss.id), "a retry writes no step outcome");
  }

  // The same attempt resubmitted (a new client event) gets the same retry.
  const again = await answer(fam, sessionId, miss, { speech: { attemptId: wrong.attemptId, digest: wrong.receipt.digest } });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.result, "accepted");
  assert.equal(again.body.reasonCode, "retry_offered");

  // A second, different attempt below tolerance is scored.
  const wrong2 = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: miss.id, status: "accepted", transcript: "adiós" });
  const r2 = await answer(fam, sessionId, miss, { speech: { attemptId: wrong2.attemptId, digest: wrong2.receipt.digest } });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r2.body.result, "incorrect");
  assert.equal(r2.body.masteryDelta, 0);
  assert.equal(r2.body.revealHint, "Hola sounds like OH-la.");
  assert.equal(r2.body.speechEvidence.status, "scored");
  assert.equal(r2.body.speechEvidence.coverage, 0);
  assert.equal(r2.body.validity, "valid");

  // Partial coverage below tolerance: "hola" alone covers 1 of 2 tokens (0.5 < 0.6).
  const partialStep = await injectStep(sessionId);
  const partial = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: partialStep.id, status: "accepted", transcript: "hola" });
  const rp = await answer(fam, sessionId, partialStep, { speech: { attemptId: partial.attemptId, digest: partial.receipt.digest } });
  assert.equal(rp.body.result, "accepted", "first try: retry");
  assert.equal(rp.body.reasonCode, "retry_offered");
  const partialAgain = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: partialStep.id, status: "accepted", transcript: "hola" });
  const rp2 = await answer(fam, sessionId, partialStep, { speech: { attemptId: partialAgain.attemptId, digest: partialAgain.receipt.digest } });
  assert.equal(rp2.body.result, "incorrect");
  assert.equal(rp2.body.speechEvidence.coverage, 0.5);

  // After a retry, the learner may answer the same item without speaking:
  // a typed answer is recorded, never a miss.
  const tapStep = await injectStep(sessionId);
  const tapMiss = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: tapStep.id, status: "accepted", transcript: "adiós" });
  const rt1 = await answer(fam, sessionId, tapStep, { speech: { attemptId: tapMiss.attemptId, digest: tapMiss.receipt.digest } });
  assert.equal(rt1.body.reasonCode, "retry_offered");
  const typed = await answer(fam, sessionId, tapStep, { inputMode: "type", response: { text: "hola lingua" } });
  assert.equal(typed.status, 200, JSON.stringify(typed.body));
  assert.notEqual(typed.body.result, "incorrect");
  assert.equal(typed.body.masteryDelta, 0);
  assert.equal(typed.body.speechEvidence.responseMode, "typed_fallback");

  // A lower declared tolerance accepts the same partial utterance.
  const lenient = await injectStep(sessionId, { speechTolerance: 0.5 });
  const partial2 = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: lenient.id, status: "accepted", transcript: "hola" });
  const rl = await answer(fam, sessionId, lenient, { speech: { attemptId: partial2.attemptId, digest: partial2.receipt.digest } });
  assert.equal(rl.body.result, "correct");
  assert.equal(rl.body.speechEvidence.tolerance, 0.5);

  for (const [status, flags, reason] of [
    ["uncertain", ["low_confidence"], "low_confidence"],
    ["accepted", ["no_audio"], "poor_audio"],
    ["unavailable", ["evaluation_unavailable"], "evaluation_unavailable"],
  ] as const) {
    const step = await injectStep(sessionId);
    const a = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: step.id, status, transcript: status === "unavailable" ? null : "hola lingua", flags: [...flags] });
    const r = await answer(fam, sessionId, step, { speech: { attemptId: a.attemptId, digest: a.receipt.digest } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.result, "accepted", `${status}: never incorrect`);
    assert.equal(r.body.masteryDelta, 0, `${status}: never a credit`);
    assert.equal(r.body.validity, "inconclusive");
    assert.equal(r.body.reasonCode, reason);
    assert.equal(r.body.countsTowardMastery, false);
    assert.equal(r.body.speechEvidence.status, "inconclusive");
    assert.equal(r.body.speechEvidence.acousticEvidence, true);
    assert.equal(r.body.speechEvidence.reason, reason);
  }
});

test("B10: the receipt must belong to this learner/session/step with its recorded digest; speech-eval down is a retryable 503; nothing commits", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await lessonSession(fam);
  const step = await injectStep(sessionId);

  const otherStep = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: "someone-elses-step", status: "accepted", transcript: "hola lingua" });
  const r1 = await answer(fam, sessionId, step, { speech: { attemptId: otherStep.attemptId, digest: otherStep.receipt.digest } });
  assert.equal(r1.status, 409);
  assert.equal(r1.body.error, "speech_receipt_mismatch");
  assert.match(r1.body.detail, /step/);

  const otherLearner = recordAttempt({ learnerId: randomUUID(), sessionId, stepId: step.id, status: "accepted", transcript: "hola lingua" });
  const r2 = await answer(fam, sessionId, step, { speech: { attemptId: otherLearner.attemptId, digest: otherLearner.receipt.digest } });
  assert.equal(r2.status, 409);
  assert.equal(r2.body.error, "speech_receipt_mismatch");
  assert.match(r2.body.detail, /learner/);

  const good = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: step.id, status: "accepted", transcript: "hola lingua" });
  const forged = await answer(fam, sessionId, step, { speech: { attemptId: good.attemptId, digest: "0".repeat(64) } });
  assert.equal(forged.status, 409);
  assert.match(forged.body.detail, /digest/);

  const unknown = await answer(fam, sessionId, step, { speech: { attemptId: randomUUID(), digest: good.receipt.digest } });
  assert.equal(unknown.status, 409);
  assert.equal(unknown.body.error, "speech_receipt_not_found");

  unreachable = true;
  try {
    const down = await answer(fam, sessionId, step, { speech: { attemptId: good.attemptId, digest: good.receipt.digest } });
    assert.equal(down.status, 503);
    assert.equal(down.body.error, "speech_verification_unavailable");
    assert.equal(down.body.retryable, true);
  } finally {
    unreachable = false;
  }

  // Nothing committed: the step is still current and has no outcome.
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  assert.equal(shell.lesson.steps[shell.state.stepIndex].id, step.id);
  assert.equal(shell.state.outcomes.some((o: any) => o.stepId === step.id), false);

  // The genuine receipt then scores normally.
  const ok = await answer(fam, sessionId, step, { speech: { attemptId: good.attemptId, digest: good.receipt.digest } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.result, "correct");
});

test("B10: a speak step answered without a receipt is a typed_fallback — recorded, zero mastery, never acoustic evidence", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await lessonSession(fam);
  const step = await injectStep(sessionId);
  const res = await answer(fam, sessionId, step, { inputMode: "tap", response: { saidAloud: true, text: "hola lingua" } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.result, "recorded");
  assert.equal(res.body.masteryDelta, 0);
  assert.equal(res.body.starsDelta, 0);
  assert.equal(res.body.validity, "unscored");
  assert.equal(res.body.reasonCode, "typed_fallback");
  assert.equal(res.body.countsTowardMastery, false);
  assert.deepEqual(res.body.speechEvidence, {
    responseMode: "typed_fallback", acousticEvidence: false, assistanceLevel: "typed_fallback", status: "recorded", reason: "typed_fallback",
    attemptId: null, receiptDigest: null, coverage: null, tolerance: null,
  });
  assert.equal(res.body.responseInterpretation.responseMode, "typed_fallback");
  assert.equal(res.body.advance, true, "the learner is never stuck on a speak step");

  // A typed transcript with inputMode voice but no receipt is still a typed fallback.
  const step2 = await injectStep(sessionId);
  const voiceNoReceipt = await answer(fam, sessionId, step2, { response: { transcript: "hola lingua" } });
  assert.equal(voiceNoReceipt.body.result, "recorded");
  assert.equal(voiceNoReceipt.body.speechEvidence.responseMode, "typed_fallback");
  assert.equal(voiceNoReceipt.body.speechEvidence.acousticEvidence, false);
});

test("B10: a speech receipt on a non-speak step is refused", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await lessonSession(fam);
  const mcq = await injectStep(sessionId, {
    kind: "mcq", micSeed: undefined, speechTarget: undefined, speechTolerance: undefined, prompt: "Which means hello?",
    choices: [{ t: "Hola", correct: true }, { t: "Adiós" }],
  });
  const a = recordAttempt({ learnerId: fam.learnerId, sessionId, stepId: mcq.id, status: "accepted", transcript: "hola" });
  const res = await answer(fam, sessionId, mcq, { speech: { attemptId: a.attemptId, digest: a.receipt.digest }, response: { choiceIndex: 0 } });
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "speech_not_accepted_for_step");
});
