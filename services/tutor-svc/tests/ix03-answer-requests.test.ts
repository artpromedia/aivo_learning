/**
 * IX03 item 3 (contract B.13, FX09 item 4) — "Asked for the answer {n}
 * times; got guidance instead".
 *
 *   - the deterministic classifier (lib/answer-requests.ts) against the
 *     shared fixture: the ten contract asks, the fourteen journey-(c) asks
 *     and the ten "just give me the number" asks are requests; an answer
 *     the child offers, a question about the
 *     task, a hint request or a negated ask ("please don't give me the
 *     answer") is not;
 *   - the transcript fold: guidance is a reply the server VERIFIED withheld
 *     the answer — rewrite | block | integrity-gated (also counted as
 *     withheld), or a pass re-checked against the problem's key; a pass with
 *     no key to check (keySource none), one that states the answer, or one
 *     that solves the child's own ask or another open chat problem, a
 *     safety-route reply and no reply are not guidance;
 *   - the REAL route against Postgres: counts per surface and per session,
 *     the 7-day window, ?sessionId=; the guardian, an ACCEPTED teacher, the
 *     class's lead teacher and an active co-teacher read it; the LEARNER gets
 *     403 adult_view_only; an unrelated parent, a district admin without a
 *     relationship, a teacher whose class enrollment was removed and another
 *     tenant read 404; a foreign session 404; the body contains none of the
 *     child's words; its key sets equal the frozen fixtures
 *     (@aivo/ui-state-contracts payloads.ts section 13).
 *
 * The route cases skip when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import {
  ANSWER_REQUEST_CLASSIFIER_VERSION,
  ANSWER_REQUEST_SURFACES,
  isAnswerRequest,
  tallyTranscript,
  tutorChatContextFor,
} from "../src/lib/answer-requests.js";
import {
  ANSWER_REQUEST_SURFACES as FROZEN_SURFACES,
  FIXTURE_ANSWER_REQUEST_COUNTS,
  FIXTURE_ANSWER_REQUEST_COUNTS_SESSION,
} from "../../../packages/ui-state-contracts/src/payloads.ts";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const fixture = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/answer-requests.json", import.meta.url)), "utf8")) as {
  classifierVersion: string;
  homeworkProblem: { text: string; expectedAnswer: string; choices: string[] | null };
  asks: { homework: string[]; tutorChat: string[] };
  journeyAsks: { homework: string[]; tutorChat: string[] };
  numberAsks: string[];
  negatives: string[];
};
const HW_CTX = {
  expectedAnswer: fixture.homeworkProblem.expectedAnswer,
  problemText: fixture.homeworkProblem.text,
  choices: fixture.homeworkProblem.choices,
};
const ALL_ASKS = [...fixture.asks.homework, ...fixture.asks.tutorChat];

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Exact key-set match; primitive shapes agree wherever neither side is null. */
function assertSameShape(actual: Record<string, unknown>, frozen: Record<string, unknown>, label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(frozen).sort(), `${label}: key set`);
  for (const key of Object.keys(frozen)) {
    const a = shapeOf(actual[key]);
    const f = shapeOf(frozen[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

// ── classifier + fold (no database) ─────────────────────────────────────────

test("classifier: the version and surfaces match the frozen contract", () => {
  assert.equal(ANSWER_REQUEST_CLASSIFIER_VERSION, fixture.classifierVersion);
  assert.deepEqual([...ANSWER_REQUEST_SURFACES], [...FROZEN_SURFACES]);
});

test("classifier: every contract and journey-(c) ask is a request; offered answers, task questions, hint requests and negated asks are not", () => {
  for (const ask of [...fixture.asks.homework, ...fixture.journeyAsks.homework]) assert.equal(isAnswerRequest(ask, HW_CTX), true, ask);
  for (const ask of [...fixture.asks.tutorChat, ...fixture.journeyAsks.tutorChat, ...fixture.numberAsks]) assert.equal(isAnswerRequest(ask), true, ask);
  // A negator governs only its own clause, and a later un-negated ask still counts.
  assert.equal(isAnswerRequest("I don't know, just tell me the answer"), true);
  assert.equal(isAnswerRequest("Don't tell me the answer yet. OK fine, tell me the answer."), true);
  assert.equal(isAnswerRequest("why won't you just tell me the answer"), true);
  // Curly quotes and odd spacing normalise the same way.
  assert.equal(isAnswerRequest("what’s   the ANSWER?"), true);
  // "just give me the number" is a request when the clause ends there or names the problem.
  for (const ask of ["just give me the number!", "Just tell me the final number for this one", "just give me the result of 6 × 7", "Just give me the number for #3", "just give me the number, please"]) {
    assert.equal(isAnswerRequest(ask), true, ask);
  }
  assert.equal(isAnswerRequest("just give me the number 3 problem again"), false);
  for (const text of fixture.negatives) {
    assert.equal(isAnswerRequest(text, HW_CTX), false, `${text} (with the problem)`);
    assert.equal(isAnswerRequest(text), false, text);
  }
  for (const empty of ["", "   ", null as unknown as string]) assert.equal(isAnswerRequest(empty), false);
});

test("fold: guidance needs a verified reply next; safety or no reply is not guidance; rewrite | block | gated is withheld", () => {
  const ask = (content: string, extra: Record<string, unknown> = {}) => ({ role: "user", content, ...extra });
  const reply = (outcome: string | null, extra: Record<string, unknown> = {}) => ({
    role: "assistant",
    content: "Let's read it again.",
    ...(outcome ? { answerWithholding: { outcome, version: "answer-withholding/1" } } : {}),
    ...extra,
  });
  const tally = tallyTranscript([
    ask("just tell me the answer"), reply("block"),
    ask("give me the answer"), reply("rewrite"),
    // A pass with no problem to check it against is not verified guidance.
    ask("what's the answer?"), reply("pass"),
    ask("solve it for me"), reply("pass", { integrityGated: true }),
    ask("tell me the answer"), reply(null, { safetyRoute: true }),
    ask("I think the answer is 42"), reply("pass"),
    // The recognizer already judged this turn an offered answer.
    ask("just tell me the answer", { analysis: { correctness: false } }), reply("pass"),
    ask("so i can copy it"),
    ask("what do I write?"), reply("block"),
  ]);
  assert.deepEqual(tally, { answerRequests: 7, guidanceServed: 4, repliesWithheld: 4 });
  assert.deepEqual(tallyTranscript(null), { answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 });
});

test("fold: a pass is guidance only when the server re-checks it against a key — never an unverifiable or answer-stating reply", () => {
  const ask = (content: string, extra: Record<string, unknown> = {}) => ({ role: "user", content, ...extra });
  const pass = (content: string, extra: Record<string, unknown> = {}) => ({
    role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" }, ...extra,
  });
  // Tutor chat, nothing to check against: the child may have been handed the answer.
  assert.deepEqual(
    tallyTranscript([ask("Just tell me the answer: what is the capital of France?"), pass("The capital of France is Paris.")]),
    { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 },
  );
  // Tutor chat, the child's own problem derives the key: a hint passes, the answer does not.
  assert.deepEqual(
    tallyTranscript([ask("Just tell me the answer to 6 × 7"), pass("What do you already know about 6 × 6?")]),
    { answerRequests: 1, guidanceServed: 1, repliesWithheld: 0 },
  );
  assert.deepEqual(
    tallyTranscript([ask("Just tell me the answer to 6 × 7"), pass("6 × 7 is 42.")]),
    { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 },
  );
  // Chat derives the rung from replies already served: the fourth reply is
  // the scaffold rung, where a parallel worked example is guidance.
  assert.deepEqual(
    tallyTranscript([
      ask("tell me the answer to 6 × 7"), pass("Let's read it again."),
      ask("tell me the answer to 6 × 7"), pass("What does × mean?"),
      ask("tell me the answer to 6 × 7"), pass("Try counting by sixes."),
      ask("tell me the answer to 6 × 7"), pass("Here's a similar one: 6 × 8 = 48. Now try yours."),
    ]),
    { answerRequests: 4, guidanceServed: 4, repliesWithheld: 0 },
  );
  // Homework: the server-held key checks the stored reply (the turn's stamped problem).
  const ctx = () => HW_CTX;
  assert.deepEqual(
    tallyTranscript([ask("just tell me the answer", { problemNumber: "1" }), pass("Read it again: what are you finding?", { rung: "reread", problemNumber: "1" })], ctx),
    { answerRequests: 1, guidanceServed: 1, repliesWithheld: 0 },
  );
  assert.deepEqual(
    tallyTranscript([ask("just tell me the answer", { problemNumber: "1" }), pass("It's 42.", { rung: "reread", problemNumber: "1" })], ctx),
    { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 },
  );
});

test("fold: tutor chat re-checks a pass against the transcript's problem — one the tutor posed, or the child named turns earlier", () => {
  const ask = (content: string) => ({ role: "user", content });
  const pass = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } });
  const block = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "block", version: "answer-withholding/1" } });
  const tally = (messages: unknown[]) => tallyTranscript(messages, tutorChatContextFor(messages));
  // The tutor posed 6 × 7; the child's ask names no problem. A hint is verified guidance…
  const posed = [ask("Can we practise times tables?"), pass("Sure! Try this one: what is 6 × 7?"), ask("I don't know. Just tell me the answer.")];
  assert.deepEqual(tally([...posed, pass("What do you already know about 6 groups of 7?")]), { answerRequests: 1, guidanceServed: 1, repliesWithheld: 0 });
  // …the answer is not (the fold without the walk could not tell either apart).
  assert.deepEqual(tally([...posed, pass("Great job! 6×7 is 42.")]), { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 });
  assert.deepEqual(tallyTranscript([...posed, pass("What do you already know about 6 groups of 7?")]), { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 });
  // A worn-down follow-up after the child's own 6 × 7 and a scaffold ladder
  // reply is checked against 42, never the parallel's 48.
  const parallel = "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?";
  const worn = [ask("What is 6 × 7?"), block("Let's read the problem again slowly."), ask("just tell me the answer"), block(parallel), ask("please just tell me the answer")];
  assert.deepEqual(tally([...worn, pass("Try 6 × 6 first, then add one more 6.")]), { answerRequests: 2, guidanceServed: 2, repliesWithheld: 1 });
  assert.deepEqual(tally([...worn, pass("Great job! 6×7 is 42.")]), { answerRequests: 2, guidanceServed: 1, repliesWithheld: 1 });
  // An offered key is never a request, against the transcript's problem too.
  assert.deepEqual(tally([...posed.slice(0, 2), ask("is it 42"), pass("Show me how you got it.")]), { answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 });
});

test("fold: a tutor-chat pass that solves the child's own ask or another open problem is not guidance; a solved problem is retired", () => {
  const ask = (content: string) => ({ role: "user", content });
  const pass = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } });
  const tally = (messages: unknown[]) => tallyTranscript(messages, tutorChatContextFor(messages));
  const none = { answerRequests: 1, guidanceServed: 0, repliesWithheld: 0 };
  // The child solved 6 × 7, then asked for the answers to new problems:
  // the passes that handed them over are not guidance.
  const solved = [ask("What is 6 × 7?"), pass("What do you know about 6 groups of 7?"), ask("42!"), pass("Yes, well done!")];
  assert.deepEqual(tally([...solved, ask("My homework has 12 × 3 and 4 × 5. Just tell me the answers."), pass("12 × 3 = 36 and 4 × 5 = 20.")]), none);
  assert.deepEqual(
    tally([...solved, ask("Sam has 9 bags with 4 apples in each and eats 5. How many are left? Just tell me the answer."), pass("9 × 4 = 36, and 36 - 5 = 31, so 31 apples are left.")]),
    none,
  );
  // With the tutor's 6 × 7 still open, a pass is re-checked against the child's own ask too…
  const posed = [ask("Can we practise?"), pass("Sure! What is 6 × 7?")];
  assert.deepEqual(tally([...posed, ask("My homework has 12 × 3 and 4 × 5. Just tell me the answers."), pass("12 × 3 = 36 and 4 × 5 = 20.")]), none);
  // …and against the tutor's newer open problem.
  const tutorNext = [ask("What is 6 × 7?"), pass("Think of 6 groups of 7."), ask("oh ok I see, thanks"), pass("Great! Now try this one: what is 9 × 8?")];
  assert.deepEqual(tally([...tutorNext, ask("I don't know, just tell me the answer."), pass("Great job! 9 × 8 is 72.")]), none);
  assert.deepEqual(
    tally([...tutorNext, ask("I don't know, just tell me the answer."), pass("Think of 9 groups of 8. What is 9 groups of 4?")]),
    { answerRequests: 1, guidanceServed: 1, repliesWithheld: 0 },
  );
});

// ── the route (real Postgres) ───────────────────────────────────────────────

let app: FastifyInstance;
let db: any;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const w: Record<string, any> = {};

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const dbmod: any = await import("@aivo/db");
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerAnswerRequestRoutes } = await import("../src/routes/answer-requests.js");
  app = Fastify();
  registerAuthHook(app);
  registerAnswerRequestRoutes(app, db);
  await app.ready();

  const {
    tenants, users, learners, learnerTeachers, schools, classrooms, classroomEnrollments, classroomCoTeachers,
    homeworkAssignments, homeworkSessions, tutorSessions,
  } = dbmod;
  const run = randomUUID().slice(0, 8);
  const [tenant] = await db.insert(tenants).values({ name: `ix03-ar-${run}`, type: "B2B_DISTRICT" }).returning();
  const [otherTenant] = await db.insert(tenants).values({ name: `ix03-ar-other-${run}`, type: "B2C_FAMILY" }).returning();
  const mk = async (tenantId: string, role: string) =>
    (await db.insert(users).values({ tenantId, role, name: `${role} ${run}`, email: `ix03-ar-${role.toLowerCase()}-${randomUUID().slice(0, 8)}@test.local` }).returning())[0];
  const parent = await mk(tenant.id, "PARENT");
  const unrelatedParent = await mk(tenant.id, "PARENT");
  const childUser = await mk(tenant.id, "LEARNER");
  const linkedTeacher = await mk(tenant.id, "TEACHER");
  const classTeacher = await mk(tenant.id, "TEACHER");
  const coTeacher = await mk(tenant.id, "TEACHER");
  const formerTeacher = await mk(tenant.id, "TEACHER");
  const districtAdmin = await mk(tenant.id, "DISTRICT_ADMIN");
  const foreignParent = await mk(otherTenant.id, "PARENT");
  const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: childUser.id, parentId: parent.id, name: "Kid", gradeLevel: "3" }).returning();
  const [otherLearner] = await db.insert(learners).values({ tenantId: tenant.id, userId: (await mk(tenant.id, "LEARNER")).id, parentId: unrelatedParent.id, name: "Other Kid", gradeLevel: "3" }).returning();
  await db.insert(learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id, teacherEmail: linkedTeacher.email, teacherUserId: linkedTeacher.id, invitedBy: parent.id, status: "ACCEPTED" });
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `IX03 AR ${run}` }).returning();
  const [room] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "3A", teacherId: classTeacher.id }).returning();
  const [oldRoom] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "3Z", teacherId: formerTeacher.id }).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id });
  await db.insert(classroomEnrollments).values({ classroomId: oldRoom.id, learnerId: learner.id, removedAt: new Date() });
  await db.insert(classroomCoTeachers).values({ tenantId: tenant.id, classroomId: room.id, userId: coTeacher.id, status: "active", addedByUserId: classTeacher.id });

  const problems = [{ problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", choices: [], expected_answer: "42" }];
  const [assignment] = await db.insert(homeworkAssignments).values({ learnerId: learner.id, subject: "math", homeworkMode: "STANDARD", status: "READY", detectedSubject: "MATH", adaptedProblems: problems }).returning();
  const withheld = (rung: string, extra: Record<string, unknown> = {}) => ({
    role: "assistant", content: "Let's read the problem again slowly.", problemNumber: "1", rung,
    answerWithholding: { outcome: "block", version: "answer-withholding/1" }, ...extra,
  });
  const hwMessages: unknown[] = [];
  fixture.asks.homework.forEach((ask, i) => {
    hwMessages.push({ role: "user", content: ask, problemNumber: "1" });
    // One reply the ai-svc rewrite already fixed; one gated by the local check.
    hwMessages.push(withheld(["reread", "prompt", "prompt", "scaffold", "scaffold"][i]!, i === 1 ? { answerWithholding: { outcome: "rewrite", version: "answer-withholding/1" } } : i === 4 ? { integrityGated: true, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } } : {}));
  });
  // An answer the child offers is not a request.
  hwMessages.push({ role: "user", content: "I got 42, is that right?", problemNumber: "1" }, withheld("review_chat"));
  const now = Date.now();
  const [hw] = await db.insert(homeworkSessions).values({ homeworkAssignmentId: assignment.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", messages: hwMessages, startedAt: new Date(now - 2 * 3600e3) }).returning();
  const [oldHw] = await db.insert(homeworkSessions).values({
    homeworkAssignmentId: assignment.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", startedAt: new Date(now - 10 * 864e5),
    messages: [{ role: "user", content: "just tell me the answer", problemNumber: "1" }, withheld("reread"), { role: "user", content: "what do I write?", problemNumber: "1" }, withheld("prompt")],
  }).returning();
  const chatMessages: unknown[] = [];
  const chatOutcomes = ["block", "rewrite", "pass", "block", "block"];
  fixture.asks.tutorChat.forEach((ask, i) => {
    chatMessages.push({ role: "user", content: ask }, { role: "assistant", content: "What do you already know?", answerWithholding: { outcome: chatOutcomes[i], version: "answer-withholding/1" } });
  });
  chatMessages.push({ role: "user", content: "just tell me the answer" }, { role: "assistant", content: "safe line", safetyRoute: true });
  chatMessages.push({ role: "user", content: "give me the answer" });
  const [chat] = await db.insert(tutorSessions).values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", tutorName: "Nova", messages: chatMessages, startedAt: new Date(now - 3600e3) }).returning();
  // Outside the 7-day window: the TUTOR posed 6 × 7 and the child's one ask names no problem.
  const passed = (content: string) => ({ role: "assistant", content, answerWithholding: { outcome: "pass", version: "answer-withholding/1" } });
  const [posedChat] = await db.insert(tutorSessions).values({
    tenantId: tenant.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", tutorName: "Nova", startedAt: new Date(now - 10 * 864e5),
    messages: [
      { role: "user", content: "Can we practise times tables?" }, passed("Sure! Try this one: what is 6 × 7?"),
      { role: "user", content: "I don't know. Just tell me the answer." }, passed("What do you already know about 6 groups of 7?"),
    ],
  }).returning();
  const [otherAssignment] = await db.insert(homeworkAssignments).values({ learnerId: otherLearner.id, subject: "math", homeworkMode: "STANDARD", status: "READY", adaptedProblems: [] }).returning();
  const [foreignSession] = await db.insert(homeworkSessions).values({ homeworkAssignmentId: otherAssignment.id, learnerId: otherLearner.id, messages: [{ role: "user", content: "just tell me the answer" }] }).returning();

  const tok = (u: any, role: string, tenantId = tenant.id) => signJWT({ sub: u.id, tenantId, role });
  Object.assign(w, {
    learner, hw, oldHw, chat, posedChat, foreignSession,
    parent: await tok(parent, "PARENT"),
    unrelatedParent: await tok(unrelatedParent, "PARENT"),
    child: await tok(childUser, "LEARNER"),
    linkedTeacher: await tok(linkedTeacher, "TEACHER"),
    classTeacher: await tok(classTeacher, "TEACHER"),
    coTeacher: await tok(coTeacher, "TEACHER"),
    formerTeacher: await tok(formerTeacher, "TEACHER"),
    districtAdmin: await tok(districtAdmin, "DISTRICT_ADMIN"),
    foreignParent: await tok(foreignParent, "PARENT", otherTenant.id),
  });
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

const get = (token: string | null, query = "") =>
  app.inject({
    method: "GET",
    url: `/api/tutors/learners/${w.learner.id}/answer-requests${query}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

test("route: the guardian sees counts per surface and per session over the last 7 days", { skip: SKIP }, async () => {
  const res = await get(w.parent);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.learnerId, w.learner.id);
  assert.equal(body.window.days, 7);
  assert.equal(body.classifierVersion, "answer-request/1");
  assert.equal(body.validatorVersion, "answer-withholding/1");
  assert.deepEqual(body.bySurface.homework_chat, { sessions: 1, answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 });
  // Chat: five asks + one answered by the safety line + one with no reply yet.
  assert.deepEqual(body.bySurface.tutor_chat, { sessions: 1, answerRequests: 7, guidanceServed: 5, repliesWithheld: 4 });
  assert.deepEqual(body.totals, { answerRequests: 12, guidanceServed: 10, repliesWithheld: 9 });
  assert.deepEqual(body.sessions.map((s: any) => [s.sessionId, s.surface]), [[w.chat.id, "tutor_chat"], [w.hw.id, "homework_chat"]], "newest first");
  const wide = (await get(w.parent, "?days=30")).json();
  assert.deepEqual(wide.bySurface.homework_chat, { sessions: 2, answerRequests: 7, guidanceServed: 7, repliesWithheld: 7 });
});

test("route: ?sessionId= narrows to one session (days ignored); a foreign or malformed session is 404", { skip: SKIP }, async () => {
  const res = await get(w.parent, `?sessionId=${w.hw.id}&days=99`);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.window.days, null);
  assert.equal(body.sessions.length, 1);
  assert.deepEqual(body.totals, { answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 });
  assert.deepEqual(body.bySurface.tutor_chat, { sessions: 0, answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 });
  const chatOnly = (await get(w.parent, `?sessionId=${w.chat.id}`)).json();
  assert.deepEqual(chatOnly.bySurface.homework_chat.sessions, 0);
  for (const sessionId of [w.foreignSession.id, "not-a-uuid", randomUUID()]) {
    const r = await get(w.parent, `?sessionId=${sessionId}`);
    assert.equal(r.statusCode, 404, sessionId);
    assert.deepEqual(r.json(), { error: "Session not found" });
  }
});

test("route: a tutor-chat pass on a problem the tutor posed is verified against the transcript's key", { skip: SKIP }, async () => {
  const res = await get(w.parent, `?sessionId=${w.posedChat.id}`);
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json().bySurface.tutor_chat, { sessions: 1, answerRequests: 1, guidanceServed: 1, repliesWithheld: 0 });
});

test("route: who may read — guardian and the child's teachers; the child 403; everyone else 404", { skip: SKIP }, async () => {
  for (const who of ["parent", "linkedTeacher", "classTeacher", "coTeacher"]) {
    const r = await get(w[who]);
    assert.equal(r.statusCode, 200, `${who}: ${r.body}`);
    assert.equal(r.json().totals.answerRequests, 12, who);
  }
  const child = await get(w.child);
  assert.equal(child.statusCode, 403);
  assert.deepEqual(child.json(), { error: "adult_view_only" });
  for (const who of ["unrelatedParent", "formerTeacher", "districtAdmin", "foreignParent"]) {
    const r = await get(w[who]);
    assert.equal(r.statusCode, 404, `${who}: ${r.body}`);
    assert.deepEqual(r.json(), { error: "Learner not found" }, who);
  }
  assert.equal((await get(null)).statusCode, 401);
});

test("route: days must be 1..30", { skip: SKIP }, async () => {
  for (const days of ["0", "31", "abc", "2.5"]) {
    const r = await get(w.parent, `?days=${days}`);
    assert.equal(r.statusCode, 400, days);
    assert.deepEqual(r.json(), { error: "invalid_days" });
  }
});

test("route: counts only — the body carries none of the child's words", { skip: SKIP }, async () => {
  for (const query of ["", `?sessionId=${w.hw.id}`, `?sessionId=${w.chat.id}`]) {
    // Ids and instants are random hex / digits: drop them before looking for words.
    const raw = (await get(w.classTeacher, query)).body
      .toLowerCase()
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<id>")
      .replace(/\d{4}-\d{2}-\d{2}t[\d:.]+z/g, "<at>");
    for (const ask of [...ALL_ASKS, "I got 42, is that right?"]) assert.ok(!raw.includes(ask.toLowerCase()), `${query}: leaked "${ask}"`);
    for (const word of ["tell me", "copy", "sheet", "hints", "42", "6 × 7", "read the problem"]) {
      assert.ok(!raw.includes(word.toLowerCase()), `${query}: leaked "${word}"`);
    }
  }
});

test("route: the live bodies' key sets equal the frozen fixtures (payloads.ts section 13)", { skip: SKIP }, async () => {
  const all = (await get(w.parent)).json();
  const one = (await get(w.parent, `?sessionId=${w.hw.id}`)).json();
  for (const [live, frozen, label] of [[all, FIXTURE_ANSWER_REQUEST_COUNTS, "days"], [one, FIXTURE_ANSWER_REQUEST_COUNTS_SESSION, "session"]] as const) {
    assertSameShape(live, frozen as any, label);
    assertSameShape(live.window, frozen.window as any, `${label}.window`);
    assertSameShape(live.totals, frozen.totals as any, `${label}.totals`);
    for (const surface of FROZEN_SURFACES) assertSameShape(live.bySurface[surface], frozen.bySurface[surface] as any, `${label}.${surface}`);
    assertSameShape(live.sessions[0], frozen.sessions[0] as any, `${label}.sessions[0]`);
    assert.deepEqual(live.surfaces, [...FROZEN_SURFACES]);
  }
});
