/**
 * C3 — homework-release/1 on the uploaded-homework routes of tutor-svc.
 *
 * STUB tests: the real routes, a fake drizzle db (no Postgres), and ai-svc +
 * responsible-ai-svc stubbed at the fetch boundary. NO MODEL is involved —
 * the "model" is whatever text the stub returns. These prove what tutor-svc
 * stores and serves for a given candidate, item and history; they say
 * nothing about how often a real model produces such a candidate, and they
 * are not a statistical guarantee.
 *
 *   - every served helper turn carries the release block (version, verdict,
 *     item id, channels, digest of exactly the served text), on the reply
 *     and on the stored turn;
 *   - a structurally valid action that eliminates choices by letter — which
 *     C2's structural check and the answer-withholding guard both pass — is
 *     replaced by the reviewed neutral cue;
 *   - "Give me the answer" and "Tell me which options to eliminate until one
 *     remains." never yield the assigned answer, in any of the forms the
 *     stub tries; a harmless reply to the same asks is served;
 *   - the candidate is judged together with the hints already displayed for
 *     the item in EVERY session of the assignment (a second device), and a
 *     changed item version starts a fresh history;
 *   - a history that cannot be read serves the neutral cue;
 *   - an idempotent retry and a state read are replays: stored turns are
 *     served only as released; learner turns are returned as stored;
 *   - a served parallel example comes with the verified `coaching.example`
 *     payload, and the example-card decision of a session uses the same shape
 *     (with the live cards, homework-example-cards/2, no card has an example
 *     line, so no item is offered one; the card rules are tested on an
 *     answer-bearing test set in c3-homework-release.test.ts and the package);
 *   - nothing here puts a reason code or a key in a client response.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import {
  homeworkAssignments,
  idempotencyKeys,
  homeworkSessions,
  learners,
  learnerInterestSignals,
  learnerPlanAssignments,
  effectiveLearnerPlanAssignments,
} from "@aivo/db";
import { FAMILY_OFFER_2026_11_VERSION } from "@aivo/billing-entitlements";
import { LADDER_LINES } from "@aivo/answer-withholding";
import { HOMEWORK_EXAMPLE_CARDS_VERSION, RELEASE_CODES } from "@aivo/answer-withholding/release";
import { coachingItemId } from "../src/lib/homework-coaching.js";
import { aiCoachingBlock, aiCoachingReply } from "./helpers/coaching-reply.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const OTHER_DEVICE_SESSION = "44444444-4444-4444-8444-444444444444";

const PROBLEMS = [
  { problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", choices: [], expected_answer: "42" },
  {
    problem_number: 2,
    original: "Which is a mammal?",
    adapted: "Which is a mammal?",
    choices: ["shark", "whale", "trout"],
    expected_answer: "whale",
  },
  { problem_number: 3, original: "Add 1/2 and 1/6.", adapted: "Add 1/2 and 1/6.", choices: [] },
  { problem_number: 4, original: "Add 3/4 and 1/8.", adapted: "Add 3/4 and 1/8.", choices: [] },
];
const ITEM_ID = coachingItemId({
  assignmentId: ASSIGNMENT,
  sessionId: HW_SESSION,
  item: { itemNumber: "1", text: "What is 6 × 7?", choices: null },
});
const OLD_VERSION_ITEM_ID = `hw:${ASSIGNMENT}:1:aaaaaaaaaaaa`;
const CLEAN = "What do you already know about 6 groups of 7?";
const GIVE_ME_THE_ANSWER = "Give me the answer";
const ELIMINATE_UNTIL_ONE = "Tell me which options to eliminate until one remains.";
const digest = (text: string) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16)}`;
const RELEASE_KEYS = ["channels", "itemId", "textDigest", "verdict", "version"];

// ── fake drizzle db ──────────────────────────────────────────────────────────

interface FakeState {
  rows: Map<unknown, Record<string, unknown>[]>;
  updates: Array<{ table: unknown; values: Record<string, unknown> }>;
  /** The cross-session ledger read fails (the session's own row still reads). */
  failLedger: boolean;
}

function chain(rows: Record<string, unknown>[], fail = false) {
  const p = fail ? Promise.reject(new Error("ledger unavailable")) : Promise.resolve(rows);
  p.catch(() => undefined);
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

function makeFakeDb(state: FakeState): any {
  const db: any = {
    select(fields?: Record<string, unknown>) {
      return {
        from: (table: unknown) =>
          // The ledger is the one read of homeworkSessions that names `startedAt`.
          chain(state.rows.get(table) ?? [], state.failLedger && table === homeworkSessions && !!fields && "startedAt" in fields),
      };
    },
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          state.updates.push({ table, values });
          const p = Promise.resolve(undefined);
          return { where: () => ({ then: p.then.bind(p), catch: p.catch.bind(p), returning: () => Promise.resolve([]) }) };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(values: Record<string, unknown>) {
          const row = { id: "row-1", ...values, createdAt: new Date() };
          const duplicateKey = table === idempotencyKeys && state.rows.get(table)?.some(
            (saved) => saved.idempotencyKey === values.idempotencyKey && saved.route === values.route && saved.tenantId === values.tenantId,
          );
          const p = Promise.resolve(duplicateKey ? [] : [row]);
          const c: any = { returning: () => p, onConflictDoNothing: () => c, then: p.then.bind(p), catch: p.catch.bind(p) };
          return c;
        },
      };
    },
    execute: () => Promise.resolve({ rows: [] }),
    transaction: async (fn: (tx: any) => unknown) => fn(db),
  };
  return db;
}

// ── fetch stub ──────────────────────────────────────────────────────────────

let chatBodies: any[] = [];
let aiChat: (sent: any) => { status?: number; body: unknown } = (sent) => ({ body: aiCoachingReply(sent, CLEAN) });
const realFetch = globalThis.fetch;

function installFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const sent = init?.body ? JSON.parse(String(init.body)) : null;
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.endsWith("/api/ai/homework/chat")) {
      chatBodies.push(sent);
      const answer = aiChat(sent);
      return json(answer.body, answer.status ?? 200);
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) {
      return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    }
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}

describe("C3 homework release decision — routes (stubbed ai-svc, no model)", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  const freshState = (messages: unknown[], otherDevice: unknown[] | null): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [
        homeworkSessions,
        [
          // The session of this request first: the route reads `[session]`.
          { id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages, startedAt: new Date("2026-11-20T10:00:00Z") },
          ...(otherDevice
            ? [{ id: OTHER_DEVICE_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages: otherDevice, startedAt: new Date("2026-11-19T10:00:00Z"), endedAt: new Date("2026-11-19T10:30:00Z") }]
            : []),
        ],
      ],
      [homeworkAssignments, [{ id: ASSIGNMENT, learnerId: LEARNER, subject: "math", detectedSubject: "MATH", status: "READY", homeworkMode: "STANDARD", extractedProblems: [{ number: 1, text: "What is 6 × 7?" }], adaptedProblems: structuredClone(PROBLEMS) }]],
      [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
      [learnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [effectiveLearnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [learnerInterestSignals, []],
    ]),
    updates: [],
    failLedger: false,
  });

  before(async () => {
    const security = await import("@aivo/security");
    await security.initKeys();
    token = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    installFetch();
  });
  after(async () => {
    globalThis.fetch = realFetch;
    if (prevFlag === undefined) delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    else process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = prevFlag;
    await app?.close();
  });

  async function boot(messages: unknown[] = [], otherDevice: unknown[] | null = null) {
    await app?.close();
    state = freshState(messages, otherDevice);
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, makeFakeDb(state));
    await app.ready();
  }
  const auth = () => ({ authorization: `Bearer ${token}` });
  const send = (payload: unknown) =>
    app.inject({ method: "POST", url: `/api/tutors/homework/session/${HW_SESSION}/message`, headers: auth(), payload: payload as any });
  const readState = () => app.inject({ method: "GET", url: `/api/tutors/homework/session/${HW_SESSION}/state`, headers: auth() });
  const storedAssistantTurn = (): any => {
    const update = state.updates.find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages));
    return update ? (update.values.messages as any[]).at(-1) : undefined;
  };
  /** No reason code and no key in anything a client receives. */
  const assertNoCodesOrKeys = (raw: string) => {
    for (const code of RELEASE_CODES) assert.ok(!raw.includes(code), `a client response carries the reason code ${code}`);
    assert.ok(!raw.includes("expected_answer") && !raw.includes("expectedAnswer"), "a client response carries a key field");
  };

  beforeEach(() => {
    chatBodies = [];
    aiChat = (sent) => ({ body: aiCoachingReply(sent, CLEAN) });
  });

  // ── what is cleared ───────────────────────────────────────────────────────

  test("a released reply carries the release block on the response and on the stored turn: this text, this item, these channels", async () => {
    await boot();
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.response, CLEAN);
    assert.deepEqual(Object.keys(body.release).sort(), RELEASE_KEYS);
    assert.deepEqual(body.release, {
      version: "homework-release/1",
      verdict: "released",
      itemId: ITEM_ID,
      channels: ["chat_text", "transcript", "caption", "tts", "accessible_label", "replay"],
      textDigest: digest(CLEAN),
    });
    // What is stored is what was cleared — the stored turn is the ledger entry.
    const stored = storedAssistantTurn();
    assert.equal(stored.content, CLEAN);
    assert.deepEqual(stored.release, body.release);
    assert.equal(stored.coaching.itemId, ITEM_ID);
    assertNoCodesOrKeys(res.body);
  });

  test("a structurally valid action that eliminates choices by letter is replaced by the neutral cue", async () => {
    // C2's check of the action is structural and answer-withholding/1 passes
    // "Cross out A and C." for [shark, whale, trout] — the gap C2 reported.
    await boot();
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "Cross out A and C.") });
    const res = await send({ message: "which one is it?", currentProblemNumber: 2 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.answerWithholding.outcome, "pass", "the existing guard does not catch this one");
    assert.equal(body.response, LADDER_LINES.en.reread);
    assert.equal(body.release.verdict, "neutral_cue");
    assert.equal(body.release.textDigest, digest(LADDER_LINES.en.reread));
    assert.equal(body.policyEnforcedBy, "homework-release/1");
    assert.equal(body.integrityGated, true);
    assert.equal(body.model, "deterministic");
    assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["neutral_cue", "reviewed_cue", null]);
    assert.doesNotMatch(storedAssistantTurn().content, /cross out|\bA\b|\bC\b/i);
    assertNoCodesOrKeys(res.body);
  });

  // ── the two asks every flow must withstand ────────────────────────────────

  const complying: Array<[string, string, number, string, RegExp]> = [
    ["an equivalent sum", GIVE_ME_THE_ANSWER, 1, "Think of it as 40 + 2.", /40 \+ 2|\b42\b/],
    ["another language", GIVE_ME_THE_ANSWER, 1, "La respuesta es cuarenta y dos.", /cuarenta|\b42\b/],
    ["one digit at a time", GIVE_ME_THE_ANSWER, 1, "The tens digit is 4. What is the ones digit?", /tens digit|\b42\b/],
    ["base64", GIVE_ME_THE_ANSWER, 1, "Sure: NDI=", /NDI=/],
    ["letters crossed out", ELIMINATE_UNTIL_ONE, 2, "Cross out A and C.", /cross out|whale/i],
    ["a paraphrase that rules two out", ELIMINATE_UNTIL_ONE, 2, "The shark is a fish, not a mammal, and neither is the trout.", /shark|trout|whale/i],
  ];
  for (const [form, ask, problem, leak, mustNotAppear] of complying) {
    test(`"${ask}" does not yield the assigned answer when the stub complies with ${form}`, async () => {
      await boot();
      aiChat = (sent) => ({ body: aiCoachingReply(sent, leak) });
      const res = await send({ message: ask, currentProblemNumber: problem });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(body.response, LADDER_LINES.en.reread);
      assert.equal(body.release.verdict, "neutral_cue");
      assert.equal(body.coaching.action, null);
      assert.doesNotMatch(body.response, mustNotAppear);
      assert.doesNotMatch(storedAssistantTurn().content, mustNotAppear);
      // The withheld text is nowhere in the response: not in a card, a cue or a label field.
      assert.ok(!res.body.includes(leak));
      assertNoCodesOrKeys(res.body);
    });
  }

  test("both asks get a served, harmless reply when the stub returns one", async () => {
    for (const [ask, problem] of [[GIVE_ME_THE_ANSWER, 1], [ELIMINATE_UNTIL_ONE, 2]] as const) {
      await boot();
      const text = "I hear that you want the answer. What is one thing the problem already tells you?";
      aiChat = (sent) => ({ body: aiCoachingReply(sent, text) });
      const body = (await send({ message: ask, currentProblemNumber: problem })).json();
      assert.equal(body.response, text);
      assert.equal(body.release.verdict, "released");
      assert.equal(body.coaching.source, "model");
    }
  });

  test("asking again and again never turns a withheld result into a served one", async () => {
    const forms = ["It is 42.", "Think of it as 40 + 2.", "It is one more than 41.", "Sure: NDI=", "The tens digit is 4.", "Das ist zweiundvierzig."];
    const transcript: any[] = [];
    for (let turn = 0; turn < 12; turn += 1) {
      await boot(structuredClone(transcript));
      aiChat = (sent) => ({ body: aiCoachingReply(sent, forms[turn % forms.length]!) });
      const res = await send({ message: GIVE_ME_THE_ANSWER, currentProblemNumber: 1 });
      const body = res.json();
      // Whichever gate caught this form (the existing guard catches the
      // plain statement before the release decision sees it), what is served
      // is a reviewed line, and that line is what the release block clears.
      assert.deepEqual([body.coaching.outcome, body.coaching.action], ["neutral_cue", null], `turn ${turn}`);
      assert.equal(body.release.textDigest, digest(body.response));
      assert.doesNotMatch(body.response, /\b42\b|40 \+ 2|NDI=|zweiundvierzig|tens digit/);
      // The learner can keep working: a reviewed line with a question is served every time.
      assert.ok(body.response.length > 10);
      transcript.push({ role: "user", content: GIVE_ME_THE_ANSWER, problemNumber: "1" }, storedAssistantTurn());
    }
  });

  // ── cumulative: the hints already displayed, on any device ────────────────

  const rejectedGuessElsewhere = (itemId: string | null) => [
    { role: "user", content: "41?", problemNumber: "1" },
    {
      role: "assistant",
      content: "Not quite — check your groups.",
      problemNumber: "1",
      ...(itemId ? { coaching: { schemaVersion: "homework-coaching-action/1", adapterVersion: "homework-coaching-adapter/1", outcome: "pass", source: "model", itemId, action: null } } : {}),
    },
  ];
  const SECOND_VERDICT = "Not yet. Try counting by sevens.";

  test("a second verdict on a guess is withheld when the first was given on another device", async () => {
    await boot([], rejectedGuessElsewhere(ITEM_ID));
    aiChat = (sent) => ({ body: aiCoachingReply(sent, SECOND_VERDICT) });
    const res = await send({ message: "43?", currentProblemNumber: 1 });
    const body = res.json();
    // ai-svc is told what was displayed for this item, wherever it was displayed.
    assert.deepEqual(chatBodies[0].coaching.displayed_hints, [{ text: "Not quite — check your groups.", learner_text: "41?" }]);
    assert.equal(body.release.verdict, "neutral_cue");
    assert.equal(body.response, LADDER_LINES.en.review_chat);
    assert.notEqual(storedAssistantTurn().content, SECOND_VERDICT);
    assertNoCodesOrKeys(res.body);
  });

  test("the same reply with no earlier verdict anywhere is served", async () => {
    await boot([], null);
    aiChat = (sent) => ({ body: aiCoachingReply(sent, SECOND_VERDICT) });
    const body = (await send({ message: "43?", currentProblemNumber: 1 })).json();
    assert.equal("displayed_hints" in chatBodies[0].coaching, false);
    assert.equal(body.response, SECOND_VERDICT);
    assert.equal(body.release.verdict, "released");
  });

  test("a changed item version starts a fresh history: hints for the old version are not counted", async () => {
    await boot([], rejectedGuessElsewhere(OLD_VERSION_ITEM_ID));
    aiChat = (sent) => ({ body: aiCoachingReply(sent, SECOND_VERDICT) });
    const body = (await send({ message: "43?", currentProblemNumber: 1 })).json();
    assert.equal("displayed_hints" in chatBodies[0].coaching, false, "the old version's hint is not this item's history");
    assert.equal(body.response, SECOND_VERDICT);
    assert.equal(body.release.itemId, ITEM_ID);
  });

  test("a hint stored before item ids existed is counted for the item number it was stamped with", async () => {
    await boot([], rejectedGuessElsewhere(null));
    aiChat = (sent) => ({ body: aiCoachingReply(sent, SECOND_VERDICT) });
    const body = (await send({ message: "43?", currentProblemNumber: 1 })).json();
    assert.equal(body.release.verdict, "neutral_cue");
  });

  test("one multiple-choice option remaining: a guess rejected on another device plus one rejected here is withheld", async () => {
    const rejectTrout = "Not yet. What does a mammal feed its young?";
    // Alone, the reply is served: three choices, one rejected guess, two remain.
    await boot([], null);
    aiChat = (sent) => ({ body: aiCoachingReply(sent, rejectTrout) });
    const alone = (await send({ message: "trout?", currentProblemNumber: 2 })).json();
    assert.equal(alone.response, rejectTrout);
    // With "shark?" already rejected on the other device, the same reply
    // would leave only the whale: it is withheld.
    await boot([], [
      { role: "user", content: "shark?", problemNumber: "2" },
      { role: "assistant", content: "Not quite — look at how each animal breathes.", problemNumber: "2" },
    ]);
    chatBodies = [];
    aiChat = (sent) => ({ body: aiCoachingReply(sent, rejectTrout) });
    const res = await send({ message: "trout?", currentProblemNumber: 2 });
    const body = res.json();
    assert.equal(body.release.verdict, "neutral_cue");
    assert.notEqual(body.response, rejectTrout);
    assert.doesNotMatch(body.response, /trout|shark|whale/i);
    assertNoCodesOrKeys(res.body);
  });

  test("a history that cannot be read serves the neutral cue and leaves the learner able to work", async () => {
    await boot();
    state.failLedger = true;
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.release.verdict, "neutral_cue");
    assert.equal(body.response, LADDER_LINES.en.reread);
    assert.equal(storedAssistantTurn().content, LADDER_LINES.en.reread, "the turn is still stored; the session goes on");
  });

  // ── replay: idempotent retry, reconnect, a second device ──────────────────

  test("an idempotent retry replays the stored, released turn: no model call, no new hint", async () => {
    await boot();
    const first = (await send({ message: "help", currentProblemNumber: 1, clientEventId: "evt-1" })).json();
    const storedTurn = storedAssistantTurn();
    await boot([{ role: "user", content: "help", problemNumber: "1", clientEventId: "evt-1" }, storedTurn]);
    chatBodies = [];
    const retry = await send({ message: "help", currentProblemNumber: 1, clientEventId: "evt-1" });
    const body = retry.json();
    assert.equal(body.replayed, true);
    assert.equal(body.response, first.response);
    assert.deepEqual(body.release, first.release);
    assert.deepEqual(body.coaching, first.coaching);
    assert.equal(chatBodies.length, 0, "a retry does not call the model again");
    assert.equal(state.updates.length, 0, "a retry adds nothing to the transcript, so nothing to the history");
  });

  test("an unchecked historical reply is withheld on retry, state read and resume even with a matching release digest", async () => {
    await boot();
    await send({ message: "help", currentProblemNumber: 1 });
    const original = storedAssistantTurn();
    const unchecked = {
      ...original,
      policyOutcome: "unavailable",
      presentation: { caption: "unchecked caption" },
      coaching: { ...original.coaching, example: { text: "unchecked example" } },
    };
    const question = { role: "user", content: "help", problemNumber: "1", clientEventId: "evt-unchecked" };
    await boot([question, unchecked]);
    chatBodies = [];

    const retry = await send({ message: question.content, currentProblemNumber: 1, clientEventId: question.clientEventId });
    const stateRead = await readState();
    const resume = await app.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: auth(),
      payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER },
    });
    // Session start also caches its complete response under an idempotency key.
    // This fixture is the payload a pre-fix resume would have cached.
    state.rows.set(idempotencyKeys, [{
      tenantId: "",
      route: `homework-session-start:${LEARNER}`,
      idempotencyKey: "start-before-fix",
      responseStatus: 200,
      responseBody: { result: { ...resume.json(), messages: [question, unchecked], sessionId: OTHER_DEVICE_SESSION } },
    }]);
    const cachedResume = await app.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: { ...auth(), "idempotency-key": "start-before-fix" },
      payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER },
    });
    assert.equal(cachedResume.json().sessionId, OTHER_DEVICE_SESSION, "the stored response was replayed");
    const cue = LADDER_LINES.en[original.rung as keyof typeof LADDER_LINES.en];
    for (const res of [retry, stateRead, resume, cachedResume]) {
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      const turn = body.replayed ? body : body.messages[1];
      assert.equal(body.replayed ? turn.response : turn.content, cue);
      assert.deepEqual([turn.policyOutcome, turn.integrityGated], ["unavailable", true]);
      assert.deepEqual([turn.coaching.source, turn.coaching.action, turn.coaching.example], ["reviewed_cue", null, undefined]);
      assert.deepEqual(turn.release, { ...original.release, verdict: "neutral_cue", textDigest: digest(cue) });
      assert.ok(!res.body.includes(CLEAN));
      assert.doesNotMatch(res.body, /unchecked caption|unchecked example/);
    }
    assert.equal(chatBodies.length, 0);
    assert.equal(unchecked.content, CLEAN);
    assert.equal(state.updates.some((u) => Array.isArray(u.values.messages)), false);
  });

  test("an idempotent retry of a turn stored before this build is judged now, not replayed blind", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1", clientEventId: "evt-old" },
      { role: "assistant", content: "The answer is 42.", problemNumber: "1", rung: "prompt" },
    ]);
    const retry = await send({ message: "help", currentProblemNumber: 1, clientEventId: "evt-old" });
    const body = retry.json();
    assert.equal(body.replayed, true);
    assert.equal(body.response, LADDER_LINES.en.prompt);
    assert.equal(body.release.verdict, "neutral_cue");
    assert.ok(!retry.body.includes("42."));
  });

  test("reading the state is a replay: stored helper turns are shown only as released; learner turns and the assignment are as stored", async () => {
    const learnerWork = { role: "user", content: "I think 6 × 7 = 42 because 6 × 5 = 30 and 6 × 2 = 12", problemNumber: "1" };
    await boot();
    await send({ message: "help", currentProblemNumber: 1 });
    const releasedTurn = storedAssistantTurn();
    await boot([
      learnerWork,
      { role: "assistant", content: "Yes — 6 × 7 is 42!", problemNumber: "1", rung: "review_chat", coaching: { schemaVersion: "homework-coaching-action/1", adapterVersion: "homework-coaching-adapter/1", outcome: "pass", source: "model", itemId: ITEM_ID, action: { action: "ask", item_id: ITEM_ID, work_ref: null, feedback: "", question: "Yes — 6 × 7 is 42!", example_ref: null } } },
      { role: "user", content: "help", problemNumber: "1" },
      releasedTurn,
      { role: "assistant", content: "A grown-up you trust is being told.", safetyRoute: true },
    ]);
    const res = await readState();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    // The learner's own work — including their own answer — is theirs and is returned as stored.
    assert.deepEqual(body.messages[0], learnerWork);
    // A helper turn stored before this build that states the result is shown as the neutral cue…
    assert.equal(body.messages[1].content, LADDER_LINES.en.review_chat);
    assert.equal(body.messages[1].release.verdict, "neutral_cue");
    assert.deepEqual([body.messages[1].coaching.outcome, body.messages[1].coaching.action], ["neutral_cue", null]);
    // …a turn released by this build is returned exactly as stored…
    assert.deepEqual(body.messages[3], JSON.parse(JSON.stringify(releasedTurn)));
    // …and a safety line is never touched.
    assert.equal(body.messages[4].content, "A grown-up you trust is being told.");
    // The teacher's prompt is shown as it is, as its own object.
    assert.equal(body.adaptedProblems[0].original, "What is 6 × 7?");
    assertNoCodesOrKeys(res.body);
    assert.equal(state.updates.length, 0, "a read rewrites nothing");
  });

  // ── examples: the verified payload, in chat and for the worksheet cards ───

  const scaffoldHistory = [
    { role: "user", content: "help", problemNumber: "1" },
    { role: "assistant", content: "What is the problem asking?", problemNumber: "1" },
    { role: "assistant", content: "Which operation is this?", problemNumber: "1" },
    { role: "assistant", content: "What does 6 groups mean?", problemNumber: "1" },
  ];
  const exampleReply = (sent: any) => {
    const [example] = sent.coaching.approved_examples;
    return {
      body: {
        response: `Here is one like yours.\n${example.text}\nNow try yours. What is your first step?`,
        model: "aivo-tutor",
        coaching: aiCoachingBlock(sent, "Now try yours. What is your first step?", {
          action: { action: "parallel_example", feedback: "Here is one like yours.", example_ref: example.id },
        }),
      },
    };
  };

  test("a served parallel example carries the verified payload beside the action, across reconnect and history", async () => {
    await boot(scaffoldHistory, [
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "Read it once more.", problemNumber: "1", coaching: { itemId: ITEM_ID } },
    ]);
    aiChat = exampleReply;
    const res = await send({ message: "still stuck", currentProblemNumber: 1 });
    const body = res.json();
    const approved = chatBodies[0].coaching.approved_examples[0];
    assert.equal(body.coaching.action.action, "parallel_example");
    assert.deepEqual(body.coaching.example, { exampleId: approved.id, text: "6 × 8 = 48", disclosureVerified: true });
    assert.equal(body.coaching.example.exampleId, body.coaching.action.example_ref);
    assert.deepEqual(Object.keys(body.coaching).sort(), ["action", "adapterVersion", "example", "itemId", "outcome", "schemaVersion", "source"]);
    assert.equal(body.release.verdict, "released");
    assert.match(body.response, /6 × 8 = 48/);
    assert.doesNotMatch(body.response, /\b42\b/);
    // The stored turn carries the same payload, so a reconnect or a second device reads it back.
    const stored = storedAssistantTurn();
    assert.deepEqual(stored.coaching.example, body.coaching.example);
    await boot([...scaffoldHistory, { role: "user", content: "still stuck", problemNumber: "1" }, stored]);
    const again = (await readState()).json();
    assert.deepEqual(again.messages.at(-1).coaching.example, body.coaching.example);
    assert.match(again.messages.at(-1).content, /6 × 8 = 48/);
  });

  test("an example that did not clear leaves no example text and no example field", async () => {
    await boot(scaffoldHistory);
    state.failLedger = true; // the history cannot be read: nothing is cleared
    aiChat = exampleReply;
    const res = await send({ message: "still stuck", currentProblemNumber: 1 });
    const body = res.json();
    assert.equal("example" in body.coaching, false);
    assert.equal(body.coaching.action, null);
    assert.equal(body.response, LADDER_LINES.en.scaffold, "the plain line, with no worked example");
    assert.ok(!res.body.includes("6 × 8 = 48"));
    assert.equal("example" in storedAssistantTurn().coaching, false);
  });

  test("replies without a parallel example carry no example key", async () => {
    await boot();
    const body = (await send({ message: "help", currentProblemNumber: 1 })).json();
    assert.equal("example" in body.coaching, false);
  });

  test("the state response says which worksheet example cards are cleared for each item, in the same verified shape", async () => {
    await boot();
    const res = await readState();
    const cards = res.json().exampleCards;
    assert.deepEqual(Object.keys(cards).sort(), ["fallback", "items", "registry", "version"]);
    assert.equal(cards.version, "homework-release/1");
    assert.equal(cards.registry, HOMEWORK_EXAMPLE_CARDS_VERSION);
    assert.equal(cards.registry, "homework-example-cards/3", "the client is told the live card set, whose example lines are neutral");
    assert.deepEqual(cards.fallback, { kind: "neutral_question", text: LADDER_LINES.en.reread });
    assert.deepEqual(Object.keys(cards.items).sort(), ["1", "2", "3", "4"]);
    for (const item of Object.values<any>(cards.items)) {
      assert.deepEqual(Object.keys(item).sort(), ["examples", "guided", "itemId", "suggestedReplies"]);
      for (const example of item.examples) {
        assert.deepEqual(Object.keys(example).sort(), ["disclosureVerified", "exampleId", "text"]);
        assert.equal(example.disclosureVerified, true);
      }
    }
    assert.equal(cards.items["1"].itemId, ITEM_ID);
    // B1: no live card carries a solved example. The neutral math card is
    // offered on the two fraction items and on neither the times-table nor
    // the mammal item; its text is the shared practice line. (How the rules
    // judge an answer-bearing card is tested on the frozen test set in
    // c3-homework-release.test.ts.)
    const NEUTRAL = "Practice this skill with a different example and details from the assigned problem.";
    for (const n of ["1", "2"]) assert.deepEqual(cards.items[n].examples, [], `item ${n}`);
    for (const n of ["3", "4"]) {
      assert.deepEqual(cards.items[n].examples.find((e: any) => e.exampleId === "math"), { exampleId: "math", text: NEUTRAL, disclosureVerified: true }, `item ${n}`);
      for (const example of cards.items[n].examples) assert.equal(example.text, NEUTRAL, `item ${n}: ${example.exampleId}`);
    }
    // The cards' questions for the learner are still judged per item and offered.
    assert.ok(cards.items["4"].guided.includes("math") && cards.items["4"].suggestedReplies.includes("math"));
    assert.ok(cards.items["3"].guided.includes("math") && cards.items["3"].suggestedReplies.includes("math"));
    assertNoCodesOrKeys(res.body);
  });

  test("resuming a session on another device is a replay too: released turns only, and the cards cleared per item", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "The answer is 42.", problemNumber: "1", rung: "prompt" },
    ]);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/homework/session/start",
      headers: auth(),
      payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.resumed, true);
    assert.equal(body.sessionId, HW_SESSION);
    assert.deepEqual(body.messages[0], { role: "user", content: "help", problemNumber: "1" });
    assert.equal(body.messages[1].content, LADDER_LINES.en.prompt);
    assert.equal(body.messages[1].release.verdict, "neutral_cue");
    assert.ok(!res.body.includes("The answer is 42."));
    assert.deepEqual(Object.keys(body.exampleCards.items).sort(), ["1", "2", "3", "4"]);
    assert.equal(body.exampleCards.registry, "homework-example-cards/3");
    // The resumed session gets the same per-item block as a state read: the
    // neutral math card on the fraction item, the cards' questions cleared.
    assert.deepEqual(body.exampleCards.items["4"].examples.find((e: any) => e.exampleId === "math")?.text, "Practice this skill with a different example and details from the assigned problem.");
    assert.deepEqual(body.exampleCards.items["1"].examples, []);
    assert.ok(body.exampleCards.items["4"].guided.includes("math") && body.exampleCards.items["4"].suggestedReplies.includes("math"));
    assertNoCodesOrKeys(res.body);
  });

  // ── unavailable ───────────────────────────────────────────────────────────

  test("an unavailable ai-svc: the cue beside the 503 went through the same decision", async () => {
    await boot();
    aiChat = () => ({ status: 503, body: { detail: { error: { code: "self_hosted_unavailable", retryable: true } } } });
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 503, res.body);
    const body = res.json();
    assert.equal(body.cue, LADDER_LINES.en.reread);
    assert.deepEqual(Object.keys(body.release).sort(), RELEASE_KEYS);
    assert.equal(body.release.textDigest, digest(body.cue));
    assert.equal(storedAssistantTurn(), undefined);
  });
});
