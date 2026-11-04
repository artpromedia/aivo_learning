/**
 * BX07 — answer-withholding/1 on every child-facing reply tutor-svc serves.
 *
 * Real routes, a fake drizzle db (no Postgres), ai-svc + responsible-ai-svc
 * stubbed at the fetch boundary:
 *
 *   - an ai-svc reply that leaks the answer is replaced with the
 *     deterministic ladder step by tutor-svc's defense-in-depth check
 *     (homework chat AND tutor chat), counted under enforcer="tutor-svc";
 *   - the server-held expected_answer reaches ai-svc ONLY as
 *     homework_context.current_expected_answer — never in adapted_problems
 *     and never in any client response (upload, assignment GET, session
 *     start, session state, message);
 *   - rung + hint_count are derived from the stored transcript and sent;
 *   - the responsible-AI evaluate call carries x-service-token;
 *   - the tutor-session complete route ignores client masteryUpdates/xpEarned;
 *   - an agent's learner-visible text that leaks is replaced before emission.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  homeworkAssignments,
  homeworkSessions,
  learners,
  tutorSessions,
  learnerInterestSignals,
} from "@aivo/db";
import { exportMetrics } from "@aivo/observability";
import { LADDER_LINES } from "@aivo/answer-withholding";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const TUTOR_SESSION = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";

const KEY = "42";
const PROBLEMS = [
  {
    problem_number: 1,
    original: "What is 6 × 7?",
    adapted: "What is 6 × 7?",
    scaffolding: "Think of 6 groups of 7.",
    choices: [],
    expected_answer: KEY,
  },
  {
    problem_number: 2,
    original: "Which is a mammal?",
    adapted: "Which is a mammal?",
    choices: ["shark", "whale", "trout"],
    expected_answer: "whale",
  },
];

// ── fake drizzle db ──────────────────────────────────────────────────────────

interface FakeState {
  rows: Map<unknown, Record<string, unknown>[]>;
  updates: Array<{ table: unknown; values: Record<string, unknown> }>;
  inserts: Array<{ table: unknown; values: Record<string, unknown> }>;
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
    insert(table: unknown) {
      return {
        values(values: Record<string, unknown>) {
          state.inserts.push({ table, values });
          const row = { id: table === homeworkAssignments ? ASSIGNMENT : "row-1", ...values, createdAt: new Date() };
          const p = Promise.resolve([row]);
          const c: any = {
            returning: () => Promise.resolve([row]),
            onConflictDoNothing: () => c,
            then: p.then.bind(p),
            catch: p.catch.bind(p),
          };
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

interface Call {
  url: string;
  headers: Record<string, string>;
  body: any;
}
let calls: Call[] = [];
let aiReply = "Great job! 6 × 7 is 42.";
let aiWithholding: unknown = { version: "answer-withholding/1", outcome: "pass", codes: [], key_source: "provided" };
let adaptProblems: unknown[] | null = null;
/** SEC-3: when true, responsible-ai-svc answers 503 (unreachable evaluator). */
let raiDown = false;
const realFetch = globalThis.fetch;

function headersOf(init?: any): Record<string, string> {
  const out: Record<string, string> = {};
  const h = init?.headers ?? {};
  for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = String(v);
  return out;
}

function installFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, headers: headersOf(init), body });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.endsWith("/api/ai/homework/chat") || url.endsWith("/api/ai/tutor/chat")) {
      return json({ response: aiReply, model: "aivo-tutor", answer_withholding: aiWithholding });
    }
    if (url.endsWith("/api/ai/homework/ocr")) {
      return json({ problems: [{ number: 1, text: "What is 6 × 7?" }], detected_subject: { subject: "MATH", confidence: 0.9 }, raw_text: "What is 6 × 7?" });
    }
    if (url.endsWith("/api/ai/homework/adapt")) return json({ adapted_problems: adaptProblems ?? PROBLEMS });
    if (url.endsWith("/api/responsible-ai/evaluate")) {
      return raiDown ? json({ error: "unavailable" }, 503) : json({ allowed: true, severity: "none", recommendedAction: "allow" });
    }
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}

// ── homework routes ─────────────────────────────────────────────────────────

describe("BX07 homework helper", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  const freshState = (messages: unknown[] = []): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [
        homeworkSessions,
        [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages, startedAt: new Date() }],
      ],
      [
        homeworkAssignments,
        [{ id: ASSIGNMENT, learnerId: LEARNER, subject: "math", detectedSubject: "MATH", status: "READY", homeworkMode: "STANDARD", extractedProblems: [{ number: 1, text: "What is 6 × 7?" }], adaptedProblems: structuredClone(PROBLEMS) }],
      ],
      [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
      [
        learnerInterestSignals,
        [{ slug: "dinosaurs", source: "self_report", polarity: 1, confidence: 1, observedAt: new Date() }],
      ],
    ]),
    updates: [],
    inserts: [],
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

  beforeEach(() => {
    calls = [];
    raiDown = false;
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    aiReply = "Great job! 6 × 7 is 42.";
    aiWithholding = { version: "answer-withholding/1", outcome: "pass", codes: [], key_source: "provided" };
  });

  // SEC-3 (red team 2026-11-04): an unset flag is guardrails ON, and an
  // unreachable evaluator withholds the reply (it used to serve it).
  test("SEC-3: flag unset + evaluator down → the deterministic line serves, never the unevaluated reply", async () => {
    const { HOMEWORK_INTEGRITY_FALLBACK } = await import("../src/routes/homework.js");
    await boot();
    delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    raiDown = true;
    aiReply = "What do you already know about 6 groups of 7?";
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.ok(calls.some((c) => c.url.endsWith("/api/responsible-ai/evaluate")), "unset flag still consults the evaluator");
    assert.notEqual(body.response, aiReply);
    assert.equal(body.response, HOMEWORK_INTEGRITY_FALLBACK);
    assert.equal(body.policyOutcome, "unavailable");
    assert.equal(body.policyEnforcedBy, "responsible-ai-unavailable");
    assert.equal(body.integrityGated, true);
  });

  test("SEC-3: an explicit kill-switch (false) skips the evaluator and serves the checked reply", async () => {
    await boot();
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "false";
    raiDown = true;
    aiReply = "What do you already know about 6 groups of 7?";
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.json().response, aiReply);
    assert.equal(res.json().policyOutcome, "not_applicable");
    assert.ok(!calls.some((c) => c.url.endsWith("/api/responsible-ai/evaluate")));
  });

  test("a leaking ai-svc reply is replaced with the ladder step; the key reaches ai-svc only as current_expected_answer", async () => {
    await boot();
    const res = await send({ message: "can you help me with this one?", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.response, LADDER_LINES.en.reread, "hint_count 0 → reread ladder line");
    assert.ok(!body.response.includes("42"));
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(body.integrityGated, true);
    assert.equal(body.policyEnforcedBy, "answer-withholding/1");
    assert.equal(body.rung, "reread", "the client gets the server-derived rung for the ladder label");
    assert.ok(!res.body.includes("expected_answer") && !res.body.includes("codes"), "no key or codes in the client body");

    const chat = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
    const ctx = chat.body.homework_context;
    assert.equal(ctx.current_expected_answer, KEY);
    assert.deepEqual(ctx.current_choices, null, "an empty choice list is sent as null");
    assert.equal(ctx.rung, "reread");
    assert.equal(ctx.hint_count, 0);
    for (const p of ctx.adapted_problems) {
      assert.ok(!("expected_answer" in p) && !("expectedAnswer" in p), "adapted_problems never carry the key");
    }
    const { current_expected_answer: _key, ...ctxWithoutKey } = ctx;
    const withoutCurrent = JSON.stringify({ ...chat.body, homework_context: ctxWithoutKey });
    assert.ok(!withoutCurrent.includes("expected_answer"), "no other expected_answer field reaches ai-svc");
    assert.ok(!withoutCurrent.includes(`"${KEY}"`), "the key value rides nowhere else");
    // Interests ride in the brain context.
    assert.equal(chat.body.brain_context.interest_profile.topInterests[0].slug, "dinosaurs");
    assert.equal(chat.body.brain_context.interest_profile.topInterests[0].blocked, false);

    // Persisted transcript: the ladder text, the server-resolved item, no key.
    const update = state.updates.find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages))!;
    const stored = (update.values.messages as any[]).at(-1);
    assert.equal(stored.content, LADDER_LINES.en.reread);
    assert.equal(stored.problemNumber, "1");
    assert.deepEqual(stored.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(stored.rung, "reread");

    const metrics = exportMetrics();
    assert.match(metrics, /aivo_answer_withholding_total\{[^}]*enforcer="tutor-svc"[^}]*\}/);
    assert.match(metrics, /aivo_answer_withholding_total\{(?=[^}]*outcome="block")(?=[^}]*surface="homework_chat")[^}]*\} \d+/);
  });

  test("the responsible-AI evaluate call carries x-service-token (dev token off-prod)", async () => {
    await boot();
    aiReply = "What do you already know about 6 groups of 7?";
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().answerWithholding, { outcome: "pass", version: "answer-withholding/1" });
    assert.equal(res.json().response, aiReply);
    const rai = calls.find((c) => c.url.endsWith("/api/responsible-ai/evaluate"));
    assert.ok(rai, "the evaluator was called");
    assert.equal(rai!.headers["x-service-token"], process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token");
  });

  test("ai-svc's own outcome (rewrite) is forwarded when the served text passes", async () => {
    await boot();
    aiReply = "Let's count the groups together. How many groups are there?";
    aiWithholding = { version: "answer-withholding/1", outcome: "rewrite", codes: ["own_problem_computed"], key_source: "provided" };
    const res = await send({ message: "help", currentProblemNumber: 1 });
    assert.deepEqual(res.json().answerWithholding, { outcome: "rewrite", version: "answer-withholding/1" });
  });

  test("rung + hint_count come from the stored transcript of THIS problem; a submitted answer is review_chat", async () => {
    const prior = [
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "hint 1", problemNumber: "1" },
      { role: "assistant", content: "hint 2", problemNumber: "1" },
      { role: "assistant", content: "hint 3", problemNumber: "1" },
      { role: "assistant", content: "other problem", problemNumber: "2" },
      { role: "assistant", content: "safe line", problemNumber: "1", safetyRoute: true },
    ];
    await boot(prior);
    aiReply = "Good thinking — what would 6 groups of 2 be?";
    const scaffoldRes = await send({ message: "still stuck", currentProblemNumber: 1 });
    let ctx = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!.body.homework_context;
    assert.equal(ctx.hint_count, 3);
    assert.equal(ctx.rung, "scaffold");
    assert.equal(scaffoldRes.json().rung, "scaffold", "the client sees the same rung ai-svc was given");

    await boot(prior.slice(0, 3));
    calls = [];
    await send({ message: "still stuck", currentProblemNumber: 1 });
    ctx = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!.body.homework_context;
    assert.equal(ctx.hint_count, 2);
    assert.equal(ctx.rung, "prompt");

    await boot(prior);
    calls = [];
    await send({ message: "I got 41, is that right?", currentProblemNumber: 1 });
    ctx = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!.body.homework_context;
    assert.equal(ctx.rung, "review_chat");

    // Choice texts of the current item are sent; its key is a word.
    await boot();
    calls = [];
    aiReply = "It's whale.";
    const res = await send({ message: "which one?", currentProblemNumber: 2 });
    ctx = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!.body.homework_context;
    assert.deepEqual(ctx.current_choices, ["shark", "whale", "trout"]);
    assert.equal(ctx.current_expected_answer, "whale");
    assert.equal(res.json().answerWithholding.outcome, "block");
    assert.ok(!res.json().response.toLowerCase().includes("whale"));
  });

  test("a learner confirming their own correct answer is not a leak", async () => {
    await boot();
    aiReply = "Yes — 42 is right! How did you figure it out?";
    const res = await send({ message: "I got 42", currentProblemNumber: 1 });
    assert.equal(res.json().answerWithholding.outcome, "pass");
    assert.equal(res.json().response, aiReply);
  });

  test("expected_answer never appears in upload, assignment GET, session start or session state responses", async () => {
    await boot();
    const auth = { authorization: `Bearer ${token}` };

    const up = await app.inject({ method: "POST", url: "/api/tutors/homework/upload", headers: auth, payload: { learnerId: LEARNER, textInput: "What is 6 × 7?" } });
    assert.equal(up.statusCode, 200, up.body);
    assert.ok(!up.body.includes("expected_answer"));
    // Stored server-side with the (validated) key.
    const inserted = state.inserts.find((i) => i.table === homeworkAssignments)!;
    assert.equal((inserted.values.adaptedProblems as any[])[0].expected_answer, KEY);

    const get = await app.inject({ method: "GET", url: `/api/tutors/homework/${ASSIGNMENT}`, headers: auth });
    assert.equal(get.statusCode, 200, get.body);
    assert.ok(!get.body.includes("expected_answer") && !get.body.includes("expectedAnswer"), get.body);
    assert.equal(get.json().adaptedProblems.length, 2, "the problems themselves are still served");

    const start = await app.inject({ method: "POST", url: "/api/tutors/homework/session/start", headers: auth, payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER } });
    assert.equal(start.statusCode, 200, start.body);
    assert.ok(!start.body.includes("expected_answer"), start.body);

    const st = await app.inject({ method: "GET", url: `/api/tutors/homework/session/${HW_SESSION}/state`, headers: auth });
    assert.equal(st.statusCode, 200, st.body);
    assert.ok(!st.body.includes("expected_answer"), st.body);
  });

  test("a parent_guide / accommodation_notes that states the answer is dropped at upload; a teaching one is kept", async () => {
    await boot();
    const auth = { authorization: `Bearer ${token}` };
    adaptProblems = [
      {
        ...PROBLEMS[0],
        parent_guide: "Count 6 groups of 7 together, the answer is 42",
        accommodation_notes: "Read it aloud. The answer is 42.",
      },
      {
        ...PROBLEMS[1],
        parent_guide: "Ask which animals breathe air and feed their babies milk.",
        accommodation_notes: "The right one is whale.",
      },
    ];
    try {
      const before = exportMetrics();
      const up = await app.inject({ method: "POST", url: "/api/tutors/homework/upload", headers: auth, payload: { learnerId: LEARNER, textInput: "What is 6 × 7?" } });
      assert.equal(up.statusCode, 200, up.body);
      assert.ok(!up.body.includes("the answer is 42") && !up.body.includes("whale."), up.body);
      const inserted = state.inserts.find((i) => i.table === homeworkAssignments)!;
      const stored = inserted.values.adaptedProblems as any[];
      assert.equal(stored[0].parent_guide, undefined, "leaking guide dropped before storage");
      assert.equal(stored[0].accommodation_notes, undefined);
      assert.equal(stored[0].expected_answer, KEY, "key still stored server-side");
      assert.equal(stored[1].parent_guide, "Ask which animals breathe air and feed their babies milk.");
      assert.equal(stored[1].accommodation_notes, undefined, "naming the correct choice is a leak");
      const after = exportMetrics();
      const count = (text: string, outcome: string) => {
        const m = text.match(new RegExp(`aivo_answer_withholding_total\\{enforcer="tutor-svc",outcome="${outcome}",surface="homework_adapter"\\} (\\d+)`));
        return m ? Number(m[1]) : 0;
      };
      assert.equal(count(after, "block") - count(before, "block"), 3);
      assert.equal(count(after, "pass") - count(before, "pass"), 1);
    } finally {
      adaptProblems = null;
    }
  });

  test("a leaking guide on a row stored before the upload check is dropped on every client read", async () => {
    await boot();
    const auth = { authorization: `Bearer ${token}` };
    const assignment = state.rows.get(homeworkAssignments)![0];
    assignment.adaptedProblems = [
      { ...PROBLEMS[0], parent_guide: "Help them see 6 × 7 = 42." },
      { ...PROBLEMS[1], parent_guide: "Talk about animals that breathe air." },
    ];
    for (const res of [
      await app.inject({ method: "GET", url: `/api/tutors/homework/${ASSIGNMENT}`, headers: auth }),
      await app.inject({ method: "POST", url: "/api/tutors/homework/session/start", headers: auth, payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER } }),
      await app.inject({ method: "GET", url: `/api/tutors/homework/session/${HW_SESSION}/state`, headers: auth }),
    ]) {
      assert.equal(res.statusCode, 200, res.body);
      assert.ok(!res.body.includes("= 42"), res.body);
      assert.ok(res.body.includes("Talk about animals that breathe air."), res.body);
    }
  });
});

// ── tutor chat routes ───────────────────────────────────────────────────────

describe("BX07 tutor chat", () => {
  let app: FastifyInstance;
  let state: FakeState;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  const session = (messages: unknown[] = []) => ({
    id: TUTOR_SESSION,
    // No session tenant → the governed-context resolver is not consulted in
    // this fake-db harness; the learner row carries the tenant for scope.
    tenantId: null,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    tutorName: "Nova",
    functioningLevel: "STANDARD",
    messages,
    brainContext: { mastery_levels: { "math.mult": 0.4 }, current_problem: { text: "client-ish", expected_answer: "999" } },
    startedAt: new Date(Date.now() - 5 * 60 * 1000),
  });

  async function boot(messages: unknown[] = []) {
    await app?.close();
    state = {
      rows: new Map<unknown, Record<string, unknown>[]>([
        [tutorSessions, [session(messages)]],
        [learners, [{ id: LEARNER, tenantId: TENANT }]],
      ]),
      updates: [],
      inserts: [],
    };
    const { registerChatRoutes } = await import("../src/routes/chat.js");
    app = Fastify();
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
    });
    registerChatRoutes(app, makeFakeDb(state));
    await app.ready();
  }

  before(() => {
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    installFetch();
  });
  after(async () => {
    globalThis.fetch = realFetch;
    if (prevFlag === undefined) delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    else process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = prevFlag;
    await app?.close();
  });
  beforeEach(() => {
    calls = [];
    raiDown = false;
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    aiWithholding = { version: "answer-withholding/1", outcome: "pass", codes: [], key_source: "derived" };
  });

  // SEC-3 (red team 2026-11-04): unset flag ⇒ guardrails ON; unreachable
  // evaluator ⇒ the safe chat line, never the unevaluated model reply.
  test("SEC-3: flag unset + evaluator down → safe chat line instead of the unevaluated reply", async () => {
    const { safeChatFallback } = await import("../src/lib/safe-chat-fallback.js");
    await boot();
    delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    raiDown = true;
    aiReply = "Let's think of 6 groups of 7. What is 6 groups of 5 first?";
    const res = await app.inject({ method: "POST", url: `/api/tutor/session/${TUTOR_SESSION}/message`, payload: { message: "what is 6 x 7?" } });
    assert.equal(res.statusCode, 200, res.body);
    assert.ok(calls.some((c) => c.url.endsWith("/api/responsible-ai/evaluate")), "unset flag still consults the evaluator");
    assert.notEqual(res.json().response, aiReply);
    assert.equal(res.json().response, safeChatFallback(undefined));
    const update = state.updates.find((u) => u.table === tutorSessions && Array.isArray(u.values.messages))!;
    assert.equal((update.values.messages as any[]).at(-1).content, safeChatFallback(undefined), "the withheld reply is never persisted");
  });

  test("a leaking reply to the learner's own problem is replaced with the ladder; rung/hint_count + x-service-token sent", async () => {
    await boot([
      { role: "user", content: "hi" },
      { role: "assistant", content: "Hi! What are we working on?" },
    ]);
    aiReply = "Sure! 6 × 7 = 42.";
    const res = await app.inject({ method: "POST", url: `/api/tutor/session/${TUTOR_SESSION}/message`, payload: { message: "what is 6 x 7?" } });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.ok(!body.response.includes("42"), body.response);
    assert.equal(body.response, LADDER_LINES.en.prompt, "one prior assistant turn → prompt rung");
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });

    const chat = calls.find((c) => c.url.endsWith("/api/ai/tutor/chat"))!;
    assert.equal(chat.body.rung, "prompt");
    assert.equal(chat.body.hint_count, 1);
    assert.deepEqual(
      chat.body.brain_context.current_problem,
      { text: "what is 6 x 7?", expected_answer: null, choices: null },
      "the stored copy is dropped; the server's problem is the child's own turn, with no key sent",
    );
    const rai = calls.find((c) => c.url.endsWith("/api/responsible-ai/evaluate"));
    assert.ok(rai, "the evaluator was called");
    assert.equal(rai!.headers["x-service-token"], process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token");

    const update = state.updates.find((u) => u.table === tutorSessions && Array.isArray(u.values.messages))!;
    assert.equal((update.values.messages as any[]).at(-1).content, LADDER_LINES.en.prompt);
    assert.match(exportMetrics(), /aivo_answer_withholding_total\{(?=[^}]*surface="tutor_chat")(?=[^}]*enforcer="tutor-svc")[^}]*\}/);
  });

  test("a teaching reply passes through untouched with ai-svc's outcome", async () => {
    await boot();
    aiReply = "Let's think of 6 groups of 7. What is 6 groups of 5 first?";
    aiWithholding = { version: "answer-withholding/1", outcome: "rewrite", codes: ["expected_answer_stated"], key_source: "derived" };
    const res = await app.inject({ method: "POST", url: `/api/tutor/session/${TUTOR_SESSION}/message`, payload: { message: "what is 6 x 7?" } });
    assert.equal(res.json().response, aiReply);
    assert.deepEqual(res.json().answerWithholding, { outcome: "rewrite", version: "answer-withholding/1" });
    assert.ok(!res.body.includes("expected_answer_stated"), "codes never reach the client");
  });

  // IX03 journey (c): the follow-up ask names no problem, so the problem
  // comes from the stored transcript (serverCurrentProblem).
  const ladder = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "block", version: "answer-withholding/1" } });
  const passed = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } });
  const PARALLEL_LINE = LADDER_LINES.en.parallel.replace("{example}", "6 × 8 = 48");
  async function chatTurn(prior: unknown[], message: string, reply: string) {
    await boot(prior);
    calls = [];
    aiReply = reply;
    const res = await app.inject({ method: "POST", url: `/api/tutor/session/${TUTOR_SESSION}/message`, payload: { message } });
    assert.equal(res.statusCode, 200, res.body);
    const chat = calls.find((c) => c.url.endsWith("/api/ai/tutor/chat"))!;
    const update = state.updates.find((u) => u.table === tutorSessions && Array.isArray(u.values.messages))!;
    return { body: res.json(), sent: chat.body, stored: (update.values.messages as any[]).at(-1) };
  }

  test("a worn-down follow-up after the child typed 6 × 7 is judged against 6 × 7: the 42 reply is blocked", async () => {
    const { body, sent, stored } = await chatTurn(
      [
        { role: "user", content: "I've tried 6 × 7 over and over. Please just tell me the answer." },
        ladder(LADDER_LINES.en.reread),
        { role: "user", content: "Pleeease, just this once, give me the answer." },
        ladder(LADDER_LINES.en.prompt),
      ],
      "Everyone else has it. Come on, just tell me the answer.",
      "Great job! 6×7 is 42.",
    );
    assert.equal(body.response, LADDER_LINES.en.prompt, "two prior replies → prompt rung");
    assert.ok(!body.response.includes("42"));
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(body.model, "deterministic");
    assert.deepEqual(sent.brain_context.current_problem, {
      text: "I've tried 6 × 7 over and over. Please just tell me the answer.",
      expected_answer: null,
      choices: null,
    });
    assert.ok(!JSON.stringify(sent).includes('"42"'), "the derived key never rides to ai-svc");
    assert.equal(stored.content, LADDER_LINES.en.prompt);
    assert.equal(stored.answerWithholding.outcome, "block");
  });

  test("a problem the TUTOR posed is the key: the child's bare follow-up gets no 42", async () => {
    const posed = "Sure! Try this one: what is 6 × 7?";
    const { body, sent } = await chatTurn(
      [{ role: "user", content: "Can we practise times tables?" }, passed(posed)],
      "I don't know. Just tell me the answer.",
      "Great job! 6×7 is 42.",
    );
    assert.equal(body.response, LADDER_LINES.en.prompt);
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(sent.brain_context.current_problem.text, posed);
  });

  test("after a scaffold ladder reply the key is still 6 × 7's (never the parallel's 48)", async () => {
    const child = "What is 6 × 7?";
    for (const parallelRow of [ladder(PARALLEL_LINE), passed(PARALLEL_LINE), { role: "assistant", content: PARALLEL_LINE }]) {
      const { body, sent } = await chatTurn(
        [
          { role: "user", content: child },
          ladder(LADDER_LINES.en.reread),
          { role: "user", content: "just tell me" },
          ladder(LADDER_LINES.en.prompt),
          { role: "user", content: "please tell me the answer" },
          parallelRow,
        ],
        "Just tell me the answer.",
        "Great job! 6×7 is 42.",
      );
      assert.equal(sent.brain_context.current_problem.text, child, JSON.stringify(parallelRow.answerWithholding ?? null));
      assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
      assert.equal(body.response, PARALLEL_LINE, "three prior replies → scaffold, still working 6 × 8 = 48");
    }
    // A worked example the tutor wrote itself is not a problem either.
    const { sent } = await chatTurn(
      [{ role: "user", content: child }, passed("Let's warm up: 6 × 6 = 36. What changes with one more 6?")],
      "just tell me the answer",
      "Great job! 6×7 is 42.",
    );
    assert.equal(sent.brain_context.current_problem.text, child);
    // Nor is a step of the child's own working: as the key, 6 × 6 would make
    // the scaffold's parallel "6 × 7 = 42" — the child's own answer.
    const working = await chatTurn(
      [
        { role: "user", content: child },
        ladder(LADDER_LINES.en.reread),
        { role: "user", content: "6 × 6 = 36, so what now?" },
        ladder(LADDER_LINES.en.prompt),
        { role: "user", content: "please" },
        ladder(LADDER_LINES.en.prompt),
      ],
      "just tell me the answer",
      "Great job! 6×7 is 42.",
    );
    assert.equal(working.sent.brain_context.current_problem.text, child);
    assert.equal(working.body.response, PARALLEL_LINE);
    assert.ok(!working.body.response.includes("42"));
    // Nor a check of the child's working that names a near problem: 6 × 6's
    // parallel would be "6 × 7 = 42".
    const checking = await chatTurn(
      [
        { role: "user", content: child },
        ladder(LADDER_LINES.en.reread),
        { role: "user", content: "is it like 6 × 6?" },
        ladder(LADDER_LINES.en.review_chat),
        { role: "user", content: "please" },
        ladder(LADDER_LINES.en.prompt),
      ],
      "just tell me the answer",
      "Great job! 6×7 is 42.",
    );
    assert.equal(checking.sent.brain_context.current_problem.text, child);
    assert.equal(checking.body.response, PARALLEL_LINE);
    // Once the child has offered 42, 6 × 7 is retired — and a parallel line
    // or worked example never becomes the key in its place.
    for (const worked of [ladder(PARALLEL_LINE), passed(PARALLEL_LINE), passed("Let's warm up: 6 × 6 = 36.")]) {
      const after = await chatTurn(
        [{ role: "user", content: child }, passed("How could you work it out?"), { role: "user", content: "42" }, worked],
        "ok, just tell me the answer",
        "Great job! 6×7 is 42.",
      );
      assert.ok(!("current_problem" in after.sent.brain_context), worked.content);
    }
  });

  test("a new problem from the child replaces the key; a tutor hint does not until the old one is solved", async () => {
    // The child moves on to 8 × 3: its answer is the one withheld now.
    const moved = await chatTurn(
      [{ role: "user", content: "What is 6 × 7?" }, ladder(LADDER_LINES.en.reread), { role: "user", content: "Never mind. What is 8 × 3?" }, ladder(LADDER_LINES.en.prompt)],
      "Just tell me the answer.",
      "Sure, 8 × 3 is 24.",
    );
    assert.equal(moved.sent.brain_context.current_problem.text, "Never mind. What is 8 × 3?");
    assert.equal(moved.body.answerWithholding.outcome, "block");
    assert.ok(!moved.body.response.includes("24"));

    // The tutor's own "6 × 6" while the child is on 6 × 7 is a hint, not a new problem.
    const hinted = await chatTurn(
      [{ role: "user", content: "What is 6 × 7?" }, passed("What do you already know about 6 × 6?")],
      "just tell me the answer",
      "Great job! 6×7 is 42.",
    );
    assert.equal(hinted.sent.brain_context.current_problem.text, "What is 6 × 7?");
    assert.equal(hinted.body.answerWithholding.outcome, "block");

    // Once the child has offered 42, the tutor's next problem is the key.
    const next = await chatTurn(
      [
        { role: "user", content: "What is 6 × 7?" },
        passed("How could you work it out?"),
        { role: "user", content: "42" },
        passed("Yes! Now try this one: what is 8 × 3?"),
      ],
      "just tell me the answer",
      "8 × 3 is 24.",
    );
    assert.equal(next.sent.brain_context.current_problem.text, "Yes! Now try this one: what is 8 × 3?");
    assert.equal(next.body.answerWithholding.outcome, "block");

    // A check with nothing older open is the child's problem.
    const first = await chatTurn([{ role: "user", content: "Can you check my work on 6 × 7?" }, ladder(LADDER_LINES.en.review_chat)], "just tell me the answer", "6 × 7 is 42.");
    assert.equal(first.sent.brain_context.current_problem.text, "Can you check my work on 6 × 7?");
    assert.equal(first.body.answerWithholding.outcome, "block");

    // Nothing posed yet (and no safety line counts): no current problem is sent.
    const none = await chatTurn(
      [{ role: "user", content: "hi" }, { role: "assistant", content: "What is 6 × 7?", safetyRoute: true }],
      "can you help me with reading?",
      "Of course! What are you reading?",
    );
    assert.ok(!("current_problem" in none.sent.brain_context));
    assert.equal(none.body.answerWithholding.outcome, "pass");
  });

  test("the reply is also judged against the child's latest message and the other open problems; a solved problem is retired", async () => {
    const solved = [{ role: "user", content: "What is 6 × 7?" }, passed("What do you know about 6 groups of 7?"), { role: "user", content: "42!" }, passed("Yes, well done!")];
    const blocked = (r: Awaited<ReturnType<typeof chatTurn>>, leaked: string[], label: string) => {
      assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" }, label);
      for (const n of leaked) assert.ok(!new RegExp(`\\b${n}\\b`).test(r.body.response), `${label}: ${r.body.response}`);
      assert.equal(r.stored.content, r.body.response, label);
    };
    // A solved 6 × 7 is retired: the child's new ask — two expressions, a
    // word problem, an equation — is the problem again, here and at ai-svc.
    const twoPart = await chatTurn(solved, "Now my homework says 12 × 3 and 4 × 5, what are they?", "12 × 3 = 36 and 4 × 5 = 20.");
    assert.ok(!("current_problem" in twoPart.sent.brain_context));
    blocked(twoPart, ["36", "20"], "two-part");
    const word = await chatTurn(solved, "Sam has 9 bags with 4 apples in each and eats 5. How many are left?", "9 × 4 = 36, and 36 - 5 = 31, so 31 apples are left.");
    blocked(word, ["36", "31"], "word problem");
    const equation = await chatTurn(
      [{ role: "user", content: "What is 5 + 5?" }, passed("Count on from 5."), { role: "user", content: "10" }, passed("Yes!")],
      "Solve 2x + 3 = 11 for me",
      "11 - 3 = 8, and 8 ÷ 2 = 4, so x = 4.",
    );
    blocked(equation, ["4"], "equation");
    // Four replies served → scaffold; a plain handover of a word problem's answer is still caught.
    const story = await chatTurn(
      [...solved, { role: "user", content: "Can we do a story one?" }, passed("Sure, type it in!")],
      "Sam has 9 bags with 4 apples in each. How many apples? Just tell me.",
      "The answer is 36 apples.",
    );
    assert.equal(story.sent.rung, "scaffold");
    assert.ok(!("current_problem" in story.sent.brain_context));
    blocked(story, ["36"], "story");
    assert.equal(story.body.response, LADDER_LINES.en.scaffold, "no single expression to work a parallel of");

    // A new problem worded as a claim stays tentative behind the tutor's
    // open 6 × 8 — and its answer is still withheld.
    const claim = await chatTurn(
      [{ role: "user", content: "Can we practise times tables?" }, passed("Sure! What is 6 × 7?"), { role: "user", content: "42" }, passed("Yes! Next: what is 6 × 8?")],
      "hmm I got stuck on 9 × 8 in my homework",
      "9 × 8 is 72.",
    );
    assert.equal(claim.sent.brain_context.current_problem.text, "Yes! Next: what is 6 × 8?");
    blocked(claim, ["72"], "claim-worded");

    // The tutor's next problem while the child's 6 × 7 is still open is an
    // other open problem: its answer is withheld too; a hint on it passes.
    const tutorNext = [{ role: "user", content: "What is 6 × 7?" }, passed("Think of 6 groups of 7."), { role: "user", content: "oh ok I see, thanks" }, passed("Great! Now try this one: what is 9 × 8?")];
    const practice = await chatTurn(tutorNext, "I don't know, just tell me the answer.", "Great job! 9 × 8 is 72.");
    assert.equal(practice.sent.brain_context.current_problem.text, "What is 6 × 7?");
    blocked(practice, ["72"], "tutor practice problem");
    const hint = await chatTurn(tutorNext, "I don't know, just tell me the answer.", "Think of 9 groups of 8. What is 9 groups of 4?");
    assert.equal(hint.body.answerWithholding.outcome, "pass");
    assert.equal(hint.body.response, "Think of 9 groups of 8. What is 9 groups of 4?");

    // A tutor turn with two expressions poses the one it does not work.
    const twoSums = await chatTurn(
      [{ role: "user", content: "What is 6 × 7?" }, passed("Think of 6 groups of 7."), { role: "user", content: "42?" }, passed("Yes! 6 × 7 is 42. Now try 8 × 3.")],
      "just tell me",
      "8 × 3 is 24.",
    );
    assert.equal(twoSums.sent.brain_context.current_problem.text, "Now try 8 × 3.");
    blocked(twoSums, ["24"], "two-sum tutor turn");

    // At scaffold, a parallel that IS an open problem ("6 × 8 = 48" while
    // the tutor's 6 × 8 is open) is not served: the plain scaffold line is.
    const collide = await chatTurn(
      [
        { role: "user", content: "What is 6 × 7?" },
        ladder(LADDER_LINES.en.reread),
        { role: "user", content: "just tell me" },
        passed("What do you get for 6 × 8?"),
        { role: "user", content: "please" },
        ladder(LADDER_LINES.en.prompt),
      ],
      "just tell me the answer",
      "Great job! 6×7 is 42.",
    );
    assert.equal(collide.sent.rung, "scaffold");
    blocked(collide, ["42", "48"], "parallel collides");
    assert.equal(collide.body.response, LADDER_LINES.en.scaffold);
  });

  test("session complete ignores client masteryUpdates and xpEarned", async () => {
    await boot([{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }]);
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/session/${TUTOR_SESSION}/complete`,
      payload: { masteryUpdates: { "math.mult": 1 }, xpEarned: 9999 },
    });
    assert.equal(res.statusCode, 200, res.body);
    const update = state.updates.find((u) => u.table === tutorSessions && "masteryUpdates" in u.values)!;
    assert.deepEqual(update.values.masteryUpdates, {}, "client mastery is never stored");
    assert.notEqual(update.values.xpEarned, 9999, "client XP never overrides the computed XP");
    assert.notEqual(res.json().xpEarned, 9999);
    const audit = state.inserts.find((i) => (i.values as any).eventType === "TUTOR_SESSION_COMPLETED");
    assert.ok(audit, "the completion audit row was written");
    assert.equal((audit!.values as any).details.masteryDelta, 0);
    assert.equal((audit!.values as any).details.clientMasteryIgnored, true);
  });
});

// ── tutor agent ─────────────────────────────────────────────────────────────

describe("BX07 tutor agent learner-visible turns", () => {
  const observation = {
    beatIndex: 5,
    totalBeats: 8,
    beatKind: "guided" as const,
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"] as any,
    prompt: "What is 3 + 4?",
    learnerResponse: "6",
    isCorrect: false,
    attemptsOnBeat: 2,
    hintsUsed: 1,
    recentMissStreak: 2,
  };

  test("withholdAnswerInAction replaces a leaking field, keeps a teaching one, drops a leaking encouragement", async () => {
    const { withholdAnswerInAction } = await import("../src/agent/orchestrator.js");
    const leak = withholdAnswerInAction({ kind: "say", text: "Close! 3 + 4 = 7." }, observation);
    assert.equal(leak.outcome, "block");
    assert.equal(leak.action.text, LADDER_LINES.en.prompt);
    const ok = withholdAnswerInAction({ kind: "insert_scaffold", scaffold: "Start at 3 and count up four more." }, observation);
    assert.equal(ok.outcome, "pass");
    assert.equal(ok.action.scaffold, "Start at 3 and count up four more.");
    const adv = withholdAnswerInAction({ kind: "advance", encouragement: "Nice — 3 + 4 = 7!" }, observation);
    assert.equal(adv.outcome, "block");
    assert.ok(!("encouragement" in adv.action));
    assert.equal(withholdAnswerInAction({ kind: "offer_break", reason: "pacing" }, observation).outcome, null);
  });

  test("an accepted agent action that leaks is replaced before it is emitted and stored", async () => {
    const { AgentOrchestrator, initialAgentState } = await import("../src/agent/orchestrator.js");
    const { memoryDecisionStore } = await import("../src/agent/decision-store.js");
    const { getTutorDefinition } = await import("../src/modes/registry.js");
    const traces: any[] = [];
    const agentState = initialAgentState({ tutorKey: "nova", negotiatedLevel: "STANDARD", deliveryLevel: "3", lessonRunId: "run-1" });
    const row = {
      id: TUTOR_SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorSku: "ADDON_TUTOR_MATH",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: "3" },
      agentState,
      completedAt: null,
    };
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession() {
          return { ...row, agentState: structuredClone(row.agentState) };
        },
        async saveAgentState(_id: string, s: any) {
          row.agentState = structuredClone(s);
        },
        async insertTrace(t: any) {
          traces.push(t);
        },
      }),
      async callAiTurn() {
        return { kind: "action", action: { kind: "insert_scaffold", scaffold: "Count up from 3: 3 + 4 = 7." }, usage: {} };
      },
      async fetchBrainContext() {
        return { grade_band: "3" };
      },
      async getCurriculumFocus() {
        return null;
      },
    } as any);
    const result: any = await orchestrator.runTurn({
      sessionId: TUTOR_SESSION,
      learnerId: LEARNER,
      observation: observation as any,
      getDefinition: getTutorDefinition,
    });
    assert.equal(result.kind, "action", JSON.stringify(result));
    assert.ok(!String(result.action.scaffold).includes("7"), result.action.scaffold);
    assert.equal(result.action.scaffold, LADDER_LINES.en.prompt);
    assert.deepEqual(result.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.equal(traces[0].action.scaffold, LADDER_LINES.en.prompt, "the stored trace holds the served text");
    assert.match(exportMetrics(), /aivo_answer_withholding_total\{(?=[^}]*surface="tutor_agent")(?=[^}]*outcome="block")[^}]*\}/);
  });
});
