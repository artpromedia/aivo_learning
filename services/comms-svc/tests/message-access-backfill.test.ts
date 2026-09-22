/**
 * C02 — migration 0284's backfill and rollback, on synthetic legacy seats.
 *
 * Seats that existed BEFORE the cutoff columns were introduced are the
 * "legacy membership" the audit warned about: a former teacher whose
 * relationship the ledger already shows as ended, still holding a live-looking
 * seat. The backfill freezes exactly those seats, derives the cutoff from the
 * ledger's own end timestamp, withholds when there is none, and leaves live,
 * suspended and learner-less seats alone. The down file removes what the
 * migration added and re-applying the migration re-derives it.
 *
 * The backfill statement is read from the migration file itself (the last
 * statement after the final breakpoint) so this proves the SQL that ships,
 * not a copy. Skipped without DATABASE_URL, like the other DB-backed suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = !process.env.DATABASE_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const TAG = "0284_c02_message_participant_access_cutoff";
const DRIZZLE = path.resolve(here, "..", "..", "..", "packages", "db", "drizzle");

function forwardStatements(): string[] {
  // Breakpoints sit at line ends (`…;--> statement-breakpoint`), as the
  // drizzle migrator splits them.
  return fs
    .readFileSync(path.join(DRIZZLE, `${TAG}.sql`), "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
/** A statement with its leading `--` comment lines removed. */
const body = (st: string) => st.replace(/^(--.*\n)+/, "").trim();
function downStatements(): string[] {
  // The down file carries no dollar-quoted bodies; a semicolon split is exact.
  return fs
    .readFileSync(path.join(DRIZZLE, "down", `${TAG}.down.sql`), "utf8")
    .split(/;\s*\n/)
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter((s) => s.length > 0);
}

test("backfill freezes ended legacy seats with the ledger's cutoff, withholds without one, and leaves live / suspended / household seats alone", { skip: SKIP }, async () => {
  const { provisionTestDatabase, tenants, users, learners, learnerTeachers, learnerCaregivers, learnerAccessGrants, caseloadAssignments, messageThreads, messageThreadParticipants } = await import("@aivo/db");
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

  const teacherRow = (teacherUserId: string, patch: Record<string, unknown>) =>
    ({ tenantId, learnerId, teacherEmail: "x@t.test", teacherUserId, invitedBy: parentId, status: "ACCEPTED", ...patch }) as any;
  await db.insert(learnerTeachers).values([
    teacherRow(liveTeacher, {}),
    teacherRow(revokedTeacher, { status: "REVOKED", revokedAt }),
    teacherRow(untimedRevoked, { status: "REMOVED", revokedAt: null }),
    // Legacy ACCEPTED but the ledger tombstoned the same kind (district).
    teacherRow(tombstoned, { source: "district" }),
  ]);
  await db.insert(learnerAccessGrants).values([
    { tenantId, learnerId, grantedBy: parentId, userId: expiredGrantee, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", expiresAt },
    { tenantId, learnerId, grantedBy: parentId, userId: tombstoned, relationship: "district_teacher", invitationSource: "district", status: "REVOKED", revokedAt },
  ] as any);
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
  const members = [parentId, liveTeacher, revokedTeacher, untimedRevoked, expiredGrantee, suspendedCg, absent, tombstoned, endedCaseload];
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
  await expectEnded(revokedTeacher, "access_revoked", revokedAt);
  await expectEnded(untimedRevoked, "access_revoked", null);
  await expectEnded(expiredGrantee, "access_expired", expiresAt);
  await expectEnded(absent, "access_absent", null);
  await expectEnded(tombstoned, "access_revoked", revokedAt);
  await expectEnded(endedCaseload, "access_revoked", endedAt);
  await expectEnded(parentId, "access_absent", null, orphanThread);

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
  await app.close();
  await teardown();
});

test("the hand-reviewed down file reverses the migration and re-applying it re-derives the frozen seats", { skip: SKIP }, async (context) => {
  const { createDb, closeDb, provisionTestDatabase, tenants, users, learners, learnerTeachers, messageThreads, messageThreadParticipants } = await import("@aivo/db");
  const { sql, eq } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const admin = createDb(process.env.DATABASE_URL!);
  const databaseName = `c02_rollback_${randomUUID().replaceAll("-", "")}`;
  let teardown: (() => Promise<void>) | undefined;
  context.after(async () => {
    try {
      await teardown?.();
      await admin.execute(sql.raw(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`));
    } finally {
      await closeDb(admin);
    }
  });
  await admin.execute(sql.raw(`CREATE DATABASE "${databaseName}"`));
  const databaseUrl = new URL(process.env.DATABASE_URL!);
  databaseUrl.pathname = `/${databaseName}`;
  const provisioned = await provisionTestDatabase(databaseUrl.toString());
  const db = provisioned.db;
  teardown = provisioned.teardown;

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
    tenantId, learnerId, teacherEmail: "x@t.test", teacherUserId: teacherId, invitedBy: parentId, status: "REVOKED", revokedAt,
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
});
