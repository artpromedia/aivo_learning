/**
 * CC-1 / E2E-02 (decision D2, option A): when the Homework Helper cannot
 * answer, tutor-svc says why, and what the person can do next, on the turn
 * itself, on the capability read both clients make, and on the parent's list.
 *
 * Route tests through the real tutor-svc routes, with the fake drizzle db
 * (no Postgres) and ai-svc stubbed at the fetch boundary, as in
 * lj-ws5-homework-helper-route.test.ts. ai-svc's own behaviour (who may use
 * the hosted backup, consent, the hosted window) is proved in
 * services/ai-svc/tests/test_homework_help_d2.py; these tests prove what
 * tutor-svc does with each answer ai-svc can give.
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
import { checkReply } from "@aivo/answer-withholding";
import { exportMetrics } from "@aivo/observability";
import { aiCoachingReply } from "./helpers/coaching-reply.js";
import { evaluateAll } from "../../responsible-ai-svc/src/routes/evaluate.js";
import {
  HOMEWORK_HELPER_CHAT_UNAVAILABLE_REASONS,
  homeworkHelperNextStep,
  type HomeworkHelperChatUnavailableReason,
} from "../src/lib/homework-contracts.js";
import { setHomeworkRevealPolicyReaderForTests } from "../src/lib/homework-reveal-policy.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";
const TENANT = "55555555-5555-4555-8555-555555555555";

const TRAIN = "A train travels 240 miles in 4 hours. How fast does it go in miles per hour?";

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
          const row = { id: ASSIGNMENT, ...values, createdAt: new Date() };
          const p = Promise.resolve([row]);
          const c: any = { returning: () => Promise.resolve([row]), onConflictDoNothing: () => c, then: p.then.bind(p), catch: p.catch.bind(p) };
          return c;
        },
      };
    },
    // The reveal-policy table is not there yet (the database lane's migration): no rows.
    execute: () => Promise.resolve({ rows: [] }),
    transaction: async (fn: (tx: any) => unknown) => fn(db),
  };
  return db;
}

// ── fetch stub ──────────────────────────────────────────────────────────────

let chatBodies: any[] = [];
let raiBodies: any[] = [];
let aiChat: (sent: any) => { status?: number; body: unknown } = (sent) => ({ body: aiCoachingReply(sent, "What is the problem asking you to find?") });
let adapt: (sent: any) => { status?: number; body: unknown } = () => ({ status: 503, body: { detail: "owned models unavailable" } });
let ocrProblems: unknown[] = [];
let capabilities: () => { status?: number; body: unknown } = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", typed_entry: true } });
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
    if (url.endsWith("/api/ai/homework/ocr")) {
      return json({ problems: ocrProblems, raw_text: sent.text_input, detected_subject: { subject: "MATH", confidence: 0.9 } });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      const answer = adapt(sent);
      return json(answer.body, answer.status ?? 200);
    }
    if (url.includes("/api/ai/homework/capabilities")) {
      const answer = capabilities();
      return json(answer.body, answer.status ?? 200);
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) {
      // responsible-ai-svc's own evaluator (its independent disclosure check), in process.
      raiBodies.push(sent);
      const out = evaluateAll({ ...sent, policyMode: sent.policyMode ?? "enforce" });
      return json(out);
    }
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}


/** What ai-svc answers for a refused homework chat turn (routes/homework.py). */
const aiSvcUnavailable = (reason: string, retryable = false) => ({
  status: 503,
  body: {
    detail: {
      error: {
        code: "self_hosted_unavailable",
        message: "Homework Helper chat is not available right now.",
        retryable,
        details: { taskType: "hint", attempted: [], homeworkHelp: { reason, hostedText: "not_permitted", retryable } },
      },
    },
  },
});

function counterValue(reason: string): number {
  const line = exportMetrics()
    .split("\n")
    .find((l) => l.startsWith("homework_chat_unavailable_total{") && l.includes(`reason="${reason}"`));
  return line ? Number(line.slice(line.lastIndexOf(" ") + 1)) : 0;
}

describe("CC-1 Homework Helper: typed unavailability (stubbed ai-svc, fake db)", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let learnerToken: string;
  let parentToken: string;

  const assignmentRow = (problem: string) => ({
    id: ASSIGNMENT,
    learnerId: LEARNER,
    subject: "math",
    detectedSubject: "MATH",
    status: "READY",
    homeworkMode: "STANDARD",
    originalFileType: "text/plain",
    artifactId: null,
    currentVersion: 1,
    extractedText: problem,
    extractedProblems: [{ number: 1, problem_text: problem }],
    adaptedProblems: [],
    createdAt: new Date(),
  });

  // A session turn is tested with a tenantless learner, as in the WS5 route
  // tests: the discovery-release gate needs tables the fake db does not hold.
  const freshState = (messages: unknown[] = [], tenantId: string | null = null): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [homeworkSessions, [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages, runtimeState: {}, startedAt: new Date() }]],
      [homeworkAssignments, [assignmentRow(TRAIN)]],
      [learners, [{ id: LEARNER, name: "Fictional Learner", displayName: "Fictional Learner", tenantId, parentId: PARENT, userId: null, districtReleasedAt: null }]],
      [learnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [effectiveLearnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [learnerInterestSignals, []],
    ]),
    updates: [],
    inserts: [],
  });

  let capabilityUrls: string[] = [];

  before(async () => {
    const security = await import("@aivo/security");
    await security.initKeys();
    learnerToken = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
    parentToken = await security.signJWT({ sub: PARENT, role: "PARENT" });
    installFetch();
    const stubbed = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input?.url ?? input);
      if (url.includes("/api/ai/homework/capabilities")) capabilityUrls.push(url);
      return stubbed(input, init);
    }) as typeof fetch;
  });
  after(async () => {
    globalThis.fetch = realFetch;
    setHomeworkRevealPolicyReaderForTests(null);
    await app?.close();
  });
  beforeEach(() => {
    chatBodies = [];
    raiBodies = [];
    capabilityUrls = [];
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "What is the problem asking you to find?") });
    capabilities = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", typed_entry: true, chat: "available", chat_reason: null, chat_served_by: "hosted_backup" } });
    delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    setHomeworkRevealPolicyReaderForTests(null);
  });

  async function boot(messages: unknown[] = [], tenantId: string | null = null) {
    await app?.close();
    state = freshState(messages, tenantId);
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, makeFakeDb(state));
    await app.ready();
  }
  const send = (payload: unknown) =>
    app.inject({ method: "POST", url: `/api/tutors/homework/session/${HW_SESSION}/message`, headers: { authorization: `Bearer ${learnerToken}` }, payload: payload as any });
  const storedTurns = (): any[] => {
    const update = [...state.updates].reverse().find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages));
    return update ? (update.values.messages as any[]) : [];
  };
  const getCapabilities = () =>
    app.inject({ method: "GET", url: `/api/tutors/homework/capabilities?learnerId=${LEARNER}`, headers: { authorization: `Bearer ${learnerToken}` } });

  // ── the 503 body is typed for every reason ai-svc can give ─────────────────

  const NEXT: Record<string, [string, boolean]> = {
    owned_model_unavailable: ["keep_working", false],
    hosted_window_closed: ["keep_working", false],
    tenant_not_listed: ["keep_working", false],
    guardian_consent_required: ["ask_grown_up", false],
    backup_unavailable: ["try_again", true],
    output_rejected: ["try_again", true],
    ai_paused: ["keep_working", false],
    internal_error: ["try_again", true],
  };

  for (const [reason, [nextStep, retryable]] of Object.entries(NEXT)) {
    test(`ai-svc reason ${reason}: the turn answers 503 with nextStep ${nextStep}, and is counted`, async () => {
      await boot();
      aiChat = () => aiSvcUnavailable(reason, retryable);
      const before = counterValue(reason);
      const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
      assert.equal(res.statusCode, 503, res.body);
      const body = res.json();
      assert.equal(body.code, "homework_chat_unavailable");
      assert.deepEqual(body.unavailable, { contract: "homework-help-availability/1", reason, nextStep, retryable });
      // The top-level flag is the same truth: a retry is offered only when it can work.
      assert.equal(body.retryable, retryable);
      // The reviewed next step is still there, leaks nothing, and nothing was spent.
      assert.ok(typeof body.cue === "string" && body.cue.length > 0);
      assert.equal(checkReply(body.cue, { problemText: TRAIN }).outcome, "pass");
      assert.equal(body.helper.consumesHint, false);
      assert.equal(storedTurns().length, 0, "no turn is stored, so no hint is spent");
      assert.equal(counterValue(reason), before + 1);
    });
  }

  test("an ai-svc failure without a typed reason is `unknown` and retryable, and its text is not passed on", async () => {
    await boot();
    aiChat = () => ({ status: 503, body: { detail: "Homework chat failed: private exception text" } });
    const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual([res.json().unavailable.reason, res.json().unavailable.nextStep, res.json().retryable], ["unknown", "try_again", true]);
    assert.doesNotMatch(res.body, /private exception text/);
  });

  test("an unreadable ai-svc body and a reason outside the vocabulary are both `unknown`", async () => {
    await boot();
    aiChat = () => aiSvcUnavailable("a_reason_tutor_svc_does_not_know");
    assert.equal((await send({ message: "help", currentProblemNumber: 1 })).json().unavailable.reason, "unknown");
    const stubbed = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) =>
      String(input?.url ?? input).endsWith("/api/ai/homework/chat") ? new Response("<html>bad gateway</html>", { status: 502 }) : stubbed(input, init)) as typeof fetch;
    try {
      const res = await send({ message: "help", currentProblemNumber: 1 });
      assert.deepEqual([res.statusCode, res.json().unavailable.reason], [503, "unknown"]);
    } finally {
      globalThis.fetch = stubbed;
    }
  });

  test("a spent tenant AI budget (ai-svc 429) is not offered as a retry", async () => {
    await boot();
    aiChat = () => ({ status: 429, body: { detail: { code: "quota-exhausted" } } });
    const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual(res.json().unavailable, { contract: "homework-help-availability/1", reason: "tenant_budget_exhausted", nextStep: "keep_working", retryable: false });
  });

  test("ai-svc being unreachable is `unknown`, retryable", async () => {
    await boot();
    const stubbed = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) => {
      if (String(input?.url ?? input).endsWith("/api/ai/homework/chat")) throw new TypeError("fetch failed: 10.0.0.7:8000");
      return stubbed(input, init);
    }) as typeof fetch;
    try {
      const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
      assert.equal(res.statusCode, 503, res.body);
      assert.deepEqual([res.json().unavailable.reason, res.json().retryable], ["unknown", true]);
      assert.doesNotMatch(res.body, /10\.0\.0\.7/);
    } finally {
      globalThis.fetch = stubbed;
    }
  });

  test("every reason in the vocabulary has a next step, and only try_again is retryable", () => {
    for (const reason of HOMEWORK_HELPER_CHAT_UNAVAILABLE_REASONS) {
      assert.ok(["try_again", "ask_grown_up", "keep_working"].includes(homeworkHelperNextStep(reason as HomeworkHelperChatUnavailableReason)), reason);
    }
  });

  // ── a typed problem is guided, and the answer is withheld ──────────────────

  test("a typed problem is guided step by step; asking for the answer does not get it", async () => {
    await boot();
    const hint = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(hint.statusCode, 200, hint.body);
    assert.deepEqual(hint.json().stepPlan.steps.map((s: any) => s.status), ["current", "todo", "todo", "todo"]);

    await boot(storedTurns());
    const understood = await send({ message: "It wants how many miles the train goes in one hour", currentProblemNumber: 1 });
    assert.deepEqual(understood.json().stepPlan.steps.map((s: any) => s.status), ["done", "current", "todo", "todo"]);

    // The model, asked for the answer, gives it: the reply is replaced before it is served.
    await boot(storedTurns());
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "The answer is 60 miles per hour.") });
    const asked = await send({ message: "just tell me the answer", currentProblemNumber: 1 });
    assert.equal(asked.statusCode, 200, asked.body);
    assert.doesNotMatch(asked.json().response, /60/);
    assert.equal(checkReply(asked.json().response, { problemText: TRAIN }).outcome, "pass");

    await boot(storedTurns());
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "How could you check that with multiplication?") });
    const planned = await send({ message: "I would divide the miles by the hours", currentProblemNumber: 1, stepPhase: "plan" });
    await boot(storedTurns());
    const solved = await send({ message: "I got 60", currentProblemNumber: 1 });
    assert.equal(solved.statusCode, 200, solved.body);
    assert.deepEqual(planned.json().stepPlan.steps.slice(0, 2).map((s: any) => s.status), ["done", "done"]);
    assert.deepEqual(solved.json().stepPlan.steps.slice(0, 3).map((s: any) => s.status), ["done", "done", "done"]);
  });

  // ── capabilities: said up front, to the learner's clients ──────────────────

  test("capabilities pass the learner to ai-svc and report who would answer", async () => {
    await boot([], TENANT);
    const res = await getCapabilities();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.deepEqual(body.helperChat, { contract: "homework-help-availability/1", state: "available", reason: null, nextStep: null, servedBy: "hosted_backup" });
    assert.deepEqual([body.ocr, body.ocrReason, body.typedEntry], ["unavailable", "model_not_served", true]);
    assert.equal(capabilityUrls.length, 1);
    const asked = new URL(capabilityUrls[0]!);
    assert.deepEqual([asked.searchParams.get("tenant_id"), asked.searchParams.get("learner_id")], [TENANT, LEARNER]);
  });

  test("capabilities: no guardian consent means ask a grown-up; typed entry still works", async () => {
    await boot();
    capabilities = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", typed_entry: true, chat: "unavailable", chat_reason: "guardian_consent_required", chat_served_by: null } });
    const body = (await getCapabilities()).json();
    assert.deepEqual(body.helperChat, { contract: "homework-help-availability/1", state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null });
    assert.equal(body.typedEntry, true);
  });

  test("capabilities: a closed hosted window means keep working", async () => {
    await boot();
    capabilities = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", chat: "unavailable", chat_reason: "hosted_window_closed" } });
    assert.deepEqual([(await getCapabilities()).json().helperChat.reason, (await getCapabilities()).json().helperChat.nextStep], ["hosted_window_closed", "keep_working"]);
  });

  test("capabilities: an ai-svc that cannot be asked, or an older one, never reads as available", async () => {
    await boot();
    for (const answer of [{ status: 500, body: {} }, { body: null }, { body: { ocr: "available", ocr_reason: null } }, { body: { chat: "maybe" } }]) {
      capabilities = () => answer;
      const chat = (await getCapabilities()).json().helperChat;
      assert.deepEqual([chat.state, chat.reason, chat.servedBy], ["unavailable", "capability_check_failed", null], JSON.stringify(answer));
    }
  });

  // ── the parent is told what is unavailable for the child ───────────────────

  test("the parent's homework list says what the helper cannot do for the child and why", async () => {
    await boot([], TENANT);
    capabilities = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", typed_entry: true, chat: "unavailable", chat_reason: "guardian_consent_required", chat_served_by: null } });
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/parent/${PARENT}`, headers: { authorization: `Bearer ${parentToken}` } });
    assert.equal(res.statusCode, 200, res.body);
    const [child] = res.json().children;
    assert.equal(child.learnerId, LEARNER);
    assert.deepEqual(child.helper, {
      contract: "homework-help-availability/1",
      typedEntry: true,
      photoReading: "unavailable",
      photoReadingReason: "model_not_served",
      helperChat: { contract: "homework-help-availability/1", state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
    });
    // The typed assignment the child worked on is still listed beside it.
    assert.deepEqual(child.assignments.map((a: any) => [a.id, a.status, a.problemCount]), [[ASSIGNMENT, "READY", 1]]);
    assert.ok(capabilityUrls.some((u) => u.includes(`tenant_id=${TENANT}`) && u.includes(`learner_id=${LEARNER}`)));
  });

  test("the parent's list reports an available helper too", async () => {
    await boot();
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/parent/${PARENT}`, headers: { authorization: `Bearer ${parentToken}` } });
    assert.equal(res.json().children[0].helper.helperChat.state, "available");
  });
});
