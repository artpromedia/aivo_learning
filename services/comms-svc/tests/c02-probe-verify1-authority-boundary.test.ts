/**
 * C02 verification probes, round 1 — refutation attempts against the fix-1
 * tree, on the mounted routes against a real database.
 *
 * Each test asserts what the prompt and the CANONICAL policy (family-svc
 * `lib/policy.ts`) require; a failure here is a defect in the comms-svc
 * projection, not in the test.
 *
 *  1. Guardian two-store disagreement. family-svc `resolveGuardianSeat` (C01
 *     fix round 1, F7): "The two stores must AGREE: an ended (REVOKED /
 *     EXPIRED / REMOVED) or SUSPENDED row in either one is a tombstone that
 *     fails the read closed even when the other store still shows an
 *     accepted row." The product's only co-parent removal path (family-svc
 *     learner-team.ts `DELETE /api/learners/:id/team/members/:memberId` →
 *     `learner_parents` REVOKED + revokedAt; the guardian ledger grant the
 *     guardian-and-pin-help invite created alongside the seat is NOT touched)
 *     therefore ends the co-parent's authority. comms-svc must refuse the
 *     send and bound the history at that revokedAt.
 *  2. The cutoff of a proven end must be the end of the authority the seat
 *     was granted under — not the EARLIEST tombstone ever recorded for the
 *     member on that learner. An older, uncovered tombstone of another
 *     relationship kind predates the seat and hides the member's whole
 *     legitimate history, irreversibly (the seat is immutable). Route path
 *     and backfill path.
 *  3. A real revocation/send race: the revocation UPDATE is held uncommitted
 *     while the member sends. The send's SHARE lock must wait for the commit
 *     and then refuse. (Expected to pass — the regression test the
 *     implementer's "race" tests do not provide, since those revoke first and
 *     only race two observers.)
 *  4. Under the real `app_runtime` role (RLS live) the policy runs in the
 *     THREAD's tenant context. For a thread a cross-tenant caregiver opened
 *     in their own tenant, the learner row is visible only through the
 *     `learners_collaboration_read` policy (FOR SELECT; an ACCEPTED legacy
 *     link keyed on app.user_id). The SEND path reads that row `FOR SHARE`,
 *     and Postgres applies the table's UPDATE policies to a locking read —
 *     only `learners_tenant_isolation`, which the cross-tenant row fails —
 *     so the ACCEPTED caregiver's own send is refused as `access_absent`
 *     (learner "missing") in the thread they just opened; the learner's own
 *     parent has no legacy link and reads as absent too; and once the link
 *     is revoked the proven revocation also reads as an absence, history
 *     withheld, cutoff never recorded. The verdict depends on the database
 *     role. Gated on AIVO_C02_PG_RUNTIME_URL like the implementer's role
 *     suite.
 *
 * Skipped without DATABASE_URL, like the other DB-backed suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = !process.env.DATABASE_URL;
const RUNTIME_URL = process.env.AIVO_C02_PG_RUNTIME_URL;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const here = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION = path.resolve(here, "..", "..", "..", "packages", "db", "drizzle", "0284_c02_message_participant_access_cutoff.sql");

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

function backfillStatement(): string {
  const statements = fs
    .readFileSync(MIGRATION, "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const backfill = statements[statements.length - 1];
  assert.match(backfill.replace(/^(--.*\n)+/, ""), /^WITH seat AS/);
  return backfill;
}

async function seed(opts: { db?: any } = {}) {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { and, eq } = await import("drizzle-orm");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const routeDb = opts.db ?? db;
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, routeDb);
  await app.ready();

  const tenantId = randomUUID();
  const parent = randomUUID();
  const learnerId = randomUUID();
  const learnerUser = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId: parent });
  await db.insert(db0.learnerParents).values({
    tenantId, learnerId, userId: parent, parentEmail: `p-${parent.slice(0, 8)}@t.test`, isPrimary: true, source: "primary_parent", status: "ACCEPTED",
  } as any);

  const mkUser = async (role: string, name: string, tenant = tenantId) => {
    const id = randomUUID();
    await db.insert(db0.users).values({ id, tenantId: tenant, email: `${role.toLowerCase()}-${id.slice(0, 8)}@t.test`, name, role });
    return { id, token: await tokenFor({ sub: id, role, tenantId: tenant }) };
  };
  const parentToken = await tokenFor({ sub: parent, role: "PARENT", tenantId });
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string) => app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const openThread = async (recipients: string[], token = parentToken, body = "Hello from home") => {
    const created = await create(token, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
    assert.equal(created.statusCode, 201, created.body);
    return created.json().thread.id as string;
  };
  const seatOf = async (threadId: string, userId: string) => {
    const [s] = await db
      .select()
      .from(db0.messageThreadParticipants)
      .where(and(eq(db0.messageThreadParticipants.threadId, threadId), eq(db0.messageThreadParticipants.userId, userId)));
    return s;
  };

  return {
    app, db, db0, tenantId, parent, parentToken, learnerId, mkUser, create, send, read, list, openThread, seatOf, randomUUID, and, eq,
    done: async () => {
      await app.close();
      await teardown();
    },
  };
}

// ─── 1. guardian: the two stores must agree ───────────────────────────────

test("c02 probe (verify-1): a co-parent removed through the team surface (learner_parents REVOKED, guardian ledger grant untouched) loses messaging authority — comms must agree with the canonical guardian-seat rule", { skip: SKIP }, async () => {
  const h = await seed();
  const co = await h.mkUser("PARENT", "Sam Parent");
  // The guardian-and-pin-help invite creates the ledger invitation ALONGSIDE
  // a learner_parents seat "so the collaboration accept-invite flow claims
  // both at once": after acceptance the co-parent holds both rows.
  await h.db.insert(h.db0.learnerParents).values({
    tenantId: h.tenantId, learnerId: h.learnerId, userId: co.id, parentEmail: `co-${co.id.slice(0, 8)}@t.test`,
    isPrimary: false, source: "family_invitation", status: "ACCEPTED",
  } as any);
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: co.id,
    relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED",
  } as any);

  const threadId = await h.openThread([co.id]);
  assert.equal((await h.send(threadId, co.token, "before the removal")).statusCode, 201);
  await sleep(20);

  // What learner-team.ts DELETE /team/members/:id writes for role "parent":
  // the legacy seat is REVOKED with revokedAt; the ledger is not touched.
  const revokedAt = new Date();
  await h.db
    .update(h.db0.learnerParents)
    .set({ status: "REVOKED", revokedAt } as any)
    .where(h.and(h.eq(h.db0.learnerParents.learnerId, h.learnerId), h.eq(h.db0.learnerParents.userId, co.id)));
  await sleep(20);
  assert.equal((await h.send(threadId, h.parentToken, "private — after the removal")).statusCode, 201);

  // The canonical family-svc decision for this exact state.
  let canonical: { allow: boolean; reason: string } | null = null;
  try {
    const { resolveGuardianSeat } = await import("../../family-svc/src/lib/policy.js");
    canonical = await resolveGuardianSeat(h.db, { sub: co.id, tenantId: h.tenantId }, h.learnerId);
    assert.equal(canonical.allow, false, "family-svc: the removed co-parent has no guardian authority");
    assert.equal(canonical.reason, "policy.denied_status_revoked");
  } catch (err) {
    if (err instanceof assert.AssertionError) throw err;
    canonical = null; // cross-check unavailable in this environment — the comms assertions below stand on the prompt alone
  }

  const refused = await h.send(threadId, co.token, "still here?");
  assert.equal(
    refused.statusCode,
    403,
    `canonical guardian rule says ${JSON.stringify(canonical)} but comms answered ${refused.statusCode} ${refused.body}`,
  );
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime(), "the cutoff is the seat's revokedAt");
  const detail = await h.read(threadId, co.token);
  assert.equal(detail.statusCode, 200);
  assert.equal(detail.body.includes("private"), false, "nothing created after the removal is shown");
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "before the removal"]);
  const listed = (await h.list(co.token)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(listed.lastMessage.body, "before the removal");
  assert.equal(listed.access.state, "ended");
  const created = await h.create(co.token, { subject: "x", participantUserIds: [h.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403, "a removed co-parent cannot open a new thread about the learner");
  const seat = await h.seatOf(threadId, co.id);
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  await h.done();
});

// ─── 2. the cutoff is the end of THIS authority, not the oldest tombstone ──

test("c02 probe (verify-1): an older uncovered tombstone of another kind does not become the cutoff of a seat granted later — route path", { skip: SKIP }, async () => {
  const h = await seed();
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  // Last year the parent-invited link ended (legacy REVOKED, revokedAt = T1).
  const T1 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "REVOKED", revokedAt: T1,
  } as any);
  // This term the district assigned the same teacher (ledger, district kind —
  // so the old parent-invited tombstone stays uncovered beside it).
  const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: teacher.id,
    relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED",
  } as any).returning();

  const threadId = await h.openThread([teacher.id]);
  assert.equal((await h.send(threadId, teacher.token, "reply from the district seat")).statusCode, 201);
  await sleep(20);
  // The district ends the assignment now (T4).
  const T4 = new Date();
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "REVOKED", revokedAt: T4 } as any).where(h.eq(h.db0.learnerAccessGrants.id, grant.id));
  await sleep(20);
  assert.equal((await h.send(threadId, h.parentToken, "after the district revoked")).statusCode, 201);

  const detail = await h.read(threadId, teacher.token);
  assert.equal(detail.statusCode, 200);
  assert.equal(detail.json().access.state, "ended");
  assert.equal(detail.json().access.reason, "access_revoked");
  assert.equal(detail.body.includes("after the district revoked"), false, "nothing after T4");
  const through = detail.json().access.visibleThrough ? new Date(detail.json().access.visibleThrough) : null;
  assert.equal(
    through?.getTime(),
    T4.getTime(),
    `the cutoff must be the end of the district authority (${T4.toISOString()}), not the year-old tombstone (${T1.toISOString()}) that predates the seat — got ${through?.toISOString() ?? "null"}; history shown: ${JSON.stringify(detail.json().messages.map((m: any) => m.body))}`,
  );
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "reply from the district seat"]);
  assert.equal(detail.json().access.historyWithheld, false);
  await h.done();
});

test("c02 probe (verify-1): an older uncovered tombstone of another kind does not become the cutoff of a seat granted later — 0284 backfill path", { skip: SKIP }, async () => {
  const h = await seed();
  const { sql } = await import("drizzle-orm");
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  const T1 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const T4 = new Date(Date.now() - 60 * 1000);
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "REVOKED", revokedAt: T1,
  } as any);
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: teacher.id,
    relationship: "district_teacher", invitationSource: "district", status: "REVOKED", revokedAt: T4,
  } as any);
  // A legacy seat from the district term (created between T1 and T4).
  const threadId = h.randomUUID();
  await h.db.insert(h.db0.messageThreads).values({ id: threadId, tenantId: h.tenantId, subject: "term", learnerId: h.learnerId, createdByUserId: h.parent });
  await h.db.insert(h.db0.messageThreadParticipants).values([{ threadId, userId: h.parent }, { threadId, userId: teacher.id }]);

  await h.db.execute(sql.raw(backfillStatement()));
  const seat = await h.seatOf(threadId, teacher.id);
  assert.ok(seat.accessEndedAt, "the district end is proven, so the seat freezes");
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.equal(
    seat.visibilityCutoffAt?.getTime(),
    T4.getTime(),
    `backfill cutoff must be the district end (${T4.toISOString()}), not the older tombstone (${T1.toISOString()}) — got ${seat.visibilityCutoffAt?.toISOString() ?? "null"}`,
  );
  await h.done();
});

// ─── 3. a REAL revocation/send race ───────────────────────────────────────

test("c02 probe (verify-1): a revocation committed DURING the member's send is honoured — the SHARE lock makes the send wait for the commit and refuse", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const threadId = await h.openThread([teacher.id]);

  // family-svc stamps revokedAt, issues the UPDATE and commits a little later.
  const revokedAt = new Date();
  let updateIssued = false;
  let committedAt = 0;
  const revocation = h.db
    .transaction(async (tx: any) => {
      await tx
        .update(h.db0.learnerTeachers)
        .set({ status: "REVOKED", revokedAt } as any)
        .where(h.and(h.eq(h.db0.learnerTeachers.learnerId, h.learnerId), h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id)));
      updateIssued = true;
      await sleep(700);
    })
    .then(() => {
      committedAt = Date.now();
    });
  while (!updateIssued) await sleep(5);

  // The member sends while the revocation is uncommitted.
  let answeredAt = 0;
  const sent = await h.send(threadId, teacher.token, "racing the revocation").then((r) => {
    answeredAt = Date.now();
    return r;
  });
  await revocation;

  assert.equal(sent.statusCode, 403, `the send must not slip past an in-flight revocation: ${sent.body}`);
  assert.equal(sent.json().error, "access_revoked");
  assert.ok(answeredAt >= committedAt, "the send waited for the revocation to commit (SHARE lock)");
  const detail = await h.read(threadId, h.parentToken);
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home"], "no message was written");
  const seat = await h.seatOf(threadId, teacher.id);
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  await h.done();
});

// ─── 4. app_runtime: the verdict must not depend on the database role ─────

test("c02 probe (verify-1): under app_runtime a cross-tenant caregiver-opened thread keeps the learner's parent current and reports the caregiver's revocation as a revocation with its cutoff", { skip: SKIP || !RUNTIME_URL }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const runtime = createDb(RUNTIME_URL as string);
  const h = await seed({ db: runtime });
  const { sql } = await import("drizzle-orm");
  const who: any = await runtime.execute(sql`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`);
  const row = (Array.isArray(who) ? who : who.rows ?? [])[0];
  assert.equal(row.u, "app_runtime");
  assert.equal(row.bypass, false);

  const agency = h.randomUUID();
  await h.db.insert(h.db0.tenants).values({ id: agency, name: "Agency", slug: `a-${agency.slice(0, 8)}` });
  const aide = await h.mkUser("CAREGIVER", "Agency Aide", agency);
  await h.db.insert(h.db0.learnerCaregivers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, caregiverEmail: "ag@a.test", caregiverUserId: aide.id, invitedBy: h.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  // The aide opens the thread from their own tenant (legitimate cross-tenant
  // collaboration — cutoff test 12 proves the same shape under the owner role).
  const created = await h.create(aide.token, { subject: "Pickup", participantUserIds: [h.parent], learnerId: h.learnerId, body: "Arriving at 3" });
  assert.equal(created.statusCode, 201, `cross-tenant creation under app_runtime: ${created.body}`);
  const threadId = created.json().thread.id as string;
  const aideSend = await h.send(threadId, aide.token, "on my way");
  assert.equal(aideSend.statusCode, 201, `the ACCEPTED cross-tenant aide must be able to send in the thread they just opened: ${aideSend.body}`);

  // The learner's own parent is a current member of this thread whatever
  // tenant it was opened in.
  const parentSend = await h.send(threadId, h.parentToken, "thanks");
  assert.equal(parentSend.statusCode, 201, `the learner's parent must be current under app_runtime: ${parentSend.body}`);

  // The parent removes the aide (legacy REVOKED with revokedAt).
  const revokedAt = new Date();
  await h.db.update(h.db0.learnerCaregivers).set({ status: "REVOKED", revokedAt } as any).where(h.eq(h.db0.learnerCaregivers.caregiverUserId, aide.id));
  const refused = await h.send(threadId, aide.token, "still?");
  assert.equal(refused.statusCode, 403);
  assert.equal(
    refused.json().error,
    "access_revoked",
    `a proven revocation must not be reported as an absence because the role cannot see the learner row: ${refused.body}`,
  );
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime());
  const seat = await h.seatOf(threadId, aide.id);
  assert.equal(seat.accessEndedReason, "access_revoked", "the end is recorded with the ledger's cutoff");
  await h.done();
  await closeDb(runtime);
});
