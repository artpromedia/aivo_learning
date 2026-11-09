/**
 * CC-08 (review-2 P0/P1): the validator accepts the REAL wire body and is
 * honest about the REAL stage plan.
 *
 *   - `splitCompletionBody` partitions the wire body into the contract keys
 *     (LESSON_COMPLETION_OBSERVATION_KEYS), the closed engagement allow-list
 *     (COMPLETION_ENGAGEMENT_KEYS) and everything else;
 *   - the exact output of apps/web `buildCompletionRequestBody(stats,
 *     buildCompletionObservationPayload(…))` — observation + beat counts —
 *     validates (before the fix the strict schema refused `beatsCompleted`);
 *   - an unknown sibling key is still refused (fail closed);
 *   - stage plans (F05): content yielding no verifiable recall serves ZERO
 *     gradable items (`verified` null, mastery cannot move — never
 *     fabricated), while a plan with server-keyed `recall-*` beats grades
 *     each response against the key THIS service holds — the client's
 *     advisory `correct` never decides.
 *
 * Pure: no DB, no Fastify. The web builder is loaded from the apps/web
 * source tree by a computed dynamic import (React-free module).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LESSON_COMPLETION_OBSERVATION_KEYS } from "@aivo/aivo-intelligence-contracts";
import {
  COMPLETION_ENGAGEMENT_KEYS,
  servedContentVersion,
  servedItemHasAnswerKey,
  splitCompletionBody,
  validateCompletionObservations,
  type ServedSessionFacts,
} from "../src/services/mastery-observation-contract.js";
import { buildStagePlan, redactStagePlanForClient } from "../src/services/stageplan-builder.js";

type WebBuilder = {
  buildCompletionObservationPayload: (input: Record<string, unknown>) => Record<string, unknown>;
  buildCompletionRequestBody: (
    stats: Record<string, unknown>,
    observation?: Record<string, unknown>,
  ) => Record<string, unknown>;
};
async function loadWebBuilder(): Promise<WebBuilder> {
  const url = new URL("../../../apps/web/src/lib/tutor-stage/completionObservation.ts", import.meta.url);
  return (await import(url.href)) as WebBuilder;
}

const SESSION = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-03-01T10:30:00Z");

const KEYED_BEATS = [
  { id: "teach-1", type: "teach", surface: { type: "voice_response" } },
  {
    id: "check-1",
    type: "interaction",
    surface: { type: "choice_grid", choices: [{ id: "a", correct: false }, { id: "b", correct: true }] },
  },
];

function facts(servedItems: unknown[], overrides: Partial<ServedSessionFacts> = {}): ServedSessionFacts {
  return {
    sessionId: SESSION,
    learnerId: LEARNER,
    tenantId: TENANT,
    status: "IN_PROGRESS",
    startedAt: new Date("2026-03-01T10:00:00Z"),
    servedItems: servedItems as ServedSessionFacts["servedItems"],
    knownSkillIds: ["math"],
    curriculumVersionId: null,
    priorCompletion: null,
    ...overrides,
  };
}

test("splitCompletionBody partitions contract keys, engagement siblings and unknown keys", () => {
  const split = splitCompletionBody({
    contractVersion: "2",
    attemptId: "attempt-x",
    beatsCompleted: 3,
    beatsTotal: 3,
    xpEarned: 12,
    somethingElse: 1,
    masteryUpdates: { math: 1 }, // not a contract key and not engagement → unknown (the route refuses it earlier anyway)
  });
  assert.deepEqual(split.observation, { contractVersion: "2", attemptId: "attempt-x" });
  assert.deepEqual(split.engagement, { beatsCompleted: 3, beatsTotal: 3, xpEarned: 12 });
  assert.deepEqual(split.unknownKeys, ["masteryUpdates", "somethingElse"]);
  // The two allow-lists are disjoint and closed.
  for (const k of COMPLETION_ENGAGEMENT_KEYS) {
    assert.equal((LESSON_COMPLETION_OBSERVATION_KEYS as readonly string[]).includes(k), false, k);
  }
  assert.deepEqual(splitCompletionBody(null), { observation: {}, engagement: {}, unknownKeys: [] });
});

test("the REAL apps/web wire body (observation + beat counts, tally stripped) validates and grades the keyed item", async () => {
  const web = await loadWebBuilder();
  const observation = web.buildCompletionObservationPayload({
    sessionId: SESSION,
    attemptId: "attempt-web-1111-aaaaaaaa",
    contentVersion: servedContentVersion(KEYED_BEATS),
    curriculumVersionId: null,
    startedAt: "2026-03-01T10:00:05.000Z",
    completedAt: "2026-03-01T10:10:00.000Z",
    activeMs: 300_000,
    captures: [
      { beatId: "teach-1", responseKind: "voice", responseMs: 9_000, capturedAt: "2026-03-01T10:03:00.000Z" },
      // client claims RIGHT on the WRONG choice — the key decides
      { beatId: "check-1", responseKind: "choice", responseKey: "a", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10.000Z" },
    ],
  });
  const body = web.buildCompletionRequestBody(
    { beatsCompleted: 2, beatsTotal: 2, correctAnswers: 1, attemptedAnswers: 1 },
    observation,
  );
  assert.equal(body.beatsCompleted, 2);
  assert.equal("correctAnswers" in body, false);
  const verdict = validateCompletionObservations(body, facts(KEYED_BEATS), NOW);
  assert.equal(verdict.ok, true, JSON.stringify(verdict));
  if (!verdict.ok) return;
  assert.deepEqual(verdict.engagement, { beatsCompleted: 2, beatsTotal: 2 });
  assert.equal(verdict.servedGradableItems, 1);
  assert.deepEqual(verdict.verified, { correct: 0, attempted: 1 });
  assert.equal(verdict.observations.find((o) => o.itemId === "check-1")!.clientDisagreed, true);
});

test("an unknown sibling key on the wire body is refused (closed allow-list, never silently accepted)", async () => {
  const web = await loadWebBuilder();
  const observation = web.buildCompletionObservationPayload({
    sessionId: SESSION,
    attemptId: "attempt-web-2222-aaaaaaaa",
    contentVersion: servedContentVersion(KEYED_BEATS),
    startedAt: "2026-03-01T10:00:05.000Z",
    completedAt: "2026-03-01T10:10:00.000Z",
    activeMs: 300_000,
    captures: [],
  });
  const body = { ...web.buildCompletionRequestBody({ beatsCompleted: 2, beatsTotal: 2 }, observation), bonusPoints: 999 };
  const verdict = validateCompletionObservations(body, facts(KEYED_BEATS), NOW);
  assert.equal(verdict.ok, false);
  if (verdict.ok) return;
  assert.equal(verdict.reasonCode, "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED");
  assert.match(verdict.detail, /unrecognized key\(s\).*bonusPoints/);
});

test("a stage plan whose content yields no verifiable recall serves ZERO gradable items: verified is null, mastery cannot move", async () => {
  const web = await loadWebBuilder();
  for (const subject of ["math", "science", "ela"]) {
    const plan = buildStagePlan("Intro paragraph.\n\nSecond paragraph with a sentence.", { subject, topic: "Writing sentences" });
    assert.doesNotMatch(JSON.stringify(plan), /"correct(Answer)?"|"scoring"/, subject);
    assert.equal(plan.beats.filter((b) => servedItemHasAnswerKey(b as never)).length, 0, subject);
    assert.deepEqual(plan.grading, { rubricVersion: null, gradableBeatIds: [] }, subject);
    const captures = plan.beats.map((b, i) => {
      const capturedAt = new Date(Date.parse("2026-03-01T10:01:00.000Z") + i * 60_000).toISOString();
      if (b.surface.type === "voice_response") return { beatId: b.id, responseKind: "voice", responseMs: 9_000, capturedAt };
      if (b.surface.type === "scratchpad") return { beatId: b.id, responseKind: "scratch_pad", responseMs: 20_000, capturedAt };
      return { beatId: b.id, responseKind: "choice", responseKey: "got_it", correct: true, responseMs: 3_000, capturedAt };
    });
    const observation = web.buildCompletionObservationPayload({
      sessionId: SESSION,
      attemptId: `attempt-stage-${subject}-aaaaaaaa`,
      contentVersion: servedContentVersion(plan.beats),
      startedAt: "2026-03-01T10:00:05.000Z",
      completedAt: "2026-03-01T10:20:00.000Z",
      activeMs: 600_000,
      captures,
    });
    const body = web.buildCompletionRequestBody({ beatsCompleted: plan.beats.length, beatsTotal: plan.beats.length }, observation);
    const verdict = validateCompletionObservations(body, facts(plan.beats, { knownSkillIds: [subject] }), NOW);
    assert.equal(verdict.ok, true, JSON.stringify(verdict));
    if (!verdict.ok) return;
    assert.equal(verdict.servedGradableItems, 0, subject);
    assert.equal(verdict.verified, null, subject);
    assert.equal(verdict.observations.every((o) => !o.verifiable), true, subject);
    // The client's `correct: true` on the self-rating is visible as a CLAIM only.
    assert.deepEqual(verdict.reported, { correct: 1, attempted: 1 });
  }
});

test("a stage plan with server-keyed recall beats is graded by the KEY, and the redacted wire plan verifies byte-compatibly", async () => {
  const web = await loadWebBuilder();
  const plan = buildStagePlan(
    "# Fractions\n\nA fraction names equal parts of a whole shape.\n\nThe numerator counts the shaded pieces in the drawing.",
    { subject: "math", topic: "Fractions" },
  );
  assert.ok(plan.grading.gradableBeatIds.length > 0, "content-derived recall beats carry keys");
  assert.equal(plan.grading.rubricVersion, "recall-cloze/1");
  const recallBeats = plan.beats.filter((b) => b.id.startsWith("recall-"));
  assert.equal(recallBeats.every((b) => servedItemHasAnswerKey(b as never)), true);
  assert.equal(recallBeats.every((b) => b.surface.gradingKey?.rubricVersion === "recall-cloze/1"), true);
  // The dignity-first self-rating never gains a key.
  const selfRating = plan.beats.find((b) => b.id === "check-1")!;
  assert.equal(servedItemHasAnswerKey(selfRating as never), false);
  // The wire projection is key-free; the SERVER's contentVersion (issued
  // over the stored beats) is what the client echoes, so redaction never
  // breaks the contract.
  const wirePlan = redactStagePlanForClient(plan);
  assert.doesNotMatch(JSON.stringify(wirePlan), /"correct(Answer)?"|"gradingKey"|"grading"/);

  const wrongPick = (b: (typeof plan.beats)[number]) => b.surface.choices!.find((c) => c.correct === false)!.id;
  const captures = plan.beats.map((b, i) => {
    const capturedAt = new Date(Date.parse("2026-03-01T10:01:00.000Z") + i * 60_000).toISOString();
    if (b.surface.type === "voice_response") return { beatId: b.id, responseKind: "voice", responseMs: 9_000, capturedAt };
    if (b.surface.type === "scratchpad") return { beatId: b.id, responseKind: "scratch_pad", responseMs: 20_000, capturedAt };
    if (b.id.startsWith("recall-")) {
      // Wrong pick, claimed correct — the server key decides.
      return { beatId: b.id, responseKind: "choice", responseKey: wrongPick(b), correct: true, responseMs: 4_000, capturedAt };
    }
    return { beatId: b.id, responseKind: "choice", responseKey: "got_it", correct: true, responseMs: 3_000, capturedAt };
  });
  const observation = web.buildCompletionObservationPayload({
    sessionId: SESSION,
    attemptId: "attempt-keyed-stage-aaaaaaaa",
    contentVersion: servedContentVersion(plan.beats),
    startedAt: "2026-03-01T10:00:05.000Z",
    completedAt: "2026-03-01T10:20:00.000Z",
    activeMs: 600_000,
    captures,
  });
  const body = web.buildCompletionRequestBody({ beatsCompleted: plan.beats.length, beatsTotal: plan.beats.length }, observation);
  const verdict = validateCompletionObservations(body, facts(plan.beats, { knownSkillIds: ["math"] }), NOW);
  assert.equal(verdict.ok, true, JSON.stringify(verdict));
  if (!verdict.ok) return;
  assert.equal(verdict.servedGradableItems, plan.grading.gradableBeatIds.length);
  assert.deepEqual(verdict.verified, { correct: 0, attempted: plan.grading.gradableBeatIds.length });
  for (const beatId of plan.grading.gradableBeatIds) {
    const graded = verdict.observations.find((o) => o.itemId === beatId)!;
    assert.equal(graded.verifiable, true, beatId);
    assert.equal(graded.serverCorrect, false, beatId);
    assert.equal(graded.clientDisagreed, true, beatId);
  }
});
