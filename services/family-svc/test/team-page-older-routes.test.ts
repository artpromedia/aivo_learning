/**
 * The two older routes the parent Team page (web) and Care team screen
 * (native) call for Remind and Remove:
 *
 *   POST   /api/family/collaboration/invites/:kind/:id/resend
 *   DELETE /api/family/collaboration/:learnerId/member/:memberId?memberType=
 *
 * Installed native apps keep calling them, so they must behave like the
 * current routes in learner-team.ts for every row the Team page can show.
 * Each case drives the same requests the page sends, in the same order:
 * invite through the current route, list through the members route, then the
 * older Remind or Remove with the row's `teamRole` as the kind.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Fixture pattern mirrors learner-team-seats.test.ts
 * (bootstrap once, a new tenant per test).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  const { registerFamilyGoalsRoutes } = await import("../src/routes/family-goals.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
  await registerAccessGrantRoutes(app);
  await registerFamilyGoalsRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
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

/** A family on Premium (every team role has a seat) with its primary parent signed in. */
async function setupFamily(db: any) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db.insert(tenants).values({ name: uniq("team-page"), type: "B2C_FAMILY" } as any).returning();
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
  return { tenantId: t.id as string, parentId: parent.id as string, learnerId: learner.id as string, auth };
}

/** A verified account in the family's tenant, signed in with the given role. */
async function account(db: any, tenantId: string, role: string, email: string) {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({ tenantId, name: `Invitee ${role}`, role, email, emailVerified: true } as any)
    .returning();
  return { id: u.id as string, auth: await bearer({ sub: u.id, tenantId, role, email }) };
}

type Plural = "parents" | "teachers" | "caregivers" | "therapists";
const EMAIL_FIELD: Record<Plural, string> = {
  parents: "parentEmail",
  teachers: "teacherEmail",
  caregivers: "caregiverEmail",
  therapists: "therapistEmail",
};

function invite(app: any, fam: { learnerId: string; auth: Record<string, string> }, plural: Plural, email: string) {
  return app.inject({
    method: "POST",
    url: `/api/learners/${fam.learnerId}/team/${plural}/invite`,
    headers: fam.auth,
    payload: { email },
  });
}

/** The row the Team page lists for this address, exactly as the members route returns it. */
async function listedRow(app: any, fam: { learnerId: string; auth: Record<string, string> }, plural: Plural, email: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/family/collaboration/${fam.learnerId}/members`,
    headers: fam.auth,
  });
  assert.equal(res.statusCode, 200, res.body);
  return ((res.json()[plural] ?? []) as any[]).find((row) => row[EMAIL_FIELD[plural]] === email) ?? null;
}

/** What the Team page sends for Remove: the row's `memberType` as the kind. */
function olderRemove(app: any, fam: { learnerId: string; auth: Record<string, string> }, row: { id: string; memberType: string }) {
  return app.inject({
    method: "DELETE",
    url: `/api/family/collaboration/${fam.learnerId}/member/${row.id}?memberType=${row.memberType}`,
    headers: fam.auth,
  });
}

async function connectedLearnerIds(app: any, auth: Record<string, string>): Promise<string[]> {
  const res = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: auth });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json() as { id: string }[]).map((l) => l.id);
}

test(
  "Remove on a therapist who has recorded a session answers 200 and revokes the row, keeping the session",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learnerTherapists, therapySessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const fam = await setupFamily(db);
    const email = `${uniq("therapist")}@test.local`;

    assert.equal((await invite(app, fam, "therapists", email)).statusCode, 201);
    const therapist = await account(db, fam.tenantId, "THERAPIST", email);
    const accept = await app.inject({
      method: "POST",
      url: "/api/family/collaboration/accept-invite",
      headers: therapist.auth,
      payload: { role: "therapist", learnerId: fam.learnerId },
    });
    assert.equal(accept.json().count, 1, accept.body);

    // The parent grants the clinical preset; only then may the therapist
    // record a session, and that session row references the team row.
    const grant = await app.inject({
      method: "POST",
      url: `/api/access/learner/${fam.learnerId}/invite/therapist`,
      headers: fam.auth,
      payload: { email, preset: "therapist.clinical_full" },
    });
    assert.ok([200, 201].includes(grant.statusCode), grant.body);
    const mine = await app.inject({ method: "GET", url: "/api/access/invitations/me", headers: therapist.auth });
    const grantInvitationId = (mine.json().invitations ?? [])[0]?.id;
    assert.ok(grantInvitationId, "the clinical grant invitation is listed for the therapist");
    const grantAccept = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${grantInvitationId}/accept`,
      headers: therapist.auth,
      payload: {},
    });
    assert.ok([200, 201].includes(grantAccept.statusCode), grantAccept.body);
    const session = await app.inject({
      method: "POST",
      url: "/api/family/therapy-sessions",
      headers: therapist.auth,
      payload: { learnerId: fam.learnerId, outcome: "Worked on turn taking." },
    });
    assert.equal(session.statusCode, 201, session.body);

    const row = await listedRow(app, fam, "therapists", email);
    assert.ok(row, "the therapist is listed on the Team page");
    const [sessionRow] = await db.select().from(therapySessions).where(eq(therapySessions.learnerId, fam.learnerId));
    assert.equal(sessionRow?.therapistId, row.id, "precondition: the session references the therapist's team row");

    const removed = await olderRemove(app, fam, row);
    assert.equal(removed.statusCode, 200, removed.body);
    assert.deepEqual(removed.json(), { status: "removed" });

    const [after] = await db.select().from(learnerTherapists).where(eq(learnerTherapists.id, row.id));
    assert.equal(after?.status, "REVOKED", "the row is kept and revoked, as the current route leaves it");
    assert.ok(after?.revokedAt, "the revocation time is recorded");
    const [sessionAfter] = await db.select().from(therapySessions).where(eq(therapySessions.id, sessionRow.id));
    assert.ok(sessionAfter, "the recorded session is kept");
    assert.equal((await listedRow(app, fam, "therapists", email))?.status, "REVOKED", "the Team page lists the row as revoked");
    // The clinical grant is a separate access grant, revoked on the access
    // screen; neither removal route touches it, so it is not asserted here.
  },
);

test("Remove on an accepted caregiver keeps the row as REVOKED and ends the access it gave", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const email = `${uniq("caregiver")}@test.local`;

  assert.equal((await invite(app, fam, "caregivers", email)).statusCode, 201);
  const caregiver = await account(db, fam.tenantId, "CAREGIVER", email);
  const accept = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: caregiver.auth,
    payload: { role: "caregiver", learnerId: fam.learnerId },
  });
  assert.equal(accept.json().count, 1, accept.body);
  assert.ok((await connectedLearnerIds(app, caregiver.auth)).includes(fam.learnerId), "precondition: the caregiver has access");

  const row = await listedRow(app, fam, "caregivers", email);
  const removed = await olderRemove(app, fam, row);
  assert.equal(removed.statusCode, 200, removed.body);
  assert.deepEqual(removed.json(), { status: "removed" });

  const [after] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, row.id));
  assert.equal(after?.status, "REVOKED");
  assert.ok(
    !(await connectedLearnerIds(app, caregiver.auth)).includes(fam.learnerId),
    "the removed caregiver no longer reaches the learner",
  );

  // A repeat (a second device, a retry) is the same answer and the same row.
  const again = await olderRemove(app, fam, row);
  assert.equal(again.statusCode, 200, again.body);
  assert.deepEqual(again.json(), { status: "removed" });
});

/** Readiness events queued for one relationship, oldest first. */
async function outboxEvents(db: any, relationshipId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");
  return db
    .select({
      eventType: adaptiveEventOutbox.eventType,
      audience: adaptiveEventOutbox.audience,
      payload: adaptiveEventOutbox.payload,
    })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, relationshipId))
    .orderBy(asc(adaptiveEventOutbox.createdAt));
}

test(
  "Remove queues the same relationship.revoked event for baseline readiness as the current removal route",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();

    // The Team page route.
    const fam = await setupFamily(db);
    const email = `${uniq("teacher")}@test.local`;
    assert.equal((await invite(app, fam, "teachers", email)).statusCode, 201);
    const row = await listedRow(app, fam, "teachers", email);
    assert.equal((await olderRemove(app, fam, row)).statusCode, 200);

    // The current route, on an identical invitation in another family.
    const fam2 = await setupFamily(db);
    const email2 = `${uniq("teacher")}@test.local`;
    assert.equal((await invite(app, fam2, "teachers", email2)).statusCode, 201);
    const row2 = await listedRow(app, fam2, "teachers", email2);
    const current = await app.inject({
      method: "DELETE",
      url: `/api/learners/${fam2.learnerId}/team/members/${row2.id}`,
      headers: fam2.auth,
    });
    assert.equal(current.statusCode, 200, current.body);

    const shape = (events: any[], learnerId: string, relationshipId: string) =>
      events.map((e) => ({
        eventType: e.eventType,
        audience: e.audience,
        kind: e.payload?.kind,
        role: e.payload?.role,
        reason: e.payload?.reason,
        forThisRow: e.payload?.learnerId === learnerId && e.payload?.relationshipId === relationshipId,
      }));
    const expected = [
      {
        eventType: "relationship.revoked",
        audience: "assessment-svc",
        kind: "revoked",
        role: "teacher",
        reason: "parent_removed",
        forThisRow: true,
      },
    ];
    assert.deepEqual(shape(await outboxEvents(db, row2.id), fam2.learnerId, row2.id), expected, "the current route");
    assert.deepEqual(shape(await outboxEvents(db, row.id), fam.learnerId, row.id), expected, "the Team page route");
  },
);

/** What the Team page sends for Remind: the row's `memberType` as the kind. */
function olderRemind(app: any, fam: { auth: Record<string, string> }, row: { id: string; memberType: string }) {
  return app.inject({
    method: "POST",
    url: `/api/family/collaboration/invites/${row.memberType}/${row.id}/resend`,
    headers: fam.auth,
    payload: {},
  });
}

async function parentRow(db: any, id: string) {
  const { learnerParents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(learnerParents).where(eq(learnerParents.id, id));
  return row ?? null;
}

test("Remind on an invited co-parent row rotates the link and answers 200", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("coparent")}@test.local`;
  assert.equal((await invite(app, fam, "parents", email)).statusCode, 201);
  const row = await listedRow(app, fam, "parents", email);
  assert.equal(row?.memberType, "parent");
  assert.equal(row?.status, "PENDING");
  const before = await parentRow(db, row.id);

  const remind = await olderRemind(app, fam, row);
  assert.equal(remind.statusCode, 200, remind.body);
  assert.equal(remind.json().success, true);

  const after = await parentRow(db, row.id);
  assert.equal(after.status, "PENDING");
  assert.ok(after.tokenHash && after.tokenHash !== before.tokenHash, "the reminder carries a new single-use link");
  assert.ok(after.expiresAt > before.expiresAt, "the expiry clock restarts");
});

test("Remind on an expired co-parent invitation reopens it; the primary parent's own row is refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerParents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const email = `${uniq("coparent")}@test.local`;
  assert.equal((await invite(app, fam, "parents", email)).statusCode, 201);
  const row = await listedRow(app, fam, "parents", email);
  // The state the accept sweep leaves once the link's time has passed.
  await db
    .update(learnerParents)
    .set({ status: "EXPIRED", expiresAt: new Date(Date.now() - 86_400_000) })
    .where(eq(learnerParents.id, row.id));

  const remind = await olderRemind(app, fam, row);
  assert.equal(remind.statusCode, 200, remind.body);
  const after = await parentRow(db, row.id);
  assert.equal(after.status, "PENDING", "the Team page offers Remind on an expired row, and it reopens the invitation");
  assert.ok(after.expiresAt > new Date());

  // The members route lists the primary parent's own seat too. It is not an
  // invitation: a reminder must not turn it into one.
  const members = await app.inject({
    method: "GET",
    url: `/api/family/collaboration/${fam.learnerId}/members`,
    headers: fam.auth,
  });
  const own = (members.json().parents as any[]).find((p) => p.isPrimary === true);
  assert.ok(own, "the primary parent's seat is listed");
  const ownBefore = await parentRow(db, own.id);
  const refused = await olderRemind(app, fam, own);
  assert.equal(refused.statusCode, 400, refused.body);
  assert.deepEqual(await parentRow(db, own.id), ownBefore, "the primary parent's seat is unchanged");
});

test("Remove on an invited co-parent row answers 200 and revokes it; the primary parent's own row answers 403", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("coparent")}@test.local`;
  assert.equal((await invite(app, fam, "parents", email)).statusCode, 201);
  const row = await listedRow(app, fam, "parents", email);

  const removed = await olderRemove(app, fam, row);
  assert.equal(removed.statusCode, 200, removed.body);
  assert.deepEqual(removed.json(), { status: "removed" });
  assert.equal((await parentRow(db, row.id)).status, "REVOKED");
  assert.deepEqual(
    (await outboxEvents(db, row.id)).map((e: any) => [e.eventType, e.payload?.role]),
    [["relationship.revoked", "parent"]],
  );

  const members = await app.inject({
    method: "GET",
    url: `/api/family/collaboration/${fam.learnerId}/members`,
    headers: fam.auth,
  });
  const own = (members.json().parents as any[]).find((p) => p.isPrimary === true);
  const ownBefore = await parentRow(db, own.id);
  const refused = await olderRemove(app, fam, own);
  assert.equal(refused.statusCode, 403, refused.body);
  assert.deepEqual(await parentRow(db, own.id), ownBefore, "the primary parent's seat is unchanged");

  // Anything that is not a team role is still refused.
  const unknownKind = await olderRemove(app, fam, { id: row.id, memberType: "admin" });
  assert.equal(unknownKind.statusCode, 400, unknownKind.body);
  const unknownRemind = await olderRemind(app, fam, { id: row.id, memberType: "admin" });
  assert.equal(unknownRemind.statusCode, 400, unknownRemind.body);
});

test("Remind and Remove on a co-parent row stay closed to anyone but the learner's primary parent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const other = await setupFamily(db);
  const email = `${uniq("coparent")}@test.local`;
  assert.equal((await invite(app, fam, "parents", email)).statusCode, 201);
  const row = await listedRow(app, fam, "parents", email);
  const before = await parentRow(db, row.id);

  // Another family's parent, and the invited co-parent's own account.
  const invitee = await account(db, fam.tenantId, "PARENT", email);
  for (const caller of [other, invitee]) {
    const remind = await olderRemind(app, caller, row);
    assert.equal(remind.statusCode, 403, remind.body);
    const remove = await app.inject({
      method: "DELETE",
      url: `/api/family/collaboration/${fam.learnerId}/member/${row.id}?memberType=parent`,
      headers: caller.auth,
    });
    assert.equal(remove.statusCode, 403, remove.body);
  }
  assert.deepEqual(await parentRow(db, row.id), before, "the invitation is unchanged");
});

test("Remind on an expired invitation does not take back a seat that has since gone to someone else", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerParents, learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const yesterday = new Date(Date.now() - 86_400_000);

  // Premium holds two parent seats: the primary parent and one co-parent.
  const first = `${uniq("coparent")}@test.local`;
  assert.equal((await invite(app, fam, "parents", first)).statusCode, 201);
  const lapsed = await listedRow(app, fam, "parents", first);
  await db.update(learnerParents).set({ status: "EXPIRED", expiresAt: yesterday }).where(eq(learnerParents.id, lapsed.id));
  const before = await parentRow(db, lapsed.id);
  assert.equal((await invite(app, fam, "parents", `${uniq("coparent")}@test.local`)).statusCode, 201);

  const noSeat = await olderRemind(app, fam, lapsed);
  assert.equal(noSeat.statusCode, 409, noSeat.body);
  assert.equal(noSeat.json().code, "LEARNER_RELATIONSHIP_LIMIT_REACHED");
  assert.deepEqual(await parentRow(db, lapsed.id), before, "the expired invitation is unchanged");

  // With a seat free, an address that was invited again is reminded through
  // its newer row: the old row is not revived into a second live invitation.
  const address = `${uniq("caregiver")}@test.local`;
  assert.equal((await invite(app, fam, "caregivers", address)).statusCode, 201);
  const old = await listedRow(app, fam, "caregivers", address);
  await db.update(learnerCaregivers).set({ status: "EXPIRED", expiresAt: yesterday }).where(eq(learnerCaregivers.id, old.id));
  const again = await invite(app, fam, "caregivers", address);
  assert.equal(again.statusCode, 201, again.body);
  assert.notEqual(again.json().id, old.id);

  const duplicate = await olderRemind(app, fam, old);
  assert.equal(duplicate.statusCode, 400, duplicate.body);
  const [oldAfter] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, old.id));
  assert.equal(oldAfter.status, "EXPIRED");
  const current = await olderRemind(app, fam, { id: again.json().id, memberType: "caregiver" });
  assert.equal(current.statusCode, 200, current.body);
});

/**
 * Run `fn` with comms-svc configured and answering as given. `null` makes the
 * request fail at the network, as an unreachable comms-svc does.
 */
async function withComms<T>(answer: { status: number; body: unknown } | null, fn: () => Promise<T>): Promise<T> {
  const savedUrl = process.env.COMMS_SVC_URL;
  const realFetch = globalThis.fetch;
  process.env.COMMS_SVC_URL = "http://comms.invalid";
  globalThis.fetch = (async (input: any, init?: any) => {
    if (!String(input).startsWith("http://comms.invalid")) return realFetch(input, init);
    if (!answer) throw new Error("connect ECONNREFUSED");
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
    if (savedUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = savedUrl;
  }
}

function currentResend(app: any, fam: { learnerId: string; auth: Record<string, string> }, id: string) {
  return app.inject({
    method: "POST",
    url: `/api/learners/${fam.learnerId}/team/invitations/${id}/resend`,
    headers: fam.auth,
    payload: {},
  });
}

test("Remind reports that the email was not sent when comms-svc is unreachable or rejects it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db);
  const email = `${uniq("caregiver")}@test.local`;
  assert.equal((await invite(app, fam, "caregivers", email)).statusCode, 201);
  const row = await listedRow(app, fam, "caregivers", email);

  const unreachable = await withComms(null, () => olderRemind(app, fam, row));
  assert.equal(unreachable.statusCode, 200, unreachable.body);
  assert.equal(unreachable.json().success, true, "the field installed apps read is unchanged");
  assert.equal(unreachable.json().emailDelivery?.status, "failed", "the reminder is not reported as sent");

  // The current resend route, same row, same outage: the same answer.
  const current = await withComms(null, () => currentResend(app, fam, row.id));
  assert.equal(current.json().emailDelivery?.status, "failed");

  const rejected = await withComms({ status: 500, body: { error: "provider down" } }, () => olderRemind(app, fam, row));
  assert.equal(rejected.json().emailDelivery?.status, "failed");
  const providerFailed = await withComms({ status: 200, body: { status: "failed" } }, () => olderRemind(app, fam, row));
  assert.equal(providerFailed.json().emailDelivery?.status, "failed");

  // Every attempt is on record, none of them as sent.
  const attempts = await db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email));
  assert.ok(attempts.some((a: any) => a.status === "failed"), "the failed reminder is recorded in the outbox");
  assert.ok(!attempts.some((a: any) => a.status === "sent"));
});

test("Remind reports sent, queued or not_sent exactly as comms-svc answered", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("teacher")}@test.local`;
  assert.equal((await invite(app, fam, "teachers", email)).statusCode, 201);
  const row = await listedRow(app, fam, "teachers", email);

  const sent = await withComms({ status: 200, body: { status: "sent", messageId: "m-1" } }, () => olderRemind(app, fam, row));
  assert.deepEqual(sent.json(), { success: true, emailDelivery: { status: "sent" } });
  const queued = await withComms({ status: 202, body: { status: "queued" } }, () => olderRemind(app, fam, row));
  assert.deepEqual(queued.json().emailDelivery, { status: "queued" });
  // comms-svc with no provider configured sends nothing, and says so.
  const devMode = await withComms({ status: 200, body: { status: "dev_mode" } }, () => olderRemind(app, fam, row));
  assert.deepEqual(devMode.json().emailDelivery, { status: "not_sent", reason: "provider_not_configured" });
});

/** Every row the Team page lists for this address, oldest first. */
async function listedRows(app: any, fam: { learnerId: string; auth: Record<string, string> }, plural: Plural, email: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/family/collaboration/${fam.learnerId}/members`,
    headers: fam.auth,
  });
  assert.equal(res.statusCode, 200, res.body);
  return ((res.json()[plural] ?? []) as any[])
    .filter((row) => row[EMAIL_FIELD[plural]] === email)
    .sort((a, b) => new Date(a.invitedAt).getTime() - new Date(b.invitedAt).getTime());
}

test(
  "An address removed and invited again gets a new invitation beside the removed row, for every role",
  { skip: SKIP },
  async () => {
    // The journey: Remove on the Team page (the current removal route), then
    // Send for the same address. Removal keeps the row as REVOKED, so the
    // list then holds two rows for the address. Every step below must act on
    // the new invitation and leave the removed row as it is.
    const { app, db } = await bootstrap();
    const ROLES: { plural: Plural; role: string; accountRole: string }[] = [
      { plural: "teachers", role: "teacher", accountRole: "TEACHER" },
      { plural: "caregivers", role: "caregiver", accountRole: "CAREGIVER" },
      { plural: "therapists", role: "therapist", accountRole: "THERAPIST" },
      { plural: "parents", role: "parent", accountRole: "PARENT" },
    ];
    for (const { plural, role, accountRole } of ROLES) {
      const fam = await setupFamily(db);
      const email = `${uniq(role)}@test.local`;

      const first = await invite(app, fam, plural, email);
      assert.equal(first.statusCode, 201, `${role}: ${first.body}`);
      const removed = await app.inject({
        method: "DELETE",
        url: `/api/learners/${fam.learnerId}/team/members/${first.json().id}`,
        headers: fam.auth,
      });
      assert.equal(removed.statusCode, 200, `${role}: ${removed.body}`);

      // A new invitation, not the removed row handed back as "already invited".
      const second = await invite(app, fam, plural, email);
      assert.equal(second.statusCode, 201, `${role}: ${second.body}`);
      assert.notEqual(second.json().id, first.json().id, `${role}: a new row`);
      assert.equal(second.json().status, "PENDING", role);
      assert.notEqual(second.json().idempotent, true, role);

      // The Team page lists both, each with its own status.
      const rows = await listedRows(app, fam, plural, email);
      assert.deepEqual(
        rows.map((r) => [r.id, r.status]),
        [
          [first.json().id, "REVOKED"],
          [second.json().id, "PENDING"],
        ],
        `${role}: the removed row and the new invitation`,
      );

      // The removed row holds no seat: one pending seat, the new invitation's.
      const entitlements = await app.inject({
        method: "GET",
        url: `/api/learners/${fam.learnerId}/team/entitlements`,
        headers: fam.auth,
      });
      assert.equal(entitlements.json().roles[role].pendingReservedCount, 1, `${role}: ${entitlements.body}`);

      // Remind reaches the new invitation and never reopens the removed row.
      const remindNew = await olderRemind(app, fam, rows[1]);
      assert.equal(remindNew.statusCode, 200, `${role}: ${remindNew.body}`);
      const remindRemoved = await olderRemind(app, fam, rows[0]);
      assert.equal(remindRemoved.statusCode, 400, `${role}: ${remindRemoved.body}`);
      assert.deepEqual(remindRemoved.json(), { error: "Invite was revoked" }, role);
      // Sending again is the same invitation, not a third row.
      const third = await invite(app, fam, plural, email);
      assert.equal(third.statusCode, 200, `${role}: ${third.body}`);
      assert.equal(third.json().id, second.json().id, role);

      // The invitee accepts: the new invitation is theirs, the removed row stays removed.
      const invitee = await account(db, fam.tenantId, accountRole, email);
      const accept = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: invitee.auth,
        payload: { role, learnerId: fam.learnerId },
      });
      assert.equal(accept.json().count, 1, `${role}: ${accept.body}`);
      assert.deepEqual(
        (await listedRows(app, fam, plural, email)).map((r) => [r.id, r.status]),
        [
          [first.json().id, "REVOKED"],
          [second.json().id, "ACCEPTED"],
        ],
        `${role}: only the new invitation was accepted`,
      );
    }
  },
);
