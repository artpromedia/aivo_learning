/**
 * C16 (studio-practice-turn/v1): the compiled studio practice lesson's
 * independent try takes the learner's own work, through the REAL prepare,
 * task-draft, answer, task-work and complete routes against migrated
 * Postgres. DB-gated like every learning-svc suite (skips without
 * DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Every lesson here is served the way a learner reaches it: an objective
 * bound by graph skill id, authored_only, the practice-lesson gate on.
 *
 * Cases the order names, by test:
 *   a genuine artifact ............................ "a genuine artifact"
 *   an unchanged starter .......................... "an unchanged starter"
 *   a paper self-report ........................... "a paper self-report"
 *   AAC input ..................................... "AAC input"
 *   a skip ........................................ "a skip"
 *   a retry after save ............................ "a retry after save"
 *   self-rating creates no checked attempt ........ "self-rating"
 *   practice-only completions move no skill ....... "every practice-only completion"
 *   an old client finishes ........................ "an old client", "a lesson stored before"
 *   every manifest tutor keeps an explicit action . "every manifest tutor"
 * Plus: an adult's observation is accepted only from an adult's token, and
 * no learner text reaches a log line or the event outbox.
 *
 * Synthetic identities and synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  LEARNER_WORK_PART_KINDS,
  LEARNER_WORK_RESPONSE_MODES,
  PRACTICE_TURN_ACTIONS,
  STUDIO_PRACTICE_MANIFEST,
  STUDIO_PRACTICE_TURN_CUES,
  STUDIO_PRACTICE_TURN_STARTER,
  correctAnswerFor,
  studioPracticeTemplateId,
  type Step,
  type StudioPracticeEntry,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { approveRevision, bootHarness, call, complete, outboxRows, seedFamily, sessionRow, shellEvents, storedShell, withEnv, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const V = "learner-work/v1";
const TRY = "sp-try";
const WORK_SURFACE = "sp-try:work";
const WAY_OUT = "sp-try:way-out";
const OBSERVATION = "sp-try:observation";
const FLAGS = ["AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", "AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"] as const;

let h: Harness;
let restoreLogger: () => void = () => {};
const savedEnv: Record<string, string | undefined> = {};
const realFetch = globalThis.fetch;
/** Every route log line written while the suite runs, serialized. */
const logLines: string[] = [];

/** Text a learner or an adult typed in this suite. None of it may reach a log line or the outbox. */
const SECRET = {
  explanation: "quokka-own-explanation-6161",
  draft: "quokka-edited-starter-7272",
  ink: "quokka-ink-reading-8383",
  saved: "quokka-saved-then-sent-9494",
};

/** The practice lesson most cases run on: a bound-skill Nova row. */
const NOVA = STUDIO_PRACTICE_MANIFEST.find((entry) => entry.tutor === "nova" && !entry.pinnedStudio)!;
const gradeFor = (entry: StudioPracticeEntry) => (entry.gradeBand === "PRE_K" ? "K" : entry.gradeBand);

before(async () => {
  if (SKIP) return;
  for (const flag of FLAGS) savedEnv[flag] = process.env[flag];
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "true";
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
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const flag of FLAGS) {
    if (savedEnv[flag] === undefined) delete process.env[flag];
    else process.env[flag] = savedEnv[flag];
  }
  if (SKIP) return;
  restoreLogger();
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
const uid = () => randomUUID().slice(0, 8);
const key = (label: string) => `c16-${label}-${uid()}`;

async function family(entry: StudioPracticeEntry, label: string): Promise<Family> {
  const fam = await seedFamily(h, { grade: gradeFor(entry), label });
  await approveRevision(h, fam);
  return fam;
}

/** Prepare the practice lesson for `entry` the way a learner reaches it. */
async function open(fam: Family, entry: StudioPracticeEntry) {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId, tutorSlug: entry.tutor, mode: "lesson", objectiveGraphSkillId: entry.skillId,
  });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.templateId, studioPracticeTemplateId(entry));
  assert.equal(shell.evidenceRole, "practice_only");
  return { sessionId, wire: prep.body.lesson as { steps: Array<Record<string, any>> }, shell };
}

async function cursor(sessionId: string): Promise<{ step: Step | undefined; shell: any }> {
  const shell = await storedShell(h, sessionId);
  return { step: shell.state.completedAt ? undefined : (shell.lesson.steps[shell.state.stepIndex] as Step | undefined), shell };
}

/** A plain answer in the shapes clients sent before this contract: no `work`. */
const plain = (token: string, sessionId: string, step: Step, response: unknown = correctAnswerFor(step), attemptKey = key(step.id)) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response, hintsUsed: 0, inputMode: "tap", clientEventId: attemptKey });

/** Answer the steps before `stepId` the plain way, leaving the cursor on it. */
async function walkTo(fam: Family, sessionId: string, stepId: string): Promise<Step> {
  for (let guard = 0; guard < 20; guard++) {
    const { step } = await cursor(sessionId);
    assert.ok(step, `the lesson ended before ${stepId}`);
    if (step.id === stepId) return step;
    const r = await plain(fam.learnerToken, sessionId, step);
    assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
  }
  assert.fail(`never reached ${stepId}`);
}

/** Answer every remaining step the plain way. Returns each verdict by step id. */
async function walkOut(fam: Family, sessionId: string, choice: (step: Step) => unknown = correctAnswerFor): Promise<Record<string, any>> {
  const seen: Record<string, any> = {};
  for (let guard = 0; guard < 20; guard++) {
    const { step } = await cursor(sessionId);
    if (!step) return seen;
    const r = await plain(fam.learnerToken, sessionId, step, choice(step));
    assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
    seen[step.id] = r.body;
    if (r.body.completed) return seen;
  }
  assert.fail("the lesson did not finish");
}

const typed = (id: string, text: string) => ({ kind: "typed_step", id, text });
const selection = (id: string, surfaceId: string, ids: string[]) => ({ kind: "selection", id, surfaceId, ids });
const work = (parts: unknown[], over: Record<string, unknown> = {}) => ({ contractVersion: V, parts, ...over });
/** The envelope as the server stores and returns it (the schema's defaults filled in). */
const stored = (value: Record<string, unknown>) => ({ disposition: "response", stimulus: null, ...value });
const STARTER = typed(STUDIO_PRACTICE_TURN_STARTER.id, STUDIO_PRACTICE_TURN_STARTER.text);

const putDraft = (token: string, sessionId: string, baseRevision: number, value: unknown) =>
  call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: TRY, binding: { planVersion: 0 }, baseRevision, work: value });

const submit = (token: string, sessionId: string, attemptKey: string, baseRevision: number, value: unknown, over: Record<string, unknown> = {}) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, {
    stepId: TRY, response: { acknowledged: true }, hintsUsed: 0, clientEventId: attemptKey,
    work: { binding: { planVersion: 0 }, baseRevision, value }, ...over,
  });

async function rowsFor(sessionId: string, attemptKey: string) {
  const events = await shellEvents(h, sessionId);
  return {
    attempts: events.filter((e) => e.clientEventId === attemptKey),
    verdicts: events.filter((e) => e.clientEventId === `${attemptKey}:verdict`),
  };
}

/** A scratch-pad session with one artifact revision owned by `fam` (what a drawing or a page of handwriting is). */
async function seedInk(fam: Family) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  await h.db.insert(h.dbm.scratchPadSessions).values({ id: padId, tenantId: fam.tenantId, learnerId: fam.learnerId, mode: "math_grid", template: "blank" } as any);
  await h.db.insert(h.dbm.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: fam.tenantId, artifactRevision: 1, storageKey: `private/${artifactId}.json` } as any);
  return { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1 };
}

/** Everything a practice verdict must say, whatever was sent: unscored practice, no credit, no check. */
function assertPractice(body: any, where: string) {
  assert.notEqual(body.result, "correct", `${where}: a practice step returned a correct verdict`);
  assert.notEqual(body.result, "incorrect", `${where}: a practice step returned an incorrect verdict`);
  assert.equal(body.masteryDelta, 0, where);
  assert.equal(body.starsDelta, 0, where);
  assert.equal(body.validity, "unscored", where);
  assert.equal(body.countsTowardMastery, false, where);
  assert.equal(body.practice ?? null, null, `${where}: a practice step was classified as independent or guided evidence`);
  assert.equal(body.replacementSteps ?? null, null, `${where}: a practice step planned a reteach or a recheck`);
  assert.equal(body.reveal ?? null, null, where);
  assert.match(body.reasonCode, /^practice_/, where);
  assert.ok(body.practiceTurn, `${where}: no practiceTurn block`);
  assert.equal(body.practiceTurn.evidence, "practice", where);
  assert.equal(body.practiceTurn.checked, false, where);
  assert.equal(body.practiceTurn.countsTowardMastery, false, where);
  assert.equal(body.practiceTurn.independentCheck, null, where);
  assert.ok(["practice", "observed"].includes(body.practiceTurn.disposition), where);
  assert.ok(["unassessed", "skipped", "supported"].includes(body.workReceipt.status), `${where}: receipt ${body.workReceipt.status}`);
  assert.equal(body.workReceipt.countsTowardMastery, false, where);
  assert.equal(body.workReceipt.reasonCode, body.reasonCode, where);
}

/** The cue of an independent-try verdict: exactly one, and it is what `feedback` says. */
function assertOneCue(body: any, status: keyof typeof STUDIO_PRACTICE_TURN_CUES) {
  assert.deepEqual(body.practiceTurn.feedbackCue, STUDIO_PRACTICE_TURN_CUES[status]);
  assert.equal(body.feedback, STUDIO_PRACTICE_TURN_CUES[status].text, "feedback is the one cue, not a second line");
  assert.equal(body.revealHint, null);
  assert.equal(body.revealAnotherWay, null);
}

/** Rows in the tables a skill's mastery is read from, for one learner. */
async function masteryRows(fam: Family) {
  const { adaptiveMasteryEvidence, masteryObservations, masteryObservationIntake, learnerSkillMastery, learnerSkillMemory, adaptiveEventOutbox, brainStates } = h.dbm;
  const of = (table: any) => h.db.select().from(table).where(h.orm.eq(table.learnerId, fam.learnerId));
  const outbox: any[] = await of(adaptiveEventOutbox);
  const [brain] = await h.db.select().from(brainStates).where(h.orm.eq(brainStates.learnerId, fam.learnerId)).orderBy(h.orm.desc(brainStates.version)).limit(1);
  return {
    adaptiveMasteryEvidence: (await of(adaptiveMasteryEvidence)).length,
    masteryObservations: (await of(masteryObservations)).length,
    masteryObservationIntake: (await of(masteryObservationIntake)).length,
    learnerSkillMastery: (await of(learnerSkillMastery)).length,
    learnerSkillMemory: (await of(learnerSkillMemory)).length,
    masteryEvents: outbox.filter((row) => /mastery/.test(String(row.eventType))).map((row) => row.eventType),
    lessonCompleted: outbox.filter((row) => row.eventType === "learning.lesson_completed").map((row) => row.payload),
    brainMasteryLevels: brain?.masteryLevels ?? null,
    brainVersion: brain?.version ?? null,
  };
}

/* ---------------------------------- tests --------------------------------- */

test("the served try says what it takes, and the lesson stays practice only with no key on the wire", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-serve");
  const { wire, shell } = await open(fam, NOVA);
  const step = (id: string) => wire.steps.find((s) => s.id === id)!;

  const turn = step(TRY).practiceTurn;
  assert.equal(step(TRY).kind, "teach", "the try is still the card an older client acknowledges");
  assert.equal(turn.contractVersion, "studio-practice-turn/v1");
  assert.equal(turn.role, "independent_try");
  assert.equal(turn.evidence, "practice");
  assert.equal(turn.independentCheck, null);
  assert.equal(turn.work.contractVersion, V, "work is taken in the one work contract");
  assert.equal(turn.work.surfaceId, WORK_SURFACE);
  assert.deepEqual(turn.work.forms, ["draft", "explanation", "action", "observation"]);
  assert.deepEqual(turn.work.partKinds, [...LEARNER_WORK_PART_KINDS]);
  assert.deepEqual(turn.work.modes, [...LEARNER_WORK_RESPONSE_MODES]);
  assert.equal(turn.work.keyboardOperable, true);
  assert.equal(turn.work.skip, true);
  assert.deepEqual(turn.work.starter.parts, [STARTER]);
  assert.equal(turn.work.actions.surfaceId, WAY_OUT);
  assert.deepEqual(turn.work.actions.options.map((o: any) => o.id), [...PRACTICE_TURN_ACTIONS]);
  for (const option of turn.work.actions.options) assert.ok(option.label.trim().length > 0);
  assert.deepEqual(turn.work.observation, { surfaceId: OBSERVATION, levels: ["independent", "prompted", "partner_assisted", "not_observed", "declined"], observer: "adult" });

  assert.equal(step("sp-together").practiceTurn.role, "self_rating");
  assert.equal(step("sp-show").practiceTurn.role, "self_rating");
  assert.equal(step("sp-reflect").practiceTurn.role, "exit_preference");
  // No key anywhere in the wrapper: not on the wire, and not in the stored lesson either.
  assert.doesNotMatch(JSON.stringify(wire), /"correct":\s*true/);
  for (const held of shell.lesson.steps as Step[]) {
    assert.ok(!(held.choices ?? []).some((choice) => "correct" in choice), `${held.id}: the stored step holds a keyed choice`);
    assert.equal(held.answer, undefined, held.id);
    assert.equal(held.scene, undefined, held.id);
    assert.equal(held.domainTask, undefined, held.id);
    assert.equal(held.activity, undefined, held.id);
    assert.equal(held.studioTask, undefined, held.id);
    assert.ok(!held.masteryDelta, held.id);
    assert.ok(!held.isCheck, held.id);
  }
  // The cues are served with the verdict, never ahead of it.
  for (const cue of Object.values(STUDIO_PRACTICE_TURN_CUES)) assert.ok(!JSON.stringify(wire).includes(cue.text));
});

test("a genuine artifact: the learner's own work is taken in, kept, handed back with one cue, and never assessed", { skip: SKIP }, async () => {
  // --- Ink by reference (a drawing or handwriting), with the learner's own reading of it.
  const fam = await family(NOVA, "c16-artifact");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  const before = (await storedShell(h, sessionId)).state;
  const ref = await seedInk(fam);
  const value = work([{ kind: "artifact", id: "my-drawing", ref, interpretation: { status: "confirmed", text: SECRET.ink } }], { responseMode: "draw" });
  const attemptKey = key("artifact");
  const res = await submit(fam.learnerToken, sessionId, attemptKey, 0, value, { inputMode: "draw" });
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  assertPractice(res.body, "artifact");
  assert.equal(res.body.result, "accepted");
  assert.equal(res.body.advance, true);
  assert.equal(res.body.reasonCode, "practice_work_received");
  assert.equal(res.body.practiceTurn.status, "work_received");
  assert.equal(res.body.practiceTurn.form, "draft");
  assert.equal(res.body.practiceTurn.disposition, "practice");
  assertOneCue(res.body, "work_received");
  // The work comes back exactly as it is kept.
  assert.deepEqual(res.body.practiceTurn.returnedWork.value, stored(value));
  assert.equal(res.body.practiceTurn.returnedWork.revision, 1);
  assert.equal(res.body.practiceTurn.returnedWork.workDigest, res.body.workReceipt.workDigest);
  assert.equal(res.body.workReceipt.status, "unassessed");
  assert.equal(res.body.workReceipt.revision, 1);
  assert.equal(res.body.workReceipt.inputMode, "draw");
  assert.equal(res.body.workReceipt.attemptKey, attemptKey);
  // Nothing moved.
  const after = (await storedShell(h, sessionId)).state;
  assert.equal(after.masteryEst, before.masteryEst);
  assert.equal(after.stars, before.stars);
  assert.equal(after.stepIndex, before.stepIndex + 1);
  // The stored verdict names the work; the attempt row holds it.
  const { attempts, verdicts } = await rowsFor(sessionId, attemptKey);
  assert.equal(attempts.length, 1);
  assert.equal(verdicts.length, 1);
  assert.notEqual(verdicts[0].eventType, "answer_correct");
  assert.equal(verdicts[0].payload.verdict.practiceTurn.returnedWork.value, undefined, "the verdict row does not hold the work");
  assert.deepEqual(attempts[0].payload.work.value, stored(value));
  // The same readers as before can read it back.
  const history = await call(h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${TRY}`);
  assert.equal(history.status, 200, history.raw.slice(0, 300));
  assert.equal(history.body.submissions.length, 1);
  assert.equal(history.body.submissions[0].receipt.status, "unassessed");
  assert.deepEqual(history.body.submissions[0].work, stored(value));

  // --- A short explanation in the learner's words.
  const fam2 = await family(NOVA, "c16-explain");
  const s2 = (await open(fam2, NOVA)).sessionId;
  await walkTo(fam2, s2, TRY);
  const explained = work([typed("why", SECRET.explanation)], { responseMode: "type" });
  const r2 = await submit(fam2.learnerToken, s2, key("explain"), 0, explained, { inputMode: "type" });
  assert.equal(r2.status, 200, r2.raw.slice(0, 300));
  assertPractice(r2.body, "explanation");
  assert.equal(r2.body.practiceTurn.status, "work_received");
  assert.equal(r2.body.practiceTurn.form, "explanation");
  assert.deepEqual(r2.body.practiceTurn.returnedWork.value, stored(explained));
  assertOneCue(r2.body, "work_received");

  // --- The learner's own draft: the starter, changed.
  const fam3 = await family(NOVA, "c16-draft");
  const s3 = (await open(fam3, NOVA)).sessionId;
  await walkTo(fam3, s3, TRY);
  const drafted = work([{ kind: "edit", id: "my-edit", targetId: STUDIO_PRACTICE_TURN_STARTER.id, text: `${STUDIO_PRACTICE_TURN_STARTER.text} ${SECRET.draft}` }]);
  const r3 = await submit(fam3.learnerToken, s3, key("draft"), 0, drafted, { inputMode: "type" });
  assert.equal(r3.status, 200, r3.raw.slice(0, 300));
  assertPractice(r3.body, "draft");
  assert.equal(r3.body.practiceTurn.form, "draft");

  // --- A directed action: placements on the work surface.
  const fam4 = await family(NOVA, "c16-action");
  const s4 = (await open(fam4, NOVA)).sessionId;
  await walkTo(fam4, s4, TRY);
  const placed = work([{ kind: "placement", id: "tiles", surfaceId: WORK_SURFACE, operations: [{ kind: "place", objectId: "tile-1", targetId: "row-1" }] }]);
  const r4 = await submit(fam4.learnerToken, s4, key("action"), 0, placed, { inputMode: "tap" });
  assert.equal(r4.status, 200, r4.raw.slice(0, 300));
  assertPractice(r4.body, "action");
  assert.equal(r4.body.practiceTurn.status, "work_received");
  assert.equal(r4.body.practiceTurn.form, "action");
});

test("an unchanged starter is not learner work: nothing is kept, the learner stays on the try, and the next send is their work", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-starter");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  const before = (await storedShell(h, sessionId)).state;

  for (const [label, value] of [
    ["the starter as served", work([STARTER])],
    ["the starter with only spacing and case changed", work([typed(STUDIO_PRACTICE_TURN_STARTER.id, `  ${STUDIO_PRACTICE_TURN_STARTER.text.toUpperCase()}  `)])],
    ["an empty field", work([typed(STUDIO_PRACTICE_TURN_STARTER.id, "   ")])],
    ["nothing at all", work([])],
  ] as const) {
    const attemptKey = key("starter");
    const res = await submit(fam.learnerToken, sessionId, attemptKey, 0, value);
    assert.equal(res.status, 200, `${label}: ${res.raw.slice(0, 300)}`);
    assertPractice(res.body, label);
    assert.equal(res.body.result, "recorded", label);
    assert.equal(res.body.advance, false, `${label}: the learner stays on the try`);
    assert.equal(res.body.reasonCode, "practice_starter_unchanged", label);
    assert.equal(res.body.practiceTurn.status, "starter_unchanged", label);
    assert.equal(res.body.practiceTurn.returnedWork, null, `${label}: nothing is handed back as the learner's work`);
    assert.equal(res.body.workReceipt.status, "unassessed", label);
    assert.equal(res.body.workReceipt.revision, 0, label);
    assert.equal(res.body.workReceipt.workDigest, null, label);
    assertOneCue(res.body, "starter_unchanged");
    // A retry of the same send replays the same turn; it still does not move on.
    const retry = await submit(fam.learnerToken, sessionId, attemptKey, 0, value);
    assert.equal(retry.status, 200, retry.raw.slice(0, 300));
    assert.equal(retry.body.replayed, true, label);
    assert.equal(retry.body.advance, false, label);
    assert.equal(retry.body.receipt.receiptId, res.body.receipt.receiptId, label);
    assert.deepEqual(retry.body.practiceTurn, res.body.practiceTurn, label);
    const { attempts, verdicts } = await rowsFor(sessionId, attemptKey);
    assert.equal(attempts.length, 1, label);
    assert.equal(verdicts.length, 1, label);
  }
  // The state is exactly as it was: same step, no attempt counted, nothing saved as work.
  const held = (await storedShell(h, sessionId)).state;
  assert.equal(held.stepIndex, before.stepIndex);
  assert.equal(held.attempts, before.attempts);
  assert.equal(held.masteryEst, before.masteryEst);
  assert.equal(held.taskSupport?.drafts?.[TRY], undefined, "an unchanged starter is not saved as work");
  assert.equal(held.applied?.[TRY], undefined);

  // The learner adds their own idea: now it is work.
  const own = work([typed(STUDIO_PRACTICE_TURN_STARTER.id, `${STUDIO_PRACTICE_TURN_STARTER.text} ${SECRET.draft}`)]);
  const sent = await submit(fam.learnerToken, sessionId, key("own"), 0, own);
  assert.equal(sent.status, 200, sent.raw.slice(0, 300));
  assert.equal(sent.body.practiceTurn.status, "work_received");
  assert.equal(sent.body.advance, true);
  assert.deepEqual(sent.body.practiceTurn.returnedWork.value, stored(own));
});

test("a paper self-report closes participation without a claim about the work", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-paper");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  const before = (await storedShell(h, sessionId)).state;
  // The explicit way out. The starter may still be sitting in the field: it changes nothing.
  const value = work([STARTER, selection("way-out", WAY_OUT, ["practiced_offscreen"])]);
  const attemptKey = key("paper");
  const res = await submit(fam.learnerToken, sessionId, attemptKey, 0, value);
  assert.equal(res.status, 200, res.raw.slice(0, 300));
  assertPractice(res.body, "paper");
  assert.equal(res.body.result, "accepted");
  assert.equal(res.body.advance, true, "an unverifiable self-report may close participation");
  assert.equal(res.body.reasonCode, "practice_offscreen_self_report");
  assert.equal(res.body.practiceTurn.status, "practiced_offscreen");
  assert.equal(res.body.practiceTurn.form, null);
  assert.equal(res.body.practiceTurn.returnedWork, null, "a say-so is not handed back as work");
  assert.equal(res.body.workReceipt.status, "unassessed");
  assertOneCue(res.body, "practiced_offscreen");
  const after = (await storedShell(h, sessionId)).state;
  assert.equal(after.stepIndex, before.stepIndex + 1);
  assert.equal(after.masteryEst, before.masteryEst);
  assert.equal(after.stars, before.stars);
  const { verdicts } = await rowsFor(sessionId, attemptKey);
  assert.notEqual(verdicts[0].eventType, "answer_correct");

  // Paper work the learner DOES show (a drawing of it, by reference) is work, with or without the way out.
  const fam2 = await family(NOVA, "c16-paper-shown");
  const s2 = (await open(fam2, NOVA)).sessionId;
  await walkTo(fam2, s2, TRY);
  const shown = work([{ kind: "artifact", id: "paper", ref: await seedInk(fam2), interpretation: { status: "confirmed", text: null } }, selection("way-out", WAY_OUT, ["practiced_offscreen"])]);
  const r2 = await submit(fam2.learnerToken, s2, key("paper-shown"), 0, shown, { inputMode: "pen" });
  assert.equal(r2.status, 200, r2.raw.slice(0, 300));
  assertPractice(r2.body, "paper shown");
  assert.equal(r2.body.practiceTurn.status, "work_received");
  assert.deepEqual(r2.body.practiceTurn.returnedWork.value, stored(shown));
});

test("AAC input is the learner's work on the same terms as typed work", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-aac");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  // Symbols chosen on an AAC board: a selection on the try's own work surface.
  const value = work([selection("aac-board", WORK_SURFACE, ["symbol:first", "symbol:count", "symbol:rows"])], { responseMode: "aac" });
  const res = await submit(fam.learnerToken, sessionId, key("aac"), 0, value, { inputMode: "aac" });
  assert.equal(res.status, 200, res.raw.slice(0, 300));
  assertPractice(res.body, "aac");
  assert.equal(res.body.practiceTurn.status, "work_received");
  assert.equal(res.body.practiceTurn.form, "action");
  assert.deepEqual(res.body.practiceTurn.returnedWork.value, stored(value));
  assertOneCue(res.body, "work_received");
  assert.equal(res.body.workReceipt.status, "unassessed");
  assert.equal(res.body.workReceipt.reasonCode, "practice_work_received");
  assert.equal(res.body.workReceipt.inputMode, "aac");
  // AAC is access, not help: it is never recorded as assistance.
  assert.ok([undefined, "none"].includes(res.body.workReceipt.assistance), `assistance ${res.body.workReceipt.assistance}`);

  // The same work typed: the same status, reason and (absent) credit.
  const fam2 = await family(NOVA, "c16-aac-typed");
  const s2 = (await open(fam2, NOVA)).sessionId;
  await walkTo(fam2, s2, TRY);
  const r2 = await submit(fam2.learnerToken, s2, key("typed"), 0, work([typed("why", SECRET.explanation)]), { inputMode: "type" });
  for (const field of ["status", "reasonCode", "countsTowardMastery"]) assert.equal(res.body.workReceipt[field], r2.body.workReceipt[field], field);
  // Switch and partner-entered work too.
  for (const inputMode of ["switch", "partner"]) {
    const famN = await family(NOVA, `c16-${inputMode}`);
    const sN = (await open(famN, NOVA)).sessionId;
    await walkTo(famN, sN, TRY);
    const rN = await submit(famN.learnerToken, sN, key(inputMode), 0, work([selection("scan", WORK_SURFACE, ["symbol:rows"])], { responseMode: inputMode }), { inputMode });
    assert.equal(rN.status, 200, rN.raw.slice(0, 300));
    assertPractice(rN.body, inputMode);
    assert.equal(rN.body.practiceTurn.status, "work_received", inputMode);
    assert.equal(rN.body.workReceipt.inputMode, inputMode);
  }
});

test("a skip: the try can always be passed, by the skipped disposition or by the explicit not-now action", { skip: SKIP }, async () => {
  for (const [label, value] of [
    ["skipped disposition", work([], { disposition: "skipped" })],
    ["skipped disposition with the starter still in the field", work([STARTER], { disposition: "skipped" })],
    ["the not-now action", work([selection("way-out", WAY_OUT, ["defer"])])],
  ] as const) {
    const fam = await family(NOVA, "c16-skip");
    const { sessionId } = await open(fam, NOVA);
    await walkTo(fam, sessionId, TRY);
    const before = (await storedShell(h, sessionId)).state;
    const res = await submit(fam.learnerToken, sessionId, key("skip"), 0, value);
    assert.equal(res.status, 200, `${label}: ${res.raw.slice(0, 300)}`);
    assertPractice(res.body, label);
    assert.equal(res.body.result, "accepted", label);
    assert.equal(res.body.advance, true, label);
    assert.equal(res.body.reasonCode, "practice_deferred", label);
    assert.equal(res.body.practiceTurn.status, "deferred", label);
    assert.equal(res.body.practiceTurn.returnedWork, null, label);
    assert.equal(res.body.workReceipt.status, "skipped", label);
    assertOneCue(res.body, "deferred");
    const after = (await storedShell(h, sessionId)).state;
    assert.equal(after.stepIndex, before.stepIndex + 1, label);
    assert.equal(after.masteryEst, before.masteryEst, label);
    // The lesson still ends on its explicit closing preference.
    const rest = await walkOut(fam, sessionId);
    assert.equal(rest["sp-reflect"].completed, true, label);
  }
});

test("a retry after save: a saved draft is restored, submitted once, and a retried submission replays the same work and cue", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-retry");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  const value = work([typed("why", SECRET.saved)], { responseMode: "type" });

  // Save, and a retried save.
  const d1 = await putDraft(fam.learnerToken, sessionId, 0, value);
  assert.equal(d1.status, 200, d1.raw.slice(0, 300));
  assert.equal(d1.body.revision, 1);
  assert.equal(d1.body.receipt.status, "draft");
  assert.equal(d1.body.receipt.countsTowardMastery, false);
  const d1Retry = await putDraft(fam.learnerToken, sessionId, 0, value);
  assert.equal(d1Retry.status, 200, d1Retry.raw.slice(0, 300));
  assert.equal(d1Retry.body.replayed, true);
  assert.equal(d1Retry.body.revision, 1);
  // Resume (another device): the saved work is there, still a draft, and nothing moved.
  const resumed = await call(h, fam.parentToken, "GET", base(sessionId));
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  assert.deepEqual((await storedShell(h, sessionId)).state.taskSupport.drafts[TRY].work, stored(value));
  assert.equal((await storedShell(h, sessionId)).state.applied?.[TRY], undefined, "a saved draft is not an attempt");

  // Submit what was saved: no new revision, one verdict.
  const attemptKey = key("retry");
  const first = await submit(fam.learnerToken, sessionId, attemptKey, 1, value, { inputMode: "type" });
  assert.equal(first.status, 200, first.raw.slice(0, 300));
  assertPractice(first.body, "submit after save");
  assert.equal(first.body.replayed, false);
  assert.equal(first.body.practiceTurn.status, "work_received");
  assert.equal(first.body.workReceipt.revision, 1, "submitting the saved work does not mint a revision");
  assert.deepEqual(first.body.practiceTurn.returnedWork.value, stored(value));
  // The response was lost: the same send again.
  const again = await submit(fam.learnerToken, sessionId, attemptKey, 1, value, { inputMode: "type" });
  assert.equal(again.status, 200, again.raw.slice(0, 300));
  assert.equal(again.body.replayed, true);
  assert.equal(again.body.receipt.receiptId, first.body.receipt.receiptId);
  assert.deepEqual(again.body.workReceipt, first.body.workReceipt);
  assert.deepEqual(again.body.practiceTurn, first.body.practiceTurn, "the replay hands back the same work and the same cue");
  assert.equal(again.body.feedback, first.body.feedback);
  assert.equal(again.body.advance, true);
  assert.equal(again.body.validity, "unscored");
  assert.equal(again.body.reasonCode, "practice_work_received");
  const { attempts, verdicts } = await rowsFor(sessionId, attemptKey);
  assert.equal(attempts.length, 1, "one attempt row");
  assert.equal(verdicts.length, 1, "one durable verdict");
  // The same key with other work is refused; the kept work is untouched.
  const other = await submit(fam.learnerToken, sessionId, attemptKey, 1, work([typed("why", "something else")]));
  assert.equal(other.status, 409, other.raw.slice(0, 300));
  assert.deepEqual((await storedShell(h, sessionId)).state.taskSupport.drafts[TRY].work, stored(value));

  // A stale writer never lands on the try.
  const fam2 = await family(NOVA, "c16-stale");
  const s2 = (await open(fam2, NOVA)).sessionId;
  await walkTo(fam2, s2, TRY);
  assert.equal((await putDraft(fam2.learnerToken, s2, 0, value)).status, 200);
  const stale = await submit(fam2.learnerToken, s2, key("stale"), 0, work([typed("why", "an older copy")]));
  assert.equal(stale.status, 409, stale.raw.slice(0, 300));
  assert.equal(stale.body.error, "draft_conflict");
  assert.equal((await cursor(s2)).step?.id, TRY, "a refused submission does not move the lesson");
});

test("an adult's observation is accepted only from an adult's token, is supported practice at most, and a declined one is never a miss", { skip: SKIP }, async () => {
  const observation = (level: string) => work([selection("seen", OBSERVATION, [level])], { responseMode: "partner" });

  // The learner's own token cannot record what an adult saw: not as an answer, not as a draft.
  const fam = await family(NOVA, "c16-observe");
  const { sessionId } = await open(fam, NOVA);
  await walkTo(fam, sessionId, TRY);
  const forgedKey = key("forged");
  const forged = await submit(fam.learnerToken, sessionId, forgedKey, 0, observation("independent"));
  assert.equal(forged.status, 403, forged.raw.slice(0, 300));
  assert.equal(forged.body.error, "practice_observation_requires_adult");
  const forgedDraft = await putDraft(fam.learnerToken, sessionId, 0, observation("independent"));
  assert.equal(forgedDraft.status, 403, forgedDraft.raw.slice(0, 300));
  assert.equal(forgedDraft.body.error, "practice_observation_requires_adult");
  const untouched = await storedShell(h, sessionId);
  assert.equal(untouched.state.taskSupport?.drafts?.[TRY], undefined, "nothing was saved");
  assert.equal(untouched.lesson.steps[untouched.state.stepIndex].id, TRY);
  assert.deepEqual(await rowsFor(sessionId, forgedKey), { attempts: [], verdicts: [] });

  // An adult records that the try was not seen, then declines: nothing closes and nothing is a miss.
  for (const [level, status, reason] of [["not_observed", "not_observed", "practice_not_observed"], ["declined", "observation_declined", "practice_observation_declined"]] as const) {
    const res = await submit(fam.parentToken, sessionId, key(level), 0, observation(level), { inputMode: "partner" });
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    assertPractice(res.body, level);
    assert.equal(res.body.result, "recorded", level);
    assert.equal(res.body.advance, false, level);
    assert.equal(res.body.reasonCode, reason, level);
    assert.equal(res.body.practiceTurn.status, status, level);
    assert.equal(res.body.practiceTurn.observation, level);
    assert.equal(res.body.workReceipt.status, "unassessed", level);
    assertOneCue(res.body, status);
  }
  // A level that is not on the ladder is refused.
  const invalid = await submit(fam.parentToken, sessionId, key("invalid"), 0, observation("mastered"));
  assert.equal(invalid.status, 409, invalid.raw.slice(0, 300));
  assert.equal(invalid.body.error, "practice_observation_invalid");

  // An adult records what they saw. Every level, "independent" included, is supported practice with no credit.
  for (const level of ["independent", "prompted", "partner_assisted"]) {
    const famN = await family(NOVA, `c16-observe-${level}`);
    const sN = (await open(famN, NOVA)).sessionId;
    await walkTo(famN, sN, TRY);
    const before = (await storedShell(h, sN)).state;
    const value = observation(level);
    const res = await submit(famN.parentToken, sN, key(level), 0, value, { inputMode: "partner" });
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    assertPractice(res.body, level);
    assert.equal(res.body.result, "accepted", level);
    assert.equal(res.body.advance, true, level);
    assert.equal(res.body.reasonCode, "practice_adult_observation", level);
    assert.equal(res.body.practiceTurn.status, "observed", level);
    assert.equal(res.body.practiceTurn.disposition, "observed", level);
    assert.equal(res.body.practiceTurn.form, "observation", level);
    assert.equal(res.body.practiceTurn.observation, level);
    assert.deepEqual(res.body.practiceTurn.returnedWork.value, stored(value));
    assert.equal(res.body.workReceipt.status, "supported", `${level}: an observation is supported at most`);
    assert.equal(res.body.workReceipt.assistance, "observation", level);
    assertOneCue(res.body, "observed");
    const after = (await storedShell(h, sN)).state;
    assert.equal(after.masteryEst, before.masteryEst, level);
    assert.equal(after.stars, before.stars, level);
  }
});

test("self-rating creates no checked attempt, whatever the learner did on the try", { skip: SKIP }, async () => {
  // Three walks: genuine work on the try, the off-screen self-report, and a plain acknowledgement.
  const tries: Array<[string, (fam: Family, sessionId: string) => Promise<unknown>]> = [
    ["after genuine work", (fam, sessionId) => submit(fam.learnerToken, sessionId, key("w"), 0, work([typed("why", SECRET.explanation)]))],
    ["after an off-screen self-report", (fam, sessionId) => submit(fam.learnerToken, sessionId, key("o"), 0, work([selection("way-out", WAY_OUT, ["practiced_offscreen"])]))],
    ["after a plain acknowledgement", async (fam, sessionId) => plain(fam.learnerToken, sessionId, (await cursor(sessionId)).step!)],
  ];
  for (const [label, doTry] of tries) {
    const fam = await family(NOVA, "c16-self");
    const { sessionId } = await open(fam, NOVA);
    const seen: Record<string, any> = {};
    // Every self-rating chip, the most confident one first ("I did it", "It worked").
    for (let guard = 0; guard < 20; guard++) {
      const { step } = await cursor(sessionId);
      if (!step) break;
      if (step.id === TRY) {
        const r = (await doTry(fam, sessionId)) as any;
        assert.equal(r.status, 200, `${label}: ${r.raw.slice(0, 300)}`);
        seen[step.id] = r.body;
        continue;
      }
      const r = await plain(fam.learnerToken, sessionId, step, step.choices?.length ? { choiceIndex: 0 } : { acknowledged: true });
      assert.equal(r.status, 200, `${label}/${step.id}: ${r.raw.slice(0, 300)}`);
      seen[step.id] = r.body;
      if (r.body.completed) break;
    }
    for (const [stepId, role, status, reason] of [
      ["sp-together", "self_rating", "self_rating_recorded", "practice_self_rating"],
      ["sp-show", "self_rating", "self_rating_recorded", "practice_self_rating"],
      ["sp-reflect", "exit_preference", "preference_recorded", "practice_exit_preference"],
    ] as const) {
      const body = seen[stepId];
      assertPractice(body, `${label}/${stepId}`);
      assert.equal(body.result, "accepted", `${label}/${stepId}`);
      assert.equal(body.reasonCode, reason, `${label}/${stepId}`);
      assert.equal(body.practiceTurn.role, role);
      assert.equal(body.practiceTurn.status, status);
      assert.equal(body.practiceTurn.feedbackCue, null);
      assert.equal(body.practiceTurn.returnedWork, null);
      assert.equal(body.workReceipt.status, "unassessed", `${label}/${stepId}`);
    }
    assert.equal(seen["sp-reflect"].completed, true, label);
    // The durable record: no correct or incorrect verdict row, no outcome marked correct, no star, no mastery.
    const events = await shellEvents(h, sessionId);
    assert.deepEqual(events.filter((e) => e.eventType === "answer_correct" || e.eventType === "answer_incorrect").map((e) => e.stepId), [], label);
    const state = (await storedShell(h, sessionId)).state;
    assert.deepEqual(state.outcomes.filter((o: any) => o.result === "correct" || o.result === "incorrect" || o.result === "support").map((o: any) => o.stepId), [], label);
    assert.deepEqual(state.outcomes.filter((o: any) => o.practice).map((o: any) => o.stepId), [], `${label}: no outcome is classified as independent or guided evidence`);
    assert.equal(state.stars, 0, label);
    assert.equal(state.masteryEst, state.masteryStart, label);
    for (const event of events.filter((e) => String(e.clientEventId ?? "").endsWith(":verdict"))) {
      const verdict = event.payload?.verdict;
      assert.equal(verdict?.countsTowardMastery ?? false, false, `${label}/${event.stepId}`);
      if (verdict?.workReceipt) assert.notEqual(verdict.workReceipt.status, "independent", `${label}/${event.stepId}`);
    }
  }
});

test("every practice-only completion stays excluded from skill movement: the mastery tables hold nothing for the learner", { skip: SKIP }, async () => {
  const observation = work([selection("seen", OBSERVATION, ["independent"])]);
  const variants: Array<[string, (fam: Family, sessionId: string) => Promise<any>]> = [
    ["genuine work", (fam, sessionId) => submit(fam.learnerToken, sessionId, key("w"), 0, work([typed("why", SECRET.explanation)]))],
    ["off-screen self-report", (fam, sessionId) => submit(fam.learnerToken, sessionId, key("o"), 0, work([selection("way-out", WAY_OUT, ["practiced_offscreen"])]))],
    ["a skip", (fam, sessionId) => submit(fam.learnerToken, sessionId, key("s"), 0, work([], { disposition: "skipped" }))],
    ["an adult's observation of an independent try", (fam, sessionId) => submit(fam.parentToken, sessionId, key("a"), 0, observation)],
    ["a plain acknowledgement", async (fam, sessionId) => plain(fam.learnerToken, sessionId, (await cursor(sessionId)).step!)],
  ];
  for (const [label, doTry] of variants) {
    const fam = await family(NOVA, "c16-mastery");
    const before = await masteryRows(fam);
    const { sessionId } = await open(fam, NOVA);
    await walkTo(fam, sessionId, TRY);
    const tried = await doTry(fam, sessionId);
    assert.equal(tried.status, 200, `${label}: ${tried.raw.slice(0, 300)}`);
    const rest = await walkOut(fam, sessionId, (step) => (step.choices?.length ? { choiceIndex: 0 } : { acknowledged: true }));
    assert.equal(rest["sp-reflect"].completed, true, label);
    const done = await withEnv({ AIVO_MASTERY_MODEL_ENABLED: "true" }, () => complete(h, fam, sessionId));
    assert.equal(done.status, 200, `${label}: ${done.raw.slice(0, 300)}`);
    assert.equal(done.body.summary.completed, true, label);

    const row = await sessionRow(h, sessionId);
    assert.equal(row.status, "COMPLETED", label);
    const masteryAfter = (row.masteryAfter ?? {}) as Record<string, unknown>;
    assert.ok(!Object.keys(masteryAfter).some((skill) => skill.toLowerCase() === NOVA.skillId.toLowerCase()), `${label}: masteryAfter was written under the graph skill`);

    const after = await masteryRows(fam);
    assert.equal(after.adaptiveMasteryEvidence, 0, `${label}: adaptive_mastery_evidence`);
    assert.equal(after.masteryObservations, 0, `${label}: mastery_observations`);
    assert.equal(after.masteryObservationIntake, 0, `${label}: mastery_observation_intake`);
    assert.equal(after.learnerSkillMastery, 0, `${label}: learner_skill_mastery`);
    assert.equal(after.learnerSkillMemory, 0, `${label}: learner_skill_memory`);
    assert.deepEqual(after.masteryEvents, [], `${label}: a mastery event was queued`);
    assert.deepEqual(after.brainMasteryLevels, before.brainMasteryLevels, `${label}: brain_states.mastery_levels moved`);
    assert.equal(after.brainVersion, before.brainVersion, `${label}: a new brain state was written`);
    // What the completion tells its consumers. The reward event: no graded success, no graph skill.
    const reward = (after.lessonCompleted as any[]).filter((payload) => "independentCorrect" in payload);
    assert.equal(reward.length, 1, `${label}: one completion event`);
    assert.equal(reward[0].independentCorrect, 0, `${label}: a self-report was counted as an independent correct answer`);
    assert.equal(reward[0].supportedSteps, 0, label);
    assert.equal(reward[0].stars, 0, label);
    assert.deepEqual(reward[0].graphSkillIds, [], label);
    assert.deepEqual(reward[0].targetSkillIds, [], label);
    assert.equal(reward[0].firstTimeSkill, false, label);
    assert.equal(reward[0].masteryStatus, "practice-completed", label);
    assert.equal(reward[0].evidenceOutcome, "participation_only", label);
    // The LMS activity event: a completion with no score and no skill.
    const lms = (after.lessonCompleted as any[]).filter((payload) => payload.schema === "aivo.lms-activity-event/1");
    assert.equal(lms.length, 1, `${label}: one LMS activity event`);
    assert.equal(lms[0].completion, "completed", label);
    assert.deepEqual(Object.keys(lms[0]).filter((field) => /score|mastery|skill/i.test(field)), [], `${label}: the LMS event carries a score or a skill`);
    assert.deepEqual(Object.keys(lms[0].activity).filter((field) => /score|mastery|skill/i.test(field)), [], label);
    // No outbox event of the session names the graph skill.
    for (const event of await outboxRows(h, sessionId)) {
      assert.ok(!JSON.stringify(event.payload).includes(NOVA.skillId), `${label}: ${event.eventType} names the graph skill`);
    }
  }
});

test("an old client finishes: acknowledgements and choice taps only, and work it saved earlier is kept", { skip: SKIP }, async () => {
  // The whole lesson in the shapes a client sent before this contract.
  const fam = await family(NOVA, "c16-old");
  const { sessionId } = await open(fam, NOVA);
  const seen = await walkOut(fam, sessionId);
  assert.deepEqual(Object.keys(seen), ["sp-ready", "sp-checkin", "sp-model", "sp-together", "sp-try", "sp-show", "sp-reflect"]);
  for (const [stepId, body] of Object.entries(seen)) {
    assert.notEqual(body.result, "incorrect", stepId);
    assert.equal(body.advance, true, stepId);
    assert.equal(body.masteryDelta, 0, stepId);
  }
  assertPractice(seen[TRY], "old client try");
  assert.equal(seen[TRY].practiceTurn.status, "acknowledged");
  assert.equal(seen[TRY].reasonCode, "practice_acknowledged");
  assert.equal(seen[TRY].practiceTurn.returnedWork, null);
  assert.equal(seen[TRY].workReceipt.status, "unassessed");
  assertOneCue(seen[TRY], "acknowledged");
  assert.equal(seen["sp-reflect"].completed, true);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.body.summary.completed, true);

  // A draft saved on one device, then the card acknowledged on a client that sends no work: the saved work is the submission.
  const fam2 = await family(NOVA, "c16-old-saved");
  const s2 = (await open(fam2, NOVA)).sessionId;
  const step = await walkTo(fam2, s2, TRY);
  const value = work([typed("why", SECRET.saved)]);
  assert.equal((await putDraft(fam2.learnerToken, s2, 0, value)).status, 200);
  const ackKey = key("ack");
  const ack = await plain(fam2.learnerToken, s2, step, { acknowledged: true }, ackKey);
  assert.equal(ack.status, 200, ack.raw.slice(0, 300));
  assertPractice(ack.body, "ack after save");
  assert.equal(ack.body.practiceTurn.status, "work_received");
  assert.deepEqual(ack.body.practiceTurn.returnedWork.value, stored(value));
  assert.equal(ack.body.workReceipt.revision, 1);
  const replay = await plain(fam2.learnerToken, s2, step, { acknowledged: true }, ackKey);
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.practiceTurn, ack.body.practiceTurn);

  // A saved draft that is still only the starter does not block the card: the acknowledgement closes it.
  const fam3 = await family(NOVA, "c16-old-starter");
  const s3 = (await open(fam3, NOVA)).sessionId;
  const step3 = await walkTo(fam3, s3, TRY);
  assert.equal((await putDraft(fam3.learnerToken, s3, 0, work([STARTER]))).status, 200);
  const ack3 = await plain(fam3.learnerToken, s3, step3);
  assert.equal(ack3.status, 200, ack3.raw.slice(0, 300));
  assert.equal(ack3.body.advance, true);
  assert.equal(ack3.body.practiceTurn.status, "acknowledged");
  assert.equal(ack3.body.practiceTurn.returnedWork, null);
});

test("a lesson stored before the contract is answered exactly as it was stored", { skip: SKIP }, async () => {
  const fam = await family(NOVA, "c16-stored");
  const { sessionId } = await open(fam, NOVA);
  // Put the session row back to the shape it had before the contract: no practiceTurn, a keyed closing preference.
  const row = await sessionRow(h, sessionId);
  const data = row.sessionData as any;
  for (const step of data.lessonShell.lesson.steps) {
    delete step.practiceTurn;
    if (step.id === "sp-reflect") for (const choice of step.choices) choice.correct = true;
  }
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));

  const seen = await walkOut(fam, sessionId);
  for (const body of Object.values(seen)) assert.equal(body.practiceTurn, undefined, "a stored step with no contract gets no practice block");
  assert.equal(seen[TRY].result, "accepted");
  assert.equal(seen[TRY].workReceipt.status, "unassessed");
  // The stored keyed exit behaves as it did: accepted as "correct", worth nothing, on a practice-only session.
  assert.equal(seen["sp-reflect"].result, "correct");
  assert.equal(seen["sp-reflect"].masteryDelta, 0);
  assert.equal(seen["sp-reflect"].workReceipt.status, "unassessed");
  assert.equal(seen["sp-reflect"].workReceipt.countsTowardMastery, false);
  assert.equal(seen["sp-reflect"].completed, true);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const after = await masteryRows(fam);
  assert.equal(after.adaptiveMasteryEvidence, 0);
  assert.equal(after.masteryObservations, 0);
});

test("every manifest tutor keeps an operable explicit reflection and completion action, through the real routes", { skip: SKIP }, async () => {
  const perTutor = new Map<string, StudioPracticeEntry>();
  for (const entry of STUDIO_PRACTICE_MANIFEST) if (!perTutor.has(entry.tutor)) perTutor.set(entry.tutor, entry);
  assert.equal(perTutor.size, 14);
  const pinned = STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.pinnedStudio);
  assert.equal(pinned.length, 2);

  let index = 0;
  for (const entry of [...perTutor.values(), ...pinned]) {
    const where = `${entry.tutor}/${entry.kind}`;
    const fam = await family(entry, "c16-tutors");
    const { sessionId, wire } = await open(fam, entry);
    const step = (id: string) => wire.steps.find((s) => s.id === id)!;
    // What the client is served to act on.
    assert.equal(step(TRY).kind, "teach", `${where}: the try is an acknowledgeable card`);
    assert.deepEqual(step(TRY).practiceTurn.work.actions.options.map((o: any) => o.id), ["practiced_offscreen", "defer"], where);
    assert.equal(step(TRY).practiceTurn.work.keyboardOperable, true, where);
    assert.equal(step("sp-show").kind, "checkin", where);
    assert.ok(step("sp-show").choices.length >= 2, `${where}: the reflection has nothing to press`);
    assert.equal(step("sp-reflect").kind, "exit", where);
    assert.equal(step("sp-reflect").stage, "reflect", where);
    assert.ok(step("sp-reflect").choices.length >= 2, `${where}: the closing preference has nothing to press`);
    assert.equal(wire.steps[wire.steps.length - 1]!.id, "sp-reflect", where);

    // And that each of them works: every way of finishing the try, in turn, then every reflection chip.
    await walkTo(fam, sessionId, TRY);
    const ways: Array<() => Promise<any>> = [
      () => submit(fam.learnerToken, sessionId, key("t"), 0, work([selection("way-out", WAY_OUT, ["practiced_offscreen"])])),
      () => submit(fam.learnerToken, sessionId, key("t"), 0, work([selection("way-out", WAY_OUT, ["defer"])])),
      async () => plain(fam.learnerToken, sessionId, (await cursor(sessionId)).step!),
      () => submit(fam.learnerToken, sessionId, key("t"), 0, work([typed("why", SECRET.explanation)])),
    ];
    const tried = await ways[index % ways.length]!();
    assert.equal(tried.status, 200, `${where}: ${tried.raw.slice(0, 300)}`);
    assertPractice(tried.body, `${where}/try`);
    assert.equal(tried.body.advance, true, where);
    assert.ok(tried.body.practiceTurn.feedbackCue?.text, `${where}: no cue`);
    const rest = await walkOut(fam, sessionId, (s) => (s.choices?.length ? { choiceIndex: index % s.choices.length } : { acknowledged: true }));
    assertPractice(rest["sp-show"], `${where}/show`);
    assertPractice(rest["sp-reflect"], `${where}/reflect`);
    assert.equal(rest["sp-reflect"].completed, true, `${where}: the closing preference did not complete the lesson`);
    const done = await complete(h, fam, sessionId);
    assert.equal(done.status, 200, `${where}: ${done.raw.slice(0, 300)}`);
    assert.equal(done.body.summary.completed, true, where);
    assert.equal((await storedShell(h, sessionId)).evidenceRole, "practice_only", where);
    const after = await masteryRows(fam);
    assert.equal(after.adaptiveMasteryEvidence + after.masteryObservations + after.learnerSkillMastery, 0, `${where}: a practice completion wrote mastery`);
    index += 1;
  }
});

test("no learner text reaches a log line or the event outbox", { skip: SKIP }, async () => {
  assert.ok(logLines.some((line) => line.includes("lesson_shell.studio_practice_turn")), "the turn was logged");
  const { adaptiveEventOutbox } = h.dbm;
  const outbox = JSON.stringify(await h.db.select({ payload: adaptiveEventOutbox.payload }).from(adaptiveEventOutbox).where(h.orm.eq(adaptiveEventOutbox.sourceService, "learning-svc")));
  for (const [name, text] of Object.entries(SECRET)) {
    assert.ok(!logLines.some((line) => line.includes(text)), `${name} text reached a log line`);
    assert.ok(!outbox.includes(text), `${name} text reached the outbox`);
  }
});
