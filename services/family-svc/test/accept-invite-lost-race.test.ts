/**
 * An accept must not overwrite a cancel or a removal that committed first.
 *
 * POST /api/family/collaboration/accept-invite reads the caller's PENDING
 * invitations and then writes each one. Between that read and the write the
 * inviting parent can cancel or remove the invitation. The write used to
 * match on the row id alone, so it put ACCEPTED over CANCELLED or REVOKED:
 * the invitee was bound to the row, baseline readiness was told
 * `relationship.accepted`, and the learner appeared in the invitee's list.
 *
 * The window is forced, not hoped for. A second connection makes the
 * parent's write and holds it uncommitted; the accept is started, reads the
 * invitation as PENDING and blocks on the row lock; the test waits until
 * Postgres reports the accept as blocked by that connection, then commits.
 * One case does the same with the real cancel route, by holding the accept on
 * an unrelated expired invitation of the same address.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Fixture pattern mirrors learner-team-seats.test.ts
 * (bootstrap once, a new tenant per test).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; lockDb: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, createDb, closeDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  // The parent's side of the race: its own connection, so it can hold a row
  // lock while the accept runs on the service's pool.
  const lockDb = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await closeDb(lockDb);
    await teardown();
  };
  _shared = { app, db, lockDb };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT(claims, "10m")}` };
}

/** A family on Premium with its primary parent signed in. */
async function setupFamily(db: any, tenantType = "B2C_FAMILY") {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db.insert(tenants).values({ name: uniq("lost-race"), type: tenantType } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Primary Parent", role: "PARENT", email: `${uniq("parent")}@test.local`, emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  const auth = await bearer({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return {
    tenantId: t.id as string,
    parentId: parent.id as string,
    parentEmail: parent.email as string,
    learnerId: learner.id as string,
    auth,
  };
}

/** A verified account in the given tenant, signed in with the given role. */
async function account(db: any, tenantId: string, role: string, email: string) {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({ tenantId, name: `Invitee ${role}`, role, email, emailVerified: true } as any)
    .returning();
  return { id: u.id as string, auth: await bearer({ sub: u.id, tenantId, role, email }) };
}

type TeamRole = "teacher" | "caregiver" | "therapist" | "parent";
const PLURAL: Record<TeamRole, string> = {
  teacher: "teachers",
  caregiver: "caregivers",
  therapist: "therapists",
  parent: "parents",
};
const ACCOUNT_ROLE: Record<TeamRole, string> = {
  teacher: "TEACHER",
  caregiver: "CAREGIVER",
  therapist: "THERAPIST",
  parent: "PARENT",
};
const USER_COLUMN: Record<TeamRole, string> = {
  teacher: "teacherUserId",
  caregiver: "caregiverUserId",
  therapist: "therapistUserId",
  parent: "userId",
};

async function tableFor(role: TeamRole): Promise<any> {
  const s = await import("@aivo/db");
  return { teacher: s.learnerTeachers, caregiver: s.learnerCaregivers, therapist: s.learnerTherapists, parent: s.learnerParents }[role];
}

async function rowOf(db: any, role: TeamRole, id: string) {
  const { eq } = await import("drizzle-orm");
  const table = await tableFor(role);
  const [row] = await db.select().from(table).where(eq(table.id, id));
  return row ?? null;
}

async function inviteThroughTeamPage(app: any, fam: { learnerId: string; auth: Record<string, string> }, role: TeamRole, email: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learners/${fam.learnerId}/team/${PLURAL[role]}/invite`,
    headers: fam.auth,
    payload: { email },
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json().id as string;
}

function accept(app: any, auth: Record<string, string>, payload: Record<string, unknown>) {
  return app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: auth, payload });
}

async function outboxEventTypes(db: any, relationshipId: string): Promise<string[]> {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select({ eventType: adaptiveEventOutbox.eventType })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, relationshipId));
  return rows.map((r: { eventType: string }) => r.eventType);
}

async function connectedLearnerIds(app: any, auth: Record<string, string>): Promise<string[]> {
  const res = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: auth });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json() as { id: string }[]).map((l) => l.id);
}

/**
 * Hold a row lock from a second connection, start `request` once the lock is
 * held, wait until Postgres reports a statement of this database blocked by
 * that connection, then run `beforeRelease` and commit. Returns the
 * request's response.
 */
async function raceAgainstHeldRow(
  ctx: { db: any; lockDb: any },
  hold: (tx: any) => Promise<unknown>,
  request: () => Promise<any>,
  beforeRelease: () => Promise<void> = async () => {},
) {
  const { sql } = await import("drizzle-orm");
  let pending: Promise<any> | null = null;
  await ctx.lockDb.transaction(async (tx: any) => {
    await hold(tx);
    const [{ pid }] = (await tx.execute(sql`select pg_backend_pid() as pid`)) as { pid: number }[];
    pending = request();
    let blocked = false;
    for (let i = 0; i < 400 && !blocked; i += 1) {
      const [{ n }] = (await ctx.db.execute(
        sql`select count(*)::int as n from pg_stat_activity
            where datname = current_database() and ${pid}::int = any(pg_blocking_pids(pid))`,
      )) as { n: number }[];
      blocked = n > 0;
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(blocked, "the accept read the invitation as pending and is waiting on the held row");
    await beforeRelease();
  });
  return pending!;
}

/** The two writes a parent can commit while an accept is in flight. */
const PARENT_WRITES = [
  { name: "cancel", set: () => ({ status: "CANCELLED", updatedAt: new Date() }) },
  { name: "remove", set: () => ({ status: "REVOKED", revokedAt: new Date(), updatedAt: new Date() }) },
] as const;

for (const role of ["teacher", "caregiver", "therapist", "parent"] as const) {
  test(
    `${role}: an accept that lost to a cancel or a removal changes nothing and reports no acceptance`,
    { skip: SKIP },
    async () => {
      const ctx = await bootstrap();
      const { app, db } = ctx;
      const { eq } = await import("drizzle-orm");
      const table = await tableFor(role);

      for (const write of PARENT_WRITES) {
        const fam = await setupFamily(db);
        const email = `${uniq(role)}@test.local`;
        const inviteId = await inviteThroughTeamPage(app, fam, role, email);
        const invitee = await account(db, fam.tenantId, ACCOUNT_ROLE[role], email);

        const res = await raceAgainstHeldRow(
          ctx,
          (tx) => tx.update(table).set(write.set()).where(eq(table.id, inviteId)),
          () => accept(app, invitee.auth, { role, learnerId: fam.learnerId }),
        );

        assert.equal(res.statusCode, 200, res.body);
        assert.deepEqual(
          res.json(),
          { accepted: [], count: 0, notAccepted: [] },
          `${write.name}: the answer an accept gets when no invitation is pending`,
        );
        const row = await rowOf(db, role, inviteId);
        assert.equal(row.status, write.set().status, `${write.name}: the parent's write stands`);
        assert.equal(row[USER_COLUMN[role]], null, `${write.name}: the invitee is not bound to the row`);
        assert.equal(row.acceptedAt, null);
        assert.ok(
          !(await outboxEventTypes(db, inviteId)).includes("relationship.accepted"),
          `${write.name}: baseline readiness is not told of an acceptance`,
        );
        if (role !== "parent") {
          assert.ok(
            !(await connectedLearnerIds(app, invitee.auth)).includes(fam.learnerId),
            `${write.name}: the learner is not in the invitee's list`,
          );
        }
      }
    },
  );
}

test("the accept still binds a pending invitation when nothing intervenes", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("caregiver")}@test.local`;
  const inviteId = await inviteThroughTeamPage(app, fam, "caregiver", email);
  const invitee = await account(db, fam.tenantId, "CAREGIVER", email);

  const res = await accept(app, invitee.auth, { role: "caregiver", learnerId: fam.learnerId });
  assert.equal(res.json().count, 1, res.body);
  const row = await rowOf(db, "caregiver", inviteId);
  assert.equal(row.status, "ACCEPTED");
  assert.equal(row.caregiverUserId, invitee.id);
  assert.ok((await outboxEventTypes(db, inviteId)).includes("relationship.accepted"));

  // Presenting the same invitation again is the same "nothing pending".
  const again = await accept(app, invitee.auth, { role: "caregiver", learnerId: fam.learnerId });
  assert.deepEqual(again.json(), { accepted: [], count: 0, notAccepted: [] });
});

test("the real cancel route, committed while the accept is in flight, is not overwritten", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db } = ctx;
  const { learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const other = await setupFamily(db);
  const email = `${uniq("caregiver")}@test.local`;

  // An expired invitation of the same address, written first so the accept
  // reaches it first: its expiry write is where the accept is held.
  const [decoy] = await db
    .insert(learnerCaregivers)
    .values({
      tenantId: other.tenantId,
      learnerId: other.learnerId,
      caregiverEmail: email,
      invitedBy: other.parentId,
      status: "PENDING",
      expiresAt: new Date(Date.now() - 86_400_000),
    } as any)
    .returning();
  const inviteId = await inviteThroughTeamPage(app, fam, "caregiver", email);
  const invitee = await account(db, fam.tenantId, "CAREGIVER", email);

  let cancel: any = null;
  const res = await raceAgainstHeldRow(
    ctx,
    (tx) => tx.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, decoy.id)).for("update"),
    () => accept(app, invitee.auth, {}),
    async () => {
      assert.equal((await rowOf(db, "caregiver", inviteId)).status, "PENDING", "the accept has not reached the invitation yet");
      cancel = await app.inject({
        method: "POST",
        url: `/api/learners/${fam.learnerId}/team/invitations/${inviteId}/cancel`,
        headers: fam.auth,
        payload: {},
      });
    },
  );

  assert.equal(cancel.statusCode, 200, cancel.body);
  assert.deepEqual(cancel.json(), { status: "cancelled" });
  assert.deepEqual(res.json(), { accepted: [], count: 0, notAccepted: [] });
  const row = await rowOf(db, "caregiver", inviteId);
  assert.equal(row.status, "CANCELLED");
  assert.equal(row.caregiverUserId, null);
  assert.ok(!(await connectedLearnerIds(app, invitee.auth)).includes(fam.learnerId));
  assert.equal((await rowOf(db, "caregiver", decoy.id)).status, "EXPIRED", "the lapsed invitation is still swept");
});

test("the expiry sweep inside the accept does not overwrite a removal either", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db } = ctx;
  const { learnerTherapists } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const email = `${uniq("therapist")}@test.local`;
  const inviteId = await inviteThroughTeamPage(app, fam, "therapist", email);
  await db
    .update(learnerTherapists)
    .set({ expiresAt: new Date(Date.now() - 86_400_000) })
    .where(eq(learnerTherapists.id, inviteId));
  const invitee = await account(db, fam.tenantId, "THERAPIST", email);

  const res = await raceAgainstHeldRow(
    ctx,
    (tx) =>
      tx
        .update(learnerTherapists)
        .set({ status: "REVOKED", revokedAt: new Date(), updatedAt: new Date() })
        .where(eq(learnerTherapists.id, inviteId)),
    () => accept(app, invitee.auth, { role: "therapist", learnerId: fam.learnerId }),
  );

  assert.deepEqual(res.json(), { accepted: [], count: 0, notAccepted: [] });
  assert.equal((await rowOf(db, "therapist", inviteId)).status, "REVOKED", "a removed invitation is not relabelled as expired");
  assert.ok(!(await outboxEventTypes(db, inviteId)).includes("relationship.expired"));
});

test("a teacher's invitation to a parent, revoked while the accept is in flight, links nobody", { skip: SKIP }, async () => {
  // Adult-journeys (afb50e5c): accept-invite no longer ACTIVATES a teacher →
  // parent guardian contact request at all. A matching PENDING request makes
  // the route answer the 409 roster-evidence refusal WITHOUT writing (see
  // teacher-parent-invite.test.ts), so there is no longer an accept write to
  // lose a race against — the invariant pinned here is that the in-flight
  // accept writes nothing while the revoke is uncommitted, and once the
  // revoke commits there is nothing left to accept and nobody was linked.
  const ctx = await bootstrap();
  const { app, db, lockDb } = ctx;
  const { teacherParentInvites, learnerTeachers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const fam = await setupFamily(db, "B2B_DISTRICT");
  const teacher = await account(db, fam.tenantId, "TEACHER", `${uniq("teacher")}@test.local`);
  const [inv] = await db
    .insert(teacherParentInvites)
    .values({
      tenantId: fam.tenantId,
      teacherUserId: teacher.id,
      learnerId: fam.learnerId,
      parentEmail: fam.parentEmail.toLowerCase(),
      status: "PENDING",
      tokenHash: uniq("token-hash"),
      expiresAt: new Date(Date.now() + 86_400_000),
    } as any)
    .returning();

  // The revoke is held uncommitted while the accept runs: the accept still
  // reads the request as pending, answers the typed refusal and binds nobody.
  let inFlight: any = null;
  await lockDb.transaction(async (tx: any) => {
    await tx
      .update(teacherParentInvites)
      .set({ status: "REVOKED", revokedAt: new Date() })
      .where(eq(teacherParentInvites.id, inv.id));
    inFlight = await accept(app, fam.auth, { role: "teacher_parent", learnerId: fam.learnerId });
  });
  assert.equal(inFlight.statusCode, 409, inFlight.body);
  assert.equal(inFlight.json().code, "guardian_roster_source_required");

  // Once the revoke has committed, there is nothing to accept — and no
  // acceptance is reported.
  const settled = await accept(app, fam.auth, { role: "teacher_parent", learnerId: fam.learnerId });
  assert.equal(settled.statusCode, 200, settled.body);
  assert.deepEqual(settled.json(), { accepted: [], count: 0, notAccepted: [] });
  const [after] = await db.select().from(teacherParentInvites).where(eq(teacherParentInvites.id, inv.id));
  assert.equal(after.status, "REVOKED");
  assert.equal(after.acceptedUserId, null);
  const links = await db
    .select()
    .from(learnerTeachers)
    .where(and(eq(learnerTeachers.learnerId, fam.learnerId), eq(learnerTeachers.teacherUserId, teacher.id)));
  assert.equal(links.length, 0, "the teacher is not linked to the learner by a revoked invitation");
});
