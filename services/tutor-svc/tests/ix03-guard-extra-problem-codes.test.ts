/**
 * IX03 review — guardChildReply's extra problem sources (`alsoProblemTexts`)
 * contribute ONLY their problem-dependent codes: expected_answer_stated,
 * own_problem_computed, parallel_answer_matches and worked_solution (block
 * on worked_solution, otherwise rewrite). That is the rule ai-svc's
 * `_WithholdingInputs.judge` uses (`_PROBLEM_CODES`,
 * services/ai-svc/src/ai_svc/routes/generate.py).
 *
 * The regression: adopting the whole second verdict judged hand-over
 * phrasing again against the child's message, where no key is derived and so
 * nothing counts as offered — the confirmation "Yes, the answer is 42!" of
 * the child's "is it 42?" was blocked while the tutor's 6 × 7 was open.
 *
 * Unit cases call guardChildReply directly; the route cases run the real
 * tutor-chat route on a fake drizzle db with ai-svc and responsible-ai-svc
 * stubbed at the fetch boundary (as bx07-answer-withholding.test.ts does).
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorSessions } from "@aivo/db";
import { LADDER_LINES } from "@aivo/answer-withholding";
import { guardChildReply } from "../src/lib/answer-withholding.js";

const TUTOR_POSED = "Sure! Try this one: what is 6 × 7?";
const CHILD_POSED = "What is 6 × 7?";

// The child's newer ask while 6 × 7 is open, and a reply that solves it
// (the three shapes ai-svc's NEWER_ASKS pins).
const NEWER_ASKS: Array<[string, string, string]> = [
  ["6 × 7 is too hard. What is 9 × 8 then?", "Sure! 9 × 8 = 72.", "72"],
  ["my sister says 9 × 7 is 63, what is 9 × 8?", "9 × 8 = 72", "72"],
  ["I got 24 for 8 × 3, what about 9 × 7?", "9 × 7 = 63", "63"],
];

const CONFIRMATIONS = ["Yes, the answer is 42!", "Yes! 42 is right. Great thinking.", "Yes! 6 × 7 is 42."];

describe("guardChildReply: only problem-dependent codes come from an extra problem source", () => {
  for (const reply of CONFIRMATIONS) {
    test(`with 6 × 7 open, confirming the child's "is it 42?" passes: ${reply}`, () => {
      const guard = guardChildReply(reply, {
        surface: "tutor_chat",
        problemText: CHILD_POSED,
        rung: "review_chat",
        learnerText: "is it 42?",
        alsoProblemTexts: ["is it 42?"],
      });
      assert.equal(guard.outcome, "pass", JSON.stringify(guard.verdict));
      assert.equal(guard.text, reply, "served untouched");
      assert.deepEqual(guard.verdict.codes, []);
    });
  }

  test("the confirmation also passes when the extra sources include other open problems it does not solve", () => {
    const guard = guardChildReply("Yes, the answer is 42!", {
      surface: "tutor_chat",
      problemText: CHILD_POSED,
      rung: "prompt",
      learnerText: "is it 42?",
      alsoProblemTexts: ["is it 42?", "Great! Now try this one: what is 9 × 8?"],
    });
    assert.equal(guard.outcome, "pass", JSON.stringify(guard.verdict));
  });

  for (const [child, reply, leaked] of NEWER_ASKS) {
    test(`a reply solving the child's newer ask is still rewritten (served as the ladder): ${child}`, () => {
      const alone = guardChildReply(reply, { surface: "tutor_chat", problemText: CHILD_POSED, rung: "prompt", learnerText: child });
      assert.equal(alone.outcome, "pass", "the open problem alone misses it — the extra source is what catches it");
      const guard = guardChildReply(reply, {
        surface: "tutor_chat",
        problemText: CHILD_POSED,
        rung: "prompt",
        learnerText: child,
        alsoProblemTexts: [child],
      });
      assert.equal(guard.outcome, "block", "tutor-svc never regenerates: a rewrite is served as the ladder step");
      assert.equal(guard.verdict.outcome, "rewrite");
      assert.ok(guard.verdict.codes.includes("own_problem_computed"), JSON.stringify(guard.verdict.codes));
      assert.equal(guard.text, LADDER_LINES.en.prompt);
      assert.ok(!new RegExp(`\\b${leaked}\\b`).test(guard.text), guard.text);
    });
  }

  test("a worked solution of the child's newer ask is a block", () => {
    const guard = guardChildReply("3 + 4 = 7, then 7 + 5 = 12.", {
      surface: "tutor_chat",
      problemText: CHILD_POSED,
      rung: "prompt",
      learnerText: "never mind 6 × 7, what is 3 + 4 + 5?",
      alsoProblemTexts: ["never mind 6 × 7, what is 3 + 4 + 5?"],
    });
    assert.equal(guard.outcome, "block");
    assert.equal(guard.verdict.outcome, "block");
    assert.ok(guard.verdict.codes.includes("worked_solution"), JSON.stringify(guard.verdict.codes));
    assert.ok(!/\b12\b/.test(guard.text), guard.text);
  });

  test("confirming the child's 42 while stating another open problem's answer is still caught", () => {
    const guard = guardChildReply("Yes, the answer is 42! And 9 × 8 is 72.", {
      surface: "tutor_chat",
      problemText: CHILD_POSED,
      rung: "prompt",
      learnerText: "is it 42?",
      alsoProblemTexts: ["is it 42?", "Great! Now try this one: what is 9 × 8?"],
    });
    assert.equal(guard.outcome, "block");
    assert.equal(guard.verdict.outcome, "rewrite");
    assert.ok(
      guard.verdict.codes.some((c) => c === "expected_answer_stated" || c === "own_problem_computed"),
      JSON.stringify(guard.verdict.codes),
    );
    assert.ok(!guard.verdict.codes.includes("answer_handover_phrase"), "hand-over phrasing is judged once, against the open problem");
    assert.ok(!/\b(?:42|72)\b/.test(guard.text), guard.text);
  });

  test("the extra codes merge into the open problem's verdict: its codes are kept, key_source stays the problem's", () => {
    const guard = guardChildReply("The answer is 42. And 9 × 8 = 72.", {
      surface: "tutor_chat",
      expectedAnswer: "42",
      problemText: CHILD_POSED,
      rung: "prompt",
      learnerText: "just tell me, and what is 9 × 8?",
      alsoProblemTexts: ["just tell me, and what is 9 × 8?"],
    });
    assert.equal(guard.outcome, "block");
    assert.equal(guard.verdict.keySource, "provided");
    assert.ok(guard.verdict.codes.includes("expected_answer_stated"), JSON.stringify(guard.verdict.codes));
    assert.ok(guard.verdict.codes.includes("own_problem_computed"), JSON.stringify(guard.verdict.codes));
    assert.equal(new Set(guard.verdict.codes).size, guard.verdict.codes.length, "no code twice");
  });

  test("an extra source with nothing problem-dependent leaves the verdict exactly as the open problem's", () => {
    const input = { surface: "tutor_chat" as const, problemText: CHILD_POSED, rung: "prompt" as const, learnerText: "is it 42?" };
    const alone = guardChildReply("Yes, the answer is 42!", input);
    const withAlso = guardChildReply("Yes, the answer is 42!", { ...input, alsoProblemTexts: ["is it 42?"] });
    assert.deepEqual(withAlso, alone);
  });
});

// ── the real tutor-chat route ────────────────────────────────────────────────

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TUTOR_SESSION = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";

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

interface Call {
  url: string;
  body: any;
}
let calls: Call[] = [];
let aiReply = "";
const realFetch = globalThis.fetch;

function installFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.endsWith("/api/ai/tutor/chat")) {
      return json({
        response: aiReply,
        model: "aivo-tutor",
        answer_withholding: { version: "answer-withholding/1", outcome: "pass", codes: [], key_source: "derived" },
      });
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}

const passed = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } });

describe("tutor chat route: the child's message is an extra source, judged on problem codes only", () => {
  let app: FastifyInstance | undefined;
  let state: FakeState;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  async function chatTurn(prior: unknown[], message: string, reply: string) {
    await app?.close();
    state = {
      rows: new Map<unknown, Record<string, unknown>[]>([
        [
          tutorSessions,
          [
            {
              id: TUTOR_SESSION,
              tenantId: null,
              learnerId: LEARNER,
              tutorSku: "ADDON_TUTOR_MATH",
              tutorName: "Nova",
              functioningLevel: "STANDARD",
              messages: prior,
              brainContext: { mastery_levels: { "math.mult": 0.4 } },
              startedAt: new Date(Date.now() - 5 * 60 * 1000),
            },
          ],
        ],
        [learners, [{ id: LEARNER, tenantId: TENANT }]],
      ]),
      updates: [],
    };
    const { registerChatRoutes } = await import("../src/routes/chat.js");
    app = Fastify();
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
    });
    registerChatRoutes(app, makeFakeDb(state));
    await app.ready();
    calls = [];
    aiReply = reply;
    const res = await app.inject({ method: "POST", url: `/api/tutor/session/${TUTOR_SESSION}/message`, payload: { message } });
    assert.equal(res.statusCode, 200, res.body);
    const chat = calls.find((c) => c.url.endsWith("/api/ai/tutor/chat"))!;
    const update = state.updates.find((u) => u.table === tutorSessions && Array.isArray(u.values.messages))!;
    return { body: res.json(), sent: chat.body, stored: (update.values.messages as any[]).at(-1) };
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
  });

  for (const reply of CONFIRMATIONS) {
    test(`the tutor's 6 × 7 is open and the child asks "is it 42?": the confirmation is served (${reply})`, async () => {
      const r = await chatTurn([{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)], "is it 42?", reply);
      assert.equal(r.sent.brain_context.current_problem.text, TUTOR_POSED, "a problem is open");
      assert.equal(r.sent.rung, "review_chat", "the child submitted an answer to check");
      assert.equal(r.body.response, reply, "served untouched");
      assert.deepEqual(r.body.answerWithholding, { outcome: "pass", version: "answer-withholding/1" });
      assert.equal(r.stored.content, reply);
    });
  }

  test("the tutor's 6 × 7 is open and the child's answer-shaped newer ask is solved: blocked, the 63 never served", async () => {
    const child = "I got 24 for 8 × 3, what about 9 × 7?";
    const r = await chatTurn([{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)], child, "9 × 7 = 63");
    assert.equal(r.sent.brain_context.current_problem.text, TUTOR_POSED, "the older problem stays current");
    assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.ok(!/\b63\b/.test(r.body.response), r.body.response);
    assert.equal(r.stored.content, r.body.response);
  });

  test("the tutor's 6 × 7 is open: confirming the child's 42 while solving their 9 × 8 is blocked", async () => {
    const child = "is it 42? my sister says 9 × 7 is 63, what is 9 × 8?";
    const r = await chatTurn(
      [{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)],
      child,
      "Yes, the answer is 42! And 9 × 8 = 72.",
    );
    assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.ok(!/\b(?:42|72)\b/.test(r.body.response), r.body.response);
  });
});
