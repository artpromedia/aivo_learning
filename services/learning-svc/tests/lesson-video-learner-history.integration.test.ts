/** CC14, real lesson routes and Postgres, with deterministic inference doubles. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";
import { emptyStudioWork } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { deliverLearningOutboxRow } from "../src/services/mastery-signal-emitter.js";
import { LESSON_MISCONCEPTION_EVENT } from "../src/services/lesson-learner-history.js";
import { curriculumContextFor, scriptGroundingKey, type LeveledCell } from "../src/services/lesson-script-generator.js";
import { ingestDetectorEvidence } from "../../subject-brain-svc/src/services/misconception-service.js";
import { DrizzleMisconceptionRepository } from "../../subject-brain-svc/src/services/misconception-repository.js";
import { stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { BASE, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
const env = { ...process.env };
const requestBodies: Array<Record<string, any>> = [];
let t: Ls3Harness;

before(async () => {
  if (SKIP) return;
  process.env.AIVO_MASTERY_MODEL_ENABLED = "true";
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  process.env.AIVO_OPEN_TOPIC_LESSONS = "true";
  process.env.SUBJECT_BRAIN_SVC_URL = "http://subject-brain.test";
  t = await bootLs3();
  const initialFetch = globalThis.fetch;
  globalThis.fetch = (async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url.includes("/api/mastery/")) return Response.json({ skill: { p: 0.23, trend: "declining" } });
    return initialFetch(request, init);
  }) as typeof fetch;
  t.setAi((body) => {
    requestBodies.push(body);
    if (body.content_type !== "LESSON_SHELL") return kitReplyFor(body);
    return Response.json({
      content: JSON.stringify(stubLessonForWireBody(body)),
      model: "stub",
      quality_score: 0.95,
      quality_gate_passed: true,
      quality_gate_log: { gates: [] },
    });
  });
});

after(async () => {
  if (t) await t.close();
  for (const key of ["AIVO_MASTERY_MODEL_ENABLED", "AIVO_LESSON_RESERVE_REFILL", "AIVO_OPEN_TOPIC_LESSONS", "SUBJECT_BRAIN_SVC_URL"]) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
});

const prepareShell = (family: Family, openTopic?: string) => call(t.h, family.learnerToken, "POST", "/api/learning/lesson-shell/prepare", {
  learnerId: family.learnerId,
  tutorSlug: "nova",
  ...(openTopic ? { startFresh: true, openTopic: { subjectText: openTopic } } : {}),
});

async function savedSession(sessionId: string) {
  const table = t.h.dbm.lessonSessions;
  const [row] = await t.h.db.select().from(table).where(t.h.orm.eq(table.id, sessionId));
  return row;
}

async function submitMisconception(family: Family, sessionId: string) {
  const row = await savedSession(sessionId);
  const shell = row.sessionData.lessonShell as { lesson: { steps: Step[] }; state: { stepIndex: number } };
  const first = shell.lesson.steps.find((step) => step.kind === "mcq" && !step.scene && step.choices?.length && step.choices.some((choice) => choice.correct) && step.choices.some((choice) => !choice.correct));
  assert.ok(first, "fixture has a keyed choice");
  const wrong = first.choices!.findIndex((choice) => !choice.correct);
  first.choices![wrong] = { ...first.choices![wrong]!, misconception: { id: "misc.math.frac.add-denominators", feedback: "Find a common denominator first." } } as never;
  const table = t.h.dbm.lessonSessions;
  await t.h.db.update(table).set({ sessionData: row.sessionData }).where(t.h.orm.eq(table.id, sessionId));
  const answer = (step: Step, response: unknown, clientEventId: string) =>
    call(t.h, family.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response, hintsUsed: 0, inputMode: "tap", clientMs: 3200, clientEventId,
    });
  for (const step of shell.lesson.steps) {
    if (step.id === first.id) break;
    const answered = await answer(step, correctAnswerFor(step), randomUUID());
    assert.equal(answered.status, 200, answered.raw.slice(0, 600));
  }
  const key = randomUUID();
  const response = { choiceIndex: wrong };
  const answered = await answer(first, response, key);
  assert.equal(answered.status, 200, answered.raw.slice(0, 600));
  assert.equal(answered.body.result, "incorrect");
  const replay = await answer(first, response, key);
  assert.equal(replay.status, 200, replay.raw.slice(0, 600));
  assert.equal(replay.body.replayed, true);
}

function outboxFor(learnerId: string) {
  const outbox = t.h.dbm.adaptiveEventOutbox;
  return t.h.db.select().from(outbox).where(t.h.orm.and(
    t.h.orm.eq(outbox.learnerId, learnerId),
    t.h.orm.eq(outbox.eventType, LESSON_MISCONCEPTION_EVENT),
  ));
}

test("Ana: a retried wrong answer persists one lifecycle evidence point and steers a new lesson", { skip: SKIP }, async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  const fam = await learner(t.h, { grade: "4" });
  const prep = await prepareShell(fam);
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 500));
  await submitMisconception(fam, prep.body.sessionId);

  const rows = await outboxFor(fam.learnerId);
  assert.equal(rows.length, 1, "answer replay cannot enqueue a second evidence point");
  const [outbox] = rows;
  const repository = new DrizzleMisconceptionRepository(t.h.db);
  const transport = (async (request, init) => {
    const url = new URL(String(request));
    assert.equal(url.pathname, "/api/subject-brain/misconceptions/evidence");
    assert.equal(new Headers(init?.headers).get("x-internal-service"), "learning-svc");
    const evidence = JSON.parse(String(init?.body ?? "{}"));
    const result = await ingestDetectorEvidence(repository, { ...evidence, observedAt: new Date(evidence.observedAt) });
    return Response.json({ accepted: result.accepted, idempotentReplay: result.idempotentReplay });
  }) as typeof fetch;
  const deliver = (entry: any) => deliverLearningOutboxRow(entry, { fetchImpl: transport });
  assert.deepEqual(await deliver(outbox), { ok: true });
  assert.deepEqual(await deliver(outbox), { ok: true });
  const [hypothesis] = await repository.listHypotheses(fam.tenantId, fam.learnerId);
  assert.ok(hypothesis);
  assert.equal(hypothesis.identity.misconceptionId, "denominator_addition");
  const evidence = await repository.getEvidenceChain(fam.tenantId, hypothesis.id);
  assert.equal(evidence.evidence.length, 1);

  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  // A unique topic exercises inference even when a prior test run has
  // already populated the shared, history-keyed script cache.
  const next = await prepareShell(fam, `Equivalent fractions practice ${randomUUID()}`);
  assert.equal(next.body.status, "ready", next.raw.slice(0, 500));
  const request = requestBodies.findLast((body) => body.content_type === "LESSON_SHELL");
  assert.deepEqual(request?.curriculum_context.learner_history, {
    mastery_band: "low",
    mastery_trend: "declining",
    recent_misconceptions: ["misc.math.frac.add-denominators"],
  });
  assert.equal(request?.mastery_trend, "declining");
  assert.equal(request?.current_mastery, undefined);
});

test("A planner-linked Studio prepares with the bounded history and safe prior-evidence copy", { skip: SKIP }, async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  const fam = await learner(t.h, { grade: "4" });
  const assignment = growthAssignment(fam, "growth-table", { taskOccurrenceId: randomUUID() });
  delete assignment.plan.priorEvidence;
  const prepared = await authorizeAndPrepare(t, fam, assignment);
  assert.equal(prepared.status, 200, prepared.raw.slice(0, 600));
  const request = requestBodies.findLast((body) => body.content_type === "LESSON_STUDIO_V1");
  assert.deepEqual(request?.curriculum_context.learner_history, {
    mastery_band: "low",
    mastery_trend: "declining",
    recent_misconceptions: [],
  });
  assert.match(request?.studio_request.context.priorEvidence, /check(?:ing)? a prerequisite/i);
});

test("A Studio subject checker enqueues the reviewed detector code once without learner work", { skip: SKIP }, async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  const fam = await learner(t.h, { grade: "4" });
  const assignment = growthAssignment(fam, "growth-table", { tutorSlug: "spark" });
  assignment.plan = { ...assignment.plan, subject: "Science", subjectSlug: "science" };
  assignment.scoring = {
    ...assignment.scoring,
    subject: {
      kind: "science_cer",
      claimTerms: ["mint"],
      evidence: ["4 cm"],
      conceptTerms: ["growth"],
    },
  };
  const prepared = await authorizeAndPrepare(t, fam, assignment);
  assert.equal(prepared.status, 200, prepared.raw.slice(0, 500));
  const delivered = await call(t.h, fam.learnerToken, "POST", `${BASE}/delivery`, {
    contract: "aivo.lesson-delivery.v1", request: prepared.body.sequence.steps[1],
  });
  assert.equal(delivered.status, 200, delivered.raw.slice(0, 500));
  const options = delivered.body.delivery.studio.options;
  const work = {
    ...emptyStudioWork(),
    fields: {
      [options[0].id]: "The mint plant.",
      [options[1].id]: "I think the mint plant grew taller than the other plant because they had different growing conditions.",
    },
  };
  const draftKey = delivered.body.stepKey;
  const saved = await call(t.h, fam.learnerToken, "PUT", `${BASE}/work`, {
    contract: "aivo.lesson-work.v1",
    draftKey,
    baseRevision: 0,
    session: { work, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false },
  });
  assert.equal(saved.status, 200, saved.raw.slice(0, 500));
  const { sourceMarks: _unused, ...submitted } = work;
  const check = {
    contract: "aivo.lesson-check.v1",
    draftKey,
    attemptKey: randomUUID(),
    baseRevision: saved.body.revision,
    work: submitted,
    hintUsed: false,
  };
  const checked = await call(t.h, fam.learnerToken, "POST", `${BASE}/check`, check);
  assert.equal(checked.status, 200, checked.raw.slice(0, 500));
  assert.equal(checked.body.check.subject?.misconception, "missing_evidence");
  const replay = await call(t.h, fam.learnerToken, "POST", `${BASE}/check`, check);
  assert.equal(replay.body.replayed, true);
  const rows = await outboxFor(fam.learnerId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].payload.misconceptionId, "lesson.science.missing_evidence");
  assert.doesNotMatch(JSON.stringify(rows[0].payload), /different growing conditions/);
});

test("D5 cache keys split on bounded history and ignore raw probabilities and learner IDs", () => {
  const cell: LeveledCell = {
    tutorSlug: "nova",
    subject: "Math",
    skillCode: "test-skill",
    topic: "Equivalent fractions",
    gradeTarget: "4",
    deliveryLevel: "3",
    functioningLevel: "STANDARD",
    difficultyBand: "on_grade",
    locale: "en",
    accessPlanClass: "standard",
    brainContext: { learner_id: "learner-a" },
    currentMastery: 0.23,
    learnerHistory: { masteryBand: "low", masteryTrend: "declining", recentMisconceptions: ["misc.math.frac.add-denominators"] },
  };
  const history = cell.learnerHistory!;
  assert.equal(scriptGroundingKey(cell), scriptGroundingKey({ ...cell, brainContext: { learner_id: "learner-b" }, currentMastery: 0.3 }));
  assert.notEqual(scriptGroundingKey(cell), scriptGroundingKey({ ...cell, learnerHistory: { ...history, masteryTrend: "rising" } }));
  assert.notEqual(scriptGroundingKey(cell), scriptGroundingKey({ ...cell, learnerHistory: { ...history, recentMisconceptions: [] } }));
  assert.deepEqual(curriculumContextFor(cell), {
    learner_history: { mastery_band: "low", mastery_trend: "declining", recent_misconceptions: ["misc.math.frac.add-denominators"] },
  });
});
