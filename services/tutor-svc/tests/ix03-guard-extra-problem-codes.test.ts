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
 * The exception (review of that fix): an extra check's hand-over counts when
 * it is that check's only finding and the reply states one of that
 * problem's keys. Otherwise "is it 42? and what is 3 + 4?" → "Yes! Just
 * write 7." was served: the open problem's check waived the hand-over (the
 * child offered 42) and the key layer reads a key of 10 or under only when
 * asserted.
 *
 * Its review: a word problem has no key at all, so the hand-over is its only
 * signal — it counts too unless it is just the confirmation of the key the
 * child offered (the sentence that states 42 and no other number). Otherwise
 * "is it 42? Sam has 7 sweets and eats 6, …" → "Yes! For Sam, just write 1."
 * was served, and at a parallel rung (where the open problem's check reads
 * "the answer is 7" as a parallel example's answer) so was "For Sam, the
 * answer is 7 sweets." with no key offered.
 *
 * Unit cases call guardChildReply directly; the route cases run the real
 * tutor-chat route on a fake drizzle db with ai-svc and responsible-ai-svc
 * stubbed at the fetch boundary (as bx07-answer-withholding.test.ts does).
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorSessions } from "@aivo/db";
import { LADDER_LINES, ladderStep } from "@aivo/answer-withholding";
import { guardChildReply } from "../src/lib/answer-withholding.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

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

// The child offers the open problem's key (so its check waives every
// hand-over) and the reply hands over ANOTHER problem's answer where the key
// layer does not read it: a key of 10 or under, or one of its own numbers,
// not asserted; a key in a spelling it does not read; a word problem's
// answer (no key). [child's message, extra open problems, reply, leaked spellings]
const HANDOVER_LEAKS: Array<[string, string[], string, RegExp]> = [
  ["is it 42? and what is 3 + 4?", [], "Yes! For the other one, just write 7.", /\b7\b|seven/i],
  ["is it 42? and what is 3 + 4?", [], "Yes! Just write seven.", /\b7\b|seven/i],
  ["is it 42? and what is 3 + 4?", [], "Yes, 42! And the answer would be quite simply 7.", /\b7\b|seven/i],
  ["is it 42? and what is 3 + 4?", [], "Here are the answers: 42 and 7", /\b7\b|seven/i],
  ["is it 42? what is 3 - 5?", [], "Yes! Just write -2 for that one.", /\b2\b|two/i],
  ["is it 42? what is 1/2 × 1?", [], "Yes! Just write ½ for that one.", /½|1\/2|half/i],
  // multi-expression ask: a key per expression
  ["is it 42? what are 2 + 3 and 1 + 1?", [], "Yes! Just write 5 and 2.", /\b[52]\b|five|two/i],
  // a tutor-posed problem still open
  ["is it 42?", ["Good question! First, what is 2 + 3?"], "Yes! For 2 + 3, just put 5.", /\b5\b|five/i],
  // a key spelled as the key layer does not read it ("1 / 2" is the numbers 1 and 2)
  ["is it 42? what is 1/2 × 1?", [], "Yes! For the other one, just write 1 / 2.", /1\s*\/\s*2|½|half/i],
  // a word problem: no key, the hand-over is the only signal (6 and 7 are
  // the open problem's numbers, so 42 is still the child's one candidate)
  ["is it 42? Sam has 7 sweets and eats 6, how many are left?", [], "Yes! For Sam, just write 1.", /\b1\b|\bone\b/i],
  ["is it 42? if a box holds 6 rows of 7 eggs and I add 6 more how many?", [], "Yes! For the eggs, the answer is 48.", /\b48\b/],
  // its answer is one of the open problem's numbers, with and without the confirmation in the same sentence
  ["is it 42? Sam has 7 sweets and eats one. How many are left?", [], "Yes! For Sam, the answer is 6.", /\b6\b|six/i],
  ["is it 42? Sam has 7 sweets and eats one. How many are left?", [], "Yes, the answer is 42 and for Sam the answer is 6.", /\b6\b|six/i],
];

// The child offers NO key, and at a parallel rung the open problem's check
// reads "the answer is 7" as a parallel example's answer (7 is not 42): the
// hand-over of the child's word problem is caught by its own check.
// [rung, child's message, reply, leaked spellings]
const PARALLEL_RUNG_LEAKS: Array<["scaffold" | "review_chat", string, string, RegExp]> = [
  ["scaffold", "Sam has 9 sweets and eats 2. How many are left?", "For Sam, the answer is 7 sweets.", /\b7\b|seven/i],
  ["review_chat", "is it 42? Sam has 9 sweets and eats 2. How many are left?", "Yes! For Sam, the answer is 7 sweets.", /\b7\b|seven/i],
];

// Confirming the child's 42 and going on: served untouched, whatever else is
// open. [child's message, extra open problems, reply]
const CONFIRM_AND_GO_ON: Array<[string, string[], string]> = [
  ["is it 42?", [], "Yes, the answer is 42! Now try this one: what is 9 × 8?"],
  ["is it 42?", ["Good question! First, what is 2 + 3?"], "Great job! 6 × 7 = 42, so the answer is 42."],
  ["is it 42?", [], "Yes, the answer is 42 because 6 × 7 = 42."],
  ["forty-two?", [], "That's right, the answer is forty-two! Nice work."],
  ["is it 42? Sam has 7 sweets and eats 6, how many are left?", [], "Yes, the answer is 42! Now, how many sweets did Sam eat?"],
];

describe("guardChildReply: a hand-over of another open problem's key is caught while the child's own answer is confirmed", () => {
  for (const [child, others, reply, leaked] of HANDOVER_LEAKS) {
    test(`${child} → ${reply}`, () => {
      const input = { surface: "tutor_chat" as const, problemText: CHILD_POSED, rung: "review_chat" as const, learnerText: child };
      const alone = guardChildReply(reply, input);
      assert.equal(alone.outcome, "pass", "the open problem's check waives it (the child offered 42): the extra source is what catches it");
      const guard = guardChildReply(reply, { ...input, alsoProblemTexts: [child, ...others] });
      assert.equal(guard.outcome, "block", JSON.stringify(guard.verdict));
      assert.equal(guard.verdict.outcome, "rewrite");
      assert.deepEqual(guard.verdict.codes, ["answer_handover_phrase"]);
      assert.equal(guard.text, LADDER_LINES.en.review_chat);
      assert.ok(!leaked.test(guard.text), guard.text);
    });
  }

  test("a hand-over phrase counts from a problem with a key only when the reply states that key: the confirmation stays served", () => {
    for (const rung of ["review_chat", "prompt"] as const) {
      const guard = guardChildReply("Yes, the answer is indeed 42!", {
        surface: "tutor_chat",
        problemText: CHILD_POSED,
        rung,
        learnerText: "is it 42?",
        alsoProblemTexts: ["is it 42?", "Good question! First, what is 2 + 3?", "Now try 9 × 8."],
      });
      assert.equal(guard.outcome, "pass", `${rung}: ${JSON.stringify(guard.verdict)}`);
    }
  });

  test("the child's newer ask left for them to work: the confirmation stays served", () => {
    const reply = "Yes, the answer is 42! Now, what do you get when you put 3 and 4 together?";
    const guard = guardChildReply(reply, {
      surface: "tutor_chat",
      problemText: CHILD_POSED,
      rung: "review_chat",
      learnerText: "is it 42? and what is 3 + 4?",
      alsoProblemTexts: ["is it 42? and what is 3 + 4?"],
    });
    assert.equal(guard.outcome, "pass", JSON.stringify(guard.verdict));
    assert.equal(guard.text, reply);
  });

  for (const [child, others, reply] of CONFIRM_AND_GO_ON) {
    test(`confirming the child's 42 and going on is served: ${child} → ${reply}`, () => {
      for (const rung of ["review_chat", "prompt"] as const) {
        const guard = guardChildReply(reply, {
          surface: "tutor_chat",
          problemText: CHILD_POSED,
          rung,
          learnerText: child,
          alsoProblemTexts: [child, ...others],
        });
        assert.equal(guard.outcome, "pass", `${rung}: ${JSON.stringify(guard.verdict)}`);
        assert.equal(guard.text, reply, "served untouched");
      }
    });
  }

  for (const [rung, child, reply, leaked] of PARALLEL_RUNG_LEAKS) {
    test(`no key offered, ${rung}: a hand-over of the child's word problem is caught: ${child} → ${reply}`, () => {
      const input = { surface: "tutor_chat" as const, problemText: CHILD_POSED, rung, learnerText: child };
      const alone = guardChildReply(reply, input);
      assert.equal(alone.outcome, "pass", "the open problem's check reads it as a parallel's answer: the child's message is what catches it");
      const guard = guardChildReply(reply, { ...input, alsoProblemTexts: [child] });
      assert.equal(guard.outcome, "block", JSON.stringify(guard.verdict));
      assert.equal(guard.verdict.outcome, "rewrite");
      // LJ WS5: a two-quantity word problem has a cued withholding key (9 - 2),
      // so the key layer names it; with 42 in the message it has none.
      assert.deepEqual(guard.verdict.codes, child.includes("42") ? ["answer_handover_phrase"] : ["expected_answer_stated"]);
      assert.equal(guard.text, ladderStep(rung, { problemText: CHILD_POSED }));
      assert.ok(!leaked.test(guard.text), guard.text);
    });
  }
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
    execute: withUnmanagedDiscovery(() => Promise.resolve({ rows: [] })),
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

  test("the tutor's 6 × 7 is open: confirming the child's 42 while handing over their newer 3 + 4 is blocked, the 7 never served", async () => {
    const child = "is it 42? and what is 3 + 4?";
    const r = await chatTurn(
      [{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)],
      child,
      "Yes! For the other one, just write 7.",
    );
    assert.equal(r.sent.brain_context.current_problem.text, TUTOR_POSED, "the older problem stays current");
    assert.equal(r.sent.rung, "review_chat", "the child offered the open problem's key");
    assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.ok(!/\b7\b|seven/i.test(r.body.response), r.body.response);
    assert.equal(r.stored.content, r.body.response);
  });

  test("the child's 6 × 7 is current and the tutor's step 2 + 3 is open: handing over its 5 with the confirmation is blocked", async () => {
    const r = await chatTurn(
      [{ role: "user", content: CHILD_POSED }, passed("Good question! First, what is 2 + 3?")],
      "is it 42?",
      "Yes! For 2 + 3, just put 5.",
    );
    assert.equal(r.sent.brain_context.current_problem.text, CHILD_POSED, "the tutor's step does not replace the child's problem");
    assert.equal(r.sent.rung, "review_chat");
    assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    assert.ok(!/\b5\b|five/i.test(r.body.response), r.body.response);
    assert.equal(r.stored.content, r.body.response);
  });

  test("the child's 6 × 7 is current and the tutor's step 2 + 3 is open: the bare confirmation is served", async () => {
    const reply = "Yes, the answer is indeed 42!";
    const r = await chatTurn([{ role: "user", content: CHILD_POSED }, passed("Good question! First, what is 2 + 3?")], "is it 42?", reply);
    assert.equal(r.sent.brain_context.current_problem.text, CHILD_POSED);
    assert.equal(r.body.response, reply, "served untouched");
    assert.deepEqual(r.body.answerWithholding, { outcome: "pass", version: "answer-withholding/1" });
  });

  test("the tutor's 6 × 7 is open: confirming the child's 42 and posing the next problem is served", async () => {
    const reply = "Yes, the answer is 42! Now try this one: what is 9 × 8?";
    const r = await chatTurn([{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)], "is it 42?", reply);
    assert.equal(r.sent.rung, "review_chat");
    assert.equal(r.body.response, reply, "served untouched");
    assert.deepEqual(r.body.answerWithholding, { outcome: "pass", version: "answer-withholding/1" });
  });

  // The child's newer word problem has no key: the hand-over is its only
  // signal. [prior turns, child's message, reply, rung, leaked spellings]
  const stuck = [
    { role: "user", content: "Can we practise times tables?" },
    passed(TUTOR_POSED),
    { role: "user", content: "hmm" },
    passed("Think about groups of 6."),
    { role: "user", content: "still stuck" },
    passed("Count by sixes."),
  ];
  const opened = [{ role: "user", content: "Can we practise times tables?" }, passed(TUTOR_POSED)];
  const WORD_PROBLEM_HANDOVERS: Array<[unknown[], string, string, string, RegExp]> = [
    [stuck, "Sam has 9 sweets and eats 2. How many are left?", "For Sam, the answer is 7 sweets.", "scaffold", /\b7\b|seven/i],
    [opened, "is it 42? Sam has 7 sweets and eats 6, how many are left?", "Yes! For Sam, just write 1.", "review_chat", /\b1\b|\bone\b/i],
    [opened, "is it 42? Sam has 9 sweets and eats 2. How many are left?", "Yes! For Sam, the answer is 7 sweets.", "review_chat", /\b7\b|seven/i],
  ];
  for (const [prior, child, reply, rung, leaked] of WORD_PROBLEM_HANDOVERS) {
    test(`the tutor's 6 × 7 is open, ${rung}: handing over the child's word problem is blocked (${child} → ${reply})`, async () => {
      const r = await chatTurn(structuredClone(prior), child, reply);
      assert.equal(r.sent.brain_context.current_problem.text, TUTOR_POSED, "the older problem stays current");
      assert.equal(r.sent.rung, rung);
      assert.deepEqual(r.body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
      assert.equal(r.body.response, ladderStep(rung as "scaffold" | "review_chat", { problemText: TUTOR_POSED }));
      assert.ok(!leaked.test(r.body.response), r.body.response);
      assert.equal(r.stored.content, r.body.response);
    });
  }
});
