/**
 * K-T3 — tutor chat and homework chat forward the lesson's response language
 * to ai-svc only when it is not English; with no language or English the
 * ai-svc body is exactly today's, and the reply's key set is unchanged.
 * Runs on real migrated Postgres; skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;
const aiBodies: Array<{ url: string; body: Record<string, unknown> }> = [];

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
      const sent = JSON.parse(String(init?.body ?? "{}"));
      aiBodies.push({ url, body: sent });
      const body = aiCoachingReply(sent, "Was weißt du schon über sechs Gruppen von sieben? Zähl mit mir.", { answer_withholding: { version: "answer-withholding/1", outcome: "pass", codes: [] } });
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }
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
  const [t] = await db.insert(tenants).values({ name: `kt3-rl-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "RL Parent", role: "PARENT", email: `kt3-rl-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "RL Learner", role: "LEARNER", email: `kt3-rl-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "RL Learner", gradeLevel: "3" } as any).returning();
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

test("tutor chat: response_language only for a non-English language; reply keys unchanged", { skip: SKIP }, async () => {
  const f = await seed();
  aiBodies.length = 0;
  const plain = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "Help me with 6 groups of 7." });
  const english = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "Help me with 6 groups of 7.", responseLanguage: "en" });
  const german = await post(f.token, `/api/tutor/session/${f.chatId}/message`, { message: "Hilf mir mit 6 Gruppen von 7.", responseLanguage: "de" });
  for (const res of [plain, english, german]) assert.equal(res.statusCode, 200, res.body);
  const [b0, b1, b2] = aiBodies.map((c) => c.body);
  assert.equal("response_language" in b0!, false);
  assert.equal("response_language" in b1!, false);
  assert.deepEqual(Object.keys(b1!), Object.keys(b0!));
  assert.equal(b2!.response_language, "de");
  assert.deepEqual(Object.keys(german.json()).sort(), Object.keys(plain.json()).sort());
});

test("homework chat: response_language only for a non-English language", { skip: SKIP }, async () => {
  const f = await seed();
  aiBodies.length = 0;
  const url = `/api/tutors/homework/session/${f.hwId}/message`;
  const plain = await post(f.token, url, { message: "Can you help?", currentProblemNumber: 1 });
  const arabic = await post(f.token, url, { message: "هل يمكنك مساعدتي؟", currentProblemNumber: 1, responseLanguage: "ar" });
  const bogus = await post(f.token, url, { message: "Can you help?", currentProblemNumber: 1, responseLanguage: "xx" });
  for (const res of [plain, arabic, bogus]) assert.equal(res.statusCode, 200, res.body);
  const [b0, b1, b2] = aiBodies.map((c) => c.body);
  assert.equal("response_language" in b0!, false);
  assert.equal(b1!.response_language, "ar");
  assert.equal("response_language" in b2!, false);
});
