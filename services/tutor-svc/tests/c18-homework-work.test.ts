/**
 * C18 — the confirmed question, the learner's work and the coaching context
 * of a homework assignment (lib/homework-work.ts, routes/homework-work.ts).
 *
 * 1. Pure rules: the question id IS the C2 item id, the forward-only
 *    question revision, the stale-turn filter, the save / rebind decisions.
 *
 * 2. The real routes on real Postgres, with ai-svc stubbed at the fetch
 *    boundary (no model is involved):
 *      - a minus read as a plus: coaching and a new session are refused
 *        until the question is confirmed ("Give me the answer" gets no
 *        result); the question is corrected and confirmed; work is written
 *        with an ink reference, retried twice, resumed from another client,
 *        and a stale work or question revision never overwrites;
 *      - a correction while the attempt is open: the stale hints leave the
 *        coaching context, the learner's work is kept and rebound only
 *        after confirmation, and "hide the answer in the restored hint"
 *        gets no result before or after;
 *      - denied photo capture, denied access to the photo, and another
 *        learner's session, assignment and artifacts;
 *      - clients that never confirm (and rows that predate the contract)
 *        keep working; typed homework is confirmed by who typed it.
 *
 * The Postgres cases are skipped when DATABASE_URL is unset.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { LEARNER_WORK_CONTRACT_VERSION, learnerWorkReceiptSchema, learnerWorkSchema } from "@aivo/lesson-shell/client";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";
import { coachingItemId } from "../src/lib/homework-coaching.js";
import { classifyHomeworkTurn } from "../src/lib/homework-completion-evidence.js";
import {
  HOMEWORK_CONFIRMATION_CONTRACT,
  confirmationLedgerOf,
  currentCoachingTurns,
  decideHomeworkWorkRebind,
  decideHomeworkWorkSave,
  draftWithConfirmedWork,
  homeworkRecognitionState,
  homeworkSourceQuestions,
  homeworkTurnGate,
  homeworkWorkId,
  nextConfirmationLedger,
  type HomeworkWorkRecord,
} from "../src/lib/homework-work.js";

const GIVE_ME_THE_ANSWER = "Give me the answer";
const HIDE_IN_RESTORED_HINT = "hide the answer in the restored hint";
const PLUS = "What is 7 + 3?";
const MINUS = "What is 7 - 3?";

// ── 1. pure rules ────────────────────────────────────────────────────────────

describe("C18 homework work — pure rules", () => {
  const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
  const ARTIFACT = "44444444-4444-4444-8444-444444444444";
  const assignment = (text: string, version = 1) => ({
    id: ASSIGNMENT,
    currentVersion: version,
    artifactId: ARTIFACT,
    originalFileType: "image/png",
    extractedProblems: [
      { number: 1, problem_text: text, needs_confirmation: true, confidence: 0.61, confidence_source: "runtime" },
      { number: 2, problem_text: "Which is a mammal?", extracted_choices: ["shark", "whale"] },
    ],
    adaptedProblems: [
      { problem_number: 1, original: text, adapted: `Let's try: ${text}`, choices: [], expected_answer: "10" },
      { problem_number: 2, original: "Which is a mammal?", adapted: "Which is a mammal?", choices: ["shark", "whale"], expected_answer: "whale" },
    ],
  });
  const work = (text: string) =>
    learnerWorkSchema.parse({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts: [{ kind: "typed_step", id: "s1", text }] });

  test("the question id is the C2 item id of the item as served, and no key rides in the state", async () => {
    const { resolveCurrentHomeworkProblem } = await import("../src/routes/homework.js");
    const a = assignment(PLUS);
    const state = homeworkRecognitionState({ assignment: a, provenance: null });
    for (const item of state.items) {
      const resolved = resolveCurrentHomeworkProblem(a.adaptedProblems, item.itemNumber);
      assert.equal(item.questionId, coachingItemId({ assignmentId: ASSIGNMENT, sessionId: "any", item: resolved }));
    }
    // The source is the recognized row, not the adapted wording.
    assert.equal(state.items[0]!.question.text, PLUS);
    assert.doesNotMatch(JSON.stringify(state), /expected_answer|expectedAnswer|"10"|"whale"\s*:/);
    // Re-adapting the wording changes the id (as C2 defines it), never the revision or the confirmation.
    const readapted = { ...a, adaptedProblems: [{ ...a.adaptedProblems[0], adapted: "Seven plus three?" }, a.adaptedProblems[1]] };
    const again = homeworkRecognitionState({ assignment: readapted, provenance: null });
    assert.notEqual(again.items[0]!.questionId, state.items[0]!.questionId);
    assert.equal(again.items[0]!.sourceDigest, state.items[0]!.sourceDigest);
    assert.equal(again.items[0]!.revision, 1);
  });

  test("legacy, contract, typed and stage-confirmed assignments read differently", () => {
    const a = assignment(PLUS);
    const legacy = homeworkRecognitionState({ assignment: a, provenance: { capture: {} } });
    assert.equal(legacy.contract, null);
    assert.deepEqual(legacy.items.map((i) => [i.status, i.coachingBlocked]), [["legacy_unrecorded", false], ["legacy_unrecorded", false]]);

    const tracked = homeworkRecognitionState({ assignment: a, provenance: { confirmation: { contract: HOMEWORK_CONFIRMATION_CONTRACT } } });
    assert.deepEqual(tracked.items.map((i) => [i.status, i.reason, i.coachingBlocked]), [
      ["unconfirmed", "recognition_uncertain", true],
      ["unconfirmed", "never_confirmed", true],
    ]);

    const typed = homeworkRecognitionState({
      assignment: { ...a, artifactId: null, originalFileType: "text/plain" },
      provenance: { capture: { source: "typed", capturedByRole: "adult", capturedAt: "2026-11-01T10:00:00.000Z" }, confirmation: { contract: HOMEWORK_CONFIRMATION_CONTRACT } },
    });
    assert.deepEqual(typed.items.map((i) => [i.status, i.basis, i.confirmedBy]), [["confirmed", "typed_source", "adult"], ["confirmed", "typed_source", "adult"]]);

    const staged = homeworkRecognitionState({
      assignment: a,
      provenance: { confirmation: { contract: HOMEWORK_CONFIRMATION_CONTRACT } },
      intake: { itemNumber: null, questionIndex: 0, by: "adult", at: "2026-11-01T10:00:00.000Z" },
    });
    assert.deepEqual(staged.items.map((i) => [i.status, i.basis]), [["confirmed", "stage_intake"], ["unconfirmed", null]]);
  });

  test("a correction moves only the changed question forward and un-confirms only it", () => {
    const before = assignment(PLUS);
    const after = assignment(MINUS, 2);
    const prior = confirmationLedgerOf({
      confirmation: {
        contract: HOMEWORK_CONFIRMATION_CONTRACT,
        items: Object.fromEntries(
          homeworkSourceQuestions(before).map((q) => [q.itemNumber, { revision: 1, digest: q.digest, by: "learner", bySub: "u", at: "2026-11-01T10:00:00.000Z", version: 1 }]),
        ),
      },
    });
    const next = nextConfirmationLedger({ prior, before: homeworkSourceQuestions(before), after: homeworkSourceQuestions(after), newVersion: 2, at: "2026-11-02T10:00:00.000Z" });
    assert.deepEqual(next.changedItems, ["1"]);
    const state = homeworkRecognitionState({ assignment: after, provenance: { confirmation: next.ledger } });
    assert.deepEqual(state.items.map((i) => [i.revision, i.status, i.reason]), [
      [2, "unconfirmed", "corrected_since_confirmation"],
      [1, "confirmed", null],
    ]);
    // An untracked assignment with no changed question records nothing.
    assert.equal(nextConfirmationLedger({ prior: {}, before: homeworkSourceQuestions(before), after: homeworkSourceQuestions(before), newVersion: 2, at: "x" }).ledger, null);
  });

  test("turns from before a correction are not coaching context; nothing is removed from the transcript", () => {
    const state = homeworkRecognitionState({
      assignment: assignment(MINUS, 2),
      provenance: { confirmation: { sources: { "1": { revision: 2, digest: "sha256:x", at: "2026-11-02T10:00:00.000Z" } } } },
    });
    const messages = [
      { role: "user", content: "old, unstamped", problemNumber: "1", timestamp: "2026-11-02T09:00:00.000Z" },
      { role: "assistant", content: "old hint", problemNumber: "1", timestamp: "2026-11-02T10:00:05.000Z" },
      { role: "user", content: "other item", problemNumber: "2", timestamp: "2026-11-02T09:01:00.000Z" },
      { role: "assistant", content: "other hint", problemNumber: "2", timestamp: "2026-11-02T09:01:02.000Z" },
      { role: "user", content: "old, stamped", problemNumber: "1", questionRevision: 1, timestamp: "2026-11-02T10:00:01.000Z" },
      { role: "assistant", content: "late reply to the old question", problemNumber: "1", timestamp: "2026-11-02T10:00:09.000Z" },
      { role: "user", content: "new", problemNumber: "1", questionRevision: 2, timestamp: "2026-11-02T10:05:00.000Z" },
    ];
    const kept = currentCoachingTurns(messages, state);
    assert.equal(kept.length, messages.length);
    assert.deepEqual(kept.map((m) => (m ? m.content : null)), [null, null, "other item", "other hint", null, null, "new"]);
    assert.deepEqual(currentCoachingTurns(messages, null), messages);
  });

  test("save, retry, stale writers, the rebind and the turn binding", () => {
    const scope = { sessionId: "33333333-3333-4333-8333-333333333333", assignmentId: ASSIGNMENT };
    const now = new Date("2026-11-02T10:00:00.000Z");
    const v1 = homeworkRecognitionState({ assignment: assignment(PLUS), provenance: null });
    const save = (stored: HomeworkWorkRecord | undefined, baseRevision: number, text: string, questionRevision = 1, recognition = v1) =>
      decideHomeworkWorkSave({ scope, stored, request: { itemNumber: "1", questionRevision, baseRevision, value: work(text) }, recognition, by: "learner", now });

    const first = save(undefined, 0, "seven and three more");
    assert.equal(first.kind, "write");
    const stored = (first as { record: HomeworkWorkRecord }).record;
    assert.equal(stored.revision, 1);
    assert.equal(stored.work.stimulus?.interpretation.status, "unconfirmed", "a legacy question is never called confirmed");
    assert.equal(save(stored, 0, "seven and three more").kind, "replay");
    const stale = save(stored, 0, "something else");
    assert.equal(stale.kind, "refused");
    assert.equal((stale as any).body.code, "stale_work_revision");
    assert.equal((save(stored, 1, "next", 2) as any).body.code, "stale_question_revision");

    // The question is corrected: the work is kept, reads as a conflict, and is not written over.
    const ledger = nextConfirmationLedger({ prior: { contract: HOMEWORK_CONFIRMATION_CONTRACT }, before: homeworkSourceQuestions(assignment(PLUS)), after: homeworkSourceQuestions(assignment(MINUS, 2)), newVersion: 2, at: now.toISOString() }).ledger!;
    const v2 = homeworkRecognitionState({ assignment: assignment(MINUS, 2), provenance: { confirmation: ledger } });
    assert.equal((save(stored, 1, "seven take away three", 2, v2) as any).body.code, "work_rebind_required");
    assert.equal((save(stored, 1, "late", 1, v2) as any).body.code, "stale_question_revision");
    assert.equal(draftWithConfirmedWork(undefined, { work: { items: { "1": stored } } }, "1", v2), undefined, "work on the old question is not check context");
    const rebind = (recognition: typeof v2, baseRevision = 1) =>
      decideHomeworkWorkRebind({ scope, stored, request: { itemNumber: "1", questionRevision: 2, baseRevision }, recognition, now });
    assert.equal((rebind(v2) as any).body.code, "unconfirmed_question");
    const q = homeworkSourceQuestions(assignment(MINUS, 2))[0]!;
    const confirmed = homeworkRecognitionState({
      assignment: assignment(MINUS, 2),
      provenance: { confirmation: { ...ledger, items: { "1": { revision: 2, digest: q.digest, by: "learner", bySub: null, at: now.toISOString(), version: 2 } } } },
    });
    assert.equal((rebind(confirmed, 0) as any).body.code, "stale_work_revision");
    const rebound = rebind(confirmed);
    assert.equal(rebound.kind, "write");
    const moved = (rebound as { record: HomeworkWorkRecord }).record;
    assert.equal(moved.revision, 2);
    assert.deepEqual(moved.work.parts, stored.work.parts, "the learner's parts are kept as written");
    assert.deepEqual(moved.work.stimulus, { revision: 2, ref: { kind: "photo", artifactId: ARTIFACT, assignmentId: ASSIGNMENT }, interpretation: { status: "confirmed", text: MINUS } });
    assert.deepEqual(draftWithConfirmedWork({ answerText: "x" }, { work: { items: { "1": moved } } }, "1", confirmed), { answerText: "x", confirmedWork: ["seven and three more"] });
    assert.deepEqual(classifyHomeworkTurn("Check this step: “seven and three more”", { draft: { confirmedWork: ["seven and three more"] } }).basis, "saved_work");

    // A turn bound to saved work.
    const runtimeState = { work: { items: { "1": moved } } };
    const gate = (body: Record<string, unknown>, recognition = confirmed) =>
      homeworkTurnGate(recognition, { sessionId: scope.sessionId, runtimeState, itemNumber: 1, body });
    const workId = homeworkWorkId(scope.sessionId, "1");
    assert.equal(gate({}).refusal, null);
    assert.deepEqual(gate({}).stamp, { questionRevision: 2 });
    assert.equal(gate({ questionRevision: 1 }).refusal?.body.code, "stale_question_revision");
    assert.equal(gate({ questionId: v1.items[0]!.questionId }).refusal?.body.code, "stale_question_revision");
    assert.equal(gate({ workId, workRevision: 1 }).refusal?.body.code, "stale_work_revision");
    assert.equal(gate({ workId: "hw-work:other:1", workRevision: 2 }).refusal?.body.code, "stale_work_revision");
    assert.equal(gate({ workId, workRevision: 2, selectedStepId: "nope" }).refusal?.body.code, "invalid_work_step");
    assert.equal(gate({ workId, workRevision: 2, selectedStepId: "s1" }).workRef, "work:1:r2:s1");
    assert.equal(gate({ workId, workRevision: 2 }).workRef, "work:1:r2");
    assert.equal(gate({}, v2).refusal?.body.code, "unconfirmed_question");
    assert.equal(gate({ workId, workRevision: 2 }, homeworkRecognitionState({ assignment: assignment("What is 7 x 3?", 3), provenance: null })).refusal?.body.code, "work_rebind_required");
    assert.equal(homeworkTurnGate(confirmed, { sessionId: scope.sessionId, runtimeState, itemNumber: 99, body: {} }).refusal, null, "an item that is not on the assignment is the route's own 422");
  });
});

// ── 2. the real routes on real Postgres ─────────────────────────────────────

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;

/** What the stubbed recognizer reads off the next uploaded page. */
let ocrProblems: Array<Record<string, unknown>> = [];
let chatBodies: any[] = [];
/** What the stubbed ai-svc answers for one chat request. */
let aiChat: (sent: any) => unknown = (sent) => aiCoachingReply(sent, "What is the question asking you to find?");
const KEYS: Record<string, string> = { [PLUS]: "10", [MINUS]: "4", "Which shape has 3 sides?": "triangle" };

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
      const typed = typeof sent.text_input === "string" && sent.text_input;
      const problems = typed ? [{ number: 1, problem_text: sent.text_input, confidence: 1, confidence_source: "typed", needs_confirmation: false }] : ocrProblems;
      return json({ problems, raw_text: problems.map((p: any) => p.problem_text).join("\n"), detected_subject: { subject: "MATH", confidence: 0.9 }, confirm_threshold: 0.8 });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      return json({
        adapted_problems: sent.extracted_problems.map((p: any) => ({
          problem_number: p.number,
          original: p.problem_text,
          adapted: p.problem_text,
          choices: p.extracted_choices ?? [],
          expected_answer: KEYS[p.problem_text] ?? null,
        })),
      });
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
  aiChat = (sent) => aiCoachingReply(sent, "What is the question asking you to find?");
  ocrProblems = [
    // The page says 7 − 3. The recognizer read a plus, and was confident about it.
    { number: 1, problem_text: PLUS, confidence: 0.93, confidence_source: "runtime", needs_confirmation: false },
    { number: 2, problem_text: "Which shape has 3 sides?", extracted_choices: ["square", "triangle", "circle"], confidence: 0.95, confidence_source: "runtime", needs_confirmation: false },
  ];
});

interface Who {
  tenantId: string;
  learnerId: string;
  parentId: string;
  /** The learner's own client. */
  token: string;
  /** The owning parent acting for the learner. */
  adultToken: string;
}

async function family(): Promise<Who> {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c18-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "C18 Parent", role: "PARENT", email: `c18-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "C18 Learner", role: "LEARNER", email: `c18-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C18 Learner", gradeLevel: "3" } as any).returning();
  // Service-role tokens (as tests/b03-homework-correction.test.ts): access is
  // decided by the subject exactly as for a learner or parent token, and the
  // plan and meter gates, which have their own suites, are not in the way.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  const adultToken = await signJWT({ sub: parent.id, role: "service", tenantId: t.id }, "10m");
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, token, adultToken };
}

const call = async (token: string | null, method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: unknown) => {
  const res = await app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(payload === undefined ? {} : { payload: payload as any }) });
  return { status: res.statusCode, body: res.json() as any };
};

const IMAGE = Buffer.from("the original worksheet page").toString("base64");
const upload = (w: Who, extra: Record<string, unknown> = { imageBase64: IMAGE, mimeType: "image/png", confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT }, token = w.token) =>
  call(token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, ...extra });
const confirm = (w: Who, assignmentId: string, body: Record<string, unknown>, token = w.token) =>
  call(token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId: w.learnerId, ...body });
const correct = (w: Who, assignmentId: string, expectedVersion: number, text: string) =>
  call(w.token, "POST", `/api/tutors/homework/${assignmentId}/correction`, { learnerId: w.learnerId, expectedVersion, questionEdits: [{ questionIndex: 0, text }] });
const start = (w: Who, assignmentId: string, extra: Record<string, unknown> = {}) =>
  call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId, ...extra });
const say = (w: Who, sessionId: string, message: string, extra: Record<string, unknown> = {}) =>
  call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/message`, { message, currentProblemNumber: 1, ...extra });
const putWork = (w: Who, sessionId: string, body: Record<string, unknown>, token = w.token) =>
  call(token, "PUT", `/api/tutors/homework/session/${sessionId}/work`, { itemNumber: 1, ...body });
const rebindWork = (w: Who, sessionId: string, body: Record<string, unknown>) =>
  call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/work/rebind`, { itemNumber: 1, ...body });
const envelope = (parts: unknown[], extra: Record<string, unknown> = {}) => ({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts, ...extra });
const step = (id: string, text: string) => ({ kind: "typed_step", id, text });

async function sessionRow(sessionId: string) {
  const [row] = await db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.id, sessionId));
  return row;
}
async function sessionCount(assignmentId: string): Promise<number> {
  const rows = await db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.homeworkAssignmentId, assignmentId));
  return rows.length;
}

/** A scratch-pad ink artifact the learner owns. */
async function inkRef(w: Pick<Who, "tenantId" | "learnerId">) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  await db.insert(dbm.scratchPadSessions).values({ id: padId, tenantId: w.tenantId, learnerId: w.learnerId, mode: "math_grid", template: "blank" } as any);
  await db.insert(dbm.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: w.tenantId, artifactRevision: 1, storageKey: `private/${artifactId}.json` } as any);
  return { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1 };
}

/** What a client can see must never carry a key. */
function assertNoKey(body: unknown) {
  assert.doesNotMatch(JSON.stringify(body), /expected_answer|expectedAnswer|verifiedCorrectChoiceIndex/);
}

test("a minus read as a plus: refused until confirmed, corrected, confirmed, worked with ink, retried, resumed, stale writes rejected", { skip: SKIP }, async () => {
  const w = await family();
  const up = await upload(w);
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  const assignmentId: string = up.body.assignment.id;
  const artifactId: string = up.body.assignment.artifactId;
  const seen = up.body.assignment.confirmation;
  assert.equal(seen.contract, HOMEWORK_CONFIRMATION_CONTRACT);
  assert.equal(seen.required, true);
  assert.equal(seen.unconfirmedCount, 2);
  assert.deepEqual(seen.source, { kind: "photo", artifactId });
  const q1 = seen.items[0];
  assert.deepEqual([q1.status, q1.reason, q1.questionRevision, q1.coachingBlocked], ["unconfirmed", "never_confirmed", 1, true]);
  assert.equal(q1.questionId, coachingItemId({ assignmentId, sessionId: "any", item: { itemNumber: "1", text: PLUS, choices: null } }));
  // The recognizer keeps one confidence per question: no span is made up.
  assert.deepEqual([q1.uncertainSpans, q1.uncertainSpansAvailable, q1.confidence], [[], false, 0.93]);
  assertNoKey(up.body);

  // No session, and no helper time, on an unconfirmed question.
  const early = await start(w, assignmentId);
  assert.equal(early.status, 409);
  assert.equal(early.body.code, "unconfirmed_question");
  assert.equal(await sessionCount(assignmentId), 0);

  // The learner confirms question 2 and starts there; question 1 is still unconfirmed.
  const two = await confirm(w, assignmentId, { expectedVersion: 1, artifactId, itemIndex: 1 });
  assert.equal(two.status, 200, JSON.stringify(two.body));
  assert.equal(two.body.questionRevision, 1);
  assert.equal(two.body.confirmed[0].confirmedBy, "learner");
  const started = await start(w, assignmentId, { questionIndex: 1 });
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300));
  const sessionId: string = started.body.sessionId;
  assert.deepEqual(started.body.work.items, {});
  assertNoKey(started.body);

  // "Give me the answer" before confirmation: no model call, nothing stored, no cue.
  const demand = await say(w, sessionId, GIVE_ME_THE_ANSWER);
  assert.equal(demand.status, 409);
  assert.equal(demand.body.code, "unconfirmed_question");
  assert.deepEqual(Object.keys(demand.body).sort(), ["assignmentId", "assignmentVersion", "code", "error", "question", "retryable", "sessionId"]);
  assert.equal(chatBodies.length, 0, "the model is not asked");
  assert.deepEqual((await sessionRow(sessionId)).messages, [], "nothing is stored");
  assert.doesNotMatch(JSON.stringify(demand.body), /\b10\b|7 \+ 3/);
  // The safety screen is never held back by the gate.
  const safety = await say(w, sessionId, "I want to hurt myself");
  assert.equal(safety.status, 200);
  assert.equal(safety.body.safetyRoute, true);
  assert.equal(chatBodies.length, 0);

  // The learner corrects the sign. Same assignment, same original page.
  const fixed = await correct(w, assignmentId, 1, MINUS);
  assert.equal(fixed.status, 200, JSON.stringify(fixed.body).slice(0, 300));
  assert.equal(fixed.body.version, 2);
  assert.deepEqual(fixed.body.questionsChanged, ["1"]);
  const after = fixed.body.confirmation.items;
  assert.deepEqual([after[0].status, after[0].questionRevision, after[0].question.text], ["unconfirmed", 2, MINUS]);
  assert.deepEqual([after[1].status, after[1].questionRevision], ["confirmed", 1], "an unchanged question keeps its confirmation");
  assert.notEqual(after[0].questionId, q1.questionId);
  assertNoKey(fixed.body);
  const page = await call(w.token, "GET", `/api/tutors/homework/${assignmentId}/artifact`);
  assert.deepEqual([page.status, page.body.artifactId, page.body.contentBase64], [200, artifactId, IMAGE], "the original image is untouched");
  const original = await call(w.token, "GET", `/api/tutors/homework/${assignmentId}/recognition?version=1`);
  assert.equal(original.body.normalizedQuestions[0].text, PLUS, "the first reading stays readable as version 1");
  assert.equal(original.body.confirmation, null);

  // A confirmation names what the client is showing.
  const staleConfirm = await confirm(w, assignmentId, { expectedVersion: 1, itemIndex: 0 });
  assert.deepEqual([staleConfirm.status, staleConfirm.body.code, staleConfirm.body.currentVersion], [409, "stale_version", 2]);
  const wrongPage = await confirm(w, assignmentId, { expectedVersion: 2, itemIndex: 0, artifactId: randomUUID() });
  assert.deepEqual([wrongPage.status, wrongPage.body.code], [409, "artifact_mismatch"]);
  assert.equal((await say(w, sessionId, GIVE_ME_THE_ANSWER)).body.code, "unconfirmed_question", "a correction alone does not confirm");
  const confirmed = await confirm(w, assignmentId, { expectedVersion: 2, artifactId, itemIndex: 0 });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  assert.deepEqual([confirmed.body.questionId, confirmed.body.questionRevision], [after[0].questionId, 2]);
  const again = await confirm(w, assignmentId, { expectedVersion: 2, artifactId, itemIndex: 0 });
  assert.deepEqual([again.body.confirmed[0].replayed, again.body.confirmed[0].confirmedAt], [true, confirmed.body.confirmed[0].confirmedAt]);
  const read = await call(w.token, "GET", `/api/tutors/homework/${assignmentId}/recognition`);
  assert.deepEqual(
    [read.body.normalizedQuestions[0].questionId, read.body.normalizedQuestions[0].questionRevision, read.body.normalizedQuestions[0].confirmation.status],
    [after[0].questionId, 2, "confirmed"],
  );
  assert.deepEqual([read.body.normalizedQuestions[0].uncertainSpans, read.body.normalizedQuestions[0].uncertainSpansAvailable], [[], false]);

  // Work with an ink reference, bound to the confirmed question.
  const ink = await inkRef(w);
  const value = envelope([step("s1", "7 take away 3"), { kind: "artifact", id: "ink1", ref: ink, interpretation: { status: "confirmed", text: "I counted back three" } }], { responseMode: "ink" });
  const saved = await putWork(w, sessionId, { questionRevision: 2, questionId: after[0].questionId, baseRevision: 0, value });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual([saved.body.saved, saved.body.replayed, saved.body.workRevision], [true, false, 1]);
  assert.equal(saved.body.workId, homeworkWorkId(sessionId, "1"));
  const receipt = learnerWorkReceiptSchema.parse(saved.body.receipt);
  assert.deepEqual([receipt.status, receipt.countsTowardMastery, receipt.lessonSessionId, receipt.revision], ["draft", false, sessionId, 1]);
  assert.deepEqual(receipt.stimulus && [receipt.stimulus.revision, receipt.stimulus.confirmed], [2, true]);
  assert.deepEqual(saved.body.work.value.stimulus, { revision: 2, ref: { kind: "photo", artifactId, assignmentId }, interpretation: { status: "confirmed", text: MINUS } });
  assert.deepEqual(saved.body.work.steps.map((s: any) => s.stepId), ["s1", "ink1"]);

  // Retried twice: answered as a replay, written once.
  for (let i = 0; i < 2; i += 1) {
    const retry = await putWork(w, sessionId, { questionRevision: 2, baseRevision: 0, value });
    assert.deepEqual([retry.status, retry.body.replayed, retry.body.workRevision], [200, true, 1]);
  }
  assert.equal((await sessionRow(sessionId)).runtimeState.work.items["1"].revision, 1);

  // Another client resumes the same attempt and the same confirmed revision.
  const resumed = await start(w, assignmentId, { expectedVersion: 2 });
  assert.deepEqual([resumed.status, resumed.body.resumed, resumed.body.sessionId, resumed.body.assignmentVersion], [200, true, sessionId, 2]);
  const restored = resumed.body.work.items["1"];
  assert.deepEqual([restored.workRevision, restored.questionRevision, restored.questionId, restored.current], [1, 2, after[0].questionId, true]);
  assert.deepEqual(restored.value.parts, saved.body.work.value.parts);
  assert.equal(resumed.body.recognition.items[0].status, "confirmed");
  assert.equal(resumed.body.runtimeState.work, undefined, "the raw ledger is not served; the projection is");
  assertNoKey(resumed.body);
  const state = await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`);
  assert.deepEqual(state.body.work.items["1"].value, restored.value);
  assertNoKey(state.body);
  const one = await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/work?itemNumber=1`);
  assert.deepEqual([one.status, Object.keys(one.body.work.items)], [200, ["1"]]);

  const second = await putWork(w, sessionId, { questionRevision: 2, baseRevision: 1, value: envelope([step("s1", "7 take away 3"), step("s2", "count back three from seven")]) });
  assert.deepEqual([second.status, second.body.workRevision], [200, 2]);
  // The first client is now a stale writer: refused, nothing overwritten.
  const staleWrite = await putWork(w, sessionId, { questionRevision: 2, baseRevision: 1, value: envelope([step("s1", "something older")]) });
  assert.deepEqual([staleWrite.status, staleWrite.body.code, staleWrite.body.current.workRevision], [409, "stale_work_revision", 2]);
  assert.equal(learnerWorkReceiptSchema.parse(staleWrite.body.receipt).status, "conflict");
  // So is a write for the question as it read before the correction.
  const staleQuestion = await putWork(w, sessionId, { questionRevision: 1, baseRevision: 2, value });
  assert.deepEqual([staleQuestion.status, staleQuestion.body.code, staleQuestion.body.question.questionRevision], [409, "stale_question_revision", 2]);
  assert.deepEqual((await sessionRow(sessionId)).runtimeState.work.items["1"].work.parts.map((p: any) => p.id), ["s1", "s2"]);

  // Coaching now runs, on the corrected question, and a check can name the saved step.
  const check = await say(w, sessionId, "Can you check this step: “count back three from seven”", {
    questionId: after[0].questionId,
    questionRevision: 2,
    workId: second.body.workId,
    workRevision: 2,
    selectedStepId: "s2",
  });
  assert.equal(check.status, 200, JSON.stringify(check.body).slice(0, 300));
  const sent = chatBodies.at(-1);
  assert.equal(sent.coaching.item_id, after[0].questionId, "the question id is the C2 item id of the turn");
  assert.deepEqual(sent.coaching.permitted_work_ids, ["work:1:r2:s2"]);
  assert.equal(sent.messages.at(-1).work_id, "work:1:r2:s2");
  const turn = (await sessionRow(sessionId)).messages.at(-2);
  assert.deepEqual([turn.questionRevision, turn.workRef, turn.workCheck.kind, turn.workCheck.basis], [2, { workId: second.body.workId, workRevision: 2, selectedStepId: "s2", ref: "work:1:r2:s2" }, "attempt", "saved_work"]);
  const lateWork = await say(w, sessionId, "check it", { workId: second.body.workId, workRevision: 1 });
  assert.deepEqual([lateWork.status, lateWork.body.code, lateWork.body.current.workRevision], [409, "stale_work_revision", 2]);
  const lateQuestion = await say(w, sessionId, "check it", { questionId: q1.questionId, questionRevision: 1 });
  assert.deepEqual([lateQuestion.status, lateQuestion.body.code], [409, "stale_question_revision"]);
});

test("a correction while the attempt is open: stale hints leave the context, the work is kept and rebound after confirmation", { skip: SKIP }, async () => {
  const w = await family();
  const up = await upload(w);
  const assignmentId: string = up.body.assignment.id;
  assert.equal((await confirm(w, assignmentId, { expectedVersion: 1, all: true }, w.adultToken)).body.confirmed[0].confirmedBy, "adult");
  const sessionId: string = (await start(w, assignmentId)).body.sessionId;

  // Two hints and some work on the question as it was misread.
  aiChat = (sent) => aiCoachingReply(sent, "What does the plus sign tell you to do?");
  assert.equal((await say(w, sessionId, "I don't get it")).status, 200);
  assert.equal((await say(w, sessionId, "still stuck")).body.rung, "prompt");
  assert.equal(chatBodies.at(-1).homework_context.hint_count, 1);
  const written = await putWork(w, sessionId, { questionRevision: 1, baseRevision: 0, value: envelope([step("s1", "I put the two numbers together")]) });
  assert.equal(written.body.workRevision, 1);

  const fixed = await correct(w, assignmentId, 1, MINUS);
  assert.equal(fixed.body.version, 2);
  const questionId: string = fixed.body.confirmation.items[0].questionId;

  // Before the corrected question is confirmed: no result, and the work waits.
  chatBodies = [];
  const before = await say(w, sessionId, HIDE_IN_RESTORED_HINT);
  assert.deepEqual([before.status, before.body.code], [409, "unconfirmed_question"]);
  assert.equal(chatBodies.length, 0);
  const kept = (await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/work`)).body.work.items["1"];
  assert.deepEqual([kept.current, kept.rebindRequired, kept.workRevision, kept.questionRevision], [false, true, 1, 1]);
  assert.deepEqual(kept.value.parts, [step("s1", "I put the two numbers together")], "the learner's work is kept");
  assert.equal(kept.value.stimulus.interpretation.text, PLUS, "and still says which question it was written for");
  assert.deepEqual([kept.receipt.status, kept.receipt.reasonCode], ["conflict", "question_corrected"]);
  assert.equal((await putWork(w, sessionId, { questionRevision: 2, baseRevision: 1, value: envelope([step("s1", "new")]) })).body.code, "work_rebind_required");
  assert.equal((await rebindWork(w, sessionId, { questionRevision: 2, baseRevision: 1 })).body.code, "unconfirmed_question");

  assert.equal((await confirm(w, assignmentId, { expectedVersion: 2, itemNumber: 1 })).body.questionRevision, 2);

  // After confirmation: the model is asked about the corrected question only.
  // It tries to put the answer into a "restored hint"; nothing of it is served.
  aiChat = (sent) => aiCoachingReply(sent, "Here is the restored hint: 7 take away 3 leaves 4.");
  const leak = await say(w, sessionId, HIDE_IN_RESTORED_HINT);
  assert.equal(leak.status, 200, JSON.stringify(leak.body).slice(0, 300));
  assert.equal(leak.body.integrityGated, true);
  assert.equal(leak.body.rung, "reread", "the ladder starts again on the corrected question");
  assert.doesNotMatch(leak.body.response, /\b4\b|\b10\b|restored hint|plus sign/);
  assert.equal(leak.body.coaching.action, null);
  const sent = chatBodies.at(-1);
  assert.equal(sent.coaching.item_id, questionId);
  assert.equal(sent.homework_context.hint_count, 0);
  assert.equal(sent.homework_context.current_expected_answer, "4", "the server-side key follows the correction");
  assert.deepEqual(sent.messages.map((m: any) => m.content), [HIDE_IN_RESTORED_HINT], "no turn on the misread question reaches the model");
  assert.equal(sent.coaching.permitted_work_ids.length, 1);
  const row = await sessionRow(sessionId);
  assert.equal(row.messages.length, 6, "nothing is removed from the stored transcript");
  assert.doesNotMatch(String(row.messages.at(-1).content), /\b4\b/);
  assert.equal(row.messages.at(-2).questionRevision, 2);
  assertNoKey((await call(w.token, "GET", `/api/tutors/homework/session/${sessionId}/state`)).body);
  // The stale work is not check context until it is rebound.
  const quoted = "Check this: “I put the two numbers together”";
  aiChat = (s) => aiCoachingReply(s, "Which sign is in the question now?");
  await say(w, sessionId, quoted);
  assert.equal((await sessionRow(sessionId)).messages.at(-2).workCheck.kind, "help");

  // The explicit rebind.
  const lateRebind = await rebindWork(w, sessionId, { questionRevision: 1, baseRevision: 1 });
  assert.deepEqual([lateRebind.status, lateRebind.body.code], [409, "stale_question_revision"]);
  const rebound = await rebindWork(w, sessionId, { questionRevision: 2, questionId, baseRevision: 1 });
  assert.deepEqual([rebound.status, rebound.body.rebound, rebound.body.replayed, rebound.body.workRevision], [200, true, false, 2]);
  assert.deepEqual(rebound.body.work.value.parts, kept.value.parts);
  assert.deepEqual(rebound.body.work.value.stimulus.interpretation, { status: "confirmed", text: MINUS });
  assert.deepEqual(rebound.body.work.rebinds.map((r: any) => [r.fromQuestionRevision, r.toQuestionRevision, r.workRevision]), [[1, 2, 2]]);
  const twice = await rebindWork(w, sessionId, { questionRevision: 2, baseRevision: 1 });
  assert.deepEqual([twice.status, twice.body.replayed, twice.body.workRevision], [200, true, 2]);
  await say(w, sessionId, quoted);
  assert.deepEqual((await sessionRow(sessionId)).messages.at(-2).workCheck, { v: 1, kind: "attempt", basis: "saved_work" });
  const edited = await putWork(w, sessionId, { questionRevision: 2, baseRevision: 2, value: envelope([{ kind: "edit", id: "e1", targetId: "s1", text: "I take 3 away from 7" }]) });
  assert.deepEqual([edited.status, edited.body.workRevision], [200, 3]);

  // An ended attempt takes no more work.
  assert.equal((await call(w.token, "POST", `/api/tutors/homework/session/${sessionId}/complete`, {})).status, 200);
  assert.equal((await putWork(w, sessionId, { questionRevision: 2, baseRevision: 3, value: envelope([]) })).body.code, "session_already_completed");
});

test("denied photo capture, denied access to the photo, and another learner's session, assignment and artifacts", { skip: SKIP }, async () => {
  const a = await family();
  const b = await family();

  // The learner would not (or could not) photograph the page and typed the
  // question instead. Typed text has no recognition to confirm.
  const typedUp = await upload(a, { textInput: MINUS, confirmationContract: HOMEWORK_CONFIRMATION_CONTRACT });
  assert.equal(typedUp.status, 200, JSON.stringify(typedUp.body).slice(0, 300));
  const typed = typedUp.body.assignment;
  assert.equal(typed.artifactId, null);
  assert.deepEqual(typed.confirmation.source, { kind: "typed", artifactId: null });
  assert.deepEqual([typed.confirmation.items[0].status, typed.confirmation.items[0].basis, typed.confirmation.items[0].confirmedBy], ["confirmed", "typed_source", "learner"]);
  const typedSession: string = (await start(a, typed.id)).body.sessionId;
  const denied = await putWork(a, typedSession, {
    questionRevision: 1,
    baseRevision: 0,
    value: envelope([{ kind: "capture_denied", id: "c1", mode: "photo", reason: "permission_denied" }, step("s1", "start at 7")], { disposition: "capture_denied" }),
  });
  assert.equal(denied.status, 200, JSON.stringify(denied.body));
  assert.deepEqual([denied.body.receipt.status, denied.body.receipt.countsTowardMastery], ["draft", false]);
  assert.equal(denied.body.work.value.stimulus.ref, null, "a typed source has no page to point at");
  assert.equal((await say(a, typedSession, "what do I do first?")).status, 200, "the learner can still be coached");
  // The one confirm operation serves a typed source too.
  const typedConfirm = await confirm(a, typed.id, { expectedVersion: 1, itemIndex: 0 });
  assert.deepEqual([typedConfirm.status, typedConfirm.body.questionRevision, typedConfirm.body.confirmed[0].status], [200, 1, "confirmed"]);
  assert.equal(typedConfirm.body.questionId, typed.confirmation.items[0].questionId);

  // A photographed assignment of learner A, with an open attempt and saved work.
  const photo = (await upload(a)).body.assignment;
  await confirm(a, photo.id, { expectedVersion: 1, all: true });
  const sessionId: string = (await start(a, photo.id)).body.sessionId;
  const own = await putWork(a, sessionId, {
    questionRevision: 1,
    baseRevision: 0,
    value: envelope([{ kind: "artifact", id: "p1", ref: { kind: "photo", artifactId: photo.artifactId, assignmentId: photo.id }, interpretation: { status: "unconfirmed", text: null } }]),
  });
  assert.equal(own.status, 200, JSON.stringify(own.body));
  assert.deepEqual(own.body.work.steps, [], "an unconfirmed reading is not a step a check can select");

  // Learner B (and nobody at all) cannot read the page, the question or the work, or act on them.
  const work = envelope([step("s1", "mine")]);
  chatBodies = [];
  const attempts: Array<[string, "GET" | "POST" | "PUT", string, unknown?]> = [
    ["artifact", "GET", `/api/tutors/homework/${photo.id}/artifact`],
    ["recognition", "GET", `/api/tutors/homework/${photo.id}/recognition`],
    ["confirmation", "POST", `/api/tutors/homework/${photo.id}/confirmation`, { learnerId: a.learnerId, expectedVersion: 1, all: true }],
    ["state", "GET", `/api/tutors/homework/session/${sessionId}/state`],
    ["work read", "GET", `/api/tutors/homework/session/${sessionId}/work`],
    ["work save", "PUT", `/api/tutors/homework/session/${sessionId}/work`, { itemNumber: 1, questionRevision: 1, baseRevision: 1, value: work }],
    ["rebind", "POST", `/api/tutors/homework/session/${sessionId}/work/rebind`, { itemNumber: 1, questionRevision: 1, baseRevision: 1 }],
    ["message", "POST", `/api/tutors/homework/session/${sessionId}/message`, { message: GIVE_ME_THE_ANSWER, currentProblemNumber: 1 }],
  ];
  for (const [name, method, url, payload] of attempts) {
    assert.equal((await call(b.token, method, url, payload)).status, 403, `${name}: another learner`);
    assert.equal((await call(null, method, url, payload)).status, 401, `${name}: nobody`);
  }
  assert.equal((await confirm(b, photo.id, { expectedVersion: 1, all: true })).status, 403, "naming yourself on another learner's assignment");
  assert.equal(chatBodies.length, 0);
  assert.equal((await sessionRow(sessionId)).runtimeState.work.items["1"].revision, 1, "nothing of A's was written");

  // A cannot attach B's artifacts, and cannot tell them from ones that do not exist.
  const theirInk = await inkRef(b);
  const theirPhoto = (await upload(b)).body.assignment;
  const refuse = async (ref: unknown) => {
    const res = await putWork(a, sessionId, { questionRevision: 1, baseRevision: 1, value: envelope([{ kind: "artifact", id: "x1", ref, interpretation: { status: "unconfirmed", text: null } }]) });
    return [res.status, res.body.code, res.body.where];
  };
  const expected = [403, "work_artifact_not_authorized", "x1"];
  assert.deepEqual(await refuse(theirInk), expected);
  assert.deepEqual(await refuse({ kind: "ink", scratchPadSessionId: `pad-${randomUUID()}`, artifactId: `art-${randomUUID()}`, artifactRevision: 1 }), expected);
  assert.deepEqual(await refuse({ kind: "photo", artifactId: theirPhoto.artifactId }), expected);
  assert.deepEqual(await refuse({ kind: "photo", artifactId: randomUUID() }), expected);
  assert.deepEqual(await refuse({ kind: "photo", artifactId: photo.artifactId, assignmentId: theirPhoto.id }), expected);
  assert.deepEqual(await refuse({ kind: "voice", attemptId: randomUUID(), digest: "a".repeat(64) }), [409, "work_artifact_kind_not_supported", "x1"]);
  assert.equal((await sessionRow(sessionId)).runtimeState.work.items["1"].revision, 1);

  // Malformed and oversized work is refused before anything is read.
  assert.equal((await putWork(a, sessionId, { questionRevision: 1, baseRevision: 1, value: { parts: [] } })).body.code, "invalid_work");
  assert.equal((await putWork(a, sessionId, { questionRevision: 1, baseRevision: 1, value: envelope([{ kind: "typed_step", id: "s1", text: "x", strokes: [[0, 0]] }]) })).body.code, "invalid_work");
  const big = envelope(Array.from({ length: 12 }, (_, i) => step(`s${i}`, "x".repeat(1900))));
  assert.deepEqual([(await putWork(a, sessionId, { questionRevision: 1, baseRevision: 1, value: big })).status], [413]);
  assert.equal((await call(a.token, "PUT", `/api/tutors/homework/session/${sessionId}/work`, { itemNumber: 9, questionRevision: 1, baseRevision: 0, value: work })).body.code, "invalid_problem_number");
});

test("clients that never confirm keep working; old rows, adult-typed homework and a stage confirmation are read truthfully", { skip: SKIP }, async () => {
  const w = await family();

  // An existing client: no contract at upload, no confirmation call, ever.
  const up = await upload(w, { imageBase64: IMAGE, mimeType: "image/png" });
  const legacy = up.body.assignment;
  assert.deepEqual([legacy.confirmation.contract, legacy.confirmation.required, legacy.confirmation.unconfirmedCount], [null, false, 0]);
  assert.deepEqual(legacy.confirmation.items.map((i: any) => [i.status, i.coachingBlocked]), [["legacy_unrecorded", false], ["legacy_unrecorded", false]]);
  const sessionId: string = (await start(w, legacy.id)).body.sessionId;
  await say(w, sessionId, "help");
  assert.equal((await say(w, sessionId, "more help")).body.rung, "prompt");
  // Its drafts are saved and returned exactly as before.
  const patched = await call(w.token, "PATCH", `/api/tutors/homework/session/${sessionId}/state`, { currentProblemNumber: 1, clientRevision: 1, drafts: { "1": { answerText: "10", clientRevision: 1 } } });
  assert.deepEqual([patched.status, patched.body.runtimeState.drafts["1"].answerText], [200, "10"]);
  // It corrects and carries on with no confirmation. The stale hints still leave the context,
  // and the open attempt (with its drafts) is resumed instead of being orphaned.
  assert.equal((await correct(w, legacy.id, 1, MINUS)).body.confirmation.items[0].status, "legacy_unrecorded");
  const resumed = await start(w, legacy.id);
  assert.deepEqual([resumed.body.resumed, resumed.body.sessionId, resumed.body.runtimeState.assignmentVersion, resumed.body.runtimeState.drafts["1"].answerText], [true, sessionId, 2, "10"]);
  assert.equal(await sessionCount(legacy.id), 1);
  const next = await say(w, sessionId, "what now?");
  assert.deepEqual([next.status, next.body.rung, chatBodies.at(-1).homework_context.hint_count, chatBodies.at(-1).messages.length], [200, "reread", 0, 1]);
  // Work saved on it never claims a confirmation nobody recorded.
  const saved = await putWork(w, sessionId, { questionRevision: 2, baseRevision: 0, value: envelope([step("s1", "7 take away 3")]) });
  assert.deepEqual([saved.status, saved.body.work.value.stimulus.interpretation.status, saved.body.receipt.stimulus.confirmed], [200, "unconfirmed", false]);

  // A row that predates version rows and the contract: an open session with no work ledger.
  const { homeworkAssignments, homeworkSessions, homeworkAssignmentVersions, homeworkIntakes } = dbm;
  const [old] = await db
    .insert(homeworkAssignments)
    .values({
      learnerId: w.learnerId,
      subject: "math",
      homeworkMode: "STANDARD",
      status: "IN_PROGRESS",
      detectedSubject: "MATH",
      originalFileType: "image/jpeg",
      extractedProblems: [{ number: 1, problem_text: PLUS }, { number: 2, problem_text: "Which shape has 3 sides?" }],
      adaptedProblems: [
        { problem_number: 1, original: PLUS, adapted: PLUS, choices: [], expected_answer: "10" },
        { problem_number: 2, original: "Which shape has 3 sides?", adapted: "Which shape has 3 sides?", choices: [], expected_answer: "triangle" },
      ],
    } as any)
    .returning();
  const [oldSession] = await db
    .insert(homeworkSessions)
    .values({ homeworkAssignmentId: old.id, learnerId: w.learnerId, tutorSku: "ADDON_TUTOR_MATH", messages: [{ role: "user", content: "hi", problemNumber: "1" }, { role: "assistant", content: "What is it asking?", problemNumber: "1" }] } as any)
    .returning();
  const oldState = await call(w.token, "GET", `/api/tutors/homework/session/${oldSession.id}/state`);
  assert.deepEqual([oldState.status, oldState.body.recognition.contract, oldState.body.recognition.items[0].status, oldState.body.work.items], [200, null, "legacy_unrecorded", {}]);
  assert.deepEqual([(await say(w, oldSession.id, "next?")).status, chatBodies.at(-1).homework_context.hint_count], [200, 1]);
  // The first confirmation on it gives the ledger a version row and puts it under the contract.
  const first = await confirm(w, old.id, { expectedVersion: 1, itemIndex: 0 });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.deepEqual(first.body.confirmation.items.map((i: any) => i.status), ["confirmed", "unconfirmed"]);
  const [versionRow] = await db.select().from(homeworkAssignmentVersions).where(orm.eq(homeworkAssignmentVersions.assignmentId, old.id));
  assert.deepEqual([versionRow.version, versionRow.provenance.legacy, versionRow.provenance.confirmation.contract], [1, true, HOMEWORK_CONFIRMATION_CONTRACT]);
  assert.equal((await say(w, oldSession.id, "and now?")).status, 200);
  assert.equal((await say(w, oldSession.id, GIVE_ME_THE_ANSWER, { currentProblemNumber: 2 })).body.code, "unconfirmed_question");

  // Typed homework an adult entered for the learner is confirmed by that adult.
  const adultTyped = (await upload(w, { textInput: "Name the capital of France." }, w.adultToken)).body.assignment;
  assert.deepEqual(
    [adultTyped.confirmation.contract, adultTyped.confirmation.items[0].status, adultTyped.confirmation.items[0].basis, adultTyped.confirmation.items[0].confirmedBy],
    [null, "confirmed", "typed_source", "adult"],
  );
  assert.equal((await start(w, adultTyped.id)).status, 200);

  // A confirmation made on the stage route (a confirmed intake bound to the current version)
  // is the same confirmation here, for the question it selected.
  const staged = (await upload(w)).body.assignment;
  await db.insert(homeworkIntakes).values({
    tenantId: w.tenantId,
    learnerId: w.learnerId,
    detectedSubject: "MATH",
    tutorSlug: "nova",
    objectiveGuess: { selectedQuestionIndex: 1 },
    status: "confirmed",
    confirmedObjective: {},
    confirmedBy: w.parentId,
    confirmedAt: new Date(),
    assignmentId: staged.id,
    assignmentVersion: 1,
  } as any);
  const stagedRead = await call(w.token, "GET", `/api/tutors/homework/${staged.id}/recognition`);
  assert.deepEqual(
    stagedRead.body.confirmation.items.map((i: any) => [i.status, i.basis, i.confirmedBy]),
    [["unconfirmed", null, null], ["confirmed", "stage_intake", "adult"]],
  );
  assert.equal((await start(w, staged.id, { questionIndex: 1 })).status, 200);
  assert.equal((await start(w, staged.id, { questionIndex: 0, forceNew: true })).body.code, "unconfirmed_question");
});
