/**
 * CC-08 malicious-client suite: the completion contract carries
 * observations, never mastery, and the server adjudicates every claim
 * against the session it served.
 *
 * Pure (no DB): validateCompletionObservations is the learning-svc half of
 * the defence. Every case here is an attack or a fault a real client could
 * produce — mastery escalation, a forged verdict, a replayed attempt, a
 * tampered body, a payload built against other content, an item that was
 * never served, an unknown skill, impossible clocks, a cross-tenant echo —
 * and each is refused with a CLOSED reason code, never a 500 or a silent
 * acceptance.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeObservationEvidenceHash,
  type LessonCompletionObservation,
} from "@aivo/aivo-intelligence-contracts";
import {
  gradeAgainstServedItem,
  isObservationContractBody,
  servedContentVersion,
  validateCompletionObservations,
  type ServedSessionFacts,
} from "../src/services/mastery-observation-contract.js";

const SESSION = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-03-01T10:20:00Z");

const SERVED = [
  { id: "teach-1", type: "teach", surface: { type: "voice_response" } },
  {
    id: "check-1",
    type: "interaction",
    surface: {
      type: "choice_grid",
      choices: [
        { id: "a", correct: false },
        { id: "b", correct: true },
      ],
    },
  },
  { id: "check-2", type: "interaction", surface: { type: "math", correctAnswer: "3/4" } },
  { id: "check-3", type: "interaction", surface: { type: "choice_grid", choices: [{ id: "got_it" }] } },
];

function facts(overrides: Partial<ServedSessionFacts> = {}): ServedSessionFacts {
  return {
    sessionId: SESSION,
    learnerId: LEARNER,
    tenantId: TENANT,
    status: "IN_PROGRESS",
    startedAt: new Date("2026-03-01T10:00:00Z"),
    servedItems: SERVED,
    knownSkillIds: ["math", "math.3.nf.1"],
    curriculumVersionId: null,
    priorCompletion: null,
    ...overrides,
  };
}

function body(
  overrides: Partial<Omit<LessonCompletionObservation, "evidenceHash">> = {},
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const base: Omit<LessonCompletionObservation, "evidenceHash"> = {
    contractVersion: "2",
    attemptId: "attempt-0001-aaaaaaaa",
    sessionId: SESSION,
    learnerId: LEARNER,
    tenantId: TENANT,
    contentVersion: servedContentVersion(SERVED),
    curriculumVersionId: null,
    timings: {
      startedAt: "2026-03-01T10:00:05Z",
      completedAt: "2026-03-01T10:12:30Z",
      activeMs: 600_000,
    },
    observations: [
      {
        itemId: "check-1",
        skillId: "math.3.nf.1",
        responseKind: "choice",
        responseKey: "b",
        correct: true,
        responseMs: 8_200,
        capturedAt: "2026-03-01T10:04:10Z",
      },
      {
        itemId: "check-2",
        skillId: "math.3.nf.1",
        responseKind: "math",
        responseKey: "1/2",
        correct: true, // client LIES: the served key is 3/4
        responseMs: 14_900,
        capturedAt: "2026-03-01T10:09:40Z",
      },
      {
        itemId: "check-3",
        responseKind: "choice",
        responseKey: "got_it",
        correct: true, // no answer key → unverifiable
        responseMs: 3_000,
        capturedAt: "2026-03-01T10:11:00Z",
      },
    ],
    ...overrides,
  };
  return { ...base, evidenceHash: computeObservationEvidenceHash(base), ...extra };
}

function expectRefusal(verdict: ReturnType<typeof validateCompletionObservations>, code: string) {
  assert.equal(verdict.ok, false, JSON.stringify(verdict));
  if (!verdict.ok) assert.equal(verdict.reasonCode, code, verdict.detail);
}

// ── Escalation: mastery values are refused, whatever the key ──────────────

test("client-supplied mastery is refused before anything else (every forbidden key)", () => {
  for (const key of ["masteryUpdates", "masteryAfter", "masteryScore", "masteryLevels", "mastery", "pMastery", "theta", "scaffoldLevels", "accommodations"]) {
    const verdict = validateCompletionObservations(body({}, { [key]: { math: 1 } }), facts(), NOW);
    expectRefusal(verdict, "CLIENT_MASTERY_REJECTED");
  }
  // A legacy count-only body is not a v2 contract body, but still cannot carry mastery.
  assert.equal(isObservationContractBody({ beatsCompleted: 3 }), false);
  expectRefusal(
    validateCompletionObservations({ beatsCompleted: 3, masteryUpdates: { math: 100 } }, facts(), NOW),
    "CLIENT_MASTERY_REJECTED",
  );
});

// ── Server re-grading: the client's verdict is advisory ──────────────────

test("server re-grades against the served answer keys; the client's claim never wins", () => {
  const verdict = validateCompletionObservations(body(), facts(), NOW);
  assert.equal(verdict.ok, true, JSON.stringify(verdict));
  if (!verdict.ok) return;
  const byItem = Object.fromEntries(verdict.observations.map((o) => [o.itemId, o]));
  assert.equal(byItem["check-1"]!.serverCorrect, true);
  assert.equal(byItem["check-2"]!.serverCorrect, false); // client said true
  assert.equal(byItem["check-2"]!.clientDisagreed, true);
  assert.equal(byItem["check-3"]!.verifiable, false);
  // Verified correctness uses ONLY server-verifiable items: 1 of 2.
  assert.deepEqual(verdict.verified, { correct: 1, attempted: 2 });
  // Reported correctness counts the unverifiable self-report too: 2 of 3.
  assert.deepEqual(verdict.reported, { correct: 2, attempted: 3 });
  assert.equal(verdict.replay, false);
});

test("a lesson with no answer keys yields no verified evidence (never invented)", () => {
  const served = [{ id: "check-3", surface: { type: "choice_grid", choices: [{ id: "got_it" }] } }];
  const b = body({
    contentVersion: servedContentVersion(served),
    observations: [
      { itemId: "check-3", responseKind: "choice", responseKey: "got_it", correct: true, responseMs: 3_000, capturedAt: "2026-03-01T10:11:00Z" },
    ],
  });
  const verdict = validateCompletionObservations(b, facts({ servedItems: served }), NOW);
  assert.equal(verdict.ok, true);
  if (verdict.ok) {
    assert.equal(verdict.verified, null);
    assert.deepEqual(verdict.reported, { correct: 1, attempted: 1 });
  }
});

test("gradeAgainstServedItem: choice flags, correctAnswer fallback, case-insensitive math, process surfaces unverifiable", () => {
  const choiceBeat = SERVED[1]!;
  assert.deepEqual(gradeAgainstServedItem(choiceBeat, { itemId: "check-1", responseKind: "choice", responseKey: "a", responseMs: 1, capturedAt: "x" }), { serverCorrect: false, verifiable: true });
  assert.deepEqual(gradeAgainstServedItem({ id: "x", surface: { correctAnswer: "b" } }, { itemId: "x", responseKind: "choice", responseKey: "B", responseMs: 1, capturedAt: "x" }), { serverCorrect: true, verifiable: true });
  assert.deepEqual(gradeAgainstServedItem(SERVED[2]!, { itemId: "check-2", responseKind: "math", responseKey: " 3/4 ", responseMs: 1, capturedAt: "x" }), { serverCorrect: true, verifiable: true });
  assert.deepEqual(gradeAgainstServedItem(SERVED[2]!, { itemId: "check-2", responseKind: "voice", responseMs: 1, capturedAt: "x" }), { verifiable: false });
  assert.deepEqual(gradeAgainstServedItem(undefined, { itemId: "x", responseKind: "choice", responseKey: "a", responseMs: 1, capturedAt: "x" }), { verifiable: false });
});

// ── Tamper / replay / duplicates ─────────────────────────────────────────

test("a tampered body (hash no longer matches) is refused", () => {
  const b = body();
  (b.observations as Array<{ correct: boolean }>)[1]!.correct = false; // edited after hashing
  expectRefusal(validateCompletionObservations(b, facts(), NOW), "EVIDENCE_HASH_MISMATCH");
});

test("a byte-identical replay of the accepted attempt is acknowledged, not re-processed", () => {
  const b = body();
  const verdict = validateCompletionObservations(
    b,
    facts({ status: "COMPLETED", priorCompletion: { attemptId: b.attemptId as string, evidenceHash: b.evidenceHash as string } }),
    NOW,
  );
  assert.equal(verdict.ok, true);
  if (verdict.ok) assert.equal(verdict.replay, true);
});

test("the same attempt id with different evidence is a tamper refusal (409)", () => {
  const b = body({ observations: [{ itemId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10Z" }] });
  const verdict = validateCompletionObservations(
    b,
    facts({ status: "COMPLETED", priorCompletion: { attemptId: b.attemptId as string, evidenceHash: "0".repeat(64) } }),
    NOW,
  );
  expectRefusal(verdict, "EVIDENCE_HASH_MISMATCH");
  if (!verdict.ok) assert.equal(verdict.httpStatus, 409);
});

test("a NEW attempt on an already-completed session is refused (409 DUPLICATE_COMPLETION)", () => {
  const verdict = validateCompletionObservations(
    body({ attemptId: "attempt-0002-bbbbbbbb" }),
    facts({ status: "COMPLETED", priorCompletion: { attemptId: "attempt-0001-aaaaaaaa", evidenceHash: "0".repeat(64) } }),
    NOW,
  );
  expectRefusal(verdict, "DUPLICATE_COMPLETION");
  if (!verdict.ok) assert.equal(verdict.httpStatus, 409);
  expectRefusal(
    validateCompletionObservations(body(), facts({ status: "COMPLETED" }), NOW),
    "DUPLICATE_COMPLETION",
  );
});

test("duplicate (item, capture time) observations are refused", () => {
  const dup = body().observations as LessonCompletionObservation["observations"];
  expectRefusal(
    validateCompletionObservations(body({ observations: [...dup, { ...dup[0]! }] }), facts(), NOW),
    "DUPLICATE_OBSERVATION",
  );
});

// ── Versions / identity ──────────────────────────────────────────────────

test("a payload built against different content is refused (STALE_CONTENT_VERSION)", () => {
  expectRefusal(
    validateCompletionObservations(body({ contentVersion: `cv1:${"f".repeat(64)}` }), facts(), NOW),
    "STALE_CONTENT_VERSION",
  );
});

test("a stale curriculum version pin is refused", () => {
  expectRefusal(
    validateCompletionObservations(
      body({ curriculumVersionId: "44444444-4444-4444-8444-444444444444" }),
      facts({ curriculumVersionId: "55555555-5555-4555-8555-555555555555" }),
      NOW,
    ),
    "STALE_CURRICULUM_VERSION",
  );
});

test("cross-tenant / cross-learner / cross-session echoes are refused", () => {
  expectRefusal(validateCompletionObservations(body({ tenantId: "66666666-6666-4666-8666-666666666666" }), facts(), NOW), "CROSS_TENANT_ID");
  expectRefusal(validateCompletionObservations(body({ learnerId: "77777777-7777-4777-8777-777777777777" }), facts(), NOW), "CROSS_TENANT_ID");
  expectRefusal(validateCompletionObservations(body({ sessionId: "88888888-8888-4888-8888-888888888888" }), facts(), NOW), "CROSS_TENANT_ID");
});

test("items that were never served and skills the session does not know are refused", () => {
  expectRefusal(
    validateCompletionObservations(
      body({ observations: [{ itemId: "check-99", responseKind: "choice", responseKey: "b", correct: true, responseMs: 5_000, capturedAt: "2026-03-01T10:04:10Z" }] }),
      facts(),
      NOW,
    ),
    "UNKNOWN_ITEM",
  );
  expectRefusal(
    validateCompletionObservations(
      body({ observations: [{ itemId: "check-1", skillId: "science.made.up", responseKind: "choice", responseKey: "b", correct: true, responseMs: 5_000, capturedAt: "2026-03-01T10:04:10Z" }] }),
      facts(),
      NOW,
    ),
    "UNKNOWN_SKILL",
  );
});

// ── Timings ──────────────────────────────────────────────────────────────

test("impossible timings are refused: before session start, future, too fast, outside window, over budget", () => {
  expectRefusal(
    validateCompletionObservations(body({ timings: { startedAt: "2026-03-01T09:00:00Z", completedAt: "2026-03-01T10:12:30Z", activeMs: 600_000 } }), facts(), NOW),
    "IMPOSSIBLE_TIMING",
  );
  expectRefusal(
    validateCompletionObservations(body({ timings: { startedAt: "2026-03-01T10:00:05Z", completedAt: "2026-03-01T11:30:00Z", activeMs: 600_000 } }), facts(), NOW),
    "IMPOSSIBLE_TIMING",
  );
  expectRefusal(
    validateCompletionObservations(
      body({ observations: [{ itemId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 20, capturedAt: "2026-03-01T10:04:10Z" }] }),
      facts(),
      NOW,
    ),
    "IMPOSSIBLE_TIMING",
  );
  expectRefusal(
    validateCompletionObservations(
      body({ observations: [{ itemId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 5_000, capturedAt: "2026-03-01T13:00:00Z" }] }),
      facts(),
      NOW,
    ),
    "IMPOSSIBLE_TIMING",
  );
  expectRefusal(
    validateCompletionObservations(
      body({
        timings: { startedAt: "2026-03-01T10:00:05Z", completedAt: "2026-03-01T10:12:30Z", activeMs: 10_000 },
        observations: [{ itemId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 500_000, capturedAt: "2026-03-01T10:04:10Z" }],
      }),
      facts(),
      NOW,
    ),
    "IMPOSSIBLE_TIMING",
  );
  // Schema-level: completed before started, activeMs beyond the span.
  expectRefusal(
    validateCompletionObservations(body({ timings: { startedAt: "2026-03-01T10:12:30Z", completedAt: "2026-03-01T10:00:05Z", activeMs: 1 } }), facts(), NOW),
    "IMPOSSIBLE_TIMING",
  );
});

test("an unsupported contract version / malformed body is a closed refusal, never a throw", () => {
  expectRefusal(validateCompletionObservations({ contractVersion: "2", attemptId: "short" }, facts(), NOW), "ATTEMPT_ID_MISSING");
  expectRefusal(validateCompletionObservations(body({ contentVersion: "nope" }), facts(), NOW), "CONTENT_VERSION_MISSING");
  const v = validateCompletionObservations(body({}, { contractVersion: "3" }), facts(), NOW);
  expectRefusal(v, "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED");
});
