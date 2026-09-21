/**
 * C02 — the mounted thread routes under the REAL non-bypassing Postgres role.
 *
 * `learners` and `users` carry row-level security (0106) that the owner role
 * never feels. This suite mounts the routes on a connection as `app_runtime`
 * — the role a service switches to when it adopts RLS — and proves the
 * policy still resolves a legitimate parent/teacher pair (the relationship
 * reads run inside the thread's tenant context with the caller as
 * `app.user_id`), still freezes a revoked seat, and still keeps a stranger
 * out. Fixtures are written through the owner connection (DATABASE_URL).
 *
 * Gated on AIVO_C02_PG_RUNTIME_URL — a DATABASE_URL for the SAME database
 * that logs in as `app_runtime` (locally
 * `postgres://app_runtime@127.0.0.1:5432/<db>`; the role has no password
 * until deploy sets one). Skipped without it, like the other role suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";

const RUNTIME_URL = process.env.AIVO_C02_PG_RUNTIME_URL;
const SKIP = !process.env.DATABASE_URL || !RUNTIME_URL;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

test("routes mounted as app_runtime: current members work, a revoked member freezes, a stranger is refused", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, createDb, closeDb, tenants, users, learners, learnerTeachers, messageThreadParticipants } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { registerInboxStreamRoutes } = await import("../src/routes/inbox-stream.js");
  const { randomUUID } = await import("node:crypto");
  const { eq, and } = await import("drizzle-orm");

  await initKeys();
  const { db: owner, teardown } = await provisionTestDatabase();
  const runtime = createDb(RUNTIME_URL as string);
  // Prove the role is what it claims to be: not the owner, not bypassing RLS.
  const { sql } = await import("drizzle-orm");
  const who: any = await runtime.execute(sql`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`);
  const row = (Array.isArray(who) ? who : who.rows ?? [])[0];
  assert.equal(row.u, "app_runtime");
  assert.equal(row.bypass, false);

  const app = Fastify({ logger: false });
  registerMessageRoutes(app, runtime);
  registerInboxStreamRoutes(app, runtime);
  await app.ready();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const strangerId = randomUUID();
  const learnerId = randomUUID();
  // learners.user_id references users.id: each learner gets a real user row.
  const learnerUser = async () => {
    const id = randomUUID();
    await owner.insert(users).values({ id, tenantId, email: null, name: "Kid", role: "LEARNER" });
    return id;
  };
  await owner.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await owner.insert(users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: teacherId, tenantId, email: `t-${teacherId.slice(0, 8)}@t.test`, name: "Ms. Rivera", role: "TEACHER" },
    { id: strangerId, tenantId, email: `s-${strangerId.slice(0, 8)}@t.test`, name: "Mr. Lane", role: "TEACHER" },
  ]);
  await owner.insert(learners).values({ id: learnerId, tenantId, userId: await learnerUser(), name: "Kid", parentId });
  await owner.insert(learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: teacherId, invitedBy: parentId, status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const parentToken = await tokenFor({ sub: parentId, role: "PARENT", tenantId });
  const teacherToken = await tokenFor({ sub: teacherId, role: "TEACHER", tenantId });
  const strangerToken = await tokenFor({ sub: strangerId, role: "TEACHER", tenantId });

  // Without a tenant context the runtime role sees NO learner at all — which
  // is exactly why the policy runs inside one.
  const bare = await runtime.select({ id: learners.id }).from(learners).where(eq(learners.id, learnerId));
  assert.equal(bare.length, 0, "RLS is live on this connection");

  const created = await app.inject({
    method: "POST", url: "/api/comms/threads", headers: { authorization: `Bearer ${parentToken}` },
    payload: { subject: "Reading plan", participantUserIds: [teacherId], learnerId, body: "Hello from home" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const threadId = created.json().thread.id as string;

  const teacherRead = await app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${teacherToken}` } });
  assert.equal(teacherRead.statusCode, 200, teacherRead.body);
  assert.equal(teacherRead.json().access.state, "current");
  // Names resolve under RLS because the lookup runs in the tenant context.
  assert.deepEqual(
    teacherRead.json().participants.map((p: any) => p.displayName).sort(),
    ["Ms. Rivera", "Pat Parent"],
  );
  const teacherSend = await app.inject({
    method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${teacherToken}` },
    payload: { body: "Will do", forLearnerId: learnerId },
  });
  assert.equal(teacherSend.statusCode, 201, teacherSend.body);

  const strangerRead = await app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${strangerToken}` } });
  assert.equal(strangerRead.statusCode, 403);
  assert.equal(strangerRead.json().error, "not_participant");

  const revokedAt = new Date();
  await owner.update(learnerTeachers).set({ status: "REVOKED", revokedAt }).where(eq(learnerTeachers.teacherUserId, teacherId));
  const refused = await app.inject({
    method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${teacherToken}` },
    payload: { body: "one more" },
  });
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().error, "access_revoked");
  const [seat] = await owner
    .select()
    .from(messageThreadParticipants)
    .where(and(eq(messageThreadParticipants.threadId, threadId), eq(messageThreadParticipants.userId, teacherId)));
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime(), "the seat froze through the runtime role");

  await app.close();
  await closeDb(runtime);
  await teardown();
});
