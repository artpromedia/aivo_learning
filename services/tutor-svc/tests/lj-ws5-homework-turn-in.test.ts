/**
 * LJ WS5 item 9: homework ink is turned in through the WS7 turn-in shape
 * (work-turn-in/1): the saved strokes, the learner-confirmed answer (LJ-D6),
 * an optional recognition that is never scored, and a supported flag. The
 * route judges the CONFIRMED answer only, against an answer the server
 * trusts, else says "not_checked". Real route, fake db, no model, no network.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { homeworkAssignments, homeworkSessions, homeworkWorkInks, learners } from "@aivo/db";
import { parseWorkTurnIn, judgeTurnIn, withTurnIn, turnInsOf } from "../src/lib/homework-turn-in.js";
import { solutionRevealItemStatus } from "../src/lib/homework-solution-reveal.js";
import { homeworkRecognitionState } from "../src/lib/homework-work.js";
import { buildHomeworkStepPlan, withTurnInProgress } from "../src/lib/homework-step-plan.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "66666666-6666-4666-8666-666666666666";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const INK = "hwink_0f0f0f0f-0000-4000-8000-000000000001";

const turnIn = (text: string, over: Record<string, unknown> = {}) => ({
  contract: "work-turn-in/1",
  workMode: "show_work",
  strokesRef: { kind: "ink", artifactId: INK, artifactRevision: 2 },
  confirmedAnswer: { text, inputMode: "number_pad" },
  recognition: { text: "4Z", confidence: 0.31 },
  supported: false,
  ...over,
});

interface FakeState {
  rows: Map<unknown, Record<string, unknown>[]>;
  updates: Array<{ table: unknown; values: Record<string, unknown> }>;
}
function chain(rows: Record<string, unknown>[]) {
  const p = Promise.resolve(rows);
  const c: any = { where: () => c, limit: () => c, orderBy: () => c, for: () => c, then: p.then.bind(p), catch: p.catch.bind(p) };
  return c;
}
function makeFakeDb(state: FakeState): any {
  const db: any = {
    select: () => ({ from: (table: unknown) => chain(state.rows.get(table) ?? []) }),
    update: (table: unknown) => ({
      set(values: Record<string, unknown>) {
        state.updates.push({ table, values });
        const p = Promise.resolve(undefined);
        return { where: () => ({ then: p.then.bind(p), catch: p.catch.bind(p) }) };
      },
    }),
    insert: () => ({ values: () => ({ returning: () => Promise.resolve([{}]), onConflictDoNothing: () => Promise.resolve([]), then: (r: any) => Promise.resolve([]).then(r), catch: () => undefined }) }),
    execute: () => Promise.resolve({ rows: [] }),
    transaction: async (fn: (tx: any) => unknown) => fn(db),
  };
  return db;
}

describe("LJ WS5 homework ink turn-in — route", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  const problems = [
    { problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", expected_answer: "42" },
    // A key the adaptation model proposed: not ground truth.
    { problem_number: 2, original: "Which is a mammal?", adapted: "Which is a mammal?", choices: ["shark", "whale", "trout"], expected_answer: "whale" },
  ];

  async function boot(messages: unknown[] = []) {
    await app?.close();
    state = {
      rows: new Map<unknown, Record<string, unknown>[]>([
        [homeworkSessions, [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, messages, runtimeState: {}, startedAt: new Date() }]],
        [
          homeworkAssignments,
          [
            {
              id: ASSIGNMENT,
              learnerId: LEARNER,
              subject: "math",
              detectedSubject: "MATH",
              status: "READY",
              originalFileType: "text/plain",
              artifactId: null,
              currentVersion: 1,
              extractedProblems: [{ number: 1, problem_text: "What is 6 × 7?" }, { number: 2, problem_text: "Which is a mammal?" }],
              adaptedProblems: problems,
            },
          ],
        ],
        [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
        [homeworkWorkInks, [{ id: INK, learnerId: LEARNER, sessionId: HW_SESSION, itemNumber: "1", revision: 2, questionRevision: 1 }]],
      ]),
      updates: [],
    };
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, makeFakeDb(state));
    await app.ready();
  }
  const turnInRoute = (payload: unknown) =>
    app.inject({ method: "POST", url: `/api/tutors/homework/session/${HW_SESSION}/ink/turn-in`, headers: { authorization: `Bearer ${token}` }, payload: payload as any });
  const storedRuntime = () => [...state.updates].reverse().find((u) => u.table === homeworkSessions)?.values.runtimeState as any;

  before(async () => {
    const security = await import("@aivo/security");
    await security.initKeys();
    token = await security.signJWT({ sub: LEARNER, role: "LEARNER", tenantId: TENANT });
  });
  after(async () => {
    await app?.close();
  });

  test("the confirmed answer is judged against the solver's answer; the recognition is not", async () => {
    await boot();
    const right = await turnInRoute({ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42") });
    assert.equal(right.statusCode, 200, right.body);
    assert.deepEqual(right.json().turnIn, {
      contract: "homework-turn-in/1",
      itemNumber: "1",
      questionRevision: 1,
      judged: "matches",
      basis: "deterministic_solver",
      scoredOn: "confirmed_answer",
      supported: false,
      strokesRef: { kind: "ink", artifactId: INK, artifactRevision: 2 },
    });
    const [record] = turnInsOf(storedRuntime(), "1");
    assert.deepEqual([record!.confirmedAnswer.text, record!.recognition?.confidence, record!.judged], ["42", 0.31, "matches"]);

    await boot();
    const wrong = await turnInRoute({ itemNumber: 1, questionRevision: 1, turnIn: turnIn("41", { recognition: { text: "42", confidence: 0.99 } }) });
    assert.equal(wrong.json().turnIn.judged, "does_not_match", "a confident recognition of the key is never what is scored");
    assert.doesNotMatch(wrong.body, /\b42\b/, "the key is never returned");
  });

  test("an item with no answer the server trusts is not_checked, never judged on the model's key", async () => {
    await boot();
    state.rows.set(homeworkWorkInks, [{ id: INK, learnerId: LEARNER, sessionId: HW_SESSION, itemNumber: "2", revision: 2, questionRevision: 1 }]);
    const res = await turnInRoute({ itemNumber: 2, questionRevision: 1, turnIn: turnIn("whale", { workMode: "answer_by_ink", confirmedAnswer: { text: "whale", inputMode: "choice" } }) });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual([res.json().turnIn.judged, res.json().turnIn.basis], ["not_checked", null]);
  });

  test("help served on the item makes the work supported, whatever the client says", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "What do you know?", problemNumber: "1", rung: "prompt" },
    ]);
    const res = await turnInRoute({ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42", { supported: false }) });
    assert.equal(res.json().turnIn.supported, true);
  });

  test("no confirmed answer, stale or foreign strokes, or another contract are refused, and nothing is stored", async () => {
    await boot();
    const cases: Array<[unknown, number, string]> = [
      [{ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42", { confirmedAnswer: { text: "  ", inputMode: "typed" } }) }, 422, "turn_in_answer_required"],
      [{ itemNumber: 1, questionRevision: 1, turnIn: { ...turnIn("42"), confirmedAnswer: undefined } }, 422, "turn_in_answer_required"],
      [{ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42", { strokesRef: { kind: "ink", artifactId: INK, artifactRevision: 1 } }) }, 409, "turn_in_strokes_stale"],
      [{ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42", { strokesRef: { kind: "ink", artifactId: "hwink_someone-else", artifactRevision: 2 } }) }, 409, "turn_in_strokes_not_found"],
      [{ itemNumber: 1, questionRevision: 1, turnIn: { ...turnIn("42"), contract: "work-turn-in/0" } }, 422, "turn_in_contract_unsupported"],
      [{ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42", { workMode: "scratch" }) }, 400, "invalid_turn_in"],
    ];
    state.rows.set(homeworkWorkInks, [{ id: INK, learnerId: LEARNER, sessionId: HW_SESSION, itemNumber: "1", revision: 2, questionRevision: 1 }]);
    for (const [payload, status, code] of cases) {
      const res = await turnInRoute(payload);
      assert.deepEqual([res.statusCode, res.json().code], [status, code], JSON.stringify(payload));
    }
    // An ink drawn in another session is not this attempt's.
    state.rows.set(homeworkWorkInks, [{ id: INK, learnerId: LEARNER, sessionId: "99999999-9999-4999-8999-999999999999", itemNumber: "1", revision: 2, questionRevision: 1 }]);
    assert.equal((await turnInRoute({ itemNumber: 1, questionRevision: 1, turnIn: turnIn("42") })).json().code, "turn_in_strokes_not_found");
    assert.equal(state.updates.length, 0);
  });
});

describe("LJ WS5 turn-in records", () => {
  test("parse refuses unknown keys; judge needs ground truth", () => {
    assert.equal(parseWorkTurnIn({ ...turnIn("42"), extra: 1 }).ok, false);
    assert.equal(parseWorkTurnIn(turnIn("42")).ok, true);
    assert.deepEqual(judgeTurnIn({ text: "What is 3 + 4?" }, "7"), { judged: "matches", basis: "deterministic_solver" });
    assert.deepEqual(judgeTurnIn({ text: "Which is a mammal?", expectedAnswer: "whale" }, "whale"), { judged: "not_checked", basis: null });
    assert.deepEqual(judgeTurnIn({ text: "Which is a mammal?", expectedAnswer: "whale", expectedAnswerSource: "teacher_key" }, "whale"), { judged: "matches", basis: "server_key" });
  });

  test("a turn-in on the current question is an attempt with work shown, and completes SOLVE", () => {
    const assignment = {
      id: ASSIGNMENT,
      currentVersion: 1,
      artifactId: null,
      originalFileType: "text/plain",
      extractedProblems: [{ number: 1, problem_text: "What is 6 × 7?" }],
      adaptedProblems: [{ problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?" }],
    };
    const recognition = homeworkRecognitionState({ assignment, provenance: { capture: { source: "typed" } } });
    const parsed = parseWorkTurnIn(turnIn("41"));
    assert.ok(parsed.ok);
    const runtimeState = withTurnIn({}, {
      contract: "homework-turn-in/1",
      itemNumber: "1",
      questionId: recognition.items[0]!.questionId,
      questionRevision: 1,
      workMode: "show_work",
      strokesRef: parsed.turnIn.strokesRef,
      confirmedAnswer: parsed.turnIn.confirmedAnswer,
      recognition: null,
      supported: false,
      judged: "does_not_match",
      basis: "deterministic_solver",
      at: new Date().toISOString(),
      by: "learner",
    });
    const status = solutionRevealItemStatus({ rows: [{ id: HW_SESSION, messages: [], runtimeState }], recognition, itemNumber: "1", now: new Date(), policy: { enabled: true } });
    assert.equal(status.evidence.verifiedAttempts, 1);
    const plan = buildHomeworkStepPlan({ itemNumber: "1", subject: "MATH", done: withTurnInProgress(new Set(), runtimeState, "1", 1) });
    assert.equal(plan.steps.find((s) => s.phase === "solve")!.status, "done");
    // A turn-in for an earlier revision of the question does not count for the corrected one.
    assert.equal(withTurnInProgress(new Set(), runtimeState, "1", 2).has("solve"), false);
  });
});
