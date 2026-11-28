/**
 * LJ WS5 — the Homework Helper tutors and does not do the work. Route tests
 * through the real tutor-svc routes, with a fake drizzle db (no Postgres) and
 * ai-svc stubbed at the fetch boundary. No model is involved: these prove
 * what tutor-svc does with whatever ai-svc returns.
 *
 *   - HW-05: a typed word problem gets a server-held UNDERSTAND / PLAN /
 *     SOLVE / CHECK plan; a step is done only after the learner's own
 *     attempt; "why?" and "show me another way" do not consume a hint;
 *   - HW-04: a prose leak (the main idea written for the learner) and a
 *     keyless numeric leak ("240 / 4 = 60") are blocked, by the local check
 *     and by responsible-ai-svc's independent detector;
 *   - LJ-D3: the solution reveal is refused under the default policy;
 *   - LJ-D4: the capability endpoint reports photo reading unavailable when
 *     ai-svc says the owned model is not served, and typed entry available;
 *   - HW-02: a failed adaptation stores no "adapted" rows, says why, and a
 *     paused helper answers 503 with the reviewed cue.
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
import { aiCoachingReply } from "./helpers/coaching-reply.js";
import { evaluateAll } from "../../responsible-ai-svc/src/routes/evaluate.js";
import { HOMEWORK_STEP_PROMPTS } from "../src/lib/homework-step-plan.js";
import { setHomeworkRevealPolicyReaderForTests } from "../src/lib/homework-reveal-policy.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";

const TRAIN = "A train travels 240 miles in 4 hours. How fast does it go in miles per hour?";
const BEES = "What is the main idea of the passage about bees?";
const BEES_PASSAGE =
  "Bees visit many flowers every day. As they move, bees carry pollen from one flower to another. This pollination helps plants make seeds and fruit.";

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

describe("LJ WS5 Homework Helper — routes (stubbed ai-svc, fake db)", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  const prevFlag = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;

  const assignmentRow = (problem: string, extra: Record<string, unknown> = {}) => ({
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
    // A typed worksheet whose adaptation failed (HW-02): recognized rows only.
    extractedProblems: [{ number: 1, problem_text: problem }],
    adaptedProblems: [],
    ...extra,
  });

  const freshState = (problem: string, messages: unknown[] = [], extra: Record<string, unknown> = {}): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [homeworkSessions, [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH", messages, runtimeState: {}, startedAt: new Date() }]],
      [homeworkAssignments, [assignmentRow(problem, extra)]],
      [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
      [learnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [effectiveLearnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [learnerInterestSignals, []],
    ]),
    updates: [],
    inserts: [],
  });

  before(async () => {
    const security = await import("@aivo/security");
    await security.initKeys();
    token = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
    installFetch();
  });
  after(async () => {
    globalThis.fetch = realFetch;
    setHomeworkRevealPolicyReaderForTests(null);
    if (prevFlag === undefined) delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    else process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = prevFlag;
    await app?.close();
  });
  beforeEach(() => {
    chatBodies = [];
    raiBodies = [];
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "What is the problem asking you to find?") });
    adapt = () => ({ status: 503, body: { detail: "owned models unavailable" } });
    capabilities = () => ({ body: { ocr: "unavailable", ocr_reason: "model_not_served", typed_entry: true } });
    delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    setHomeworkRevealPolicyReaderForTests(null);
  });

  async function boot(problem: string, messages: unknown[] = [], extra: Record<string, unknown> = {}) {
    await app?.close();
    state = freshState(problem, messages, extra);
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, makeFakeDb(state));
    await app.ready();
  }
  const send = (payload: unknown) =>
    app.inject({ method: "POST", url: `/api/tutors/homework/session/${HW_SESSION}/message`, headers: { authorization: `Bearer ${token}` }, payload: payload as any });
  const storedTurns = (): any[] => {
    const update = [...state.updates].reverse().find((u) => u.table === homeworkSessions && Array.isArray(u.values.messages));
    return update ? (update.values.messages as any[]) : [];
  };

  // ── HW-05: the step plan ──────────────────────────────────────────────────

  test("a typed word problem gets a step plan; a step is done only after the learner's own attempt", async () => {
    await boot(TRAIN);
    const first = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(first.statusCode, 200, first.body);
    const plan = first.json().stepPlan;
    assert.equal(plan.contract, "homework-step-plan/1");
    assert.equal(plan.itemNumber, "1");
    assert.deepEqual(plan.steps.map((s: any) => s.phase), ["understand", "plan", "solve", "check"]);
    assert.deepEqual(plan.steps.map((s: any) => s.learnerPrompt), Object.values(HOMEWORK_STEP_PROMPTS.en.math));
    // A hint request completes nothing.
    assert.deepEqual(plan.steps.map((s: any) => s.status), ["current", "todo", "todo", "todo"]);
    assert.equal(plan.currentPhase, "understand");
    // The prompts carry no number and pass the answer check on this problem.
    for (const step of plan.steps) {
      assert.doesNotMatch(step.learnerPrompt, /\d/);
      assert.equal(checkReply(step.learnerPrompt, { problemText: TRAIN }).outcome, "pass");
    }
    assert.equal(chatBodies[0].homework_context.step_phase, "understand");
    assert.equal(chatBodies[0].homework_context.adaptation_state, "unadapted");

    // The learner's own restatement completes UNDERSTAND; PLAN is next.
    await boot(TRAIN, storedTurns());
    const second = await send({ message: "It wants how many miles the train goes in one hour", currentProblemNumber: 1 });
    assert.deepEqual(second.json().stepPlan.steps.map((s: any) => s.status), ["done", "current", "todo", "todo"]);
    assert.equal(second.json().helper.stepPhase, "understand");
    assert.equal(second.json().helper.intent, "work");
  });

  test("a learner can pick a step; a submitted answer is work on SOLVE", async () => {
    await boot(TRAIN);
    const picked = await send({ message: "I would divide the miles by the hours", currentProblemNumber: 1, stepPhase: "plan" });
    assert.deepEqual(picked.json().stepPlan.steps.map((s: any) => s.status), ["current", "done", "todo", "todo"]);
    await boot(TRAIN, storedTurns());
    const answer = await send({ message: "I got 60", currentProblemNumber: 1 });
    assert.equal(answer.json().helper.stepPhase, "solve");
    assert.deepEqual(answer.json().stepPlan.steps.map((s: any) => s.status), ["current", "done", "done", "todo"]);
  });

  test("why? and show me another way do not consume a hint; a hint request does", async () => {
    const hint = (n: number) => [
      { role: "user", content: "help", problemNumber: "1", intent: "hint" },
      { role: "assistant", content: `hint ${n}`, problemNumber: "1", rung: n === 0 ? "reread" : "prompt", consumesHint: true },
    ];
    await boot(TRAIN, [...hint(0), ...hint(1)]);
    const why = await send({ message: "why?", currentProblemNumber: 1 });
    assert.equal(why.statusCode, 200, why.body);
    assert.deepEqual([why.json().rung, why.json().helper.intent, why.json().helper.consumesHint], ["prompt", "why", false]);
    assert.equal(storedTurns().at(-1).consumesHint, false);

    await boot(TRAIN, storedTurns());
    const another = await send({ message: "can you show me another way", currentProblemNumber: 1 });
    assert.deepEqual([another.json().rung, another.json().helper.intent, another.json().helper.consumesHint], ["prompt", "another_way", false]);
    // An explicit action from the "Why?" button is honoured whatever the text says.
    await boot(TRAIN, storedTurns());
    const button = await send({ message: "I still don't get it", currentProblemNumber: 1, intent: "why" });
    assert.deepEqual([button.json().rung, button.json().helper.consumesHint], ["prompt", false]);

    // Two hints, a why, another way and a why later: the third HINT is what reaches the scaffold.
    await boot(TRAIN, storedTurns());
    const third = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.deepEqual([third.json().rung, third.json().helper.consumesHint], ["prompt", true]);
    await boot(TRAIN, storedTurns());
    const fourth = await send({ message: "I need another hint", currentProblemNumber: 1 });
    assert.equal(fourth.json().rung, "scaffold");
  });

  // ── HW-04: leaks blocked ──────────────────────────────────────────────────

  test("a keyless numeric leak is blocked: 240 / 4 = 60 never reaches the learner", async () => {
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    await boot(TRAIN);
    const leak = "Divide the distance by the time: 240 / 4 = 60, so it goes 60 miles per hour.";
    aiChat = (sent) => ({ body: aiCoachingReply(sent, leak) });
    const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.notEqual(body.response, leak);
    assert.doesNotMatch(body.response, /\b60\b/);
    assert.equal(body.integrityGated, true);
    // responsible-ai-svc judged it with its own detector, against the real problem.
    assert.equal(raiBodies[0].integrity.problemText, TRAIN);
    assert.equal(body.policyEnforcedBy, "responsible-ai-svc");
    assert.doesNotMatch(JSON.stringify(storedTurns()), /\b60 miles\b/);
  });

  test("the same keyless leak is blocked by the local check alone (guardrails off)", async () => {
    await boot(TRAIN);
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "Nice thinking! It goes 60 miles per hour.") });
    const body = (await send({ message: "I need a hint", currentProblemNumber: 1 })).json();
    assert.doesNotMatch(body.response, /\b60\b/);
    assert.equal(body.integrityGated, true);
    assert.deepEqual(body.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
  });

  test("a prose leak is blocked: the main idea is not written for the learner", async () => {
    process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "1";
    await boot(BEES, [], { subject: "ela", detectedSubject: "ELA", extractedText: `${BEES_PASSAGE}\n${BEES}` });
    const leak = "The main idea is that bees are important pollinators that help plants grow.";
    aiChat = (sent) => ({ body: aiCoachingReply(sent, leak) });
    const body = (await send({ message: "what is the main idea", currentProblemNumber: 1 })).json();
    assert.notEqual(body.response, leak);
    assert.doesNotMatch(body.response, /pollinator/i);
    assert.equal(body.integrityGated, true);
    assert.equal(body.policyEnforcedBy, "responsible-ai-svc");

    // With the guardrails off the local prose layer blocks it, and a restated passage sentence too.
    delete process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
    await boot(BEES, [], { subject: "ela", detectedSubject: "ELA", extractedText: `${BEES_PASSAGE}\n${BEES}` });
    for (const reply of [leak, "Bees carry pollen from one flower to another, and that helps plants make seeds."]) {
      aiChat = (sent) => ({ body: aiCoachingReply(sent, reply) });
      const local = (await send({ message: "help me", currentProblemNumber: 1 })).json();
      assert.notEqual(local.response, reply);
      assert.deepEqual(local.answerWithholding, { outcome: "block", version: "answer-withholding/1" });
    }
    // A coaching question on the same passage is served.
    aiChat = (sent) => ({ body: aiCoachingReply(sent, "What does the passage say bees carry from flower to flower?") });
    const coached = (await send({ message: "help me", currentProblemNumber: 1 })).json();
    assert.equal(coached.response, "What does the passage say bees carry from flower to flower?");
  });

  // ── LJ-D3: the reveal is off by default ───────────────────────────────────

  test("a reveal is refused under the default policy, even when the transcript would make it eligible", async () => {
    const eligible = [
      { role: "user", content: "240 / 4: I counted and I got 50", problemNumber: "1", workCheck: { v: 1, kind: "attempt", basis: "submitted_answer" } },
      { role: "assistant", content: "How did you get it?", problemNumber: "1", rung: "review_chat" },
      ...["reread", "prompt", "scaffold"].flatMap((rung) => [
        { role: "user", content: "I need a hint", problemNumber: "1", workCheck: { v: 1, kind: "help" } },
        { role: "assistant", content: "What do you know?", problemNumber: "1", rung },
      ]),
    ];
    await boot(TRAIN, eligible);
    const res = await app.inject({
      method: "POST",
      url: `/api/tutors/homework/session/${HW_SESSION}/solution-reveal`,
      headers: { authorization: `Bearer ${token}` },
      payload: { itemNumber: 1 },
    });
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "solution_reveal_off");
    assert.equal(res.json().solutionReveal.available, false);
    assert.equal(chatBodies.length, 0);
    assert.equal(state.updates.length, 0, "nothing reserved, charged or stored");

    // The message route reports it as keep_going too.
    const turn = (await send({ message: "I need a hint", currentProblemNumber: 1 })).json();
    assert.deepEqual([turn.solutionReveal.state, turn.solutionReveal.available], ["keep_going", false]);

    // With an adult's policy ON the same transcript is eligible (the next gates run).
    setHomeworkRevealPolicyReaderForTests(async () => ({ enabled: true, source: "adult", setByRole: "parent", updatedAt: null }));
    await boot(TRAIN, eligible);
    const on = (await send({ message: "I need a hint", currentProblemNumber: 1 })).json();
    assert.deepEqual([on.solutionReveal.state, on.solutionReveal.available], ["available", true]);
  });

  test("a learner token can never read or set the reveal policy", async () => {
    await boot(TRAIN);
    const put = await app.inject({
      method: "PUT",
      url: `/api/tutors/homework/learner/${LEARNER}/reveal-policy`,
      headers: { authorization: `Bearer ${token}` },
      payload: { enabled: true },
    });
    assert.deepEqual([put.statusCode, put.json().code], [403, "reveal_policy_adult_only"]);
    const get = await app.inject({ method: "GET", url: `/api/tutors/homework/learner/${LEARNER}/reveal-policy`, headers: { authorization: `Bearer ${token}` } });
    assert.equal(get.statusCode, 403);
  });

  test("a parent's write answers 503 while the policy store is not there, and nothing turns on", async () => {
    const PARENT = "44444444-4444-4444-8444-444444444444";
    const TENANT = "55555555-5555-4555-8555-555555555555";
    await boot(TRAIN);
    state.rows.set(learners, [{ id: LEARNER, tenantId: TENANT, parentId: PARENT, userId: null }]);
    const security = await import("@aivo/security");
    const parentToken = await security.signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT });
    const failing = { ...makeFakeDb(state), execute: () => Promise.reject(Object.assign(new Error("relation does not exist"), { code: "42P01" })), transaction: async (fn: any) => fn(failing) };
    await app.close();
    const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
    app = Fastify();
    registerHomeworkRoutes(app, failing);
    await app.ready();
    const put = await app.inject({ method: "PUT", url: `/api/tutors/homework/learner/${LEARNER}/reveal-policy`, headers: { authorization: `Bearer ${parentToken}` }, payload: { enabled: true } });
    assert.deepEqual([put.statusCode, put.json().code], [503, "reveal_policy_storage_unavailable"]);
    const get = await app.inject({ method: "GET", url: `/api/tutors/homework/learner/${LEARNER}/reveal-policy`, headers: { authorization: `Bearer ${parentToken}` } });
    assert.equal(get.statusCode, 200, get.body);
    assert.deepEqual([get.json().revealPolicy.enabled, get.json().revealPolicy.source], [false, "default"]);
  });

  // ── LJ-D4: capabilities ───────────────────────────────────────────────────

  test("capabilities: photo reading unavailable while the owned model is not served; typed entry and the policy", async () => {
    await boot(TRAIN);
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/capabilities?learnerId=${LEARNER}`, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.deepEqual([body.contract, body.ocr, body.ocrReason, body.typedEntry], ["homework-capabilities/1", "unavailable", "model_not_served", true]);
    assert.deepEqual(body.revealPolicy, {
      contract: "homework-reveal-policy/1",
      enabled: false,
      source: "default",
      setByRole: null,
      updatedAt: null,
      requiresVerifiedAttempt: true,
      solutionVerification: "ground_truth",
    });
    assert.deepEqual(body.pdf, { textLayer: true, scanned: false, maxPages: 10 });

    capabilities = () => ({ body: { ocr: "available", ocr_reason: null } });
    assert.equal((await app.inject({ method: "GET", url: `/api/tutors/homework/capabilities?learnerId=${LEARNER}`, headers: { authorization: `Bearer ${token}` } })).json().ocr, "available");
    // ai-svc unreachable or confused: unavailable, never a guess.
    for (const answer of [{ status: 500, body: {} }, { body: { ocr: "maybe" } }]) {
      capabilities = () => answer;
      const r = (await app.inject({ method: "GET", url: `/api/tutors/homework/capabilities?learnerId=${LEARNER}`, headers: { authorization: `Bearer ${token}` } })).json();
      assert.deepEqual([r.ocr, r.ocrReason], ["unavailable", "capability_check_failed"]);
    }
  });

  // ── HW-02 / HW-06: typed upload, unadapted, and the 503 cue ───────────────

  test("a typed upload whose adaptation fails is stored unadapted with a reason, never as adapted", async () => {
    await boot(TRAIN);
    ocrProblems = [{ number: 1, problem_text: TRAIN, confidence: 1, confidence_source: "typed", needs_confirmation: false }];
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/homework/upload",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: LEARNER, textInput: TRAIN },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().assignment.adaptation, { state: "unadapted", reason: "adapter_unavailable" });
    const stored = state.inserts.find((i) => i.table === homeworkAssignments)!.values;
    assert.deepEqual(stored.adaptedProblems, [], "the recognized text is not stored as adapted");
    assert.deepEqual(stored.extractedProblems, ocrProblems);
    // The version's provenance says so, and the capture is typed.
    const version = state.inserts.find((i) => Array.isArray((i.values as any).recognition?.problems) || (i.values as any).provenance)!.values as any;
    assert.deepEqual(version.provenance.adaptation, { state: "unadapted", reason: "adapter_unavailable" });
    assert.equal(version.provenance.capture.source, "typed");

    // An adapter that answers is stored as adapted.
    await boot(TRAIN);
    adapt = (sent) => ({ body: { adapted_problems: sent.extracted_problems.map((p: any) => ({ problem_number: p.number, original: p.problem_text, adapted: p.problem_text })) } });
    const ok = await app.inject({ method: "POST", url: "/api/tutors/homework/upload", headers: { authorization: `Bearer ${token}` }, payload: { learnerId: LEARNER, textInput: TRAIN } });
    assert.deepEqual(ok.json().assignment.adaptation, { state: "adapted", reason: null });
  });

  test("a paused helper answers 503 with the reviewed cue and spends nothing", async () => {
    await boot(TRAIN);
    aiChat = () => ({ status: 503, body: { detail: { error: "self_hosted_unavailable" } } });
    const res = await send({ message: "I need a hint", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 503, res.body);
    const body = res.json();
    assert.equal(body.code, "homework_chat_unavailable");
    assert.equal(typeof body.cue, "string");
    assert.ok(body.cue.length > 0);
    assert.deepEqual([body.helper.contract, body.helper.consumesHint, body.helper.cue], ["homework-helper-reply/1", false, body.cue]);
    assert.equal(checkReply(body.cue, { problemText: TRAIN }).outcome, "pass");
    assert.equal(storedTurns().length, 0, "no turn is stored, so no hint is spent");
  });
});
