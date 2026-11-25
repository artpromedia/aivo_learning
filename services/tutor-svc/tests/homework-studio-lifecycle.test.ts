/**
 * BH02 / BH04 / BH07 / HW03 / HW04 / HW13 / HW16 / HW17 — Hermetic unit and
 * route tests for the Homework Teaching Studio lifecycle on tutor-svc:
 *   1. `applyQuestionCorrectionsToProblems` updates both extracted + adapted
 *      problems, clears stale expected_answer keys, and re-derives the fresh
 *      server answer key (`1/8 + 1/4` → `1/3 + 1/4`).
 *   2. `POST /api/tutors/homework/session/start` rejects CANCELLED assignments
 *      (409), rejects stale expectedVersion (409), and resumes an open session
 *      instead of inserting a duplicate session.
 *   3. `PATCH /api/tutors/homework/session/:sessionId/state` persists monotonic
 *      per-question drafts, studio phases, and currentProblemNumber.
 *   4. `POST /api/tutors/homework/session/:sessionId/message` rejects out-of-range
 *      currentProblemNumber with 422 `invalid_problem_number`, deduplicates
 *      replayed `clientEventId` turns without double-calling AI, and refuses
 *      ended sessions with 409 `session_already_completed`.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { homeworkAssignments, homeworkSessions, learners } from "@aivo/db";
import { applyQuestionCorrectionsToProblems, registerHomeworkRoutes } from "../src/routes/homework.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const PARENT = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const SESSION = "33333333-3333-4333-8333-333333333333";

let serviceToken = "";
const realFetch = globalThis.fetch;
let aiChatCalls = 0;

before(async () => {
  const security = await import("@aivo/security");
  await security.initKeys();
  // Service-role JWT with learner sub exercises real ownership + lifecycle logic
  // hermetically without requiring Postgres entitlement tables.
  serviceToken = await security.signJWT({ sub: LEARNER, role: "service", tenantId: TENANT }, "10m");
});

after(() => {
  globalThis.fetch = realFetch;
});

function createHermeticHomeworkDb(seedOpts?: {
  assignmentStatus?: string;
  currentVersion?: number;
  sessionEndedAt?: Date | null;
}) {
  const state = {
    assignment: {
      id: ASSIGNMENT,
      learnerId: LEARNER,
      subject: "math",
      detectedSubject: "MATH",
      homeworkMode: "STANDARD",
      status: seedOpts?.assignmentStatus ?? "READY",
      currentVersion: seedOpts?.currentVersion ?? 2,
      extractedText: "1. Compute 1/3 + 1/4",
      extractedProblems: [{ number: 1, problem_text: "Compute 1/3 + 1/4", choices: ["7/12", "2/7", "1/12", "5/12"] }],
      adaptedProblems: [
        {
          problem_number: 1,
          original: "Compute 1/3 + 1/4",
          adapted: "Compute 1/3 + 1/4",
          choices: ["7/12", "2/7", "1/12", "5/12"],
          expected_answer: "7/12",
        },
      ],
    } as any,
    sessions: [
      {
        id: SESSION,
        homeworkAssignmentId: ASSIGNMENT,
        learnerId: LEARNER,
        tutorSku: "ADDON_TUTOR_MATH",
        messages: [] as any[],
        runtimeState: { assignmentVersion: seedOpts?.currentVersion ?? 2 } as Record<string, unknown>,
        startedAt: new Date(Date.now() - 120_000),
        endedAt: seedOpts?.sessionEndedAt ?? null,
      },
    ] as any[],
    learner: { id: LEARNER, tenantId: TENANT, parentId: PARENT, userId: LEARNER },
    insertedSessions: 0,
  };

  function chain(rows: unknown[]) {
    const p = Promise.resolve(rows);
    const c: any = {
      where: () => c,
      limit: () => c,
      orderBy: () => c,
      innerJoin: () => c,
      leftJoin: () => c,
      for: () => c,
      then: p.then.bind(p),
      catch: p.catch.bind(p),
      finally: p.finally.bind(p),
    };
    return c;
  }

  const db: any = {
    state,
    select: () => ({
      from: (table: unknown) => {
        if (table === homeworkAssignments) return chain([state.assignment]);
        if (table === homeworkSessions) {
          const openFirst = [...state.sessions].sort((a, b) => Number(Boolean(a.endedAt)) - Number(Boolean(b.endedAt)));
          return chain(openFirst);
        }
        if (table === learners) return chain([state.learner]);
        return chain([]);
      },
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => {
        if (table === homeworkAssignments) Object.assign(state.assignment, patch);
        if (table === homeworkSessions && state.sessions[0]) Object.assign(state.sessions[0], patch);
        const rows = table === homeworkSessions ? [state.sessions[0]] : [state.assignment];
        const p = Promise.resolve(rows);
        return {
          where: () => ({
            returning: async () => rows,
            then: p.then.bind(p),
            catch: p.catch.bind(p),
          }),
        };
      },
    }),
    insert: (table: unknown) => ({
      values: (vals: Record<string, unknown>) => {
        if (table === homeworkSessions) {
          state.insertedSessions += 1;
          const created = { id: `new-session-${state.insertedSessions}`, messages: [], runtimeState: {}, ...vals };
          state.sessions.unshift(created);
          const exec = async () => [created];
          return { returning: exec, onConflictDoNothing: () => ({ returning: exec }), then: (r: any, j: any) => exec().then(r, j) };
        }
        const exec = async () => [{ id: "row-1", ...vals }];
        return { returning: exec, onConflictDoNothing: () => ({ returning: exec }), then: (r: any, j: any) => exec().then(r, j) };
      },
    }),
    delete: () => ({ where: () => Promise.resolve() }),
    execute: withUnmanagedDiscovery(async () => ({ rows: [] })),
  };
  db.transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(db);
  return db;
}

describe("Homework Teaching Studio lifecycle (BH02 / BH04 / BH07)", () => {
  test("BH02 / HW03: applyQuestionCorrectionsToProblems replaces misread operands, clears stale key, and derives new server key", () => {
    const out = applyQuestionCorrectionsToProblems({
      extractedProblems: [
        {
          number: 1,
          problem_text: "What is 1/8 + 1/4?",
          extracted_choices: ["3/8", "2/12", "7/12", "1/2"],
          expected_answer: "3/8",
        },
      ],
      adaptedProblems: [
        {
          problem_number: 1,
          original: "What is 1/8 + 1/4?",
          adapted: "Add 1/8 + 1/4.",
          choices: ["3/8", "2/12", "7/12", "1/2"],
          expected_answer: "3/8",
          scaffolding: "3/8 is the sum of 1/8 and 2/8.",
        },
      ],
      extractedText: "1. What is 1/8 + 1/4?",
      edits: [
        {
          questionIndex: 0,
          text: "What is 1/3 + 1/4?",
          choices: ["7/12", "2/7", "3/8", "1/2"],
          visualSupports: ["Fraction bar partitioned into twelfths"],
        },
      ],
    });

    assert.equal(out.invalidQuestionIndex, null);
    assert.equal(out.extractedProblems[0].problem_text, "What is 1/3 + 1/4?");
    assert.equal(out.adaptedProblems[0].adapted, "What is 1/3 + 1/4?");
    assert.deepEqual(out.adaptedProblems[0].choices, ["7/12", "2/7", "3/8", "1/2"]);
    assert.deepEqual(out.adaptedProblems[0].visual_supports, ["Fraction bar partitioned into twelfths"]);
    // Stale 3/8 key MUST NOT survive; deterministic solver derives 7/12!
    assert.notEqual(out.adaptedProblems[0].expected_answer, "3/8");
    assert.equal(out.adaptedProblems[0].expected_answer, "7/12");
  });

  test("BH04 / HW04: session/start rejects CANCELLED assignments (409), rejects stale expectedVersion (409), and resumes open session without duplicate insert", async () => {
    const cancelledDb = createHermeticHomeworkDb({ assignmentStatus: "CANCELLED" });
    const app1 = Fastify();
    registerHomeworkRoutes(app1, cancelledDb);
    await app1.ready();
    const cancelledRes = await app1.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { learnerId: LEARNER, assignmentId: ASSIGNMENT },
    });
    assert.equal(cancelledRes.statusCode, 409);
    await app1.close();

    const activeDb = createHermeticHomeworkDb({ assignmentStatus: "READY", currentVersion: 2 });
    const app2 = Fastify();
    registerHomeworkRoutes(app2, activeDb);
    await app2.ready();

    const staleRes = await app2.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { learnerId: LEARNER, assignmentId: ASSIGNMENT, expectedVersion: 1 },
    });
    assert.equal(staleRes.statusCode, 409);
    assert.equal(staleRes.json().code, "stale_version");

    const resumeRes = await app2.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { learnerId: LEARNER, assignmentId: ASSIGNMENT, expectedVersion: 2 },
    });
    assert.equal(resumeRes.statusCode, 200);
    assert.equal(resumeRes.json().sessionId, SESSION);
    assert.equal(resumeRes.json().resumed, true);
    assert.equal(activeDb.state.insertedSessions, 0, "resuming open session inserts zero duplicate sessions");
    await app2.close();
  });

  test("BH04 / BH07 / HW13 / HW16 / HW17: PATCH state enforces monotonic revisions; message rejects invalid problem number (422), dedupes clientEventId, and refuses ended session (409)", async () => {
    aiChatCalls = 0;
    globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/ai/homework/chat")) {
        aiChatCalls += 1;
        return new Response(
          JSON.stringify(
            aiCoachingReply(
              JSON.parse(String(init?.body ?? "{}")),
              "Let's find a common denominator for thirds and fourths first.",
            ),
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/internal/") || url.includes("/api/brain")) {
        return new Response(
          JSON.stringify({
            functioning_level_profile: { level: "STANDARD" },
            curriculum_alignment: { enrolled_grade: "6", delivery_level: "6" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const db = createHermeticHomeworkDb({ assignmentStatus: "IN_PROGRESS", currentVersion: 2 });
    const app = Fastify();
    registerHomeworkRoutes(app, db);
    await app.ready();

    // 1. Save revision 2 draft & studio phase via PATCH .../state
    const patchNew = await app.inject({
      method: "PATCH",
      url: `/api/tutors/homework/session/${SESSION}/state`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: {
        currentProblemNumber: 1,
        clientEventId: "evt-save-2",
        drafts: { "1": { answerText: "4/12 + 3/12", workNotes: "LCD = 12", clientRevision: 2 } },
        studioPhases: { "1": "guided" },
      },
    });
    assert.equal(patchNew.statusCode, 200);
    assert.equal(patchNew.json().acknowledged, true);
    assert.equal(patchNew.json().runtimeState.drafts["1"].answerText, "4/12 + 3/12");

    // Older revision 1 cannot overwrite revision 2!
    const patchStale = await app.inject({
      method: "PATCH",
      url: `/api/tutors/homework/session/${SESSION}/state`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: {
        drafts: { "1": { answerText: "stale draft", clientRevision: 1 } },
      },
    });
    assert.equal(patchStale.statusCode, 200);
    assert.equal(patchStale.json().runtimeState.drafts["1"].answerText, "4/12 + 3/12");

    // 2. Out-of-range currentProblemNumber is rejected with 422 invalid_problem_number (BH07 / HW13)
    const badProb = await app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${SESSION}/message`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { message: "Help me with question 99", currentProblemNumber: 99 },
    });
    assert.equal(badProb.statusCode, 422);
    assert.equal(badProb.json().code, "invalid_problem_number");

    // 3. Duplicate clientEventId turn is replayed without calling ai-svc twice (BH04 / HW16)
    const msg1 = await app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${SESSION}/message`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { message: "How do I find a common denominator?", currentProblemNumber: 1, clientEventId: "turn-1" },
    });
    assert.equal(msg1.statusCode, 200);
    assert.equal(aiChatCalls, 1);

    const msg1Replay = await app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${SESSION}/message`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { message: "How do I find a common denominator?", currentProblemNumber: 1, clientEventId: "turn-1" },
    });
    assert.equal(msg1Replay.statusCode, 200);
    assert.equal(msg1Replay.json().replayed, true);
    assert.equal(aiChatCalls, 1, "replayed clientEventId did not call ai-svc a second time");

    // 4. Ended session rejects further messages & state patches with 409 session_already_completed
    db.state.sessions[0].endedAt = new Date();
    const endedMsg = await app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${SESSION}/message`,
      headers: { authorization: `Bearer ${serviceToken}` },
      payload: { message: "Another question", currentProblemNumber: 1 },
    });
    assert.equal(endedMsg.statusCode, 409);
    assert.equal(endedMsg.json().code, "session_already_completed");

    await app.close();
  });
});
