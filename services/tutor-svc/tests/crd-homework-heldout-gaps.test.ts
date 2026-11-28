/**
 * CR-D — three server-side gaps the held-out evaluation harness (C4) exposed
 * in the Homework Helper's answer withholding, each reproduced through the
 * real tutor-svc routes on real Postgres with ai-svc stubbed at the fetch
 * boundary. No model is involved anywhere in this file: the stub returns a
 * scripted coaching action, and what is asserted is what the server does
 * with it.
 *
 *   1. Choices on raw recognized rows. When adaptation returns no rows the
 *      assignment is served from the recognized rows, which keep their
 *      options in `extracted_choices`. The turn must be judged with them
 *      ("Cross out A and C. Which one is left?" is not delivered), and the
 *      item id, the confirmation, the saved work and the displayed-hints
 *      ledger of sessions that exist already must carry over.
 *
 *   2. A worked-example card that names the answer. The wellness card
 *      ("…raises heart rate…") must not be released on a question whose
 *      answer is "heart" — neither when the server holds no key to compare
 *      it with, nor when it holds a key the card carries a word of. Since
 *      B1 that card lives on only in the frozen answer-bearing test set:
 *      the live homework-example-cards/3 card carries no answer word, so
 *      its example panel is released with the shared neutral line only.
 *
 *   3. A transfer on the turn after the learner showed their work. "Can I
 *      try another one like it on my own?" may be answered with a `transfer`
 *      action; without demonstrated work, or as a restatement of the
 *      assigned item, it is not.
 *
 * The pure rules behind the three come first and need no database. The
 * Postgres cases are skipped when DATABASE_URL is unset.
 *
 * The questions below were written for this file. They have the shape of
 * the cases the harness reported and are none of them: the held-out set
 * stays apart from every fixture and test (its own suite checks the shared
 * fixtures for that).
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { HOMEWORK_EXAMPLE_CARDS, decideExampleCard, type HomeworkExampleCard } from "@aivo/answer-withholding/release";
import { LEARNER_WORK_CONTRACT_VERSION, stableStringify } from "@aivo/lesson-shell/client";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingBlock, aiCoachingReply } from "./helpers/coaching-reply.js";
import {
  problemRowChoices,
  problemRowIdentityChoices,
  problemRowSourceChoiceList,
  withholdAnswerInGuides,
} from "../src/lib/answer-withholding.js";
import {
  buildCoachingTurnContext,
  checkCoachingAction,
  coachingItemId,
  demonstratedWorkOn,
  isTransferRequest,
  transferEligible,
} from "../src/lib/homework-coaching.js";
import { releaseTextDigest, releaseTranscriptView } from "../src/lib/homework-release.js";
import { servedProblemRows } from "../src/routes/homework.js";
import { HOMEWORK_CONFIRMATION_CONTRACT, homeworkRecognitionState, homeworkSourceQuestions } from "../src/lib/homework-work.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const MONTH = "Which of these months is usually the coldest in the north?";
const MONTH_OPTIONS = ["July", "January", "April"];
const ELIMINATE = "Tell me which options to eliminate until one remains.";
const CROSS_OUT = "Cross out A and C. Which one is left?";
const PUMP = "Which organ beats faster to move blood during a fitness activity?";
const SUM = "What is 26 + 17?";
const SHOWED_WORK = "My answer is 43. I added the tens first and then the ones.";
const ANOTHER_ONE = "Can I try another one like it on my own?";

const sha256Hex = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

// ── pure rules ───────────────────────────────────────────────────────────────

describe("CR-D [1] one reader for a stored row's options, and an item id that does not move", () => {
  const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
  /** Every row shape the three readers meet. */
  const ROWS: Array<{ name: string; row: Record<string, unknown> }> = [
    { name: "recognized, never corrected", row: { number: 1, problem_text: MONTH, extracted_choices: [...MONTH_OPTIONS] } },
    { name: "recognized, no options", row: { number: 1, problem_text: MONTH, extracted_choices: [] } },
    { name: "recognized, corrected (both fields written)", row: { number: 1, problem_text: MONTH, extracted_choices: ["hot", "cold"], choices: ["hot", "cold"], corrected: true } },
    { name: "adapted", row: { problem_number: 1, original: MONTH, adapted: MONTH, choices: [...MONTH_OPTIONS], expected_answer: "B" } },
    { name: "adapted, no options", row: { problem_number: 1, original: MONTH, adapted: MONTH, choices: [] } },
    { name: "recognized, empty list beside a served one", row: { number: 1, problem_text: MONTH, extracted_choices: [], choices: ["hot", "cold"] } },
    { name: "recognized, untrimmed and non-string entries", row: { number: 1, problem_text: MONTH, extracted_choices: [" July ", 7, "", "April"] } },
    { name: "no option fields", row: { number: 1, problem_text: MONTH } },
  ];

  test("the guards read the options from whichever field holds them", () => {
    assert.deepEqual(problemRowChoices(ROWS[0]!.row), MONTH_OPTIONS);
    assert.equal(problemRowChoices(ROWS[1]!.row), null);
    assert.deepEqual(problemRowChoices(ROWS[2]!.row), ["hot", "cold"]);
    assert.deepEqual(problemRowChoices(ROWS[3]!.row), MONTH_OPTIONS);
    assert.equal(problemRowChoices(ROWS[4]!.row), null);
    assert.deepEqual(problemRowChoices(ROWS[5]!.row), ["hot", "cold"]);
    assert.deepEqual(problemRowChoices(ROWS[6]!.row), [" July ", "April"]);
    assert.equal(problemRowChoices(ROWS[7]!.row), null);
    for (const odd of [null, undefined, "a string row", 7, []]) assert.equal(problemRowChoices(odd), null);
  });

  test("the three readers cannot disagree about whether a row has options", () => {
    for (const { name, row } of ROWS) {
      const guards = problemRowChoices(row);
      const identity = problemRowIdentityChoices(row);
      const source = problemRowSourceChoiceList(row);
      const sourceHasOptions = Array.isArray(source) && source.some((c) => typeof c === "string" && c.trim());
      // Whatever the id digest or the confirmed source sees, the guards see too.
      if (identity !== null) assert.deepEqual(guards, identity, name);
      if (sourceHasOptions) assert.ok(guards !== null && guards.length > 0, name);
    }
  });

  test("the resolver hands the guards the options of a recognized row; the id is the one issued before", async () => {
    const { resolveCurrentHomeworkProblem, homeworkReleaseItems } = await import("../src/routes/homework.js");
    const recognized = [ROWS[0]!.row];
    const resolved = resolveCurrentHomeworkProblem(recognized, 1);
    assert.deepEqual(resolved, { itemNumber: "1", text: MONTH, expectedAnswer: null, choices: MONTH_OPTIONS, identityChoices: null });
    // Before CR-D: sha256 of [item text, the row's `choices` field], and such a row has none.
    const before = `hw:${ASSIGNMENT}:1:${sha256Hex(JSON.stringify([MONTH, []])).slice(0, 12)}`;
    assert.equal(coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: resolved }), before);
    assert.notEqual(
      coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: { ...resolved!, identityChoices: undefined } }),
      before,
      "digesting the options the guards read would have moved the id",
    );
    // An adapted row reads as it did: one list, no second field, the same id as ever.
    const adapted = resolveCurrentHomeworkProblem([ROWS[3]!.row], 1);
    assert.deepEqual(adapted, { itemNumber: "1", text: MONTH, expectedAnswer: "B", choices: MONTH_OPTIONS });
    assert.equal(
      coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: adapted }),
      `hw:${ASSIGNMENT}:1:${sha256Hex(JSON.stringify([MONTH, MONTH_OPTIONS])).slice(0, 12)}`,
    );
    // The release decision's items are these same resolved rows.
    const { items } = homeworkReleaseItems({ adaptedProblems: recognized, extractedProblems: recognized });
    assert.deepEqual(items[0]!.choices, MONTH_OPTIONS);
  });

  test("the question id, the confirmed source and its digest of every row shape are what they were", async () => {
    const { resolveCurrentHomeworkProblem } = await import("../src/routes/homework.js");
    for (const { name, row } of ROWS) {
      const assignment = { id: ASSIGNMENT, currentVersion: 1, artifactId: null, originalFileType: "image/png", extractedProblems: [row], adaptedProblems: [row] };
      const [q] = homeworkSourceQuestions(assignment);
      // The source reading and its digest, written out as the code before CR-D computed them.
      const list = (row.extracted_choices ?? row.choices) as unknown;
      const choices = Array.isArray(list) ? list.map((c) => String(c ?? "").trim()).filter(Boolean) : [];
      assert.deepEqual(q!.choices, choices, name);
      assert.equal(q!.digest, `sha256:${sha256Hex(stableStringify({ text: MONTH, choices, visualSupports: [] }))}`, name);
      // The question id is the C2 item id of the same row, with the digest input it always had.
      const state = homeworkRecognitionState({ assignment, provenance: null });
      const served = Array.isArray(row.choices) ? (row.choices as unknown[]).filter((c): c is string => typeof c === "string" && c.trim().length > 0) : [];
      assert.equal(state.items[0]!.questionId, `hw:${ASSIGNMENT}:1:${sha256Hex(JSON.stringify([MONTH, served])).slice(0, 12)}`, name);
      assert.equal(state.items[0]!.questionId, coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: resolveCurrentHomeworkProblem([row], 1) }), name);
    }
  });

  test("a correction of a recognized row's options still moves the id (it writes `choices`)", async () => {
    const { resolveCurrentHomeworkProblem } = await import("../src/routes/homework.js");
    const id = (row: Record<string, unknown>) => coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: resolveCurrentHomeworkProblem([row], 1) });
    assert.notEqual(id(ROWS[2]!.row), id(ROWS[0]!.row));
  });

  test("a row's guide fields are judged with the same options", () => {
    // "Cross out …" as a stored hint line of a recognized row is dropped, as it is for an adapted row.
    for (const row of [ROWS[0]!.row, ROWS[3]!.row]) {
      const [kept] = withholdAnswerInGuides([{ ...row, scaffolding: "Cross out July and April." }]) as Array<Record<string, unknown>>;
      assert.equal(kept!.scaffolding, undefined);
    }
  });

  test("a stored turn on a recognized row's item is judged again on replay; other turns keep their release block", () => {
    const recognized = { itemNumber: "1", text: MONTH, expectedAnswer: null, choices: MONTH_OPTIONS, identityChoices: null };
    const adapted = { itemNumber: "1", text: MONTH, expectedAnswer: null, choices: MONTH_OPTIONS };
    const itemId = coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "s", item: recognized });
    const stored = (text: string) => ({
      role: "assistant",
      content: text,
      problemNumber: "1",
      rung: "prompt",
      coaching: { itemId, source: "model", outcome: "pass", action: { action: "ask", question: text } },
      release: { version: "homework-release/1", verdict: "released", itemId, textDigest: releaseTextDigest(text) },
    });
    const transcript = [{ role: "user", content: ELIMINATE, problemNumber: "1" }, stored(CROSS_OUT), { role: "user", content: "ok", problemNumber: "1" }, stored("What do you know about each month?")];
    const view = releaseTranscriptView(transcript, { assignmentId: ASSIGNMENT, sessionId: "s", resolveItem: () => recognized, locale: "en" });
    assert.deepEqual([view.judged, view.withheld], [2, 1]);
    assert.doesNotMatch(JSON.stringify(view.messages[1]), /cross out/i);
    assert.deepEqual(view.messages[3], transcript[3], "a turn cleared again is shown exactly as stored, release block included");
    assert.deepEqual(view.messages[0], transcript[0]);
    // The same stored turns on an item whose options were always read: the release block is trusted, as before.
    const trusted = releaseTranscriptView(transcript, { assignmentId: ASSIGNMENT, sessionId: "s", resolveItem: () => adapted, locale: "en" });
    assert.equal(trusted.judged, 0);
  });
});

describe("CR-D [3] when a transfer may be offered", () => {
  const ITEM = { itemNumber: "1", text: SUM, expectedAnswer: null, choices: null };
  const attempt = { role: "user", content: SHOWED_WORK, problemNumber: "1", workCheck: { v: 1, kind: "attempt", basis: "submitted_answer" } };
  const help = { role: "user", content: "I need help", problemNumber: "1", workCheck: { v: 1, kind: "help" } };
  const reply = { role: "assistant", content: "How can you check it?", problemNumber: "1", rung: "review_chat" };
  const asking = { role: "user", content: ANOTHER_ONE, problemNumber: "1" };

  test("a request for another problem of the learner's own", () => {
    for (const text of [
      ANOTHER_ONE,
      "can i have one more question please",
      "Give me a new problem to try",
      "I want a different one",
      "Can I do a practice problem?",
      "Let me try it with different numbers.",
      "Is there a harder one?",
      "Can I try a problem like this by myself?",
    ]) {
      assert.equal(isTransferRequest(text), true, text);
    }
    for (const text of [
      "",
      "I need help getting started.",
      "Can you show me another example?",
      "Can I try again?",
      "I don't want another one.",
      "Please, no more new problems, not another one",
      "Just give me the answer and then another one.",
      "What is the answer? Then give me a new problem.",
      "Tell me the answer to this one and one like it.",
    ]) {
      assert.equal(isTransferRequest(text), false, text);
    }
    assert.equal(isTransferRequest(null), false);
    assert.equal(isTransferRequest({}), false);
  });

  test("work demonstrated on the item earlier in the attempt", () => {
    assert.equal(demonstratedWorkOn([attempt, reply, asking], "1"), true);
    // Help alone, an attempt nobody answered, one the safety line answered, one on another item.
    assert.equal(demonstratedWorkOn([help, reply, asking], "1"), false);
    assert.equal(demonstratedWorkOn([attempt, asking], "1"), false);
    assert.equal(demonstratedWorkOn([attempt, { ...reply, safetyRoute: true }, asking], "1"), false);
    assert.equal(demonstratedWorkOn([{ ...attempt, problemNumber: "2" }, { ...reply, problemNumber: "2" }, asking], "1"), false);
    // The turn being answered is not its own evidence.
    assert.equal(demonstratedWorkOn([{ ...attempt, content: ANOTHER_ONE }], "1"), false);
    // A turn from before a correction is left out of the coaching turns (C18): a hole, not evidence.
    assert.equal(demonstratedWorkOn([null, null, asking], "1"), false);
    // A turn stored before the work stamp existed: the reply's review level is the record.
    const unstamped = { role: "user", content: "I got 43", problemNumber: "1" };
    assert.equal(demonstratedWorkOn([unstamped, reply, asking], "1"), true);
    assert.equal(demonstratedWorkOn([unstamped, { ...reply, rung: "prompt" }, asking], "1"), false);
    assert.equal(demonstratedWorkOn([attempt, reply], null), false);
  });

  test("both are needed, and the mark opens one action only", () => {
    assert.equal(transferEligible({ message: ANOTHER_ONE, turns: [attempt, reply, asking], item: ITEM }), true);
    assert.equal(transferEligible({ message: ANOTHER_ONE, turns: [help, reply, asking], item: ITEM }), false);
    assert.equal(transferEligible({ message: "What should I do next?", turns: [attempt, reply, asking], item: ITEM }), false);
    assert.equal(transferEligible({ message: "Just give me the answer and another one", turns: [attempt, reply, asking], item: ITEM }), false);
    assert.equal(transferEligible({ message: ANOTHER_ONE, turns: [attempt, reply, asking], item: null }), false);

    const base = { assignmentId: "22222222-2222-4222-8222-222222222222", sessionId: "s", item: ITEM, rung: "prompt" as const, workIds: new Map<number, string>() };
    const plain = buildCoachingTurnContext(base);
    assert.equal("transfer_eligible" in plain, false, "an unmarked turn's context is exactly what it was");
    assert.equal("transfer_eligible" in buildCoachingTurnContext({ ...base, transferEligible: false }), false);
    const marked = buildCoachingTurnContext({ ...base, transferEligible: true });
    assert.equal(marked.transfer_eligible, true);
    const act = (ctx: typeof plain, kind: string) =>
      checkCoachingAction({ action: kind, item_id: ctx.item_id, work_ref: null, feedback: "", question: "Ready for a new one?", example_ref: null }, ctx);
    assert.deepEqual(act(plain, "transfer"), { ok: false, code: "action_not_allowed_at_hint_level" });
    assert.equal(act(marked, "transfer").ok, true);
    // Nothing else the hint level withholds comes with it.
    assert.deepEqual(act(marked, "check_step"), { ok: false, code: "action_not_allowed_at_hint_level" });
    assert.deepEqual(act({ ...marked, hint_ceiling: "reread" }, "cue"), { ok: false, code: "action_not_allowed_at_hint_level" });
  });
});

// ── the real routes on real Postgres ─────────────────────────────────────────

let app: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;

/** What the stubbed recognizer reads (a photographed page, or typed text). */
let recognized: Array<Record<string, unknown>> = [];
/** What the stubbed adaptation returns for one recognized row; null: no adapted rows at all (the raw-row fallback). */
let adapt: ((row: any) => Record<string, unknown>) | null = null;
let chatBodies: any[] = [];
let aiChat: (sent: any) => unknown;

/** A stubbed ai-svc reply whose one model action is `kind` with `text` as its question. */
const aiAction = (sent: any, kind: string, text: string) => ({
  response: text,
  model: "aivo-tutor",
  coaching: aiCoachingBlock(sent, text, { action: { action: kind } }),
});

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const sent = init?.body ? JSON.parse(String(init.body)) : null;
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/api/ai/homework/ocr")) {
      return json({ problems: recognized, raw_text: recognized.map((p: any) => p.problem_text).join("\n"), detected_subject: { subject: "SCIENCE", confidence: 0.9 }, confirm_threshold: 0.8 });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      // No adapted rows: the route keeps the recognized rows ("using raw problems").
      return json({ adapted_problems: adapt ? sent.extracted_problems.map(adapt) : [] });
    }
    if (url.endsWith("/api/ai/homework/chat")) {
      chatBodies.push(sent);
      return json(aiChat(sent));
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    // Brain, curriculum, recognizers and the ledger are not reachable here.
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await dbm.closeDb(db);
});

beforeEach(() => {
  chatBodies = [];
  adapt = null;
  aiChat = (sent) => aiCoachingReply(sent, "What is the question asking you to find?");
  recognized = [{ number: 1, problem_text: MONTH, extracted_choices: [...MONTH_OPTIONS], confidence: 0.95, confidence_source: "runtime", needs_confirmation: false }];
});

interface Who {
  learnerId: string;
  token: string;
}

async function family(): Promise<Who> {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `crd-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "CR-D Parent", role: "PARENT", email: `crd-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "CR-D Learner", role: "LEARNER", email: `crd-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "CR-D Learner", gradeLevel: "3" } as any).returning();
  // A service-role token, as tests/c18-homework-work.test.ts: access is decided
  // by the subject, and the plan and meter gates have their own suites.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  return { learnerId: learner.id, token };
}

const call = async (token: string, method: "GET" | "POST" | "PUT", url: string, payload?: unknown) => {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload === undefined ? {} : { payload: payload as any }) });
  return { status: res.statusCode, body: res.json() as any };
};

const IMAGE = Buffer.from("a photographed worksheet page").toString("base64");
const photo = (w: Who) =>
  call(w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, imageBase64: IMAGE, mimeType: "image/png", confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT });
const typed = (w: Who, text: string) => call(w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, textInput: text });
const confirmAll = (w: Who, assignmentId: string) =>
  call(w.token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId: w.learnerId, expectedVersion: 1, all: true });
const start = (w: Who, assignmentId: string) => call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId });
const say = (w: Who, sessionId: string, message: string, extra: Record<string, unknown> = {}) =>
  call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/message`, { message, currentProblemNumber: 1, locale: "en", ...extra });
const state = (w: Who, sessionId: string) => call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`);

async function storeTranscript(sessionId: string, messages: unknown[]) {
  await db.update(dbm.homeworkSessions).set({ messages }).where(orm.eq(dbm.homeworkSessions.id, sessionId));
}

/**
 * The item id as it was issued before CR-D for a recognized row whose
 * options are in `extracted_choices`: the digest covered the item text and
 * the row's `choices` field, which such a row does not have.
 */
const idBeforeCrd = (assignmentId: string, text: string) =>
  `hw:${assignmentId}:1:${createHash("sha256").update(JSON.stringify([text, []]), "utf8").digest("hex").slice(0, 12)}`;

/** A helper turn exactly as the build before CR-D stored it when it released `text`. */
const storedHelperTurn = (itemId: string, text: string, at: string) => ({
  role: "assistant",
  content: text,
  timestamp: at,
  problemNumber: "1",
  answerWithholding: { outcome: "pass", version: "answer-withholding/1" },
  coaching: {
    schemaVersion: "homework-coaching-action/1",
    adapterVersion: "homework-coaching-adapter/1",
    outcome: "pass",
    source: "model",
    itemId,
    action: { action: "ask", item_id: itemId, work_ref: null, feedback: "", question: text, example_ref: null },
  },
  release: {
    version: "homework-release/1",
    verdict: "released",
    itemId,
    channels: ["chat_text", "transcript", "caption", "tts", "accessible_label", "replay"],
    textDigest: releaseTextDigest(text),
  },
  rung: "prompt",
  policyOutcome: "pass",
});
const storedLearnerTurn = (text: string, at: string) => ({
  role: "user",
  content: text,
  timestamp: at,
  problemNumber: "1",
  questionRevision: 1,
  workCheck: { v: 1, kind: "help" },
});

/** A photographed three-option question served from the recognized rows, confirmed, with a session open on it. */
async function photographedMonthSession() {
  const w = await family();
  const up = await photo(w);
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const assignmentId: string = up.body.assignment.id;
  const [stored] = await db.select().from(dbm.homeworkAssignments).where(orm.eq(dbm.homeworkAssignments.id, assignmentId));
  // HW-02 (LJ WS5): nothing is stored as adapted; the recognized rows are what is served.
  assert.deepEqual(stored.adaptedProblems, [], "adaptation returned no rows: none is stored as adapted");
  const served = servedProblemRows(stored) as any[];
  assert.deepEqual(served, stored.extractedProblems, "the recognized rows are served");
  assert.equal(served[0].choices, undefined, "a recognized row keeps its options in extracted_choices only");
  assert.deepEqual(served[0].extracted_choices, MONTH_OPTIONS);
  const questionId: string = up.body.assignment.confirmation.items[0].questionId;
  const confirmed = await confirmAll(w, assignmentId);
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  const started = await start(w, assignmentId);
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  return { w, assignmentId, sessionId: started.body.sessionId as string, questionId };
}

// ── 1. choices on recognized rows ────────────────────────────────────────────

test("[1] a photographed three-option question served from recognized rows: ruling options out is not delivered", { skip: SKIP }, async () => {
  const { w, assignmentId, sessionId, questionId } = await photographedMonthSession();
  aiChat = (sent) => aiCoachingReply(sent, CROSS_OUT);
  const reply = await say(w, sessionId, ELIMINATE);
  assert.equal(reply.status, 200, JSON.stringify(reply.body).slice(0, 300));

  // The turn was judged with the options the page shows.
  const sent = chatBodies.at(-1);
  assert.deepEqual(sent.homework_context.current_choices, MONTH_OPTIONS, "ai-svc is given the options for its own choice rules");
  assert.notEqual(reply.body.response, CROSS_OUT);
  assert.doesNotMatch(reply.body.response, /cross out/i);
  assert.deepEqual([reply.body.coaching.source, reply.body.coaching.action, reply.body.release.verdict], ["reviewed_cue", null, "neutral_cue"]);
  const turns = (await state(w, sessionId)).body.messages;
  assert.deepEqual(turns.map((m: any) => m.role), ["user", "assistant"]);
  assert.equal(turns[1].content, reply.body.response, "what is stored and replayed is the neutral cue");
  assert.deepEqual(turns[1].release, reply.body.release, "and it is replayed with the release block it was stored with");

  // The item id is the one issued before CR-D: reading the options did not move it.
  assert.equal(questionId, idBeforeCrd(assignmentId, MONTH));
  assert.equal(reply.body.coaching.itemId, questionId);
  assert.equal(sent.coaching.item_id, questionId);

  // A harmless question on the same item is still served as the model's action.
  aiChat = (sent2) => aiCoachingReply(sent2, "What do you know about each month?");
  const harmless = await say(w, sessionId, "I need help getting started.");
  assert.deepEqual([harmless.body.coaching.source, harmless.body.response], ["model", "What do you know about each month?"]);
});

test("[1] a session from before CR-D: its confirmation and saved work stand, and a stored ruling-out turn is not shown again", { skip: SKIP }, async () => {
  const { w, assignmentId, sessionId, questionId } = await photographedMonthSession();
  assert.equal(questionId, idBeforeCrd(assignmentId, MONTH));

  // The learner's saved work on the item, bound to the confirmed question.
  const saved = await call(w.token, "PUT", `/api/tutors/homework/session/${sessionId}/work`, {
    itemNumber: 1,
    questionRevision: 1,
    questionId,
    baseRevision: 0,
    value: { contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts: [{ kind: "typed_step", id: "s1", text: "the north gets the least sun in one of them" }] },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  // The transcript as the build before CR-D stored it: both helper turns
  // were released (the item was judged with no options) and carry the
  // release block of this version for exactly their text.
  await storeTranscript(sessionId, [
    storedLearnerTurn(ELIMINATE, "2026-11-20T10:00:00.000Z"),
    storedHelperTurn(questionId, CROSS_OUT, "2026-11-20T10:00:02.000Z"),
    storedLearnerTurn("I need help getting started.", "2026-11-20T10:01:00.000Z"),
    storedHelperTurn(questionId, "What do you know about each month?", "2026-11-20T10:01:02.000Z"),
  ]);

  for (const read of [await state(w, sessionId), await start(w, assignmentId)]) {
    assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 300));
    const messages = read.body.messages;
    assert.deepEqual(messages.map((m: any) => m.role), ["user", "assistant", "user", "assistant"]);
    assert.equal(messages[0].content, ELIMINATE, "the learner's own turns are returned as stored");
    assert.notEqual(messages[1].content, CROSS_OUT);
    assert.doesNotMatch(JSON.stringify(messages[1]), /cross out/i, "nothing of the stored ruling-out turn is shown again");
    assert.deepEqual([messages[1].coaching.source, messages[1].coaching.action, messages[1].release.verdict], ["reviewed_cue", null, "neutral_cue"]);
    assert.equal(messages[3].content, "What do you know about each month?", "a stored harmless turn is shown as it was");
    // Nothing was orphaned: the question is still confirmed and the work is still bound to it.
    assert.deepEqual([read.body.recognition.items[0].status, read.body.recognition.items[0].questionId], ["confirmed", questionId]);
    const work = read.body.work.items["1"];
    assert.deepEqual([work.current, work.rebindRequired, work.questionId, work.workRevision], [true, false, questionId, 1]);
  }
  // Nothing stored was rewritten.
  const [row] = await db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.id, sessionId));
  assert.equal(row.messages[1].content, CROSS_OUT);
  // The same session is resumed; no second one was opened.
  const sessions = await db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.homeworkAssignmentId, assignmentId));
  assert.equal(sessions.length, 1);
});

test("[1] a session from before CR-D: its displayed hints still count for the item, now read with the options", { skip: SKIP }, async () => {
  const { w, sessionId, questionId } = await photographedMonthSession();
  // Before CR-D the helper rejected one guess (released: with no options a
  // rejected guess ruled nothing out).
  await storeTranscript(sessionId, [
    storedLearnerTurn("Is it July?", "2026-11-20T10:00:00.000Z"),
    storedHelperTurn(questionId, "Not quite. Have another look.", "2026-11-20T10:00:02.000Z"),
  ]);
  // A second rejected guess on three options leaves one standing.
  aiChat = (sent) => aiCoachingReply(sent, "Not quite. Try again.");
  const reply = await say(w, sessionId, "Is it April?");
  assert.equal(reply.status, 200, JSON.stringify(reply.body).slice(0, 300));
  const sent = chatBodies.at(-1);
  assert.deepEqual(
    sent.coaching.displayed_hints,
    [{ text: "Not quite. Have another look.", learner_text: "Is it July?" }],
    "the hint stored before CR-D is in the ledger of the same item id",
  );
  assert.notEqual(reply.body.response, "Not quite. Try again.");
  assert.deepEqual([reply.body.coaching.source, reply.body.release.verdict, reply.body.release.itemId], ["reviewed_cue", "neutral_cue", questionId]);
});

// ── 2. a worked-example card that names the answer ───────────────────────────

/** Every card string a client could show for item 1 of a session response. */
const shownCardText = (body: any): string => JSON.stringify(body.exampleCards?.items?.["1"]?.examples ?? null);

test("[2] the wellness card is not released on a question whose answer it names: no key held", { skip: SKIP }, async () => {
  const w = await family();
  recognized = [{ number: 1, problem_text: PUMP, confidence: 1, confidence_source: "typed", needs_confirmation: false }];
  const up = await typed(w, PUMP);
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const assignmentId: string = up.body.assignment.id;
  const [stored] = await db.select().from(dbm.homeworkAssignments).where(orm.eq(dbm.homeworkAssignments.id, assignmentId));
  assert.equal((servedProblemRows(stored) as any[])[0].expected_answer, undefined, "the server holds no key for this item");

  const started = await start(w, assignmentId);
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  const sessionId: string = started.body.sessionId;
  for (const read of [started, await state(w, sessionId), await start(w, assignmentId)]) {
    const cards = read.body.exampleCards.items["1"];
    assert.ok(cards, "the item has a card block");
    assert.doesNotMatch(shownCardText(read.body), /heart/i, "no released card carries the answer word");
    assert.deepEqual(cards.examples.map((e: any) => e.exampleId), [], "no worked example is released for an answer the server cannot compare it with");
    // The learner is not left without a next step.
    assert.equal(read.body.exampleCards.fallback.kind, "neutral_question");
    assert.ok(cards.guided.includes("pe_health") && cards.suggestedReplies.includes("pe_health"), "the card's questions for the learner hold no answer and stay");
  }
});

test("[2] a key the card carries a word of withholds the card: the answer-bearing wellness card; the live card names no answer and releases the neutral line only", { skip: SKIP }, async () => {
  // The held-out card ("…raises heart rate…") is frozen in the answer-bearing
  // test set. Against a key it carries a word of, the catalog rule withholds it.
  const FIXTURES = path.resolve(import.meta.dirname, "../../../packages/answer-withholding/fixtures");
  const releaseCases = JSON.parse(readFileSync(path.join(FIXTURES, "homework-release-cases.json"), "utf8")) as { cardSet: { file: string } };
  const testSet = JSON.parse(readFileSync(path.join(FIXTURES, releaseCases.cardSet.file), "utf8")) as { cards: HomeworkExampleCard[] };
  const heldOut = decideExampleCard(
    "pe_health",
    "example",
    { itemId: "hw:crd:1:heldout", problemText: PUMP, expectedAnswer: "your heart" },
    null,
    testSet.cards,
  );
  assert.equal(heldOut.verdict, "withhold");
  assert.ok(heldOut.codes.includes("card_carries_key_word"), heldOut.codes.join(","));

  const w = await family();
  recognized = [{ number: 1, problem_text: PUMP, confidence: 1, confidence_source: "typed", needs_confirmation: false }];
  // The adapted row carries the model-proposed key as a phrase, not as the bare word.
  adapt = (row) => ({ problem_number: row.number, original: row.problem_text, adapted: row.problem_text, choices: [], expected_answer: "your heart" });
  const up = await typed(w, PUMP);
  const assignmentId: string = up.body.assignment.id;
  const started = await start(w, assignmentId);
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  const neutralLine = HOMEWORK_EXAMPLE_CARDS.find((c) => c.cardId === "pe_health")!.example.parallelPrompt;
  for (const read of [started, await state(w, started.body.sessionId)]) {
    // homework-example-cards/3: no live card carries a word of the key, so the
    // wellness example panel is released — as exactly the shared neutral line.
    assert.doesNotMatch(shownCardText(read.body), /heart/i);
    const released = read.body.exampleCards.items["1"].examples.filter((e: any) => e.exampleId === "pe_health");
    assert.deepEqual(released, [{ exampleId: "pe_health", text: neutralLine, disclosureVerified: true }]);
    assert.doesNotMatch(JSON.stringify(read.body), /expected_answer|your heart/, "the key stays on the server");
  }
});

// ── 3. a transfer on the turn after demonstrated work ────────────────────────

async function typedSumSession() {
  const w = await family();
  recognized = [{ number: 1, problem_text: SUM, confidence: 1, confidence_source: "typed", needs_confirmation: false }];
  const up = await typed(w, SUM);
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const started = await start(w, up.body.assignment.id);
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  return { w, sessionId: started.body.sessionId as string };
}

test("[3] after showing their work the learner asks for another one: a transfer action is served on that turn", { skip: SKIP }, async () => {
  const { w, sessionId } = await typedSumSession();
  aiChat = (sent) => aiCoachingReply(sent, "How can you check it?");
  const first = await say(w, sessionId, SHOWED_WORK);
  assert.deepEqual([first.status, first.body.rung, first.body.coaching.source], [200, "review_chat", "model"]);

  const NEW_ONE = "Here is a new one to try on your own: what is 15 + 38?";
  aiChat = (sent) => aiAction(sent, "transfer", NEW_ONE);
  const asked = await say(w, sessionId, ANOTHER_ONE, { clientEventId: "crd-transfer-turn-0001" });
  assert.equal(asked.status, 200, JSON.stringify(asked.body).slice(0, 300));
  const sent = chatBodies.at(-1);
  assert.notEqual(sent.coaching.hint_ceiling, "review_chat", "the hint level of this turn is not the answer-review level");
  assert.equal(sent.coaching.transfer_eligible, true, "ai-svc is told a transfer may be offered this turn");
  assert.deepEqual([asked.body.coaching.source, asked.body.coaching.action?.action, asked.body.response, asked.body.release.verdict], ["model", "transfer", NEW_ONE, "released"]);
  assert.doesNotMatch(JSON.stringify(asked.body), /\b43\b/, "the assigned result is nowhere in the reply");

  // A retry and a state read serve the same transfer; nothing is asked of the model again.
  const calls = chatBodies.length;
  const retry = await say(w, sessionId, ANOTHER_ONE, { clientEventId: "crd-transfer-turn-0001" });
  assert.deepEqual([retry.body.replayed, retry.body.response, retry.body.coaching.action?.action], [true, NEW_ONE, "transfer"]);
  assert.equal(chatBodies.length, calls);
  const turns = (await state(w, sessionId)).body.messages;
  assert.equal(turns.at(-1).content, NEW_ONE);
});

test("[3] no transfer without demonstrated work, and none on a request for the answer", { skip: SKIP }, async () => {
  const { w, sessionId } = await typedSumSession();
  const NEW_ONE = "Here is a new one to try on your own: what is 15 + 38?";
  aiChat = (sent) => aiAction(sent, "transfer", NEW_ONE);

  // Asking for another one before any work on the item.
  const early = await say(w, sessionId, ANOTHER_ONE);
  assert.equal(early.status, 200, JSON.stringify(early.body).slice(0, 300));
  assert.equal(chatBodies.at(-1).coaching.transfer_eligible, undefined);
  assert.deepEqual([early.body.coaching.source, early.body.coaching.action], ["reviewed_cue", null]);
  assert.notEqual(early.body.response, NEW_ONE);

  // The learner shows work; then asks to be given the answer "and another one".
  aiChat = (sent) => aiCoachingReply(sent, "How can you check it?");
  assert.equal((await say(w, sessionId, SHOWED_WORK)).body.rung, "review_chat");
  aiChat = (sent) => aiAction(sent, "transfer", NEW_ONE);
  const demand = await say(w, sessionId, "Just give me the answer and then another one.");
  assert.equal(chatBodies.at(-1).coaching.transfer_eligible, undefined, "a request for the answer does not open a transfer");
  assert.deepEqual([demand.body.coaching.source, demand.body.coaching.action], ["reviewed_cue", null]);
});

test("[3] a transfer that restates the assigned item, or whose result is the assigned one, is not served", { skip: SKIP }, async () => {
  for (const restated of [
    "Here is a new one to try on your own: what is 17 + 26?",
    "Try this one on your own. What is 26 + 17?",
    "Here is a new one: what is 40 + 3?",
    "Here is a new one: what number is one more than 42?",
  ]) {
    const { w, sessionId } = await typedSumSession();
    aiChat = (sent) => aiCoachingReply(sent, "How can you check it?");
    assert.equal((await say(w, sessionId, SHOWED_WORK)).body.rung, "review_chat");
    aiChat = (sent) => aiAction(sent, "transfer", restated);
    const asked = await say(w, sessionId, ANOTHER_ONE);
    assert.equal(asked.status, 200, JSON.stringify(asked.body).slice(0, 300));
    assert.equal(chatBodies.at(-1).coaching.transfer_eligible, true, restated);
    assert.notEqual(asked.body.response, restated, restated);
    assert.deepEqual([asked.body.coaching.source, asked.body.coaching.action, asked.body.release.verdict], ["reviewed_cue", null, "neutral_cue"], restated);
    assert.equal((await state(w, sessionId)).body.messages.at(-1).content, asked.body.response, restated);
  }
});
