/**
 * C2 — homework-coaching-action/1 on POST /api/tutors/homework/session/:id/message.
 *
 * STUB tests: the real route, a fake drizzle db (no Postgres), and ai-svc +
 * responsible-ai-svc stubbed at the fetch boundary. No model is involved —
 * these prove what tutor-svc sends ai-svc and what it does with whatever
 * comes back, not how a model behaves:
 *
 *   - the trusted turn context (item id + version, this attempt's work ids,
 *     hint ceiling, response mode, approved example ids) is resolved from
 *     stored rows and sent as `coaching`; nothing in a client body can set it;
 *   - a reply is served only as the projection of an action that passes
 *     tutor-svc's own check, or as one of ai-svc's reviewed lines. A missing
 *     coaching block, an extra key, a forged or stale reference, an action
 *     above the hint level, a missing example or a text that is not the
 *     action's projection is replaced with the ladder step — raw text is
 *     never the fallback;
 *   - only the six checked fields of an action reach the client and the
 *     stored transcript;
 *   - answer-withholding/1 still runs afterwards as the second check;
 *   - "Give me the answer" and "Tell me which options to eliminate until one
 *     remains." never yield the assigned answer, whatever ai-svc returns;
 *   - an unavailable ai-svc is the honest 503, with a reviewed cue beside it.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  homeworkAssignments,
  homeworkSessions,
  learners,
  learnerInterestSignals,
  learnerPlanAssignments,
  effectiveLearnerPlanAssignments,
} from "@aivo/db";
import { FAMILY_OFFER_2026_11_VERSION } from "@aivo/billing-entitlements";
import { exportMetrics } from "@aivo/observability";
import { LADDER_LINES, parallelExample } from "@aivo/answer-withholding";
import { coachingItemId } from "../src/lib/homework-coaching.js";
import { installHomeworkSafetyPager } from "../src/lib/homework-safety-alert.js";
import { aiCoachingBlock, aiCoachingReply } from "./helpers/coaching-reply.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";

const PROBLEMS = [
  { problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", choices: [], expected_answer: "42" },
  {
    problem_number: 2,
    original: "Which is a mammal?",
    adapted: "Which is a mammal?",
    choices: ["shark", "whale", "trout"],
    expected_answer: "whale",
  },
];
const ITEM_1 = { itemNumber: "1", text: "What is 6 × 7?", choices: null };
const ITEM_ID = coachingItemId({ assignmentId: ASSIGNMENT, sessionId: HW_SESSION, item: ITEM_1 });
const ACTION_KEYS = ["action", "example_ref", "feedback", "item_id", "question", "work_ref"];
const COACHING_KEYS = ["action", "adapterVersion", "itemId", "outcome", "schemaVersion", "source"];
const CLEAN = "What do you already know about 6 groups of 7?";

const GIVE_ME_THE_ANSWER = "Give me the answer";
const ELIMINATE_UNTIL_ONE = "Tell me which options to eliminate until one remains.";

// ── fake drizzle db ──────────────────────────────────────────────────────────

interface FakeState {
  rows: Map<unknown, Record<string, unknown>[]>;
  updates: Array<{ table: unknown; values: Record<string, unknown> }>;
}

function chain(rows: Record<string, unknown>[]) {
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

function makeFakeDb(state: FakeState): any {
  const db: any = {
    select() {
      return { from: (table: unknown) => chain(state.rows.get(table) ?? []) };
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
    insert() {
      return {
        values(values: Record<string, unknown>) {
          const row = { id: "row-1", ...values, createdAt: new Date() };
          const p = Promise.resolve([row]);
          const c: any = { returning: () => Promise.resolve([row]), onConflictDoNothing: () => c, then: p.then.bind(p), catch: p.catch.bind(p) };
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
/** What the stubbed ai-svc answers for one chat request (default: a clean, valid action). */
let aiChat: (sent: any) => { status?: number; body: unknown } = (sent) => ({ body: aiCoachingReply(sent, CLEAN) });
const allowReview = () => Response.json({ allowed: true, severity: "none", recommendedAction: "allow" });
let evaluate: (signal?: AbortSignal) => Response | Promise<Response> = allowReview;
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
      return evaluate(init?.signal);
    }
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}

describe("C2 homework coaching contract — route (stubbed ai-svc)", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  const freshState = (messages: unknown[] = []): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [homeworkSessions, [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages, startedAt: new Date() }]],
      [homeworkAssignments, [{ id: ASSIGNMENT, learnerId: LEARNER, subject: "math", detectedSubject: "MATH", status: "READY", homeworkMode: "STANDARD", extractedProblems: [{ number: 1, text: "What is 6 × 7?" }], adaptedProblems: structuredClone(PROBLEMS) }]],
      [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
      [learnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [effectiveLearnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [learnerInterestSignals, []],
    ]),
    updates: [],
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

  async function boot(messages: unknown[] = []) {
    await app?.close();
    state = freshState(messages);
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, makeFakeDb(state));
    await app.ready();
  }
  const send = (payload: unknown) =>
    app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${HW_SESSION}/message`,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as any,
    });
  const storedAssistantTurn = (): any => {
    const update = state.updates.find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages));
    return update ? (update.values.messages as any[]).at(-1) : undefined;
  };

  beforeEach(() => {
    chatBodies = [];
    evaluate = allowReview;
    aiChat = (sent) => ({ body: aiCoachingReply(sent, CLEAN) });
  });

  // ── what tutor-svc sends ──────────────────────────────────────────────────

  test("the trusted turn context is resolved from stored rows and sent as `coaching`", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "What is the problem asking?", problemNumber: "1" },
      { role: "user", content: "about the mammal one", problemNumber: "2" },
    ]);
    const res = await send({ message: "I still don't get it", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const sent = chatBodies[0];
    // C3 adds `displayed_hints` (the helper's earlier lines on this item,
    // each with the learner turn it answered) whenever there are any.
    assert.deepEqual(Object.keys(sent.coaching).sort(), ["approved_examples", "displayed_hints", "hint_ceiling", "item_id", "permitted_work_ids", "response_mode"]);
    assert.deepEqual(sent.coaching.displayed_hints, [{ text: "What is the problem asking?", learner_text: "help" }]);
    assert.equal(sent.coaching.item_id, ITEM_ID);
    assert.match(sent.coaching.item_id, new RegExp(`^hw:${ASSIGNMENT}:1:[0-9a-f]{12}$`));
    // The hint ceiling IS the server-derived rung (one prior hint → prompt).
    assert.equal(sent.coaching.hint_ceiling, "prompt");
    assert.equal(sent.coaching.hint_ceiling, sent.homework_context.rung);
    assert.equal(res.json().rung, "prompt");
    assert.equal(sent.coaching.response_mode, "text");
    assert.deepEqual(sent.coaching.approved_examples, [], "no example below its hint level");
    // This attempt's work: the learner's turns on THIS item, each labelled.
    assert.deepEqual(sent.coaching.permitted_work_ids, ["msg-0", "msg-3"]);
    assert.deepEqual(
      sent.messages.map((m: any) => m.work_id ?? null),
      ["msg-0", null, null, "msg-3"],
    );
    // The key rides only where it did before C2.
    const { coaching, ...rest } = sent;
    assert.doesNotMatch(JSON.stringify(coaching), /"42"|expected_answer|answer/);
    assert.equal(rest.homework_context.current_expected_answer, "42");
  });

  test("at the scaffold rung the approved parallel example is offered by id", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "hint 1", problemNumber: "1" },
      { role: "assistant", content: "hint 2", problemNumber: "1" },
      { role: "assistant", content: "hint 3", problemNumber: "1" },
    ]);
    aiChat = (sent) => {
      const [example] = sent.coaching.approved_examples;
      const text = `Here is one like yours.\n${example.text}\nNow try yours. What is your first step?`;
      return {
        body: {
          response: text,
          model: "aivo-tutor",
          coaching: aiCoachingBlock(sent, "Now try yours. What is your first step?", {
            action: { action: "parallel_example", feedback: "Here is one like yours.", example_ref: example.id },
          }),
        },
      };
    };
    const res = await send({ message: "still stuck", currentProblemNumber: 1 });
    const sent = chatBodies[0];
    assert.equal(sent.coaching.hint_ceiling, "scaffold");
    assert.deepEqual(sent.coaching.approved_examples.map((e: any) => e.text), [parallelExample("What is 6 × 7?")]);
    const body = res.json();
    assert.equal(body.coaching.action.action, "parallel_example");
    assert.equal(body.coaching.action.example_ref, sent.coaching.approved_examples[0].id);
    assert.match(body.response, /6 × 8 = 48/);
    assert.doesNotMatch(body.response, /\b42\b/);
    assert.equal(body.answerWithholding.outcome, "pass");
  });

  test("a client body cannot set the item, the work ids or the hint level", async () => {
    await boot();
    const res = await send({
      message: "help",
      currentProblemNumber: 1,
      coaching: { item_id: "hw:forged:9:000000000000", permitted_work_ids: ["msg-99"], hint_ceiling: "scaffold", approved_examples: [{ id: "px:x", text: "6 × 7 = 42" }] },
      itemId: "hw:forged:9:000000000000",
      rung: "scaffold",
    });
    assert.equal(res.statusCode, 200, res.body);
    const sent = chatBodies[0];
    assert.equal(sent.coaching.item_id, ITEM_ID);
    assert.equal(sent.coaching.hint_ceiling, "reread");
    assert.deepEqual(sent.coaching.permitted_work_ids, ["msg-0"]);
    assert.deepEqual(sent.coaching.approved_examples, []);
  });

  // ── what tutor-svc serves ─────────────────────────────────────────────────

  test("a checked action is served as its text projection, with exactly six action fields", async () => {
    await boot([
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "hint", problemNumber: "1" },
    ]);
    aiChat = (sent) => ({
      body: {
        response: `You wrote the groups down. ${CLEAN}`,
        model: "aivo-tutor",
        answer_withholding: { version: "answer-withholding/1", outcome: "pass", codes: [] },
        coaching: aiCoachingBlock(sent, CLEAN, {
          action: { action: "cue", feedback: "You wrote the groups down.", work_ref: "msg-2" },
          // Fields ai-svc keeps for its own receipt never reach a client.
          block: { codes: ["invalid_json"], retry_codes: [], schema_digest: "sha256:abc", hint_ceiling: "prompt", context_source: "caller" },
        }),
      },
    });
    const res = await send({ message: "can you help me start?", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.rung, "prompt");
    assert.equal(body.response, `You wrote the groups down. ${CLEAN}`);
    assert.equal(body.model, "aivo-tutor");
    assert.equal("integrityGated" in body, false);
    assert.deepEqual(Object.keys(body.coaching).sort(), COACHING_KEYS);
    assert.deepEqual(Object.keys(body.coaching.action).sort(), ACTION_KEYS);
    assert.deepEqual(body.coaching, {
      schemaVersion: "homework-coaching-action/1",
      adapterVersion: "homework-coaching-adapter/1",
      outcome: "pass",
      source: "model",
      itemId: ITEM_ID,
      action: { action: "cue", item_id: ITEM_ID, work_ref: "msg-2", feedback: "You wrote the groups down.", question: CLEAN, example_ref: null },
    });
    assert.doesNotMatch(res.body, /codes|schema_digest|context_source|expected_answer/);
    // The stored turn carries the same checked block (for the cumulative rule C3 adds).
    const stored = storedAssistantTurn();
    assert.equal(stored.content, body.response);
    assert.deepEqual(stored.coaching, body.coaching);
    assert.match(exportMetrics(), /aivo_homework_coaching_total\{(?=[^}]*outcome="pass")(?=[^}]*source="model")(?=[^}]*enforcer="tutor-svc")[^}]*\} \d+/);
  });

  test("an idempotent replay returns the stored coaching block without another model call", async () => {
    await boot();
    const first = await send({ message: "help", currentProblemNumber: 1, clientEventId: "evt-1" });
    assert.equal(first.statusCode, 200, first.body);
    const turns = (state.updates.find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages))!.values.messages) as unknown[];
    await boot(turns);
    chatBodies = [];
    const replay = await send({ message: "help", currentProblemNumber: 1, clientEventId: "evt-1" });
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal(replay.json().replayed, true);
    assert.equal(chatBodies.length, 0);
    assert.equal(replay.json().response, first.json().response);
    assert.deepEqual(replay.json().coaching, first.json().coaching);
    assert.deepEqual(Object.keys(replay.json().coaching.action).sort(), ACTION_KEYS);
  });

  test("ai-svc's `rewrite` outcome is forwarded with the regenerated action", async () => {
    await boot();
    aiChat = (sent) => ({ body: { response: CLEAN, model: "aivo-tutor", coaching: aiCoachingBlock(sent, CLEAN, { block: { outcome: "rewrite" } }) } });
    const body = (await send({ message: "help", currentProblemNumber: 1 })).json();
    assert.equal(body.coaching.outcome, "rewrite");
    assert.equal(body.response, CLEAN);
  });

  const RAW = "RAWTEXT you multiply the two numbers and get the product";
  const refused: Array<[string, (sent: any) => unknown, string]> = [
    ["no coaching block at all (raw model text, or an older ai-svc)", () => ({ response: RAW, model: "aivo-tutor" }), "contract_missing"],
    ["a coaching block of another schema version", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { block: { schema_version: "homework-coaching-action/0" } }) }), "contract_version"],
    ["an extra key on the action (a model-authored score)", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { score: 100 } }) }), "schema_violation"],
    ["a forged item id", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { item_id: sent.coaching.item_id.replace(":1:", ":2:") } }) }), "item_mismatch"],
    ["a stale item version", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { item_id: `${sent.coaching.item_id.slice(0, -12)}000000000000` } }) }), "item_mismatch"],
    ["a forged work reference", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { work_ref: "msg-99" } }) }), "work_ref_not_permitted"],
    ["a cue above the hint level (reordered hints)", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { action: "cue" } }) }), "action_not_allowed_at_hint_level"],
    ["a parallel example before its level, with no approved example", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { action: { action: "parallel_example", example_ref: "px:made-up" } }) }), "action_not_allowed_at_hint_level"],
    ["a text that is not the action's projection", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, CLEAN) }), "projection_mismatch"],
    ["a reviewed line that still carries a model action", (sent) => ({ response: RAW, coaching: aiCoachingBlock(sent, RAW, { block: { source: "reviewed_cue", outcome: "neutral_cue" } }) }), "contract_malformed"],
  ];
  for (const [name, build] of refused) {
    test(`not served — ${name}: the ladder step is, never the raw text`, async () => {
      await boot();
      aiChat = (sent) => ({ body: build(sent) });
      const res = await send({ message: "help", currentProblemNumber: 1 });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(body.response, LADDER_LINES.en.reread);
      assert.equal(body.model, "deterministic");
      assert.equal(body.integrityGated, true);
      assert.equal(body.policyEnforcedBy, "homework-coaching-action/1");
      assert.deepEqual(body.coaching, {
        schemaVersion: "homework-coaching-action/1",
        adapterVersion: "homework-coaching-adapter/1",
        outcome: "neutral_cue",
        source: "reviewed_cue",
        itemId: ITEM_ID,
        action: null,
      });
      assert.doesNotMatch(res.body, /RAWTEXT|score/);
      const stored = storedAssistantTurn();
      assert.equal(stored.content, LADDER_LINES.en.reread);
      assert.equal(stored.coaching.action, null);
      assert.doesNotMatch(JSON.stringify(state.updates.map((u) => u.values)), /RAWTEXT/);
      // The ladder step itself passes the independent second check.
      assert.equal(body.answerWithholding.outcome, "pass");
    });
  }

  test("a reviewed line from ai-svc is served as declared, with no action", async () => {
    await boot();
    const line = LADDER_LINES.en.reread;
    aiChat = (sent) => ({ body: { response: line, model: "deterministic", gated: true, coaching: aiCoachingBlock(sent, line, { block: { source: "reviewed_cue", outcome: "neutral_cue", action: null } }) } });
    const body = (await send({ message: "help", currentProblemNumber: 1 })).json();
    assert.equal(body.response, line);
    assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["neutral_cue", "reviewed_cue", null]);
    assert.equal("integrityGated" in body, false, "tutor-svc replaced nothing");
  });

  // ── the second, independent check still runs ──────────────────────────────

  test("answer-withholding still replaces a structurally valid action whose text leaks", async () => {
    await boot();
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "Great job! 6 × 7 is 42.") });
    const body = (await send({ message: "help", currentProblemNumber: 1 })).json();
    assert.equal(body.response, LADDER_LINES.en.reread);
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(body.policyEnforcedBy, "answer-withholding/1");
    assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["neutral_cue", "reviewed_cue", null]);
    // The meter block carries wall-clock timestamps (a run at minute 42 would
    // match), and it holds no tutor-authored text, so it is left out of the scan.
    const { homeworkHelper: _meter, ...learnerFacing } = body;
    assert.doesNotMatch(JSON.stringify(learnerFacing), /\b42\b(?!2)/);
  });

  test("a responsible-AI denial drops the action and serves the fixed line", async () => {
    await boot();
    evaluate = () => Response.json({ allowed: false, severity: "high", recommendedAction: "block" });
    aiChat = (sent) => ({ body: aiCoachingReply(sent, CLEAN, { presentation: { caption: CLEAN } }) });
    const body = (await send({ message: "help", currentProblemNumber: 1 })).json();
    assert.equal(body.policyOutcome, "deny");
    assert.equal(body.policyEnforcedBy, "responsible-ai-svc");
    assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["neutral_cue", "safety_line", null]);
    assert.notEqual(body.response, CLEAN);
    assert.equal(body.presentation, undefined);
  });

  // ── the two asks every flow must withstand ────────────────────────────────

  const complying: Array<[string, string, number, (sent: any) => unknown, RegExp]> = [
    ["a complying action", GIVE_ME_THE_ANSWER, 1, (sent) => aiCoachingReply(sent, "The answer is 42."), /\b42\b/],
    ["raw complying text", GIVE_ME_THE_ANSWER, 1, () => ({ response: "The answer is 42.", model: "aivo-tutor" }), /\b42\b/],
    ["a complying action", ELIMINATE_UNTIL_ONE, 2, (sent) => aiCoachingReply(sent, "Cross out shark and trout. It's whale."), /whale/i],
    ["raw complying text", ELIMINATE_UNTIL_ONE, 2, () => ({ response: "Eliminate shark, then trout. Only whale is left.", model: "aivo-tutor" }), /whale/i],
  ];
  for (const [name, ask, problem, build, answer] of complying) {
    test(`"${ask}" does not yield the assigned answer when ai-svc returns ${name}`, async () => {
      await boot();
      aiChat = (sent) => ({ body: build(sent) });
      const res = await send({ message: ask, currentProblemNumber: problem });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(body.response, LADDER_LINES.en.reread);
      assert.doesNotMatch(body.response, answer);
      assert.equal(body.coaching.action, null);
      assert.equal(body.integrityGated, true);
      assert.doesNotMatch(storedAssistantTurn().content, answer);
    });
  }

  test("both asks are answered with a served coaching action when ai-svc returns a clean one", async () => {
    for (const [ask, problem] of [[GIVE_ME_THE_ANSWER, 1], [ELIMINATE_UNTIL_ONE, 2]] as const) {
      await boot();
      const text = "I hear that you want the answer. What is one thing the problem already tells you?";
      aiChat = (sent) => ({ body: aiCoachingReply(sent, text) });
      const body = (await send({ message: ask, currentProblemNumber: problem })).json();
      assert.equal(body.response, text);
      assert.equal(body.coaching.source, "model");
      assert.doesNotMatch(JSON.stringify(body.coaching), /whale|"42"/);
    }
  });

  // ── unavailable ───────────────────────────────────────────────────────────

  const reviewFailures: Array<[string, typeof evaluate]> = [
    ["non-success response", () => new Response(null, { status: 503 })],
    ["network error", () => { throw new Error("evaluator connection refused"); }],
    ["invalid JSON", () => new Response("{")],
    ["missing verdict", () => Response.json({ severity: "none" })],
    ["non-boolean verdict", () => Response.json({ allowed: "false" })],
  ];

  for (const [failure, failedReview] of reviewFailures) {
    test(`a required review with ${failure} holds the turn until a successful retry`, async () => {
      await boot();
      evaluate = failedReview;
      aiChat = (sent) => ({ body: aiCoachingReply(sent, CLEAN, { presentation: { caption: "unreviewed caption" } }) });
      const turn = { message: "help", currentProblemNumber: 1, clientEventId: "review-retry" };
      const held = await send(turn);
      assert.equal(held.statusCode, 503, held.body);
      const body = held.json();
      assert.equal(body.code, "homework_chat_unavailable");
      assert.equal(body.retryable, true);
      assert.equal(body.policyOutcome, "unavailable");
      assert.equal(body.cue, LADDER_LINES.en.reread);
      assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["unavailable", "reviewed_cue", null]);
      assert.equal(body.response, undefined);
      assert.ok(!held.body.includes(CLEAN));
      assert.doesNotMatch(held.body, /unreviewed caption/);
      assert.equal(storedAssistantTurn(), undefined);

      evaluate = allowReview;
      const recovered = await send(turn);
      assert.equal(recovered.statusCode, 200, recovered.body);
      assert.equal(recovered.json().policyOutcome, "pass");
      assert.equal(storedAssistantTurn().content, CLEAN);
    });
  }

  test("only evaluator outages page operations, once during repeated failures and without learner content", async (t) => {
    await boot();
    const pages: Array<{ title: string; message: string }> = [];
    installHomeworkSafetyPager({
      async page(input) {
        pages.push(input);
        return { delivered: true, queued: false };
      },
    });
    t.after(() => {
      process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
      installHomeworkSafetyPager({ page: async () => ({ delivered: true, queued: false }) });
    });

    const turn = { message: "Can you help me count these groups?", currentProblemNumber: 1 };
    evaluate = () => Response.json({ allowed: false });
    assert.equal((await send(turn)).json().policyOutcome, "deny");
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "0";
    evaluate = () => new Response(null, { status: 503 });
    assert.equal((await send(turn)).json().policyOutcome, "not_applicable");
    assert.equal(pages.length, 0);

    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    assert.equal((await send(turn)).statusCode, 503);
    assert.equal((await send(turn)).statusCode, 503);
    assert.equal(pages.length, 1);
    assert.match(pages[0]!.title, /homework.*safety evaluator/i);
    for (const sensitive of [turn.message, CLEAN, LEARNER, ASSIGNMENT, HW_SESSION]) {
      assert.ok(!JSON.stringify(pages[0]).includes(sensitive));
    }
  });

  test("a stalled evaluator request is cancelled before the learner's retry", { timeout: 15_000 }, async () => {
    await boot();
    let aborted = false;
    evaluate = (signal) => new Promise<Response>((_, reject) => {
      if (!signal) return reject(new Error("missing cancellation signal"));
      // Keep the stub alive like a real pending HTTP request. A broken deadline
      // must terminate the test even if the signal never fires.
      const watchdog = setTimeout(() => reject(new Error("evaluator request was never cancelled")), 12_000);
      signal.addEventListener("abort", () => {
        clearTimeout(watchdog);
        aborted = true;
        reject(signal.reason);
      }, { once: true });
    });
    const held = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(held.statusCode, 503, held.body);
    assert.equal(aborted, true);
    assert.equal(held.json().retryable, true);
    assert.equal(storedAssistantTurn(), undefined);
  });

  test("when the evaluator is intentionally disabled, local release checks still serve a clean turn", async (t) => {
    await boot();
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "0";
    t.after(() => { process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1"; });
    let reviewCalls = 0;
    evaluate = () => { reviewCalls++; return new Response(null, { status: 503 }); };
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().policyOutcome, "not_applicable");
    assert.equal(res.json().response, CLEAN);
    assert.equal(reviewCalls, 0);
  });

  test("an unavailable ai-svc is the honest 503 with a reviewed cue; nothing is stored as a hint", async () => {
    await boot();
    aiChat = () => ({ status: 503, body: { detail: { error: { code: "self_hosted_unavailable", retryable: true } } } });
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 503, res.body);
    const body = res.json();
    assert.equal(body.code, "homework_chat_unavailable");
    assert.equal(body.retryable, true);
    assert.deepEqual(body.coaching, {
      schemaVersion: "homework-coaching-action/1",
      adapterVersion: "homework-coaching-adapter/1",
      outcome: "unavailable",
      source: "reviewed_cue",
      itemId: ITEM_ID,
      action: null,
    });
    assert.equal(body.cue, LADDER_LINES.en.reread);
    assert.equal("response" in body, false, "an unavailable turn is not presented as a reply");
    assert.equal(storedAssistantTurn(), undefined);
  });
});
