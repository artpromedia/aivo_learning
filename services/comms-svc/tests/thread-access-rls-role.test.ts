/**
 * C02 — the mounted thread routes under the REAL non-bypassing Postgres role.
 *
 * `learners` and `users` carry row-level security (0106) that the owner role
 * never feels. This suite mounts the routes on a connection as `app_runtime`
 * — the role a service switches to when it adopts RLS — and proves the
 * policy still resolves a legitimate parent/teacher pair (the relationship
 * reads run inside the LEARNER's tenant context with the caller as
 * `app.user_id`, 0291), still freezes a revoked seat, and still keeps a
 * stranger out; and (fix round 2, F3) that a thread a CROSS-TENANT caregiver
 * opened from their own tenant behaves the same under the role as under the
 * owner: the caregiver sends, the learner's own parent is current, the
 * caregiver's later revocation is reported as a revocation with its cutoff
 * and recorded, and a stream reconnect is refused. Fixtures are written
 * through the owner connection (DATABASE_URL).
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

test("routes mounted as app_runtime: a cross-tenant caregiver-opened thread — caregiver and parent send, the revocation is a revocation with its cutoff, reconnect is refused", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, createDb, closeDb, tenants, users, learners, learnerParents, learnerCaregivers, messageThreads, messageThreadParticipants } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { registerInboxStreamRoutes } = await import("../src/routes/inbox-stream.js");
  const { randomUUID } = await import("node:crypto");
  const { eq, and, sql } = await import("drizzle-orm");

  await initKeys();
  const { db: owner, teardown } = await provisionTestDatabase();
  const runtime = createDb(RUNTIME_URL as string);
  const who: any = await runtime.execute(sql`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`);
  const row = (Array.isArray(who) ? who : who.rows ?? [])[0];
  assert.equal(row.u, "app_runtime");
  assert.equal(row.bypass, false);

  const app = Fastify({ logger: false });
  registerMessageRoutes(app, runtime);
  registerInboxStreamRoutes(app, runtime);
  await app.ready();

  const familyTenant = randomUUID();
  const agencyTenant = randomUUID();
  const parentId = randomUUID();
  const aideId = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();
  await owner.insert(tenants).values([
    { id: familyTenant, name: "Family", slug: `f-${familyTenant.slice(0, 8)}` },
    { id: agencyTenant, name: "Agency", slug: `a-${agencyTenant.slice(0, 8)}` },
  ]);
  await owner.insert(users).values([
    { id: parentId, tenantId: familyTenant, email: `p-${parentId.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: learnerUserId, tenantId: familyTenant, email: null, name: "Kid", role: "LEARNER" },
    { id: aideId, tenantId: agencyTenant, email: `a-${aideId.slice(0, 8)}@a.test`, name: "Agency Aide", role: "CAREGIVER" },
  ]);
  await owner.insert(learners).values({ id: learnerId, tenantId: familyTenant, userId: learnerUserId, name: "Kid", parentId });
  await owner.insert(learnerParents).values({
    tenantId: familyTenant, learnerId, userId: parentId, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED",
  } as any);
  await owner.insert(learnerCaregivers).values({
    tenantId: familyTenant, learnerId, caregiverEmail: "a@a.test", caregiverUserId: aideId, invitedBy: parentId, status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const parentToken = await tokenFor({ sub: parentId, role: "PARENT", tenantId: familyTenant });
  const aideToken = await tokenFor({ sub: aideId, role: "CAREGIVER", tenantId: agencyTenant });
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  // The aide opens the thread from THEIR tenant (legitimate cross-tenant
  // care-team collaboration): the thread records the learner's tenant.
  const created = await app.inject({
    method: "POST", url: "/api/comms/threads", headers: auth(aideToken),
    payload: { subject: "Pickup", participantUserIds: [parentId], learnerId, body: "Arriving at 3" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const threadId = created.json().thread.id as string;
  const [thread] = await owner.select().from(messageThreads).where(eq(messageThreads.id, threadId));
  assert.equal(thread.tenantId, agencyTenant, "opened in the aide's tenant");
  assert.equal(thread.learnerTenantId, familyTenant, "the learner's tenant is recorded (0291)");

  // The ACCEPTED cross-tenant aide sends in the thread they just opened
  // (the send path's locking read no longer touches the RLS-guarded row).
  const aideSend = await app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(aideToken), payload: { body: "on my way", forLearnerId: learnerId } });
  assert.equal(aideSend.statusCode, 201, aideSend.body);
  // The learner's own parent — no legacy link of their own, the learner row
  // visible only through the learner's tenant context — is current.
  const parentSend = await app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(parentToken), payload: { body: "thanks" } });
  assert.equal(parentSend.statusCode, 201, parentSend.body);
  const parentRead = await app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(parentToken) });
  assert.equal(parentRead.statusCode, 200, parentRead.body);
  assert.equal(parentRead.json().access.state, "current");
  assert.deepEqual(parentRead.json().messages.map((m: any) => m.body), ["Arriving at 3", "on my way", "thanks"]);

  // The parent removes the aide (legacy REVOKED with revokedAt). Under the
  // role the aide's link no longer satisfies the collaboration policy in
  // any context but the learner's own tenant — where the policy runs — so
  // the PROVEN revocation is reported as one, with the ledger's cutoff, and
  // recorded on the seat.
  const revokedAt = new Date();
  await owner.update(learnerCaregivers).set({ status: "REVOKED", revokedAt } as any).where(eq(learnerCaregivers.caregiverUserId, aideId));
  const refused = await app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(aideToken), payload: { body: "still?" } });
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().error, "access_revoked", `a proven revocation must not read as an absence under the role: ${refused.body}`);
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime());
  assert.equal(refused.json().access.historyWithheld, false);
  const [seat] = await owner
    .select()
    .from(messageThreadParticipants)
    .where(and(eq(messageThreadParticipants.threadId, threadId), eq(messageThreadParticipants.userId, aideId)));
  assert.equal(seat.accessEndedReason, "access_revoked", "the end is recorded with the ledger's cutoff");
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  // The aide keeps the bounded history and nothing after the cutoff.
  const parentAfter = await app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(parentToken), payload: { body: "private now" } });
  assert.equal(parentAfter.statusCode, 201, parentAfter.body);
  const aideRead = await app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(aideToken) });
  assert.equal(aideRead.statusCode, 200, aideRead.body);
  assert.deepEqual(aideRead.json().messages.map((m: any) => m.body), ["Arriving at 3", "on my way", "thanks"]);
  assert.equal(aideRead.json().access.reason, "access_revoked");
  // A stream reconnect is refused with the same typed reason.
  const reconnect = await app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/stream`, headers: auth(aideToken) });
  assert.equal(reconnect.statusCode, 403, reconnect.body);
  assert.equal(reconnect.json().error, "access_revoked");
  // Re-linking the aide does not reopen the frozen seat; a new thread works.
  await owner.update(learnerCaregivers).set({ status: "ACCEPTED", revokedAt: null } as any).where(eq(learnerCaregivers.caregiverUserId, aideId));
  const again = await app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(aideToken), payload: { body: "back?" } });
  assert.equal(again.statusCode, 403);
  const fresh = await app.inject({
    method: "POST", url: "/api/comms/threads", headers: auth(aideToken),
    payload: { subject: "New week", participantUserIds: [parentId], learnerId, body: "hi again" },
  });
  assert.equal(fresh.statusCode, 201, fresh.body);

  await app.close();
  await closeDb(runtime);
  await teardown();
});
