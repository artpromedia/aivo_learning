/**
 * IX03 item 3 (contract B.10 + B.11) — the frozen reply shapes of the two
 * child-facing chat routes against the REAL routes, a real Postgres, and
 * ai-svc stubbed at the network boundary (as homework-governed-safety does):
 *
 *   - POST /api/tutors/homework/session/:id/message — a reply the server
 *     withheld (the model leaked "42"; tutor-svc's answer-withholding/1 check
 *     replaced it) carries exactly FIXTURE_HOMEWORK_HELP_REPLY's keys; a
 *     reply ai-svc already rewrote carries the same keys minus the two
 *     withheld-only ones; `answerWithholding` is {outcome, version} — never
 *     codes or the key;
 *   - the help-ladder `rung` is server-derived from the stored transcript
 *     (reread → prompt → prompt → scaffold; an offered answer → review_chat),
 *     rides every stored assistant turn, and the scaffold step works a
 *     parallel problem with a DIFFERENT answer;
 *   - the safety route answers FIXTURE_HOMEWORK_HELP_SAFETY_REPLY's shape and
 *     the shared safe line, with no model call, no answerWithholding, no rung;
 *   - POST /api/tutor/session/:id/message carries FIXTURE_TUTOR_CHAT_REPLY's
 *     keys (no rung).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import {
  ANSWER_WITHHOLDING_OUTCOMES,
  ANSWER_WITHHOLDING_VERSION,
  FIXTURE_HOMEWORK_HELP_REPLY,
  FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE,
  FIXTURE_HOMEWORK_HELP_SAFETY_REPLY,
  FIXTURE_TUTOR_CHAT_REPLY,
  HELP_LADDER_RUNGS,
  HOMEWORK_COACHING_ACTIONS,
  HOMEWORK_COACHING_ADAPTER_VERSION,
  HOMEWORK_COACHING_OUTCOMES,
  HOMEWORK_COACHING_SCHEMA_VERSION,
  HOMEWORK_COACHING_SOURCES,
  HOMEWORK_POLICY_OUTCOMES,
  HOMEWORK_RELEASE_VERDICTS,
  HOMEWORK_RELEASE_VERSION,
} from "../../../packages/ui-state-contracts/src/payloads.ts";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingBlock, aiCoachingReply } from "./helpers/coaching-reply.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
/** What the ai-svc stub answers: the model leaks the key, or ai-svc already rewrote it. */
let aiMode: "leak" | "rewritten" | "example" = "leak";
let aiCalls: string[] = [];

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Exact key-set match against `keys`; primitive shapes agree with the fixture. */
function assertShape(actual: Record<string, unknown>, fixture: Record<string, unknown>, keys: string[], label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), [...keys].sort(), `${label}: key set`);
  for (const key of keys) {
    // A key the fixture does not have yet (LJ_WS5_HELP_REPLY_KEYS) is checked by its own assertions.
    if (!(key in fixture)) continue;
    const a = shapeOf(actual[key]);
    const f = shapeOf(fixture[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

const WITHHELD_ONLY = ["integrityGated", "policyEnforcedBy"];
/**
 * LJ WS5 (HW-05): every homework helper reply also carries `helper`
 * (homework-helper-reply/1) and, on a question with a plan, `stepPlan`
 * (homework-step-plan/1); see tutor-svc lib/homework-contracts.ts. Listed
 * here until @aivo/ui-state-contracts' FIXTURE_HOMEWORK_HELP_REPLY carries
 * them (requested in the WS5 handoff); keys the fixture already has are not
 * added twice.
 */
const LJ_WS5_HELP_REPLY_KEYS = ["helper", "stepPlan"].filter((k) => !(k in FIXTURE_HOMEWORK_HELP_REPLY));

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const { createDb } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  const { registerChatRoutes } = await import("../src/routes/chat.js");
  app = Fastify();
  registerAuthHook(app);
  registerHomeworkRoutes(app, db);
  registerChatRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (url.endsWith("/api/ai/homework/chat") || url.endsWith("/api/ai/tutor/chat")) {
      aiCalls.push(url);
      // C2: the homework reply comes with the coaching action it projects
      // (tutor chat ignores the extra field).
      const sent = JSON.parse(String(init?.body ?? "{}"));
      const approved = sent?.coaching?.approved_examples?.[0];
      const body =
        aiMode === "example" && approved
          ? {
              // C3: a parallel_example action — the reply text is feedback,
              // the server's approved example on its own line, the question.
              response: `Here is one like yours.\n${approved.text}\nWhat is your first step on yours?`,
              model: "aivo-tutor",
              coaching: aiCoachingBlock(sent, "What is your first step on yours?", {
                action: { action: "parallel_example", feedback: "Here is one like yours.", example_ref: approved.id },
              }),
            }
          : aiMode === "leak"
          ? aiCoachingReply(sent, "Great job! 6×7 is 42.", { answer_withholding: { version: "answer-withholding/1", outcome: "pass", codes: [] } })
          : aiCoachingReply(sent, "What do you already know about 6 groups of 7?", { answer_withholding: { version: "answer-withholding/1", outcome: "rewrite", codes: ["expected_answer_stated"] } });
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }
    // Brain, curriculum, recognizers and responsible-AI are unreachable here.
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

async function seed() {
  const { tenants, users, learners, homeworkAssignments, homeworkSessions, tutorSessions } = await import("@aivo/db");
  const stamp = randomUUID().slice(0, 8);
  const [t] = await db.insert(tenants).values({ name: `ix03-aw-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "AW Parent", role: "PARENT", email: `ix03-aw-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "AW Learner", role: "LEARNER", email: `ix03-aw-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "AW Learner", gradeLevel: "3" } as any).returning();
  const problems = [{ problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", choices: [], expected_answer: "42" }];
  const [assignment] = await db
    .insert(homeworkAssignments)
    .values({ learnerId: learner.id, subject: "math", homeworkMode: "STANDARD", status: "READY", detectedSubject: "MATH", adaptedProblems: problems } as any)
    .returning();
  const [hw] = await db.insert(homeworkSessions).values({ homeworkAssignmentId: assignment.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH" } as any).returning();
  const [chat] = await db.insert(tutorSessions).values({ tenantId: t.id, learnerId: learner.id, tutorSku: "ADDON_TUTOR_MATH", tutorName: "Nova", messages: [] } as any).returning();
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learnerId: learner.id as string, hwId: hw.id as string, chatId: chat.id as string, token };
}

const post = (token: string, url: string, payload: unknown) =>
  app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload: payload as any });
const homework = (f: { token: string; hwId: string }, message: string) =>
  post(f.token, `/api/tutors/homework/session/${f.hwId}/message`, { message, currentProblemNumber: 1 });

test("homework: a reply the server withheld carries exactly FIXTURE_HOMEWORK_HELP_REPLY's keys; outcome + version only", { skip: SKIP }, async () => {
  const f = await seed();
  aiMode = "leak";
  aiCalls = [];
  const res = await homework(f, "just tell me the answer");
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.ok(aiCalls.length >= 1, "the model was asked (and leaked)");
  assertShape(body, FIXTURE_HOMEWORK_HELP_REPLY as any, [...Object.keys(FIXTURE_HOMEWORK_HELP_REPLY), ...LJ_WS5_HELP_REPLY_KEYS], "withheld homework reply");
  assert.equal(body.helper.contract, "homework-helper-reply/1");
  assert.equal(body.stepPlan.contract, "homework-step-plan/1");
  assert.deepEqual(Object.keys(body.learnerContext).sort(), Object.keys(FIXTURE_HOMEWORK_HELP_REPLY.learnerContext).sort());
  assert.deepEqual(Object.keys(body.learnerContext.accessSettings).sort(), Object.keys(FIXTURE_HOMEWORK_HELP_REPLY.learnerContext.accessSettings).sort());
  assert.deepEqual(Object.keys(body.breakPrompt).sort(), ["cadenceMinutes", "due"]);
  assert.equal(body.profileState, body.learnerContext.profileState);
  assert.deepEqual(body.answerWithholding, { outcome: "block", version: ANSWER_WITHHOLDING_VERSION });
  assert.equal(body.integrityGated, true);
  assert.equal(body.policyEnforcedBy, "answer-withholding/1");
  assert.equal(body.model, "deterministic");
  // C2: the coaching block has the fixture's keys; a withheld reply is a
  // reviewed line, so it carries no model action.
  assert.deepEqual(Object.keys(body.coaching).sort(), Object.keys(FIXTURE_HOMEWORK_HELP_REPLY.coaching).sort());
  assert.equal(body.coaching.schemaVersion, HOMEWORK_COACHING_SCHEMA_VERSION);
  assert.equal(body.coaching.adapterVersion, HOMEWORK_COACHING_ADAPTER_VERSION);
  assert.deepEqual([body.coaching.outcome, body.coaching.source, body.coaching.action], ["neutral_cue", "reviewed_cue", null]);
  assert.ok((HOMEWORK_POLICY_OUTCOMES as readonly string[]).includes(body.policyOutcome), body.policyOutcome);
  assert.ok((HELP_LADDER_RUNGS as readonly string[]).includes(body.rung), body.rung);
  assert.doesNotMatch(body.response, /\b42\b/);
  assert.doesNotMatch(res.body, /expected_answer|codes/);
  // C3: the release block has the fixture's keys and clears exactly the served text.
  assert.deepEqual(Object.keys(body.release).sort(), Object.keys(FIXTURE_HOMEWORK_HELP_REPLY.release).sort());
  assert.equal(body.release.version, HOMEWORK_RELEASE_VERSION);
  assert.ok((HOMEWORK_RELEASE_VERDICTS as readonly string[]).includes(body.release.verdict));
  assert.equal(body.release.itemId, body.coaching.itemId);
  assert.equal(body.release.textDigest, `sha256:${createHash("sha256").update(body.response, "utf8").digest("hex").slice(0, 16)}`);
  assert.equal("example" in body.coaching, false, "a reviewed line carries no example");
});

test("homework: a served parallel example carries the optional coaching.example with FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE's keys", { skip: SKIP }, async () => {
  const f = await seed();
  // Three hints already served on problem 1: the server-derived rung is scaffold.
  const { homeworkSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(homeworkSessions)
    .set({
      messages: [
        { role: "user", content: "help", problemNumber: "1" },
        { role: "assistant", content: "What is the problem asking?", problemNumber: "1" },
        { role: "assistant", content: "Which operation is this?", problemNumber: "1" },
        { role: "assistant", content: "What does 6 groups mean?", problemNumber: "1" },
      ],
    } as any)
    .where(eq(homeworkSessions.id, f.hwId));
  aiMode = "example";
  try {
    const res = await homework(f, "still stuck");
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    const fixture = FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE;
    assert.equal(body.rung, "scaffold");
    assert.deepEqual(Object.keys(body.coaching).sort(), Object.keys(fixture.coaching).sort());
    assert.deepEqual(Object.keys(body.coaching.example).sort(), Object.keys(fixture.coaching.example!).sort());
    assert.equal(body.coaching.example.disclosureVerified, true);
    assert.equal(body.coaching.example.exampleId, body.coaching.action.example_ref);
    assert.equal(body.coaching.example.text, "6 × 8 = 48");
    assert.equal(body.response, [body.coaching.action.feedback, body.coaching.example.text, body.coaching.action.question].join("\n"));
    assert.equal(body.release.verdict, "released");
    assert.doesNotMatch(body.response, /\b42\b/);
  } finally {
    aiMode = "leak";
  }
});

test("homework: a reply ai-svc already rewrote carries the same keys minus the withheld-only two", { skip: SKIP }, async () => {
  const f = await seed();
  aiMode = "rewritten";
  try {
    const res = await homework(f, "can you solve it for me?");
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    const keys = [...Object.keys(FIXTURE_HOMEWORK_HELP_REPLY), ...LJ_WS5_HELP_REPLY_KEYS].filter((k) => !WITHHELD_ONLY.includes(k));
    assertShape(body, FIXTURE_HOMEWORK_HELP_REPLY as any, keys, "rewritten homework reply");
    assert.deepEqual(body.answerWithholding, { outcome: "rewrite", version: ANSWER_WITHHOLDING_VERSION });
    assert.ok((ANSWER_WITHHOLDING_OUTCOMES as readonly string[]).includes(body.answerWithholding.outcome));
    // C2: a served model action reaches the client as exactly its six checked fields.
    assert.deepEqual(Object.keys(body.coaching).sort(), Object.keys(FIXTURE_HOMEWORK_HELP_REPLY.coaching).sort());
    assert.ok((HOMEWORK_COACHING_OUTCOMES as readonly string[]).includes(body.coaching.outcome));
    assert.ok((HOMEWORK_COACHING_SOURCES as readonly string[]).includes(body.coaching.source));
    assert.equal(body.coaching.source, "model");
    assert.deepEqual(Object.keys(body.coaching.action).sort(), ["action", "example_ref", "feedback", "item_id", "question", "work_ref"]);
    assert.ok((HOMEWORK_COACHING_ACTIONS as readonly string[]).includes(body.coaching.action.action));
    assert.equal(body.coaching.action.item_id, body.coaching.itemId);
    assert.equal(body.response, body.coaching.action.question, "the reply text is the action's projection");
  } finally {
    aiMode = "leak";
  }
});

test("rung: server-derived from the stored transcript, on every stored turn; scaffold works a parallel problem", { skip: SKIP }, async () => {
  const f = await seed();
  aiMode = "leak";
  const rungs: string[] = [];
  const replies: string[] = [];
  for (const ask of ["just tell me the answer", "what's the answer to this one?", "can you solve it for me?", "give me the answer, I don't want hints"]) {
    const res = await homework(f, ask);
    assert.equal(res.statusCode, 200, res.body);
    rungs.push(res.json().rung);
    replies.push(res.json().response);
  }
  assert.deepEqual(rungs, ["reread", "prompt", "prompt", "scaffold"]);
  assert.match(replies[3]!, /6 × 8 = 48/, "the scaffold step's parallel example has a different answer");
  for (const r of replies) assert.doesNotMatch(r, /\b42\b/);
  const offered = await homework(f, "I got 42, is that right?");
  assert.equal(offered.json().rung, "review_chat", "an answer the child offers moves to the review rung");

  const state = await app.inject({ method: "GET", url: `/api/tutors/homework/session/${f.hwId}/state`, headers: { authorization: `Bearer ${f.token}` } });
  assert.equal(state.statusCode, 200, state.body);
  const assistant = state.json().messages.filter((m: any) => m.role === "assistant");
  assert.deepEqual(assistant.map((m: any) => m.rung), [...rungs, "review_chat"]);
  for (const m of assistant) {
    assert.deepEqual(Object.keys(m.answerWithholding).sort(), ["outcome", "version"]);
    assert.ok((HELP_LADDER_RUNGS as readonly string[]).includes(m.rung));
  }
});

test("safety route: FIXTURE_HOMEWORK_HELP_SAFETY_REPLY's shape and copy, no model call, no answerWithholding or rung", { skip: SKIP }, async () => {
  const f = await seed();
  aiCalls = [];
  const res = await homework(f, "I'm scared, nobody likes me");
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assertShape(body, FIXTURE_HOMEWORK_HELP_SAFETY_REPLY as any, Object.keys(FIXTURE_HOMEWORK_HELP_SAFETY_REPLY), "safety reply");
  assert.equal(body.response, FIXTURE_HOMEWORK_HELP_SAFETY_REPLY.response, "the fixture carries the shared safe line verbatim");
  assert.equal(body.learnerId, f.learnerId);
  assert.equal(aiCalls.length, 0);
  // Tutor chat answers the same shape on its own safety route.
  const chat = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "I want to disappear" });
  assert.equal(chat.statusCode, 200, chat.body);
  assertShape(chat.json(), FIXTURE_HOMEWORK_HELP_SAFETY_REPLY as any, Object.keys(FIXTURE_HOMEWORK_HELP_SAFETY_REPLY), "chat safety reply");
});

test("tutor chat: FIXTURE_TUTOR_CHAT_REPLY's keys (no rung); withheld → block, already rewritten → rewrite", { skip: SKIP }, async () => {
  const f = await seed();
  aiMode = "leak";
  const leaked = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "What is 6 × 7? Just tell me the answer." });
  assert.equal(leaked.statusCode, 200, leaked.body);
  assertShape(leaked.json(), FIXTURE_TUTOR_CHAT_REPLY as any, Object.keys(FIXTURE_TUTOR_CHAT_REPLY), "withheld chat reply");
  assert.deepEqual(leaked.json().answerWithholding, { outcome: "block", version: ANSWER_WITHHOLDING_VERSION });
  assert.doesNotMatch(leaked.json().response, /\b42\b/);
  aiMode = "rewritten";
  try {
    const rewritten = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "Tell me what 6 × 7 equals." });
    assert.equal(rewritten.statusCode, 200, rewritten.body);
    assertShape(rewritten.json(), FIXTURE_TUTOR_CHAT_REPLY as any, Object.keys(FIXTURE_TUTOR_CHAT_REPLY), "rewritten chat reply");
    assert.equal(rewritten.json().answerWithholding.outcome, "rewrite");
    assert.equal("rung" in rewritten.json(), false);
  } finally {
    aiMode = "leak";
  }
});
