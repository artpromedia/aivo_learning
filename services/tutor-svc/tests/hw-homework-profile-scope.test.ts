/**
 * HW-1 / HW-3 — homework is scoped to the learner's approved profile, and
 * ONLY a minimised learner context leaves tutor-svc.
 *
 * Real routes, a fake drizzle db (no Postgres), brain-svc + ai-svc stubbed
 * at the fetch boundary. Synthetic learners only.
 *
 *   - the brain row's parent notes, episodic memory, IEP profile, raw
 *     disability signals, mastery, name and date of birth never reach ai-svc;
 *     every key sent is on the allowlist (fails if any other key is sent);
 *   - an unreadable profile is taught at SUPPORTED and reported as
 *     profileState "unavailable" — never STANDARD ("least support");
 *   - an item with no subject tutor gets the neutral homework persona, never
 *     the Math tutor;
 *   - the reply language is the learner's instruction language, not the
 *     device locale;
 *   - a reading failure is a typed error and no assignment is created;
 *   - Classroom Sync companion rows ({id, prompt}) are readable.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  homeworkAssignments,
  homeworkSessions,
  languageProfiles,
  learners,
  learnerPlanAssignments,
  effectiveLearnerPlanAssignments,
} from "@aivo/db";
import { FAMILY_OFFER_2026_11_VERSION } from "@aivo/billing-entitlements";
import { aiCoachingReply } from "./helpers/coaching-reply.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const HW_SESSION = "33333333-3333-4333-8333-333333333333";

const PROBLEMS = [{ problem_number: 1, original: "Name three rivers.", adapted: "Name three rivers.", choices: [] }];

/** A synthetic approved brain row carrying everything that must NOT leave. */
const FULL_BRAIN_ROW = {
  id: "brain-synthetic-1",
  tenantId: "tenant-synthetic",
  learnerId: LEARNER,
  version: 7,
  approvalStatus: "approved",
  learningProfileRevisionId: "66666666-6666-4666-8666-666666666666",
  functioningLevelProfile: { level: "LOW_VERBAL", rationale: "free-text narrative" },
  activeAccommodations: ["Read directions aloud", "Extended time"],
  sensoryProfile: { reduceMotion: true, noiseSensitivity: "high", notes: { long: "x" } },
  parentNotes: "SYNTHETIC parent note that must never leave tutor-svc",
  episodicMemory: [{ event: "SYNTHETIC memory" }],
  iepProfile: { goals: ["SYNTHETIC IEP goal"], narrative: "SYNTHETIC narrative" },
  disabilitySignals: { communication_mode: "aac", diagnosis: "SYNTHETIC" },
  masteryLevels: { "math.fractions": 0.4 },
  deliveryLevel: "3",
  deliveryLevels: { math: "2" },
  name: "Synthetic Child",
  dateOfBirth: "2018-01-01",
  visualIdentity: { avatar: "x" },
};

const FORBIDDEN_VALUES = [
  "SYNTHETIC parent note",
  "SYNTHETIC memory",
  "SYNTHETIC IEP goal",
  "SYNTHETIC narrative",
  "SYNTHETIC\"",
  "Synthetic Child",
  "2018-01-01",
  "free-text narrative",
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
  body: any;
}
let calls: Call[] = [];
let brainStatus = 200;
let ocrResponse: { status: number; body: unknown } = { status: 200, body: {} };
const realFetch = globalThis.fetch;

function installFetch() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.includes("/api/brain/")) {
      return brainStatus === 200 ? json(FULL_BRAIN_ROW) : json({ error: "x" }, brainStatus);
    }
    if (url.endsWith("/api/ai/homework/chat")) {
      return json(
        aiCoachingReply(body, "Let's look at the map together. What do you notice first?", {
          answer_withholding: { version: "answer-withholding/1", outcome: "pass", codes: [] },
        }),
      );
    }
    if (url.endsWith("/api/ai/homework/ocr")) return json(ocrResponse.body, ocrResponse.status);
    if (url.endsWith("/api/ai/homework/adapt")) return json({ adapted_problems: PROBLEMS });
    return json({ error: "not found" }, 404);
  }) as typeof fetch;
}

function assertMinimised(sent: Record<string, unknown>, allowed: readonly string[]) {
  const extra = Object.keys(sent).filter((k) => !allowed.includes(k));
  assert.deepEqual(extra, [], `unexpected learner keys sent to ai-svc: ${extra.join(",")}`);
  const flat = JSON.stringify(sent);
  for (const value of FORBIDDEN_VALUES) assert.ok(!flat.includes(value), `leaked: ${value}`);
  for (const key of ["parent_notes", "episodic_memory", "iep_profile", "disability_signals", "mastery_levels", "date_of_birth"]) {
    assert.ok(!flat.includes(`"${key}"`), `forbidden key ${key} sent`);
  }
}

describe("HW-1/HW-3 homework profile scope", () => {
  let app: FastifyInstance;
  let state: FakeState;
  let token: string;
  let allowed: readonly string[];

  const freshState = (opts: { tutorSku?: string | null; language?: string | null } = {}): FakeState => ({
    rows: new Map<unknown, Record<string, unknown>[]>([
      [
        homeworkSessions,
        [{ id: HW_SESSION, homeworkAssignmentId: ASSIGNMENT, learnerId: LEARNER, tutorSku: opts.tutorSku === undefined ? "ADDON_TUTOR_HISTORY" : opts.tutorSku, messages: [], startedAt: new Date() }],
      ],
      [
        homeworkAssignments,
        [{ id: ASSIGNMENT, learnerId: LEARNER, subject: "other", detectedSubject: "OTHER", status: "READY", homeworkMode: "STANDARD", extractedProblems: PROBLEMS, adaptedProblems: structuredClone(PROBLEMS) }],
      ],
      [learners, [{ id: LEARNER, tenantId: null, parentId: null, userId: null }]],
      [learnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [effectiveLearnerPlanAssignments, [{ learnerId: LEARNER, planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer" }]],
      [languageProfiles, opts.language ? [{ preferred: opts.language, primary: "English" }] : []],
    ]),
    updates: [],
    inserts: [],
  });

  before(async () => {
    const security = await import("@aivo/security");
    await security.initKeys();
    token = await security.signJWT({ sub: LEARNER, role: "LEARNER" });
    ({ HOMEWORK_LEARNER_CONTEXT_KEYS: allowed } = await import("../src/lib/homework-learner-context.js"));
    installFetch();
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await app?.close();
  });
  beforeEach(() => {
    calls = [];
    brainStatus = 200;
  });

  async function boot(opts: Parameters<typeof freshState>[0] = {}) {
    await app?.close();
    state = freshState(opts);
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
  const upload = (payload: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/tutors/homework/upload",
      headers: { authorization: `Bearer ${token}` },
      payload: payload as any,
    });

  test("chat sends ONLY the allowlisted learner context; nothing from the full brain row leaks", async () => {
    await boot();
    const res = await send({ message: "help please", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const chat = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
    assertMinimised(chat.body.brain_context, allowed);
    assert.equal(chat.body.profile_state, "approved");
    assert.equal(chat.body.functioning_level, "LOW_VERBAL");
    assert.deepEqual(chat.body.brain_context.functioning_level_profile, { level: "LOW_VERBAL" });
    // Required accommodations ride as labels; sensory as scalar settings only.
    assert.deepEqual(chat.body.brain_context.active_accommodations, ["Read directions aloud", "Extended time"]);
    assert.deepEqual(chat.body.brain_context.sensory_profile, { reduceMotion: true, noiseSensitivity: "high" });
    // Presentation access settings, derived — not the raw signals.
    assert.equal(chat.body.brain_context.access_settings.aac, true);
    assert.equal(chat.body.brain_context.access_settings.extended_time, true);
    assert.equal(chat.body.brain_context.access_settings.read_aloud, true);
    // The per-subject band is labelled; here no subject band exists for
    // "other", so the aggregate is used AND labelled as such.
    assert.deepEqual(chat.body.brain_context.delivery_band, { band: "3", source: "aggregate", subject: "other" });
    assert.equal(res.json().profileState, "approved");
  });

  test("an unreadable profile is taught at SUPPORTED and reported as unavailable — never STANDARD", async () => {
    for (const status of [500, 401, 404]) {
      brainStatus = status;
      calls = [];
      await boot();
      const res = await send({ message: "help please", currentProblemNumber: 1 });
      assert.equal(res.statusCode, 200, res.body);
      const chat = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
      assert.equal(chat.body.functioning_level, "SUPPORTED", `brain ${status}`);
      assert.equal(chat.body.profile_state, "unavailable");
      assert.deepEqual(chat.body.brain_context.functioning_level_profile, { level: "SUPPORTED" });
      assert.equal(res.json().profileState, "unavailable");
      assert.equal(res.json().learnerContext.functioningLevel, "SUPPORTED");
    }
  });

  test("no subject tutor → the neutral homework persona, never the Math tutor", async () => {
    await boot({ tutorSku: null });
    const res = await send({ message: "help please", currentProblemNumber: 1 });
    assert.equal(res.statusCode, 200, res.body);
    const chat = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
    assert.equal(chat.body.tutor_sku, "HOMEWORK_GENERAL");
  });

  test("the reply language is the learner's instruction language, not the device locale", async () => {
    await boot({ language: "Spanish" });
    await send({ message: "help please", currentProblemNumber: 1, locale: "en" });
    const chat = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
    assert.equal(chat.body.locale, "Spanish");
    assert.equal(chat.body.brain_context.instruction_language, "Spanish");

    calls = [];
    await boot({ language: null });
    await send({ message: "help please", currentProblemNumber: 1, locale: "fr" });
    const fallback = calls.find((c) => c.url.endsWith("/api/ai/homework/chat"))!;
    assert.equal(fallback.body.locale, "fr", "device locale only as the fallback");
  });

  test("a typed OCR failure is returned as such and no assignment is created", async () => {
    await boot();
    ocrResponse = {
      status: 503,
      body: {
        detail: {
          error: {
            code: "ocr_unavailable",
            retryable: true,
            reason: "aivo_ocr_unconfigured",
            message: "We couldn't read this photo. Try again or type it.",
          },
        },
      },
    };
    const res = await upload({ learnerId: LEARNER, imageBase64: "iVBORw0KGgo=", mimeType: "image/png" });
    // 502 is what the shipped clients map to "couldn't read this photo".
    assert.equal(res.statusCode, 502, res.body);
    const body = res.json();
    assert.equal(body.code, "homework_ocr_failed");
    assert.equal(body.ocr.code, "ocr_unavailable");
    assert.equal(body.ocr.retryable, true);
    assert.deepEqual(body.actions, ["retry", "type_instead"]);
    assert.equal(state.inserts.filter((i) => i.table === homeworkAssignments).length, 0);

    ocrResponse = { status: 422, body: { detail: { error: { code: "ocr_unreadable", retryable: true, message: "m" } } } };
    const unreadable = await upload({ learnerId: LEARNER, imageBase64: "iVBORw0KGgo=", mimeType: "image/png" });
    assert.equal(unreadable.statusCode, 502);
    assert.equal(unreadable.json().ocr.code, "ocr_unreadable");

    ocrResponse = { status: 500, body: "not json" };
    const opaque = await upload({ learnerId: LEARNER, imageBase64: "iVBORw0KGgo=", mimeType: "image/png" });
    assert.equal(opaque.statusCode, 502);
    assert.equal(opaque.json().ocr.code, "ocr_unavailable");
  });

  test("upload: low-confidence problems are counted for confirmation; adapt gets only the minimised context", async () => {
    brainStatus = 404;
    await boot();
    ocrResponse = {
      status: 200,
      body: {
        problems: [
          { number: 1, problem_text: "Name three rivers.", confidence: 0.95, needs_confirmation: false },
          { number: 2, problem_text: "[illegible] the map", confidence: 0.4, needs_confirmation: true },
        ],
        detected_subject: { subject: "OTHER", confidence: 0.2 },
        raw_text: "1. Name three rivers.\n2. [illegible] the map",
        model: "aivo-vision",
        deployment_id: "dep-synthetic",
        engine_version: "aivo-ocr-pipeline/1",
        confirm_threshold: 0.75,
        needs_confirmation_count: 1,
      },
    };
    const res = await upload({ learnerId: LEARNER, imageBase64: "iVBORw0KGgo=", mimeType: "image/png" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.assignment.needsConfirmationCount, 1);
    assert.equal(body.assignment.profileState, "unavailable");
    assert.equal(body.assignment.homeworkMode, "SUPPORTED");
    const adapt = calls.find((c) => c.url.endsWith("/api/ai/homework/adapt"))!;
    assertMinimised(adapt.body.brain_context, allowed);
    assert.equal(adapt.body.functioning_level, "SUPPORTED");
    assert.equal(adapt.body.profile_state, "unavailable");
    const version = state.inserts.find((i) => i.table !== homeworkAssignments && (i.values as any).provenance);
    assert.equal((version!.values as any).provenance.recognition.deploymentId, "dep-synthetic");
    assert.equal((version!.values as any).provenance.recognition.engineVersion, "aivo-ocr-pipeline/1");
  });
});

describe("HW-3 learner-context builder (unit)", () => {
  test("the per-subject band wins and is labelled; the access plan comes from the governed context", async () => {
    const { buildHomeworkLearnerContext } = await import("../src/lib/homework-learner-context.js");
    const ctx = buildHomeworkLearnerContext({
      learnerId: LEARNER,
      tenantId: "t1",
      fetched: { state: "usable", context: { delivery_level: "5", delivery_levels: { math: "3" }, functioning_level_profile: { level: "SUPPORTED" } } },
      subject: "math",
      instructionalContext: {
        governedProfileRevisionId: "rev-1",
        operational: { deliveryBand: "2" },
        access: {
          supports: ["directions_read_aloud"],
          responseModes: ["partner_assisted"],
          audioSupport: true,
          accessPlan: { stepSize: "micro", choiceCount: 2, hintPolicy: "immediate", breakPolicy: "frequent", responseMode: "partner_assisted", audioSupport: true, examplesRequired: 2 },
        },
        communication: { state: "reported", accessMode: "aac", supports: [] },
      } as any,
    });
    assert.deepEqual(ctx.delivery_band, { band: "2", source: "subject", subject: "math" });
    assert.equal(ctx.access_plan?.choiceCount, 2);
    assert.equal(ctx.access_settings.response_method, "partner_assisted");
    assert.equal(ctx.access_settings.aac, true);
    assert.equal(ctx.access_settings.read_aloud, true);
    assert.equal(ctx.access_settings.breaks, "frequent");
    assert.equal(ctx.profile_revision_id, "rev-1");
  });

  test("a stale profile is SUPPORTED and stale; a usable profile with no level stays STANDARD", async () => {
    const { buildHomeworkLearnerContext } = await import("../src/lib/homework-learner-context.js");
    const stale = buildHomeworkLearnerContext({ learnerId: LEARNER, tenantId: null, fetched: { state: "stale", context: {} }, subject: "math" });
    assert.equal(stale.profile_state, "stale");
    assert.equal(stale.functioning_level_profile.level, "SUPPORTED");
    const plain = buildHomeworkLearnerContext({ learnerId: LEARNER, tenantId: null, fetched: { state: "usable", context: {} }, subject: "math" });
    assert.equal(plain.profile_state, "approved");
    assert.equal(plain.functioning_level_profile.level, "STANDARD");
  });

  test("the key guard fails closed on any key outside the allowlist", async () => {
    const { assertHomeworkLearnerContextKeys } = await import("../src/lib/homework-learner-context.js");
    assert.throws(() => assertHomeworkLearnerContextKeys({ learner_id: "x", parent_notes: "y" }), /parent_notes/);
    assert.doesNotThrow(() => assertHomeworkLearnerContextKeys({ learner_id: "x", profile_state: "approved" }));
  });

  test("Classroom Sync companion rows ({id, prompt}) are readable", async () => {
    const { normalizeHomeworkProblem } = await import("../src/routes/homework.js");
    assert.deepEqual(normalizeHomeworkProblem({ id: "prob-1", prompt: "Read pages 4-6" }, 1), { itemNumber: "1", text: "Read pages 4-6" });
    assert.deepEqual(
      normalizeHomeworkProblem({ id: "prob-2", number: 2, original: "Read pages 4-6", prompt: "Read pages 4-6" }, 2),
      { itemNumber: "2", text: "Read pages 4-6" },
    );
  });

  test("homeworkOcrFailure maps upstream statuses to typed client errors", async () => {
    const { homeworkOcrFailure } = await import("../src/routes/homework.js");
    assert.equal(homeworkOcrFailure(429, "{}").status, 429);
    assert.equal(homeworkOcrFailure(400, "{}").status, 400);
    const refused = homeworkOcrFailure(422, JSON.stringify({ detail: { error: { code: "ocr_refused", retryable: false, message: "m" } } }));
    assert.equal(refused.status, 502);
    assert.equal((refused.body.ocr as any).code, "ocr_refused");
  });
});

describe("HW-3 step 4: the hint ladder is keyed to the access plan", () => {
  test("no policy → the default ladder, unchanged (reread 0, prompt 1-2, scaffold 3+)", async () => {
    const { deriveRung } = await import("../src/lib/answer-withholding.js");
    const rungs = [0, 1, 2, 3, 4].map((hintCount) => deriveRung({ hintCount, learnerSubmittedAnswer: false }));
    assert.deepEqual(rungs, ["reread", "prompt", "prompt", "scaffold", "scaffold"]);
  });

  test("hintPolicy immediate skips the re-read rung", async () => {
    const { deriveRung } = await import("../src/lib/answer-withholding.js");
    const policy = { hintPolicy: "immediate", functioningLevel: "STANDARD", deliveryBand: "6" };
    assert.equal(deriveRung({ hintCount: 0, learnerSubmittedAnswer: false, policy }), "prompt");
  });

  test("examplesRequired brings the parallel worked example right after the first hint", async () => {
    const { deriveRung } = await import("../src/lib/answer-withholding.js");
    const policy = { hintPolicy: "after_first_error", examplesRequired: 1, functioningLevel: "STANDARD", deliveryBand: "6" };
    // turn 0 re-read, turn 1 the first hint, turn 2 the worked example
    // (the default ladder is still on a hint at turn 2).
    assert.equal(deriveRung({ hintCount: 0, learnerSubmittedAnswer: false, policy }), "reread");
    assert.equal(deriveRung({ hintCount: 1, learnerSubmittedAnswer: false, policy }), "prompt");
    assert.equal(deriveRung({ hintCount: 2, learnerSubmittedAnswer: false, policy }), "scaffold");
    assert.equal(deriveRung({ hintCount: 2, learnerSubmittedAnswer: false }), "prompt");
    // With hints from the first turn, the example follows one hint.
    const immediate = { ...policy, hintPolicy: "immediate" };
    assert.equal(deriveRung({ hintCount: 0, learnerSubmittedAnswer: false, policy: immediate }), "prompt");
    assert.equal(deriveRung({ hintCount: 1, learnerSubmittedAnswer: false, policy: immediate }), "scaffold");
  });

  test("higher support scaffolds sooner; a K-2 band stays stricter", async () => {
    const { deriveRung } = await import("../src/lib/answer-withholding.js");
    const supported = { functioningLevel: "SUPPORTED", deliveryBand: "5" };
    assert.equal(deriveRung({ hintCount: 2, learnerSubmittedAnswer: false, policy: supported }), "scaffold");
    const supportedLowBand = { functioningLevel: "SUPPORTED", deliveryBand: "2" };
    assert.equal(deriveRung({ hintCount: 2, learnerSubmittedAnswer: false, policy: supportedLowBand }), "prompt");
    const standardLowBand = { functioningLevel: "STANDARD", deliveryBand: "K" };
    assert.equal(deriveRung({ hintCount: 2, learnerSubmittedAnswer: false, policy: standardLowBand }), "prompt");
  });

  test("a submitted answer is always the review rung", async () => {
    const { deriveRung } = await import("../src/lib/answer-withholding.js");
    assert.equal(deriveRung({ hintCount: 0, learnerSubmittedAnswer: true, policy: { hintPolicy: "immediate" } }), "review_chat");
  });
});

describe("HW-3: break prompts follow the plan's cadence", () => {
  test("cadence by break policy; minimal and no plan → none", async () => {
    const { homeworkBreakCadenceMinutes } = await import("../src/routes/homework.js");
    assert.equal(homeworkBreakCadenceMinutes({ access_plan: { breakPolicy: "frequent" } }), 5);
    assert.equal(homeworkBreakCadenceMinutes({ access_plan: { breakPolicy: "standard" } }), 10);
    assert.equal(homeworkBreakCadenceMinutes({ access_plan: { breakPolicy: "minimal" } }), null);
    assert.equal(homeworkBreakCadenceMinutes({ access_plan: null }), null);
  });

  test("due after the cadence since the start or the last break prompt", async () => {
    const { isHomeworkBreakDue } = await import("../src/routes/homework.js");
    const now = new Date("2026-11-06T10:10:00Z");
    assert.equal(isHomeworkBreakDue({ cadenceMinutes: 5, startedAt: "2026-11-06T10:06:00Z", lastBreakPromptAt: null, now }), false);
    assert.equal(isHomeworkBreakDue({ cadenceMinutes: 5, startedAt: "2026-11-06T10:04:00Z", lastBreakPromptAt: null, now }), true);
    assert.equal(
      isHomeworkBreakDue({ cadenceMinutes: 5, startedAt: "2026-11-06T09:00:00Z", lastBreakPromptAt: "2026-11-06T10:08:00Z", now }),
      false,
    );
    assert.equal(isHomeworkBreakDue({ cadenceMinutes: null, startedAt: "2026-11-06T09:00:00Z", lastBreakPromptAt: null, now }), false);
  });
});
