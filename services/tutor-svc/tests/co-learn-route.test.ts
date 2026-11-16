/**
 * POST /api/tutor/session/:sessionId/co-learn (legacy chat co-learning flag)
 * against REAL Postgres through the mounted chat routes. Synthetic learners.
 *
 *   - the joining adult is the verified caller: a body parentId naming
 *     anyone else is refused (it used to be written as-is);
 *   - a learner (or an unlinked adult) cannot activate parent coaching;
 *   - an agent lesson keeps sessionType "agent_lesson" (overwriting it broke
 *     the turn/orchestrator/plan routes); a chat session is still flagged;
 *   - the response points at the canonical co-learning owner.
 *
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let db: any;
let t: any;
let teardown: () => Promise<void>;
let auth: Record<string, unknown> = {};
let ids: { tenantId: string; parentId: string; childUserId: string; learnerId: string; strangerId: string };

before(async () => {
  if (SKIP) return;
  t = await import("@aivo/db");
  ({ db, teardown } = await t.provisionTestDatabase());
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `colearn-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "CL Parent", role: "PARENT", email: `cl-p-${stamp}@test.local` }).returning();
  const [stranger] = await db.insert(t.users).values({ tenantId: tenant.id, name: "CL Stranger", role: "PARENT", email: `cl-s-${stamp}@test.local` }).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "CL Learner", role: "LEARNER", email: `cl-l-${stamp}@test.local` }).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "CL Learner" }).returning();
  ids = { tenantId: tenant.id, parentId: parent.id, childUserId: child.id, learnerId: learner.id, strangerId: stranger.id };
  app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  const { registerChatRoutes } = await import("../src/routes/chat.js");
  registerChatRoutes(app, db);
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  await app.close();
  await teardown();
});

async function session(sessionType: string) {
  const [row] = await db
    .insert(t.tutorSessions)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, tutorSku: "TUTOR_MATH", tutorName: "Nova", sessionType } as any)
    .returning();
  return row;
}

const coLearn = (sessionId: string, payload: Record<string, unknown> = {}) =>
  app.inject({ method: "POST", url: `/api/tutor/session/${sessionId}/co-learn`, payload });

describe("legacy co-learn activation", { skip: SKIP }, () => {
  it("refuses a body parentId that is not the caller", async () => {
    const s = await session("chat");
    auth = { sub: ids.parentId, role: "PARENT", tenantId: ids.tenantId };
    const res = await coLearn(s.id, { parentId: ids.strangerId });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "parent_id_mismatch");
    const [row] = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.id, s.id));
    assert.equal((row.brainContext as any)?.coLearning, undefined, "nothing was written");
  });

  it("refuses a learner and an unlinked adult", async () => {
    const s = await session("chat");
    auth = { sub: ids.childUserId, role: "LEARNER", tenantId: ids.tenantId };
    assert.equal((await coLearn(s.id, { parentId: ids.childUserId })).statusCode, 403);
    auth = { sub: ids.strangerId, role: "PARENT", tenantId: ids.tenantId };
    assert.equal((await coLearn(s.id)).statusCode, 403);
  });

  it("records the caller, keeps agent_lesson, and names the canonical owner", async () => {
    const agent = await session("agent_lesson");
    auth = { sub: ids.parentId, role: "PARENT", tenantId: ids.tenantId };
    const res = await coLearn(agent.id, {});
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.parentId, ids.parentId);
    assert.deepEqual(body.canonical, { route: "POST /api/learning/co-learning/sessions", contract: "co-learning/v1" });
    const [row] = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.id, agent.id));
    assert.equal(row.sessionType, "agent_lesson", "an agent lesson keeps its session type");
    assert.equal((row.brainContext as any).coLearning.parentId, ids.parentId);

    const chat = await session("chat");
    const legacy = await coLearn(chat.id, { parentId: ids.parentId });
    assert.equal(legacy.statusCode, 200, "a matching legacy echo is still accepted");
    const [chatRow] = await db.select().from(t.tutorSessions).where(eq(t.tutorSessions.id, chat.id));
    assert.equal(chatRow.sessionType, "co-learning");
  });
});
