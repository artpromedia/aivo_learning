/**
 * C02 — migration 0284's backfill and rollback, on synthetic legacy seats.
 *
 * Seats that existed BEFORE the cutoff columns were introduced are the
 * "legacy membership" the audit warned about: a former teacher whose
 * relationship the ledger already shows as ended, still holding a live-looking
 * seat. The backfill freezes exactly those seats — the ones a tombstone row
 * PROVES ended — derives the cutoff from the ledger's own end timestamp,
 * withholds when there is none, and leaves live, suspended, pending,
 * learner-less and ABSENT seats alone (an absence is refused by the service
 * on every request, never recorded: fix round 1, F1/F2). Coverage follows
 * the canonical policy: a DRAFT / DECLINED / CANCELLED ledger row never hides
 * a live legacy link. The down file removes what the migration added and
 * re-applying the migration re-derives it; 0290 reconciles seats an earlier
 * derivation froze on an absence and tightens the CHECK.
 *
 * The backfill statement is read from the migration file itself (the last
 * statement after the final breakpoint) so this proves the SQL that ships,
 * not a copy. Skipped without DATABASE_URL, like the other DB-backed suites.
 *
 * The two tests that run DDL (the 0284 down/up round-trip, the 0290
 * pre-state) do so on a DEDICATED database created for the test and dropped
 * afterwards (fix round 2, F4): node:test runs suite files in parallel
 * processes against the same DATABASE_URL, and a committed window in which
 * the seat columns did not exist made every other suite's route answer 500.
 * A single transaction would close that window but can deadlock against the
 * send path's own multi-table transaction; a separate database cannot.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = !process.env.DATABASE_URL;
const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * A fully migrated database of its own for a test that changes the schema.
 * Created on the shared DATABASE_URL's server (CI and the local harness run
 * as the `postgres` superuser, which holds CREATEDB) and dropped when `fn`
 * settles, whatever happened inside.
 */
async function withDedicatedDatabase<T>(fn: (url: string) => Promise<T>): Promise<T> {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const base = new URL(process.env.DATABASE_URL as string);
  const name = `${base.pathname.replace(/^\//, "")}_ddl_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  // CREATE / DROP DATABASE cannot run inside a transaction; `execute` on a
  // plain connection is autocommit.
  const admin = createDb(base.toString());
  try {
    await admin.execute(sql.raw(`CREATE DATABASE "${name}"`));
  } finally {
    await closeDb(admin);
  }
  const dedicated = new URL(base.toString());
  dedicated.pathname = `/${name}`;
  try {
    return await fn(dedicated.toString());
  } finally {
    const drop = createDb(base.toString());
    try {
      await drop.execute(sql.raw(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    } finally {
      await closeDb(drop);
    }
  }
}
const TAG = "0284_c02_message_participant_access_cutoff";
const RECONCILE_TAG = "0290_c02_message_access_absent_reconcile";
const DRIZZLE = path.resolve(here, "..", "..", "..", "packages", "db", "drizzle");

function forwardStatements(tag = TAG): string[] {
  // Breakpoints sit at line ends (`…;--> statement-breakpoint`), as the
  // drizzle migrator splits them.
  return fs
    .readFileSync(path.join(DRIZZLE, `${tag}.sql`), "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
/** A statement with its leading `--` comment lines removed. */
const body = (st: string) => st.replace(/^(--.*\n)+/, "").trim();
function downStatements(tag = TAG): string[] {
  // The down files carry no dollar-quoted bodies; a semicolon split is exact.
  return fs
    .readFileSync(path.join(DRIZZLE, "down", `${tag}.down.sql`), "utf8")
    .split(/;\s*\n/)
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter((s) => s.length > 0);
}

test("backfill freezes PROVEN-ended legacy seats with the ledger's cutoff, withholds without one, and leaves live / suspended / pending / household / absent seats alone", { skip: SKIP }, async () => {
  const { provisionTestDatabase, tenants, users, learners, learnerParents, learnerTeachers, learnerCaregivers, learnerAccessGrants, relationshipStatusHistory, caseloadAssignments, messageThreads, messageThreadParticipants } = await import("@aivo/db");
  const { sql, eq } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const { db, teardown } = await provisionTestDatabase();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const learnerId = randomUUID();
  // learners.user_id references users.id: each learner gets a real user row.
  const learnerUser = async () => {
    const id = randomUUID();
    await db.insert(users).values({ id, tenantId, email: null, name: "Kid", role: "LEARNER" });
    return id;
  };
  await db.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(users).values({ id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "P", role: "PARENT" });
  await db.insert(learners).values({ id: learnerId, tenantId, userId: await learnerUser(), name: "Kid", parentId });

  const mkUser = async (role: string) => {
    const id = randomUUID();
    await db.insert(users).values({ id, tenantId, email: `${role}-${id.slice(0, 8)}@t.test`, name: role, role });
    return id;
  };
  const revokedAt = new Date(Date.now() - 3600 * 1000);
  const expiresAt = new Date(Date.now() - 1800 * 1000);
  const endedAt = new Date(Date.now() - 7200 * 1000);

  const liveTeacher = await mkUser("TEACHER");
  const revokedTeacher = await mkUser("TEACHER");
  const untimedRevoked = await mkUser("TEACHER");
  const expiredGrantee = await mkUser("CAREGIVER");
  const suspendedCg = await mkUser("CAREGIVER");
  const absent = await mkUser("CAREGIVER");
  const tombstoned = await mkUser("TEACHER");
  const endedCaseload = await mkUser("THERAPIST");
  const household = await mkUser("TEACHER");
  // Fix round 1 (F1): a DECLINED / CANCELLED / DRAFT ledger row "neither
  // grants nor tombstones" — the ACCEPTED legacy link beside it is current.
  const declinedCovered = await mkUser("TEACHER");
  const cancelledCovered = await mkUser("TEACHER");
  const draftCovered = await mkUser("TEACHER");
  // Fix round 1 (F2): a PENDING re-invite beside a live legacy link is
  // transient — the service bounds it dynamically, the backfill leaves it.
  const pendingCovered = await mkUser("TEACHER");
  // …but a DECLINED row does not hide a legacy TOMBSTONE either.
  const declinedOverRevoked = await mkUser("TEACHER");
  // Fix round 2 (F1): the guardian two-store rule. A co-parent removed via
  // the team page holds a REVOKED learner_parents seat beside an ACCEPTED
  // guardian ledger grant — the seat's tombstone vetoes the grant. And the
  // other way round; a SUSPENDED seat pauses (left to the service); a
  // CANCELLED seat is a never-accepted invitation and vetoes nothing.
  const coParentSeatRevoked = await mkUser("PARENT");
  const coParentGrantRevoked = await mkUser("PARENT");
  const coParentSeatSuspended = await mkUser("PARENT");
  const coParentSeatCancelled = await mkUser("PARENT");
  // Fix round 2 (F1 + F2): the guardian kind ended at the EARLIEST veto in
  // either store (ledger revoked long ago, seat revoked later).
  const coParentEarliestVeto = await mkUser("PARENT");
  // Fix round 2 (F2): an older uncovered tombstone of ANOTHER kind does not
  // bound a seat granted later — the cutoff is the latest proven end.
  const rehired = await mkUser("TEACHER");
  const longAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  // Fix round 3 (F4): an ended relationship's END is the last instant of
  // LIVE authority — a row that ended while paused ends at the pause.
  const pausedAt = new Date(Date.now() - 5400 * 1000);
  const pausedThenRevokedTeacher = await mkUser("TEACHER");
  const pauseOnlyRevoked = await mkUser("TEACHER");
  const coParentPausedThenRevoked = await mkUser("PARENT");
  const ledgerPausedThenRevoked = await mkUser("CAREGIVER");
  const ledgerPauseUnknown = await mkUser("CAREGIVER");
  const ledgerRestoredThenRevoked = await mkUser("CAREGIVER");
  const ledgerPermsUpdateDuringPause = await mkUser("CAREGIVER");
  // Fix round 3 (F2): a never-accepted legacy invitation is neither grant
  // nor tombstone — alone it is an absence (left alone), beside real
  // authority of another kind it invents nothing.
  const neverAcceptedCancelledAlone = await mkUser("TEACHER");
  const neverAcceptedExpiredBesideLive = await mkUser("TEACHER");
  const neverAcceptedRevokedBesideExpired = await mkUser("TEACHER");

  // Every legacy row here was once accepted (as family-svc's accept paths
  // stamp it): a never-accepted invitation is neither grant nor tombstone
  // (fix round 3, F2) and is covered by its own shapes below.
  const teacherRow = (teacherUserId: string, patch: Record<string, unknown>) =>
    ({ tenantId, learnerId, teacherEmail: "x@t.test", teacherUserId, invitedBy: parentId, status: "ACCEPTED", acceptedAt: longAgo, ...patch }) as any;
  await db.insert(learnerTeachers).values([
    teacherRow(liveTeacher, {}),
    teacherRow(revokedTeacher, { status: "REVOKED", revokedAt }),
    teacherRow(untimedRevoked, { status: "REMOVED", revokedAt: null }),
    // Legacy ACCEPTED but the ledger tombstoned the same kind (district).
    teacherRow(tombstoned, { source: "district" }),
    teacherRow(declinedCovered, {}),
    teacherRow(cancelledCovered, {}),
    teacherRow(draftCovered, {}),
    teacherRow(pendingCovered, {}),
    teacherRow(declinedOverRevoked, { status: "REVOKED", revokedAt }),
    // Parent-invited link ended a month ago; the district ledger seat below
    // ended an hour ago.
    teacherRow(rehired, { status: "REVOKED", revokedAt: longAgo }),
    // Paused (suspended_at retained, as the team page's remove leaves it), then removed.
    teacherRow(pausedThenRevokedTeacher, { status: "REVOKED", suspendedAt: pausedAt, revokedAt }),
    // Paused, then removed by a path that stamped no revoked_at: the pause is a trustworthy end.
    teacherRow(pauseOnlyRevoked, { status: "REVOKED", suspendedAt: pausedAt, revokedAt: null }),
    // Never accepted: an invitation withdrawn / lapsed before acceptance.
    teacherRow(neverAcceptedCancelledAlone, { status: "CANCELLED", acceptedAt: null }),
    teacherRow(neverAcceptedExpiredBesideLive, { status: "EXPIRED", acceptedAt: null, expiresAt: longAgo }),
    teacherRow(neverAcceptedRevokedBesideExpired, { status: "REVOKED", acceptedAt: null, revokedAt: null }),
  ]);
  const parentSeat = (userId: string, patch: Record<string, unknown>) =>
    ({ tenantId, learnerId, userId, parentEmail: `${userId.slice(0, 8)}@t.test`, isPrimary: false, source: "family_invitation", status: "ACCEPTED", ...patch }) as any;
  await db.insert(learnerParents).values([
    parentSeat(coParentSeatRevoked, { status: "REVOKED", revokedAt }),
    parentSeat(coParentGrantRevoked, {}),
    parentSeat(coParentSeatSuspended, { status: "SUSPENDED", suspendedAt: new Date() }),
    parentSeat(coParentSeatCancelled, { status: "CANCELLED" }),
    parentSeat(coParentEarliestVeto, { status: "REVOKED", revokedAt }),
    parentSeat(coParentPausedThenRevoked, { status: "REVOKED", suspendedAt: pausedAt, revokedAt }),
  ]);
  const guardianGrant = (userId: string, patch: Record<string, unknown>) =>
    ({ tenantId, learnerId, grantedBy: parentId, userId, relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED", ...patch }) as any;
  const ledger = (userId: string, status: string) =>
    ({ tenantId, learnerId, grantedBy: parentId, userId, relationship: "parent_invited_teacher", invitationSource: "parent_invited", status }) as any;
  await db.insert(learnerAccessGrants).values([
    { tenantId, learnerId, grantedBy: parentId, userId: expiredGrantee, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", expiresAt },
    { tenantId, learnerId, grantedBy: parentId, userId: tombstoned, relationship: "district_teacher", invitationSource: "district", status: "REVOKED", revokedAt },
    ledger(declinedCovered, "DECLINED"),
    ledger(cancelledCovered, "CANCELLED"),
    ledger(draftCovered, "DRAFT"),
    ledger(pendingCovered, "PENDING"),
    ledger(declinedOverRevoked, "DECLINED"),
    guardianGrant(coParentSeatRevoked, {}),
    guardianGrant(coParentGrantRevoked, { status: "REVOKED", revokedAt }),
    guardianGrant(coParentSeatSuspended, {}),
    guardianGrant(coParentSeatCancelled, {}),
    guardianGrant(coParentEarliestVeto, { status: "REVOKED", revokedAt: longAgo }),
    { tenantId, learnerId, grantedBy: parentId, userId: rehired, relationship: "district_teacher", invitationSource: "district", status: "REVOKED", revokedAt },
    guardianGrant(coParentPausedThenRevoked, {}),
    // The district assigned this teacher through the ledger: live beside a never-accepted parent invite.
    { tenantId, learnerId, grantedBy: parentId, userId: neverAcceptedExpiredBesideLive, relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: longAgo },
    // …and this one's district assignment ran out: expired, not revoked.
    { tenantId, learnerId, grantedBy: parentId, userId: neverAcceptedRevokedBesideExpired, relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: longAgo, expiresAt },
  ] as any);
  // Ledger caregivers whose revoke CLEARED suspended_at (access-grants.ts
  // transitionGrant) — the pause lives in relationship_status_history only.
  const caregiverGrant = (userId: string) =>
    ({ tenantId, learnerId, grantedBy: parentId, userId, relationship: "caregiver", invitationSource: "parent_invited", status: "REVOKED", acceptedAt: longAgo, suspendedAt: null, revokedAt }) as any;
  const [gPaused, gUnknown, gRestored, gPerms] = await db
    .insert(learnerAccessGrants)
    .values([caregiverGrant(ledgerPausedThenRevoked), caregiverGrant(ledgerPauseUnknown), caregiverGrant(ledgerRestoredThenRevoked), caregiverGrant(ledgerPermsUpdateDuringPause)])
    .returning({ id: learnerAccessGrants.id });
  const restoredAt = new Date(Date.now() - 4800 * 1000);
  const permsUpdatedAt = new Date(Date.now() - 4500 * 1000);
  const hist = (grantId: string, fromStatus: string | null, toStatus: string, occurredAt: Date) =>
    ({ tenantId, grantId, fromStatus, toStatus, actorUserId: parentId, occurredAt }) as any;
  await db.insert(relationshipStatusHistory).values([
    // accepted → paused → revoked from the pause: the end is the pause start.
    hist(gPaused.id, "PENDING", "ACCEPTED", longAgo),
    hist(gPaused.id, "ACCEPTED", "SUSPENDED", pausedAt),
    hist(gPaused.id, "SUSPENDED", "REVOKED", revokedAt),
    // revoked FROM a pause whose start is not on record: untimed — withheld.
    hist(gUnknown.id, "PENDING", "ACCEPTED", longAgo),
    hist(gUnknown.id, "SUSPENDED", "REVOKED", revokedAt),
    // paused, RESTORED, then revoked while live: the revocation is the end.
    hist(gRestored.id, "PENDING", "ACCEPTED", longAgo),
    hist(gRestored.id, "ACCEPTED", "SUSPENDED", pausedAt),
    hist(gRestored.id, "SUSPENDED", "ACCEPTED", restoredAt),
    hist(gRestored.id, "ACCEPTED", "REVOKED", revokedAt),
    // a permissions update DURING the pause (SUSPENDED → SUSPENDED) is not a
    // transition and does not move the pause start.
    hist(gPerms.id, "PENDING", "ACCEPTED", longAgo),
    hist(gPerms.id, "ACCEPTED", "SUSPENDED", pausedAt),
    hist(gPerms.id, "SUSPENDED", "SUSPENDED", permsUpdatedAt),
    hist(gPerms.id, "SUSPENDED", "REVOKED", revokedAt),
  ]);
  await db.insert(learnerCaregivers).values({
    tenantId, learnerId, caregiverEmail: "s@t.test", caregiverUserId: suspendedCg, invitedBy: parentId, status: "SUSPENDED", suspendedAt: new Date(),
  } as any);
  await db.insert(caseloadAssignments).values({
    tenantId, therapistUserId: endedCaseload, learnerId, organizationId: randomUUID(), assignedBy: parentId, status: "ended", endedAt,
  } as any);

  const threadId = randomUUID();
  const householdThread = randomUUID();
  const orphanThread = randomUUID();
  const missingLearner = randomUUID();
  await db.insert(messageThreads).values([
    { id: threadId, tenantId, subject: "care", learnerId, createdByUserId: parentId },
    { id: householdThread, tenantId, subject: "office", learnerId: null, createdByUserId: parentId },
    // A thread about a learner whose row is gone.
    { id: orphanThread, tenantId, subject: "gone", learnerId: missingLearner, createdByUserId: parentId },
  ]);
  const members = [
    parentId, liveTeacher, revokedTeacher, untimedRevoked, expiredGrantee, suspendedCg, absent, tombstoned, endedCaseload,
    declinedCovered, cancelledCovered, draftCovered, pendingCovered, declinedOverRevoked,
    coParentSeatRevoked, coParentGrantRevoked, coParentSeatSuspended, coParentSeatCancelled, coParentEarliestVeto, rehired,
    pausedThenRevokedTeacher, pauseOnlyRevoked, coParentPausedThenRevoked,
    ledgerPausedThenRevoked, ledgerPauseUnknown, ledgerRestoredThenRevoked, ledgerPermsUpdateDuringPause,
    neverAcceptedCancelledAlone, neverAcceptedExpiredBesideLive, neverAcceptedRevokedBesideExpired,
  ];
  await db.insert(messageThreadParticipants).values([
    ...members.map((userId) => ({ threadId, userId })),
    { threadId: householdThread, userId: household },
    { threadId: orphanThread, userId: parentId },
  ]);

  const statements = forwardStatements();
  assert.ok(statements.length >= 8, `the migration splits into its statements (${statements.length})`);
  const backfill = statements[statements.length - 1];
  assert.match(body(backfill), /^WITH seat AS/, "the last statement of the migration is the backfill");
  await db.execute(sql.raw(backfill));

  const seat = async (userId: string, thread = threadId) => {
    const { and } = await import("drizzle-orm");
    const [s] = await db
      .select()
      .from(messageThreadParticipants)
      .where(and(eq(messageThreadParticipants.threadId, thread), eq(messageThreadParticipants.userId, userId)));
    return s;
  };
  const expectLive = async (userId: string, thread = threadId) => {
    const s = await seat(userId, thread);
    assert.equal(s.accessEndedAt, null, `${userId} stays live`);
    assert.equal(s.visibilityCutoffAt, null);
  };
  const expectEnded = async (userId: string, reason: string, cutoff: Date | null, thread = threadId) => {
    const s = await seat(userId, thread);
    assert.ok(s.accessEndedAt, `${reason} seat frozen`);
    assert.equal(s.accessEndedReason, reason);
    if (cutoff) assert.equal(s.visibilityCutoffAt?.getTime(), cutoff.getTime());
    else assert.equal(s.visibilityCutoffAt, null, "withheld");
  };

  await expectLive(parentId);
  await expectLive(liveTeacher);
  await expectLive(suspendedCg);
  await expectLive(household, householdThread);
  await expectLive(declinedCovered);
  await expectLive(cancelledCovered);
  await expectLive(draftCovered);
  await expectLive(pendingCovered);
  // An absence is not a proven end: the seat is left for the service to
  // refuse dynamically (below), never frozen.
  await expectLive(absent);
  await expectLive(parentId, orphanThread);
  await expectEnded(revokedTeacher, "access_revoked", revokedAt);
  await expectEnded(untimedRevoked, "access_revoked", null);
  await expectEnded(expiredGrantee, "access_expired", expiresAt);
  await expectEnded(tombstoned, "access_revoked", revokedAt);
  await expectEnded(endedCaseload, "access_revoked", endedAt);
  await expectEnded(declinedOverRevoked, "access_revoked", revokedAt);
  // The guardian two-store rule (fix round 2, F1).
  await expectEnded(coParentSeatRevoked, "access_revoked", revokedAt);
  await expectEnded(coParentGrantRevoked, "access_revoked", revokedAt);
  await expectLive(coParentSeatSuspended);
  await expectLive(coParentSeatCancelled);
  await expectEnded(coParentEarliestVeto, "access_revoked", longAgo);
  // The latest proven end across kinds (fix round 2, F2).
  await expectEnded(rehired, "access_revoked", revokedAt);
  // The end is the last instant of LIVE authority (fix round 3, F4).
  await expectEnded(pausedThenRevokedTeacher, "access_revoked", pausedAt);
  await expectEnded(pauseOnlyRevoked, "access_revoked", pausedAt);
  await expectEnded(coParentPausedThenRevoked, "access_revoked", pausedAt);
  await expectEnded(ledgerPausedThenRevoked, "access_revoked", pausedAt);
  await expectEnded(ledgerPauseUnknown, "access_revoked", null);
  await expectEnded(ledgerRestoredThenRevoked, "access_revoked", revokedAt);
  await expectEnded(ledgerPermsUpdateDuringPause, "access_revoked", pausedAt);
  // A never-accepted invitation is neither grant nor tombstone (fix round 3, F2).
  await expectLive(neverAcceptedCancelledAlone);
  await expectLive(neverAcceptedExpiredBesideLive);
  await expectEnded(neverAcceptedRevokedBesideExpired, "access_expired", expiresAt);

  // Idempotent: a second run changes nothing (the trigger would refuse it).
  const before = await seat(revokedTeacher);
  await db.execute(sql.raw(backfill));
  const after = await seat(revokedTeacher);
  assert.equal(after.accessEndedAt?.getTime(), before.accessEndedAt?.getTime());

  // The frozen seats behave as frozen on the mounted route.
  const Fastify = (await import("fastify")).default;
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  await initKeys();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();
  const res = await app.inject({
    method: "POST", url: `/api/comms/threads/${threadId}/messages`,
    headers: { authorization: `Bearer ${await signJWT({ sub: revokedTeacher, role: "TEACHER", tenantId }, "10m")}` },
    payload: { body: "x" },
  });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "access_revoked");
  assert.equal(new Date(res.json().access.visibleThrough).getTime(), revokedAt.getTime());
  const post = async (userId: string, role: string) =>
    app.inject({
      method: "POST", url: `/api/comms/threads/${threadId}/messages`,
      headers: { authorization: `Bearer ${await signJWT({ sub: userId, role, tenantId }, "10m")}` },
      payload: { body: "x" },
    });
  // The covered-by-nothing seats are current on the mounted route.
  for (const u of [declinedCovered, cancelledCovered, draftCovered]) {
    const ok = await post(u, "TEACHER");
    assert.equal(ok.statusCode, 201, `${u}: ${ok.body}`);
  }
  // The paused and the cancelled-seat co-parents on the mounted route: a
  // pause is refused dynamically and never frozen; a cancelled seat beside
  // a live grant is current.
  const pausedCo = await post(coParentSeatSuspended, "PARENT");
  assert.equal(pausedCo.statusCode, 403);
  assert.equal(pausedCo.json().error, "access_suspended");
  await expectLive(coParentSeatSuspended);
  const cancelledCo = await post(coParentSeatCancelled, "PARENT");
  assert.equal(cancelledCo.statusCode, 201, cancelledCo.body);
  // A never-accepted invitation alone is an absence: refused, withheld,
  // never frozen; beside a live district grant the teacher is current.
  const lone = await post(neverAcceptedCancelledAlone, "TEACHER");
  assert.equal(lone.statusCode, 403);
  assert.equal(lone.json().error, "access_absent");
  assert.equal(lone.json().access.historyWithheld, true);
  await expectLive(neverAcceptedCancelledAlone);
  const district = await post(neverAcceptedExpiredBesideLive, "TEACHER");
  assert.equal(district.statusCode, 201, district.body);
  // The pending re-invite is refused but NOT frozen.
  const pend = await post(pendingCovered, "TEACHER");
  assert.equal(pend.statusCode, 403);
  assert.equal(pend.json().error, "access_pending");
  await expectLive(pendingCovered);
  // The absent member is refused, withheld and NOT frozen — on every request.
  for (let i = 0; i < 2; i++) {
    const gone = await post(absent, "CAREGIVER");
    assert.equal(gone.statusCode, 403);
    assert.equal(gone.json().error, "access_absent");
    assert.equal(gone.json().access.historyWithheld, true);
    assert.equal(gone.json().access.endedAt, null, "nothing was recorded");
    await expectLive(absent);
  }
  await app.close();
  await teardown();
});

test("0290 reconciles seats an earlier derivation froze on an absence, keeps proven ends, and makes 'access_absent' unrepresentable", { skip: SKIP }, () => withDedicatedDatabase(async (url) => {
  const { provisionTestDatabase, tenants, users, learners, learnerTeachers, messageThreads, messageThreadParticipants } = await import("@aivo/db");
  const { sql, eq, and } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  // The pre-state below rewrites the CHECK and lifts the trigger: schema
  // changes, so this runs on a database of its own (see the file note).
  const { db, teardown } = await provisionTestDatabase(url);

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const wronglyFrozen = randomUUID();
  const trulyRevoked = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();
  const revokedAt = new Date(Date.now() - 60_000);
  await db.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "P", role: "PARENT" },
    { id: wronglyFrozen, tenantId, email: `w-${wronglyFrozen.slice(0, 8)}@t.test`, name: "W", role: "TEACHER" },
    { id: trulyRevoked, tenantId, email: `r-${trulyRevoked.slice(0, 8)}@t.test`, name: "R", role: "TEACHER" },
    { id: learnerUserId, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
  await db.insert(learnerTeachers).values([
    { tenantId, learnerId, teacherEmail: "w@t.test", teacherUserId: wronglyFrozen, invitedBy: parentId, status: "ACCEPTED", acceptedAt: new Date() },
    { tenantId, learnerId, teacherEmail: "r@t.test", teacherUserId: trulyRevoked, invitedBy: parentId, status: "REVOKED", acceptedAt: new Date(Date.now() - 120_000), revokedAt },
  ] as any);
  const threadId = randomUUID();
  await db.insert(messageThreads).values({ id: threadId, tenantId, subject: "care", learnerId, createdByUserId: parentId });
  await db.insert(messageThreadParticipants).values([{ threadId, userId: parentId }, { threadId, userId: wronglyFrozen }, { threadId, userId: trulyRevoked }]);
  const seatOf = async (userId: string) => {
    const [s] = await db
      .select()
      .from(messageThreadParticipants)
      .where(and(eq(messageThreadParticipants.threadId, threadId), eq(messageThreadParticipants.userId, userId)));
    return s;
  };

  // Recreate the pre-0290 state: the WIDER CHECK the first cut of 0284
  // carried (it admitted 'access_absent'), and a seat that cut froze as an
  // absence (its legacy link was hidden by a DECLINED invitation) — written
  // past the trigger the way that derivation did. The historical constraint
  // is staged explicitly here rather than replayed from 0290's down file
  // (fix round 4): 0284 now ships the tight two-reason CHECK, so the correct
  // reversal of 0290 in this chain restores that same tight CHECK — a
  // rolled-back schema must equal the post-0284 one — and replaying it would
  // refuse the very row this test needs.
  await db.transaction(async (tx) => {
    await tx.execute(sql`ALTER TABLE "message_thread_participants" DROP CONSTRAINT IF EXISTS "message_thread_participants_access_end_ck"`);
    await tx.execute(sql`ALTER TABLE "message_thread_participants"
      ADD CONSTRAINT "message_thread_participants_access_end_ck" CHECK (
        (
          "access_ended_at" IS NULL
          AND "access_ended_reason" IS NULL
          AND "visibility_cutoff_at" IS NULL
        ) OR (
          "access_ended_at" IS NOT NULL
          AND "access_ended_reason" IS NOT NULL
          AND "access_ended_reason" IN ('access_revoked', 'access_expired', 'access_absent')
          AND ("visibility_cutoff_at" IS NULL OR "visibility_cutoff_at" <= "access_ended_at")
        )
      )`);
    await tx.execute(sql`ALTER TABLE "message_thread_participants" DISABLE TRIGGER "message_thread_participants_access_immutable"`);
    await tx.execute(sql`UPDATE "message_thread_participants" SET access_ended_at = now(), access_ended_reason = 'access_absent', visibility_cutoff_at = NULL WHERE thread_id = ${threadId} AND user_id = ${wronglyFrozen}`);
    await tx.execute(sql`UPDATE "message_thread_participants" SET access_ended_at = now(), access_ended_reason = 'access_revoked', visibility_cutoff_at = ${revokedAt.toISOString()}::timestamptz WHERE thread_id = ${threadId} AND user_id = ${trulyRevoked}`);
    await tx.execute(sql`ALTER TABLE "message_thread_participants" ENABLE TRIGGER "message_thread_participants_access_immutable"`);
  });
  assert.equal((await seatOf(wronglyFrozen)).accessEndedReason, "access_absent", "the pre-fix state is in place");

  // The reconciliation, exactly as it ships, in one transaction like the migrator.
  await db.transaction(async (tx) => {
    for (const st of forwardStatements(RECONCILE_TAG)) await tx.execute(sql.raw(st));
  });

  const restored = await seatOf(wronglyFrozen);
  assert.equal(restored.accessEndedAt, null, "the absent-frozen seat is cleared");
  assert.equal(restored.accessEndedReason, null);
  assert.equal(restored.visibilityCutoffAt, null);
  const kept = await seatOf(trulyRevoked);
  assert.equal(kept.accessEndedReason, "access_revoked", "a proven end is untouched");
  assert.equal(kept.visibilityCutoffAt?.getTime(), revokedAt.getTime());

  // The trigger is back, and an absence can no longer be recorded at all.
  const trig: any = await db.execute(sql`SELECT tgenabled FROM pg_trigger WHERE tgname = 'message_thread_participants_access_immutable'`);
  assert.equal((Array.isArray(trig) ? trig : trig.rows ?? [])[0].tgenabled, "O");
  // drizzle wraps the Postgres error ("Failed query: …") and keeps it as `cause`.
  const refusedWith = (re: RegExp) => (err: any) => {
    const text = `${err?.cause?.message ?? ""} ${err?.message ?? ""}`;
    assert.match(text, re);
    return true;
  };
  await assert.rejects(
    db.execute(sql`UPDATE "message_thread_participants" SET access_ended_at = now(), access_ended_reason = 'access_absent' WHERE thread_id = ${threadId} AND user_id = ${wronglyFrozen}`),
    refusedWith(/message_thread_participants_access_end_ck/),
  );
  await assert.rejects(
    db.execute(sql`UPDATE "message_thread_participants" SET access_ended_at = NULL, access_ended_reason = NULL, visibility_cutoff_at = NULL WHERE thread_id = ${threadId} AND user_id = ${trulyRevoked}`),
    refusedWith(/immutable/),
  );

  // Idempotent: a second run changes nothing.
  await db.transaction(async (tx) => {
    for (const st of forwardStatements(RECONCILE_TAG)) await tx.execute(sql.raw(st));
  });
  assert.equal((await seatOf(trulyRevoked)).visibilityCutoffAt?.getTime(), revokedAt.getTime());

  // End to end: the restored member posts again on the mounted route; the
  // proven end still refuses with its cutoff.
  const Fastify = (await import("fastify")).default;
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  await initKeys();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();
  const post = async (userId: string) =>
    app.inject({
      method: "POST", url: `/api/comms/threads/${threadId}/messages`,
      headers: { authorization: `Bearer ${await signJWT({ sub: userId, role: "TEACHER", tenantId }, "10m")}` },
      payload: { body: "back" },
    });
  const ok = await post(wronglyFrozen);
  assert.equal(ok.statusCode, 201, ok.body);
  const refused = await post(trulyRevoked);
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  await app.close();
  await teardown();
}));

test("the hand-reviewed down file reverses the migration and re-applying it re-derives the frozen seats", { skip: SKIP }, () => withDedicatedDatabase(async (url) => {
  const { provisionTestDatabase, tenants, users, learners, learnerTeachers, messageThreads, messageThreadParticipants } = await import("@aivo/db");
  const { sql, eq } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  // The round-trip drops and re-creates the seat columns: a database of its
  // own, so no parallel suite ever sees the window (see the file note).
  const { db, teardown } = await provisionTestDatabase(url);

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const learnerId = randomUUID();
  // learners.user_id references users.id: each learner gets a real user row.
  const learnerUser = async () => {
    const id = randomUUID();
    await db.insert(users).values({ id, tenantId, email: null, name: "Kid", role: "LEARNER" });
    return id;
  };
  const revokedAt = new Date(Date.now() - 60_000);
  await db.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "P", role: "PARENT" },
    { id: teacherId, tenantId, email: `t-${teacherId.slice(0, 8)}@t.test`, name: "T", role: "TEACHER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: await learnerUser(), name: "Kid", parentId });
  await db.insert(learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "x@t.test", teacherUserId: teacherId, invitedBy: parentId, status: "REVOKED", acceptedAt: new Date(Date.now() - 120_000), revokedAt,
  } as any);
  const threadId = randomUUID();
  await db.insert(messageThreads).values({ id: threadId, tenantId, subject: "care", learnerId, createdByUserId: parentId });
  await db.insert(messageThreadParticipants).values([{ threadId, userId: parentId }, { threadId, userId: teacherId }]);

  const columns = async () => {
    const rows: any = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'message_thread_participants'
        AND column_name IN ('access_ended_at','access_ended_reason','visibility_cutoff_at')`);
    return (Array.isArray(rows) ? rows : rows.rows ?? []).length;
  };
  const triggers = async () => {
    const rows: any = await db.execute(sql`
      SELECT tgname FROM pg_trigger WHERE tgname = 'message_thread_participants_access_immutable'`);
    return (Array.isArray(rows) ? rows : rows.rows ?? []).length;
  };
  assert.equal(await columns(), 3);
  assert.equal(await triggers(), 1);

  // Down, in one transaction like migrate-down.ts.
  await db.transaction(async (tx) => {
    for (const st of downStatements()) await tx.execute(sql.raw(st));
  });
  assert.equal(await columns(), 0, "columns dropped");
  assert.equal(await triggers(), 0, "trigger dropped");

  // Up again, in one transaction like the drizzle migrator: the seat re-freezes.
  await db.transaction(async (tx) => {
    for (const st of forwardStatements()) await tx.execute(sql.raw(st));
  });
  assert.equal(await columns(), 3);
  assert.equal(await triggers(), 1);
  const [seat] = await db.select().from(messageThreadParticipants).where(eq(messageThreadParticipants.userId, teacherId));
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  await teardown();
}));
