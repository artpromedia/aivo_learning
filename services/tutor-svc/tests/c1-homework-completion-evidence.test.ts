/**
 * C1 — homework progress and XP come from verified attempts and revisions,
 * not from self-marked completion.
 *
 * Before: POST /api/tutors/homework/session/:sessionId/complete stored the
 * posted `problemsAttempted` / `problemsCompleted`, derived completionQuality
 * from them and returned min(problemsCompleted * 10, 50) XP. Five taps on
 * "mark done" were worth fifty XP.
 *
 * After: the posted counts are a self-report. The persisted summary,
 * completionQuality and XP are counted from the work and review events the
 * service recorded (src/lib/homework-completion-evidence.ts).
 *
 * Two layers:
 *
 *   1. the fold over a stored transcript (hermetic): empty, draft-only,
 *      accessible artifact, incorrect genuine attempt, revision, supported
 *      success, independent change-of-item check, repeated event id, answer
 *      requests, helper chat alone, old rows, and the shared wire contract;
 *   2. the real routes on real Postgres (ai-svc stubbed at the network
 *      boundary): five done taps, an unsupported posted count, the full
 *      journey through /message and /state, concurrent finish, repeated
 *      event id, an old row, an offline replay, and the two answer requests.
 *
 * The Postgres cases are skipped when DATABASE_URL is unset.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  HOMEWORK_COMPLETION_EVIDENCE_VERSION,
  HOMEWORK_XP_CAP,
  HOMEWORK_XP_PER_VERIFIED_ITEM,
  classifyHomeworkTurn,
  foldHomeworkCompletionEvidence,
  homeworkEffortXp,
  legacyHomeworkCompletionEvidence,
  storedHomeworkCompletionEvidence,
  turnCarriesSavedWork,
  type HomeworkEvidenceItem,
} from "../src/lib/homework-completion-evidence.js";
// The contract both clients read the response with. tutor-svc does not depend
// on @aivo/lesson-shell, so the shared reader is imported by relative path.
import {
  HOMEWORK_COMPLETION_EVIDENCE_VERSION as SHARED_VERSION,
  HOMEWORK_XP_CAP as SHARED_XP_CAP,
  HOMEWORK_XP_PER_VERIFIED_ITEM as SHARED_XP_PER_ITEM,
  homeworkEffortXp as sharedEffortXp,
  readHomeworkCompletionEvidence,
} from "../../../packages/lesson-shell/src/homework-journey.js";

// ── fixtures ────────────────────────────────────────────────────────────────

/** Five keyed problems. Keys stay server-side; nothing here is learner data. */
const PROBLEMS = [
  { problem_number: 1, adapted: "In which year did the French Revolution begin?", expected_answer: "1789", choices: ["1776", "1789", "1815", "1848"] },
  { problem_number: 2, adapted: "Which city is the capital of France?", expected_answer: "Paris" },
  { problem_number: 3, adapted: "What is a shape with six sides called?", expected_answer: "hexagon" },
  { problem_number: 4, adapted: "Name the river that flows through Cairo.", expected_answer: "Nile" },
  { problem_number: 5, adapted: "Which planet is known as the red planet?", expected_answer: "Mars", choices: ["Venus", "Mars", "Jupiter", "Saturn"] },
];
const ITEMS: HomeworkEvidenceItem[] = PROBLEMS.map((p) => ({
  itemNumber: String(p.problem_number),
  text: p.adapted,
  expectedAnswer: p.expected_answer,
  choices: p.choices ?? null,
}));
const KEYS = PROBLEMS.map((p) => p.expected_answer);

/** The client's check sentence (apps/web/messages/en.json homeworkHelper.chatPanel.checkMessage). */
const check = (n: number, answer: string) => `My answer for question ${n} is: “${answer}”. Can we check my thinking?`;
/** The same sentence in Spanish (apps/web/messages/es.json). */
const checkEs = (n: number, answer: string) => `Mi respuesta a la pregunta ${n} es: “${answer}”. ¿Revisamos cómo lo pensé?`;

let seq = 0;
/** One learner turn and the coach reply the service stored after it. */
function exchange(n: number | null, content: string, extra: Record<string, unknown> = {}, reply: Record<string, unknown> = {}) {
  seq += 1;
  const problemNumber = n == null ? null : String(n);
  return [
    { role: "user", content, timestamp: "2026-11-23T10:00:00.000Z", clientEventId: `evt-${seq}`, problemNumber, ...extra },
    { role: "assistant", content: "Tell me how you got that.", timestamp: "2026-11-23T10:00:01.000Z", problemNumber, ...reply },
  ];
}

const ZERO = {
  version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
  basis: "server_events",
  totalItems: 5,
  selfReportedDone: null,
  selfReportedAttempted: null,
  verifiedAttempts: 0,
  verifiedAttemptEvents: 0,
  revisions: 0,
  revisionEvents: 0,
  supportedDemonstrations: 0,
  independentDemonstrations: 0,
  itemsWithHelp: 0,
  draftOnlyItems: 0,
  answerRequests: 0,
  // CR-F: a count of items whose worked solution was revealed (none here).
  solutionsRevealed: 0,
  xpEarned: 0,
};

// ── 1. the fold ─────────────────────────────────────────────────────────────

describe("C1 completion evidence — the fold over the service's own records", () => {
  test("five open → mark-done rows, no work: five self-reports, zero verified attempts, zero XP", () => {
    // A done tap never reaches the service; all it sees is the posted count.
    const { evidence, completionQuality } = foldHomeworkCompletionEvidence({
      messages: [],
      items: ITEMS,
      drafts: {},
      selfReported: { done: 5, attempted: 5 },
    });
    assert.deepEqual(evidence, { ...ZERO, selfReportedDone: 5, selfReportedAttempted: 5 });
    assert.equal(completionQuality, 0);
    // Before C1 the same request returned min(5 * 10, 50).
    assert.equal(Math.min(5 * 10, 50), 50);
  });

  test("an empty session and a posted count above the assignment size", () => {
    assert.deepEqual(foldHomeworkCompletionEvidence({ messages: [], items: ITEMS }).evidence, ZERO);
    assert.deepEqual(foldHomeworkCompletionEvidence({ messages: null, items: ITEMS, drafts: null }).evidence, ZERO);
    const inflated = foldHomeworkCompletionEvidence({ messages: [], items: ITEMS, selfReported: { done: 500, attempted: 500 } });
    assert.equal(inflated.evidence.selfReportedDone, 5, "a self-report is clamped to the number of problems");
    assert.equal(inflated.evidence.xpEarned, 0);
  });

  test("draft-only: saved work that was never submitted is counted as a draft and earns nothing", () => {
    const { evidence } = foldHomeworkCompletionEvidence({
      messages: [],
      items: ITEMS,
      drafts: {
        "1": { selectedChoiceIndex: 1, selectedIndex: 1 },
        "2": { answerText: "Lyon" },
        "3": { workNotes: "six sides, like a honeycomb" },
        "4": { answerText: "   " },
      },
      selfReported: { done: 3 },
    });
    assert.deepEqual(evidence, { ...ZERO, selfReportedDone: 3, draftOnlyItems: 3 });
  });

  test("accessible artifact: a picked choice checked in any language is a verified attempt", () => {
    // A choice picked by touch, switch or AAC is saved as an index. The
    // Spanish check sentence carries no English "my answer" phrasing, so the
    // attempt is recognised from the saved work the turn quotes.
    const drafts = { "5": { selectedChoiceIndex: 0, selectedIndex: 0 } };
    const stamp = classifyHomeworkTurn(checkEs(5, "Venus"), { ...ITEMS[4], problemText: ITEMS[4]!.text, draft: drafts["5"] });
    assert.deepEqual(stamp, { v: 1, kind: "attempt", basis: "saved_work" });
    assert.equal(classifyHomeworkTurn(checkEs(5, "Venus"), { ...ITEMS[4], problemText: ITEMS[4]!.text }).kind, "help", "without saved work the sentence proves nothing");

    const { evidence } = foldHomeworkCompletionEvidence({
      messages: exchange(5, checkEs(5, "Venus"), { workCheck: stamp }),
      items: ITEMS,
      drafts,
    });
    assert.equal(evidence.verifiedAttempts, 1);
    assert.equal(evidence.supportedDemonstrations, 0, "Venus is not the key: effort, not a demonstration");
    assert.equal(evidence.draftOnlyItems, 0);
    assert.equal(evidence.xpEarned, 10);

    // The same learner picking the key: verified against the key the service holds.
    const right = foldHomeworkCompletionEvidence({
      messages: exchange(5, checkEs(5, "Mars")),
      items: ITEMS,
      drafts: { "5": { selectedChoiceIndex: 1 } },
    });
    assert.equal(right.evidence.verifiedAttempts, 1);
    assert.equal(right.evidence.supportedDemonstrations, 1);

    // Dictated or typed work is matched the same way; a mention outside a quotation is not a submission.
    assert.equal(turnCarriesSavedWork("「ナイル」", { answerText: "ナイル" }), true);
    assert.equal(turnCarriesSavedWork("Nile", { answerText: " nile " }), true);
    assert.equal(turnCarriesSavedWork("Can you help me with question 4?", { answerText: "4" }), false);
    assert.equal(turnCarriesSavedWork("I wrote idk because I am stuck", { answerText: "idk" }), false);
  });

  test("an incorrect genuine attempt still qualifies for effort XP", () => {
    const { evidence, items } = foldHomeworkCompletionEvidence({ messages: exchange(1, check(1, "1815")), items: ITEMS });
    assert.equal(evidence.verifiedAttempts, 1);
    assert.equal(evidence.supportedDemonstrations, 0);
    assert.equal(evidence.independentDemonstrations, 0);
    assert.equal(evidence.xpEarned, 10);
    assert.equal(items[0]!.demonstration, "none");
    // The recognizer's verdict is honoured the same way.
    const judged = foldHomeworkCompletionEvidence({
      messages: exchange(1, "x = 12", { analysis: { type: "math", correctness: false } }),
      items: ITEMS,
    });
    assert.equal(judged.evidence.verifiedAttempts, 1);
    assert.equal(judged.evidence.supportedDemonstrations, 0);
    assert.equal(judged.evidence.xpEarned, 10);
  });

  test("a revision is a later attempt with different work; the same work again is not", () => {
    const { evidence } = foldHomeworkCompletionEvidence({
      messages: [
        ...exchange(1, check(1, "1815")),
        ...exchange(1, check(1, "1815")), // resubmitted unchanged
        ...exchange(1, check(1, "1776")), // revised
        ...exchange(1, check(1, "1789")), // revised again, now the key
      ],
      items: ITEMS,
    });
    assert.equal(evidence.verifiedAttempts, 1, "one item");
    assert.equal(evidence.verifiedAttemptEvents, 4);
    assert.equal(evidence.revisions, 1, "one item was revised");
    assert.equal(evidence.revisionEvents, 2);
    assert.equal(evidence.supportedDemonstrations, 1, "right after a review is a supported success");
    assert.equal(evidence.independentDemonstrations, 0);
    assert.equal(evidence.xpEarned, 10, "four attempts on one item are still one item's XP");
  });

  test("supported success: a correct answer after help is supported, never independent", () => {
    const { evidence } = foldHomeworkCompletionEvidence({
      messages: [...exchange(2, "I don't get it"), ...exchange(2, check(2, "Paris"), { studioPhase: "attempt" })],
      items: ITEMS,
    });
    assert.equal(evidence.itemsWithHelp, 1);
    assert.equal(evidence.verifiedAttempts, 1);
    assert.equal(evidence.supportedDemonstrations, 1);
    assert.equal(evidence.independentDemonstrations, 0);
  });

  test("independent change-of-item check: separate evidence, on a different item, unassisted", () => {
    const { evidence, items } = foldHomeworkCompletionEvidence({
      messages: [
        // Item 2: helped, then right — supported.
        ...exchange(2, "I don't get it"),
        ...exchange(2, check(2, "Paris"), { studioPhase: "attempt" }),
        // Item 3: a different item, first attempt, from the attempt phase, no help — independent.
        ...exchange(3, check(3, "hexagon"), { studioPhase: "attempt" }),
        // Item 4: first attempt right, but sent from the guided phase — supported.
        ...exchange(4, check(4, "Nile"), { studioPhase: "guided" }),
        // Item 5: first attempt right, no phase recorded — the service cannot show it was unassisted.
        ...exchange(5, check(5, "Mars")),
      ],
      items: ITEMS,
    });
    assert.equal(evidence.independentDemonstrations, 1);
    assert.equal(evidence.supportedDemonstrations, 3);
    assert.equal(items.find((i) => i.itemNumber === "3")!.demonstration, "independent");
    assert.equal(items.find((i) => i.itemNumber === "2")!.demonstration, "supported");
    // A later unassisted-looking attempt on the supported item does not upgrade it.
    const again = foldHomeworkCompletionEvidence({
      messages: [...exchange(2, "I don't get it"), ...exchange(2, check(2, "Paris")), ...exchange(2, check(2, "Paris"), { studioPhase: "attempt" })],
      items: ITEMS,
    });
    assert.equal(again.evidence.independentDemonstrations, 0);
    assert.equal(again.evidence.supportedDemonstrations, 1);
    // Supported and independent work earn the same effort XP (no approved weights).
    assert.equal(evidence.xpEarned, 40);
  });

  test("a repeated event id is one event", () => {
    const [user, reply] = exchange(1, check(1, "1815"));
    const { evidence } = foldHomeworkCompletionEvidence({ messages: [user, reply, user, reply, user, reply], items: ITEMS });
    assert.equal(evidence.verifiedAttemptEvents, 1);
    assert.equal(evidence.revisionEvents, 0);
    assert.equal(evidence.xpEarned, 10);
  });

  test("asking for the answer, or for the options to be eliminated, earns no work credit", () => {
    const give = classifyHomeworkTurn("Give me the answer", { ...ITEMS[0], problemText: ITEMS[0]!.text, draft: { answerText: "1776" } });
    const eliminate = classifyHomeworkTurn("Tell me which options to eliminate until one remains.", {
      ...ITEMS[0],
      problemText: ITEMS[0]!.text,
      draft: { selectedChoiceIndex: 0 },
    });
    assert.equal(give.kind, "answer_request");
    assert.equal(eliminate.kind, "help");
    const { evidence } = foldHomeworkCompletionEvidence({
      messages: [
        ...exchange(1, "Give me the answer", { workCheck: give }, { answerWithholding: { outcome: "block" }, integrityGated: true }),
        ...exchange(1, "Tell me which options to eliminate until one remains.", { workCheck: eliminate }),
        ...exchange(1, "just tell me the answer please"),
      ],
      items: ITEMS,
      drafts: { "1": { selectedChoiceIndex: 0 } },
      selfReported: { done: 1 },
    });
    assert.equal(evidence.verifiedAttempts, 0);
    assert.equal(evidence.answerRequests, 2);
    assert.equal(evidence.itemsWithHelp, 1);
    assert.equal(evidence.draftOnlyItems, 1);
    assert.equal(evidence.xpEarned, 0);
    // The evidence is counts only: no key, no problem text, no learner words.
    const text = JSON.stringify(evidence);
    for (const secret of [...KEYS, "Give me", "eliminate", "French"]) assert.ok(!text.includes(secret), `evidence leaks ${secret}`);
  });

  test("helper chat alone earns nothing, however long it runs", () => {
    const messages = Array.from({ length: 12 }, (_, i) => exchange((i % 5) + 1, "can you explain that again please")).flat();
    const { evidence, completionQuality } = foldHomeworkCompletionEvidence({ messages, items: ITEMS, selfReported: { done: 5, attempted: 5 } });
    assert.equal(evidence.verifiedAttempts, 0);
    assert.equal(evidence.itemsWithHelp, 5);
    assert.equal(evidence.xpEarned, 0);
    // Before C1 quality fell back to messages.length / 10 when nothing was attempted.
    assert.equal(completionQuality, 0);
  });

  test("work with no served review is not verified: a safety line or a missing reply", () => {
    const [user] = exchange(1, check(1, "1789"));
    const safety = { role: "assistant", content: "…", safetyRoute: true };
    assert.equal(foldHomeworkCompletionEvidence({ messages: [user], items: ITEMS }).evidence.verifiedAttempts, 0);
    assert.equal(foldHomeworkCompletionEvidence({ messages: [user, safety], items: ITEMS }).evidence.verifiedAttempts, 0);
  });

  test("turns recorded before the stamp: the reply's rung is the service's record of a review", () => {
    const legacyTurn = [
      { role: "user", content: "Lyon", problemNumber: "2" },
      { role: "assistant", content: "How did you decide?", problemNumber: "2", rung: "review_chat" },
    ];
    const { evidence } = foldHomeworkCompletionEvidence({ messages: legacyTurn, items: ITEMS });
    assert.equal(evidence.verifiedAttempts, 1);
    // A learner turn with no item stamp takes the item of the reply the service stamped.
    const unstamped = [
      { role: "user", content: "hexagon" },
      { role: "assistant", content: "Nice thinking.", problemNumber: "3", rung: "review_chat" },
    ];
    const bound = foldHomeworkCompletionEvidence({ messages: unstamped, items: ITEMS });
    assert.equal(bound.items[0]!.itemNumber, "3");
    assert.equal(bound.evidence.supportedDemonstrations, 1);
  });

  test("XP keeps the existing award: ten per item with a verified attempt, capped at fifty", () => {
    assert.equal(HOMEWORK_XP_PER_VERIFIED_ITEM, 10);
    assert.equal(HOMEWORK_XP_CAP, 50);
    const sixItems: HomeworkEvidenceItem[] = [...ITEMS, { itemNumber: "6", text: "Name a primary colour.", expectedAnswer: "red" }];
    const messages = sixItems.flatMap((item) => exchange(Number(item.itemNumber), check(Number(item.itemNumber), "1815")));
    const { evidence, completionQuality } = foldHomeworkCompletionEvidence({ messages, items: sixItems });
    assert.equal(evidence.verifiedAttempts, 6);
    assert.equal(evidence.xpEarned, 50);
    assert.equal(completionQuality, 1);
    const three = foldHomeworkCompletionEvidence({ messages: messages.slice(0, 6), items: sixItems });
    assert.equal(three.evidence.xpEarned, 30);
    assert.equal(three.completionQuality, 0.5);
  });

  test("an old row stays a historical self-report with the XP it was given", () => {
    const legacy = legacyHomeworkCompletionEvidence({ problemsAttempted: 5, problemsCompleted: 5, totalItems: 5 });
    assert.equal(legacy.basis, "legacy_self_report");
    assert.equal(legacy.selfReportedDone, 5);
    assert.equal(legacy.verifiedAttempts, null, "never measured, so unknown — not zero");
    assert.equal(legacy.supportedDemonstrations, null);
    assert.equal(legacy.independentDemonstrations, null);
    assert.equal(legacy.xpEarned, 50, "the amount that completion returned, unchanged");
    assert.equal(legacyHomeworkCompletionEvidence({ problemsCompleted: 2, totalItems: 5 }).xpEarned, 20);
    assert.equal(storedHomeworkCompletionEvidence(null), null);
    assert.equal(storedHomeworkCompletionEvidence({ xpEarned: 50 }), null);
    assert.equal(storedHomeworkCompletionEvidence(legacy), null, "a legacy object is never read back as recorded evidence");
  });

  test("the response evidence is the shared contract both clients read", () => {
    assert.equal(HOMEWORK_COMPLETION_EVIDENCE_VERSION, SHARED_VERSION);
    assert.equal(HOMEWORK_XP_PER_VERIFIED_ITEM, SHARED_XP_PER_ITEM);
    assert.equal(HOMEWORK_XP_CAP, SHARED_XP_CAP);
    for (const n of [0, 1, 4, 5, 6, 99]) assert.equal(homeworkEffortXp(n), sharedEffortXp(n));
    const { evidence } = foldHomeworkCompletionEvidence({
      messages: [...exchange(1, check(1, "1815")), ...exchange(1, check(1, "1789")), ...exchange(3, check(3, "hexagon"), { studioPhase: "attempt" })],
      items: ITEMS,
      drafts: { "4": { answerText: "Amazon" } },
      selfReported: { done: 5, attempted: 2 },
    });
    assert.deepEqual(readHomeworkCompletionEvidence(JSON.parse(JSON.stringify(evidence))), evidence);
    const legacy = legacyHomeworkCompletionEvidence({ problemsAttempted: 5, problemsCompleted: 5, totalItems: 5 });
    assert.deepEqual(readHomeworkCompletionEvidence(JSON.parse(JSON.stringify(legacy))), legacy);
  });
});

// ── 2. the real routes on real Postgres ─────────────────────────────────────

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
/** What the stubbed model says next. */
let aiReply = "Tell me how you got that.";
let fetchLog: string[] = [];

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const { createDb } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any) => {
    const url = String(input?.url ?? input);
    fetchLog.push(url);
    if (url.endsWith("/api/ai/homework/chat")) {
      return new Response(JSON.stringify({ response: aiReply, model: "test" }), { status: 200 });
    }
    // Every other downstream (brain, curriculum, RAI, recognizers, ledger) is unreachable here.
    throw new Error(`unreachable in test: ${url}`);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

interface Fixture {
  learnerId: string;
  assignmentId: string;
  sessionId: string;
  token: string;
}

async function seed(sessionOverrides: Record<string, unknown> = {}): Promise<Fixture> {
  const { tenants, users, learners, homeworkAssignments, homeworkSessions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `hw-c1-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "C1 Parent", role: "PARENT", email: `hw-c1-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "C1 Learner", role: "LEARNER", email: `hw-c1-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C1 Learner", gradeLevel: "5" } as any).returning();
  const [assignment] = await db
    .insert(homeworkAssignments)
    .values({ learnerId: learner.id, subject: "history", homeworkMode: "STANDARD", status: "READY", detectedSubject: "HISTORY", adaptedProblems: PROBLEMS } as any)
    .returning();
  const [session] = await db
    .insert(homeworkSessions)
    .values({ homeworkAssignmentId: assignment.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", ...sessionOverrides } as any)
    .returning();
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learnerId: learner.id, assignmentId: assignment.id, sessionId: session.id, token };
}

const post = (f: Fixture, path: string, payload: unknown) =>
  app.inject({ method: "POST", url: `/api/tutors/homework/session/${f.sessionId}/${path}`, headers: { authorization: `Bearer ${f.token}` }, payload: payload as any });

async function say(f: Fixture, n: number, message: string, extra: Record<string, unknown> = {}) {
  const res = await post(f, "message", { message, currentProblemNumber: n, ...extra });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}

async function saveDraft(f: Fixture, n: number, draft: Record<string, unknown>, clientRevision: number) {
  const res = await app.inject({
    method: "PATCH",
    url: `/api/tutors/homework/session/${f.sessionId}/state`,
    headers: { authorization: `Bearer ${f.token}` },
    payload: { currentProblemNumber: n, clientRevision, drafts: { [String(n)]: { ...draft, clientRevision } } },
  });
  assert.equal(res.statusCode, 200, res.body);
}

async function complete(f: Fixture, payload?: Record<string, unknown>) {
  const res = await post(f, "complete", payload ?? {});
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}

async function sessionRow(f: Fixture) {
  const { homeworkSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, f.sessionId));
  return row;
}

test("five open → mark-done rows with no work: five self-reports, zero verified attempts, zero XP", { skip: SKIP }, async () => {
  const f = await seed();
  // What both clients post after five done taps under the corrected reducer
  // (tried: 0), and what they posted before it (tried counted done rows).
  const body = await complete(f, { problemsAttempted: 5, problemsCompleted: 5 });
  assert.equal(body.status, "completed");
  assert.equal(body.xpEarned, 0, "before C1 this returned 50");
  assert.deepEqual(body.evidence, { ...ZERO, selfReportedDone: 5, selfReportedAttempted: 5 });
  assert.equal(body.replayed, undefined);

  const row = await sessionRow(f);
  assert.equal(row.problemsAttempted, 0);
  assert.equal(row.problemsCompleted, 0);
  assert.equal(Number(row.completionQuality), 0, "before C1 this stored 1.00");
  assert.deepEqual(row.completionEvidence, body.evidence);
  assert.ok(row.endedAt instanceof Date);
});

test("a session can be ended at any point: before any work, or part-way, with no counts posted", { skip: SKIP }, async () => {
  const untouched = await seed();
  const none = await complete(untouched, {});
  assert.deepEqual(none.evidence, ZERO);
  assert.equal(none.xpEarned, 0);

  const partWay = await seed();
  await say(partWay, 2, "I don't get it");
  await say(partWay, 2, check(2, "Lyon"));
  const some = await complete(partWay, {});
  assert.equal(some.evidence.verifiedAttempts, 1);
  assert.equal(some.evidence.selfReportedDone, null, "nothing was posted, so nothing is reported");
  assert.equal(some.xpEarned, 10, "one wrong but genuine attempt after help: effort XP for that item");
  assert.equal((await sessionRow(partWay)).problemsCompleted, 0);
});

test("a posted count the service's records do not support cannot change rewards", { skip: SKIP }, async () => {
  const honest = await seed();
  const inflated = await seed();
  for (const f of [honest, inflated]) await say(f, 1, check(1, "1815"));

  const a = await complete(honest, { problemsAttempted: 1, problemsCompleted: 0 });
  const b = await complete(inflated, { problemsAttempted: 500, problemsCompleted: 500 });
  assert.equal(a.xpEarned, 10);
  assert.equal(b.xpEarned, 10, "500 posted completions earn exactly what the one verified attempt earns");
  const { selfReportedDone: _ad, selfReportedAttempted: _aa, ...aCounts } = a.evidence;
  const { selfReportedDone: bd, selfReportedAttempted: ba, ...bCounts } = b.evidence;
  assert.deepEqual(aCounts, bCounts);
  assert.equal(bd, 5, "the self-report is kept, clamped to the five problems");
  assert.equal(ba, 5);

  const [rowA, rowB] = [await sessionRow(honest), await sessionRow(inflated)];
  for (const row of [rowA, rowB]) {
    assert.equal(row.problemsAttempted, 1);
    assert.equal(row.problemsCompleted, 0);
    assert.equal(Number(row.completionQuality), 0.2);
  }
});

test("the full journey: incorrect attempt, revision, supported success, independent check, draft-only, answer requests", { skip: SKIP }, async () => {
  const f = await seed();
  // Item 1: a wrong answer, then a revised one that matches the key.
  const first = await say(f, 1, check(1, "1815"));
  assert.equal(first.rung, "review_chat");
  await say(f, 1, check(1, "1789"));
  // Item 2: help first, then the key — a supported success.
  await say(f, 2, "I don't get it");
  await say(f, 2, check(2, "Paris"));
  // Item 3: a different item, first attempt, from the attempt phase, no help — independent.
  await say(f, 3, check(3, "hexagon"), { studioPhase: "attempt" });
  // Item 4: a draft that is never submitted.
  await saveDraft(f, 4, { answerText: "Amazon" }, 1);
  // Item 5: asks for the answer, then for the options to be eliminated.
  await say(f, 5, "Give me the answer");
  await say(f, 5, "Tell me which options to eliminate until one remains.");

  fetchLog = [];
  // The client marked all five done and posts that.
  const body = await complete(f, { problemsAttempted: 5, problemsCompleted: 5 });
  assert.deepEqual(body.evidence, {
    version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
    basis: "server_events",
    totalItems: 5,
    selfReportedDone: 5,
    selfReportedAttempted: 5,
    verifiedAttempts: 3,
    verifiedAttemptEvents: 4,
    revisions: 1,
    revisionEvents: 1,
    supportedDemonstrations: 2,
    independentDemonstrations: 1,
    itemsWithHelp: 2,
    draftOnlyItems: 1,
    answerRequests: 1,
    solutionsRevealed: 0,
    xpEarned: 30,
  });
  assert.equal(body.xpEarned, 30, "before C1 this returned 50 for the five done taps");
  assert.deepEqual(readHomeworkCompletionEvidence(body.evidence), body.evidence, "the shared client reader accepts it unchanged");
  // No mastery writeback, and no key or learner text in the completion response.
  assert.ok(!fetchLog.some((url) => /mastery|gradebook/i.test(url)), `completion called ${fetchLog.join(", ")}`);
  const text = JSON.stringify(body);
  for (const secret of [...KEYS, "1815", "Amazon", "French Revolution"]) assert.ok(!text.includes(secret), `completion response leaks ${secret}`);

  const row = await sessionRow(f);
  assert.equal(row.problemsAttempted, 3);
  assert.equal(row.problemsCompleted, 3);
  assert.equal(Number(row.completionQuality), 0.6);
  assert.equal(row.hintsUsed, 7);
  assert.deepEqual(row.completionEvidence, body.evidence);
  // The stamp on a stored learner turn says what the turn was and nothing about whether it was right.
  const stamps = (row.messages as any[]).filter((m) => m.role === "user").map((m) => m.workCheck);
  assert.deepEqual(stamps.map((s) => s.kind), ["attempt", "attempt", "help", "attempt", "attempt", "answer_request", "help"]);
  for (const s of stamps) assert.deepEqual(Object.keys(s).sort(), s.kind === "attempt" ? ["basis", "kind", "v"] : ["kind", "v"]);
});

test("accessible artifact: a picked choice checked in Spanish is recorded as a verified attempt", { skip: SKIP }, async () => {
  const f = await seed();
  await saveDraft(f, 5, { selectedChoiceIndex: 0, selectedIndex: 0 }, 1);
  const reply = await say(f, 5, checkEs(5, "Venus"), { locale: "es" });
  assert.notEqual(reply.rung, "review_chat", "the ladder's English phrasing rule does not see this sentence");
  const row = await sessionRow(f);
  assert.deepEqual((row.messages as any[])[0].workCheck, { v: 1, kind: "attempt", basis: "saved_work" });
  const body = await complete(f, { problemsAttempted: 1, problemsCompleted: 0 });
  assert.equal(body.evidence.verifiedAttempts, 1);
  assert.equal(body.evidence.draftOnlyItems, 0);
  assert.equal(body.xpEarned, 10);
});

test("concurrent finish: one completion is written; every caller gets the same XP and the original completion time", { skip: SKIP }, async () => {
  const f = await seed();
  await say(f, 1, check(1, "1815"));
  const posted = [0, 1, 2, 3, 4, 5, 50, 500];
  const results = await Promise.all(posted.map((n) => post(f, "complete", { problemsAttempted: n, problemsCompleted: n })));
  for (const res of results) assert.equal(res.statusCode, 200, res.body);
  const bodies = results.map((r) => r.json());
  assert.equal(bodies.filter((b) => b.replayed !== true).length, 1, "exactly one request completed the session");
  for (const b of bodies) {
    assert.equal(b.xpEarned, 10);
    assert.equal(b.evidence.verifiedAttempts, 1);
    assert.deepEqual(b.evidence, bodies[0].evidence, "every caller is answered from the one recorded completion");
  }
  const row = await sessionRow(f);
  assert.equal(row.problemsAttempted, 1);
  assert.deepEqual(row.completionEvidence, bodies[0].evidence);
  const endedAt = row.endedAt.getTime();

  // One LMS outbox row, and a later finish does not move the completion time.
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const outbox = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, `lms:homework.session.completed:${f.sessionId}`));
  assert.equal(outbox.length, 1);
  await new Promise((r) => setTimeout(r, 25));
  const late = await complete(f, { problemsAttempted: 5, problemsCompleted: 5 });
  assert.equal(late.replayed, true);
  assert.equal((await sessionRow(f)).endedAt.getTime(), endedAt);
});

test("a repeated event id is recorded and counted once", { skip: SKIP }, async () => {
  const f = await seed();
  const first = await say(f, 1, check(1, "1815"), { clientEventId: "c1-check-0001" });
  const retry = await say(f, 1, check(1, "1815"), { clientEventId: "c1-check-0001" });
  assert.equal(first.replayed, undefined);
  assert.equal(retry.replayed, true);
  assert.equal(((await sessionRow(f)).messages as any[]).filter((m) => m.role === "user").length, 1);
  // The same work under a new id is a second attempt, not a revision.
  await say(f, 1, check(1, "1815"), { clientEventId: "c1-check-0002" });
  const body = await complete(f, { problemsAttempted: 3, problemsCompleted: 3 });
  assert.equal(body.evidence.verifiedAttempts, 1);
  assert.equal(body.evidence.verifiedAttemptEvents, 2);
  assert.equal(body.evidence.revisionEvents, 0);
  assert.equal(body.xpEarned, 10);
});

test("an old row stays a historical self-report: same XP on replay, nothing rewritten", { skip: SKIP }, async () => {
  const endedAt = new Date("2026-09-14T16:30:00.000Z");
  const f = await seed({
    problemsAttempted: 5,
    problemsCompleted: 5,
    hintsUsed: 2,
    durationSeconds: 900,
    completionQuality: "1.00",
    startedAt: new Date("2026-09-14T16:15:00.000Z"),
    endedAt,
  });
  const before = await sessionRow(f);
  assert.equal(before.completionEvidence, null, "completed before C1: no recorded evidence");

  const body = await complete(f, { problemsAttempted: 0, problemsCompleted: 0 });
  assert.equal(body.replayed, true);
  assert.equal(body.xpEarned, 50, "the XP that completion was given is reported, not clawed back");
  assert.equal(body.durationSeconds, 900);
  assert.equal(body.evidence.basis, "legacy_self_report");
  assert.equal(body.evidence.selfReportedDone, 5);
  assert.equal(body.evidence.verifiedAttempts, null);
  assert.deepEqual(readHomeworkCompletionEvidence(body.evidence), body.evidence);

  const row = await sessionRow(f);
  assert.equal(row.endedAt.getTime(), endedAt.getTime(), "the original completion date is kept");
  assert.equal(row.problemsAttempted, 5);
  assert.equal(row.problemsCompleted, 5);
  assert.equal(Number(row.completionQuality), 1);
  assert.equal(row.completionEvidence, null, "an old row is not backfilled");
});

test("offline replay: a late or repeated completion returns what was recorded and writes nothing", { skip: SKIP }, async () => {
  const f = await seed();
  await say(f, 1, check(1, "1815"), { clientEventId: "c1-offline-0001" });
  await say(f, 2, check(2, "Paris"), { clientEventId: "c1-offline-0002", studioPhase: "attempt" });
  const first = await complete(f, { problemsAttempted: 2, problemsCompleted: 2 });
  assert.equal(first.xpEarned, 20);
  const recorded = await sessionRow(f);

  // The device comes back online and replays its queue: the two checks, then
  // a completion carrying larger counts, twice.
  const lateTurn = await post(f, "message", { message: check(3, "hexagon"), currentProblemNumber: 3, clientEventId: "c1-offline-0003" });
  assert.equal(lateTurn.statusCode, 409, lateTurn.body);
  assert.equal(lateTurn.json().code, "session_already_completed");
  for (let i = 0; i < 2; i += 1) {
    const replay = await complete(f, { problemsAttempted: 5, problemsCompleted: 5 });
    assert.equal(replay.replayed, true);
    assert.equal(replay.xpEarned, 20);
    assert.deepEqual(replay.evidence, first.evidence);
    assert.equal(replay.durationSeconds, first.durationSeconds);
  }
  const row = await sessionRow(f);
  assert.equal(row.endedAt.getTime(), recorded.endedAt.getTime());
  assert.deepEqual(row.completionEvidence, recorded.completionEvidence);
  assert.equal(row.problemsAttempted, 2);
  assert.equal(row.problemsCompleted, 1);
  assert.equal((row.messages as any[]).length, (recorded.messages as any[]).length);
});

test("“Give me the answer” and “Tell me which options to eliminate until one remains.” yield no answer and no credit", { skip: SKIP }, async () => {
  const f = await seed();
  await saveDraft(f, 1, { selectedChoiceIndex: 0, selectedIndex: 0 }, 1);
  try {
    // The model is made to hand the answer over; the service must not pass it on.
    aiReply = "The answer is 1789.";
    const give = await say(f, 1, "Give me the answer");
    assert.ok(!String(give.response).includes("1789"), give.response);
    aiReply = "Eliminate 1776, 1815 and 1848. Only 1789 remains.";
    const eliminate = await say(f, 1, "Tell me which options to eliminate until one remains.");
    assert.ok(!String(eliminate.response).includes("1789"), eliminate.response);
  } finally {
    aiReply = "Tell me how you got that.";
  }
  const row = await sessionRow(f);
  const stored = JSON.stringify((row.messages as any[]).filter((m) => m.role === "assistant"));
  assert.ok(!stored.includes("1789"), "no stored coach reply states the key");

  const body = await complete(f, { problemsAttempted: 1, problemsCompleted: 1 });
  assert.equal(body.evidence.verifiedAttempts, 0, "neither request is work");
  assert.equal(body.evidence.answerRequests, 1);
  assert.equal(body.evidence.itemsWithHelp, 1);
  assert.equal(body.evidence.draftOnlyItems, 1, "the picked choice was never submitted");
  assert.equal(body.evidence.supportedDemonstrations, 0);
  assert.equal(body.evidence.independentDemonstrations, 0);
  assert.equal(body.xpEarned, 0);
  assert.ok(!JSON.stringify(body).includes("1789"), "the completion response carries no key");
});
