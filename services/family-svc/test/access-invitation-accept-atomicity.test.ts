/**
 * Access-invitation acceptance atomicity — real Postgres.
 *
 * Deploy — Staging #926 (fixture lane) failed the collaboration acceptance
 * journeys with HTTP 500 on POST /api/access/invitations/:id/accept. Root
 * cause: the route checked `status === "PENDING"` on an UNLOCKED read, then
 * `acceptAccessInvitation` inserted the grant and consumed the invitation
 * without re-validating inside its transaction. Two accepts of one invitation
 * (a retried click, a concurrent tab, the /api/access endpoint racing the
 * collaboration accept-invite handler on the same token) both passed the
 * check; the second grant insert then violated the partial unique index
 * `uniq_lag_active_relationship` and surfaced as an unhandled 23505 — a 500
 * for an invitation that was, in truth, already accepted.
 *
 * The fix re-reads the invitation `FOR UPDATE` inside the grant transaction
 * and re-validates it there, so exactly one authorized PENDING invitation
 * produces exactly one grant and every other outcome is a typed conflict the
 * route renders as 409/410. This suite proves that against a real database
 * (row locks and partial unique indexes are the whole point — PGlite's single
 * connection cannot exhibit the race):
 *
 *   1. concurrent accepts of ONE invitation → exactly one 201, one 409,
 *      exactly one grant; the helper itself serialises two callers holding
 *      the SAME stale PENDING snapshot (bypassing the route pre-check)
 *   2. replay after commit → 409, grant count unchanged
 *   3. acceptance vs revocation: a cancel that lands first → 409, no grant
 *   4. expired invitation → 410, no grant
 *   5. wrong recipient → 403, no grant
 *   6. a second invitation for a relationship the user already holds → 409
 *      (duplicate grant), never a 500
 *   7. rollback: a failure inside the transaction leaves no grant, no
 *      permission rows, no status history, and the invitation PENDING with
 *      its token hash intact
 *   8. committed success with a lost response: the durable state (grant,
 *      permissions, status history, invitation.grantId, ACCEPTED status)
 *      reads back for the recipient and the parent, scoped to THIS
 *      invitation's grant id rather than any older record
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1 without one.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { US_FAMILY_OFFER_2026_08 } from "@aivo/billing-entitlements";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessGrantRoutes(app);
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

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

async function setupFamily(db: any) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("atom"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string, emailVerified = true, email?: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: email ?? `${uniq(name)}@test.local`,
        emailVerified,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "atom-parent");
  const learnerUser = await mkUser("LEARNER", "atom-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Atomic Kid" } as any)
    .returning();
  // RT-05: invitation issuance now reserves a seat under the per-learner
  // entitlement — the fixture learner needs a paid plan (Premium: 2 caregiver
  // seats) for the caregiver invitations these scenarios issue.
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: US_FAMILY_OFFER_2026_08,
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  const parentJwt = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenantId: t.id, parent, parentJwt, learner, mkUser };
}

/** Parent issues a caregiver invitation through the real route; returns id + raw token. */
async function issueCaregiverInvite(app: any, parentJwt: string, learnerId: string, email: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/access/learner/${learnerId}/invite/caregiver`,
    headers: { authorization: `Bearer ${parentJwt}` },
    payload: { email },
  });
  assert.equal(res.statusCode, 201, res.body);
  const body = res.json() as { id: string; token: string; status: string };
  assert.equal(body.status, "PENDING");
  return body;
}

async function grantsFor(db: any, learnerId: string, userId: string) {
  const { learnerAccessGrants } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(learnerAccessGrants)
    .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.userId, userId)));
}

async function invitationById(db: any, id: string) {
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(accessInvitations).where(eq(accessInvitations.id, id));
  return row;
}

function accept(app: any, id: string, jwt: string, token?: string) {
  return app.inject({
    method: "POST",
    url: `/api/access/invitations/${id}/accept`,
    headers: { authorization: `Bearer ${jwt}` },
    payload: token ? { token } : {},
  });
}

test(
  "1. concurrent accepts of one invitation: exactly one 201, one 409, one grant — never a 23505 500",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
    const inviteeEmail = `${uniq("cg")}@test.local`;
    const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
    const invitee = await mkUser("CAREGIVER", "atom-cg", true, inviteeEmail);
    const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });

    // Two simultaneous token accepts (the E2E journey's retried click).
    const [a, b] = await Promise.all([
      accept(app, created.id, inviteeJwt, created.token),
      accept(app, created.id, inviteeJwt, created.token),
    ]);
    const statuses = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(statuses, [201, 409], `expected one 201 + one 409, got ${a.statusCode}/${b.statusCode}: ${a.body} | ${b.body}`);
    const winner = a.statusCode === 201 ? a : b;
    const loser = a.statusCode === 201 ? b : a;
    assert.equal((winner.json() as any).invitationId, created.id, "201 must name the invitation it consumed");
    assert.match(String((loser.json() as any).error), /already accepted/i);

    const grants = await grantsFor(db, learner.id, invitee.id);
    assert.equal(grants.length, 1, "exactly one grant may exist for one invitation");
    assert.equal(grants[0].status, "ACCEPTED");
    const inv = await invitationById(db, created.id);
    assert.equal(inv.status, "ACCEPTED");
    assert.equal(inv.grantId, grants[0].id, "invitation.grantId must bind to the one grant");
    assert.equal(inv.tokenHash, null, "single-use token hash must be cleared");
  },
);

test(
  "1b. the helper itself serialises two callers holding the SAME stale PENDING snapshot",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { acceptAccessInvitation } = await import("../src/routes/access-grants.js");
    const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
    const inviteeEmail = `${uniq("cg-direct")}@test.local`;
    const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
    const invitee = await mkUser("CAREGIVER", "atom-cg-direct", true, inviteeEmail);
    void tenantId;

    // Both callers read the row BEFORE either accepts — exactly the window the
    // route-level PENDING check leaves open.
    const snapshot = await invitationById(db, created.id);
    assert.equal(snapshot.status, "PENDING");
    const [r1, r2] = await Promise.all([
      acceptAccessInvitation(db, snapshot, invitee.id),
      acceptAccessInvitation(db, snapshot, invitee.id),
    ]);
    const results = [r1, r2];
    const wins = results.filter((r) => r.ok);
    const conflicts = results.filter((r) => !r.ok);
    assert.equal(wins.length, 1, `exactly one winner, got ${JSON.stringify(results)}`);
    assert.equal(conflicts.length, 1);
    const conflict = conflicts[0] as { ok: false; reason: string; status?: string };
    assert.equal(conflict.reason, "not_pending", "the loser re-reads the consumed row under the lock");
    assert.equal(conflict.status, "ACCEPTED");
    const grants = await grantsFor(db, learner.id, invitee.id);
    assert.equal(grants.length, 1);
  },
);

test("2. replay after commit is 409 and leaves the grant count unchanged", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-replay")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-replay", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });

  const first = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(first.statusCode, 201, first.body);
  // ID-based replay with the ORIGINAL token (the E2E journey's replay step).
  const replay = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(replay.statusCode, 409, replay.body);
  assert.equal((replay.json() as any).code, "policy.denied_already_consumed");
  // Token-less replay too.
  const replay2 = await accept(app, created.id, inviteeJwt);
  assert.equal(replay2.statusCode, 409, replay2.body);
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 1);
});

test("3. a cancel that lands first makes the accept a 409 with no grant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-revoked")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-revoked", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });

  const cancel = await app.inject({
    method: "DELETE",
    url: `/api/access/invitations/${created.id}`,
    headers: { authorization: `Bearer ${parentJwt}` },
  });
  assert.equal(cancel.statusCode, 200, cancel.body);

  const res = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0, "a revoked invitation must never create a grant");
  const inv = await invitationById(db, created.id);
  assert.equal(inv.status, "CANCELLED");
  assert.equal(inv.grantId, null);
});

test("3b. under the lock, a cancel racing the accept still yields one outcome and no grant on the cancelled path", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { acceptAccessInvitation } = await import("../src/routes/access-grants.js");
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-race")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-race", true, inviteeEmail);
  const snapshot = await invitationById(db, created.id);

  // Simulate the cancel committing after the caller's stale read but before
  // the locked claim — the helper must decide from the LOCKED row.
  await db
    .update(accessInvitations)
    .set({ status: "CANCELLED", cancelledAt: new Date(), tokenHash: null, updatedAt: new Date() })
    .where(eq(accessInvitations.id, created.id));
  const result = await acceptAccessInvitation(db, snapshot, invitee.id);
  assert.equal(result.ok, false);
  assert.equal((result as any).reason, "not_pending");
  assert.equal((result as any).status, "CANCELLED");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
});

test("4. an expired invitation is 410 and creates no grant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-expired")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-expired", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });
  await db
    .update(accessInvitations)
    .set({ expiresAt: new Date(Date.now() - 60_000) })
    .where(eq(accessInvitations.id, created.id));

  const res = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(res.statusCode, 410, res.body);
  assert.equal((res.json() as any).code, "policy.denied_status_expired");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
  assert.equal((await invitationById(db, created.id)).status, "EXPIRED");

  // And the helper's own locked check refuses an expired-but-still-PENDING row
  // (the window between the route's sweep and the claim).
  const { acceptAccessInvitation } = await import("../src/routes/access-grants.js");
  const created2 = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-expired2")}@test.local`);
  await db
    .update(accessInvitations)
    .set({ expiresAt: new Date(Date.now() - 60_000) })
    .where(eq(accessInvitations.id, created2.id));
  const stale = await invitationById(db, created2.id);
  const direct = await acceptAccessInvitation(db, stale, invitee.id);
  assert.deepEqual(direct, { ok: false, reason: "expired" });
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
});

test("5. the wrong recipient is 403 and creates no grant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-intended")}@test.local`);
  const stranger = await mkUser("CAREGIVER", "atom-stranger");
  const strangerJwt = await tokenFor({ sub: stranger.id, tenantId, role: "CAREGIVER", email: stranger.email });

  // With the token but a different verified email → the token path refuses.
  const withToken = await accept(app, created.id, strangerJwt, created.token);
  assert.equal(withToken.statusCode, 403, withToken.body);
  // Without the token → email mismatch refuses.
  const without = await accept(app, created.id, strangerJwt);
  assert.equal(without.statusCode, 403, without.body);
  assert.equal((await grantsFor(db, learner.id, stranger.id)).length, 0);
  const inv = await invitationById(db, created.id);
  assert.equal(inv.status, "PENDING", "a refused accept must not consume the invitation");
  assert.equal(inv.tokenHash, hashToken(created.token));
});

test("6. a second invitation for an already-granted relationship is 409 (duplicate grant), not 500", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-dup")}@test.local`;
  const first = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const second = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-dup", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });

  const ok = await accept(app, first.id, inviteeJwt, first.token);
  assert.equal(ok.statusCode, 201, ok.body);
  const dup = await accept(app, second.id, inviteeJwt, second.token);
  assert.equal(dup.statusCode, 409, `uniq_lag_active_relationship must surface as 409, got ${dup.statusCode}: ${dup.body}`);
  assert.equal((dup.json() as any).code, "policy.denied_duplicate_grant");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 1, "still exactly one active grant");
  // The second invitation was NOT consumed by the failed attempt (rolled back).
  const inv2 = await invitationById(db, second.id);
  assert.equal(inv2.status, "PENDING");
  assert.equal(inv2.grantId, null);
});

test("7. a failure inside the grant transaction rolls back everything and leaves the invitation claimable", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { acceptAccessInvitation } = await import("../src/routes/access-grants.js");
  const { accessInvitations, accessGrantPermissions, relationshipStatusHistory } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-rollback")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-rollback", true, inviteeEmail);

  // Force a failure AFTER the grant insert but BEFORE commit: a permission key
  // longer than access_grant_permissions.permission_key varchar(96).
  const tooLong = "x".repeat(200);
  await db
    .update(accessInvitations)
    .set({ permissions: [tooLong] })
    .where(eq(accessInvitations.id, created.id));
  const row = await invitationById(db, created.id);
  // drizzle wraps the Postgres error ("Failed query: …") and keeps the driver
  // error as `cause`; string_data_right_truncation is SQLSTATE 22001.
  await assert.rejects(
    () => acceptAccessInvitation(db, row, invitee.id),
    (err: unknown) => {
      const e = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
      const code = e.cause?.code ?? e.code;
      const text = `${e.cause?.message ?? ""} ${e.message ?? ""}`;
      return code === "22001" || /value too long/i.test(text);
    },
  );

  const grants = await grantsFor(db, learner.id, invitee.id);
  assert.equal(grants.length, 0, "rolled back: no grant");
  const after = await invitationById(db, created.id);
  assert.equal(after.status, "PENDING", "rolled back: invitation still PENDING");
  assert.equal(after.tokenHash, hashToken(created.token), "rolled back: token hash intact");
  assert.equal(after.grantId, null);
  const perms = await db.select().from(accessGrantPermissions).where(eq(accessGrantPermissions.grantId, after.id));
  assert.equal(perms.length, 0);
  const history = await db
    .select()
    .from(relationshipStatusHistory)
    .where(eq(relationshipStatusHistory.tenantId, row.tenantId));
  assert.ok(!history.some((h: any) => h.actorUserId === invitee.id), "rolled back: no status history for this accepter");
});

test("8. a committed acceptance whose response was lost reads back durably, scoped to THIS invitation's grant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { accessGrantPermissions, relationshipStatusHistory, learnerAccessGrants } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);

  // An OLDER accepted caregiver grant for a different user must not be
  // mistaken for the current lease's outcome.
  const oldEmail = `${uniq("cg-old")}@test.local`;
  const older = await issueCaregiverInvite(app, parentJwt, learner.id, oldEmail);
  const olderUser = await mkUser("CAREGIVER", "atom-cg-old", true, oldEmail);
  const olderJwt = await tokenFor({ sub: olderUser.id, tenantId, role: "CAREGIVER", email: olderUser.email });
  assert.equal((await accept(app, older.id, olderJwt, older.token)).statusCode, 201);

  const inviteeEmail = `${uniq("cg-lost")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-lost", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });

  // The accept commits; pretend the client never saw the 201.
  const res = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(res.statusCode, 201, res.body);

  // Recipient-side resolution WITHOUT accepting again: the all-status feed
  // names THIS invitation as ACCEPTED (the lost-success recovery contract).
  const mine = await app.inject({
    method: "GET",
    url: "/api/access/invitations/me?status=all",
    headers: { authorization: `Bearer ${inviteeJwt}` },
  });
  assert.equal(mine.statusCode, 200, mine.body);
  const exact = (mine.json() as any).invitations.find((i: any) => i.id === created.id);
  assert.ok(exact, "the recipient must be able to resolve the exact invitation");
  assert.equal(exact.status, "ACCEPTED");
  assert.equal(exact.tokenHash, undefined, "never leak the hash");

  // Durable grant read-back bound to the invitation, not the older record.
  const inv = await invitationById(db, created.id);
  assert.equal(inv.status, "ACCEPTED");
  assert.ok(inv.grantId);
  const [grant] = await db.select().from(learnerAccessGrants).where(eq(learnerAccessGrants.id, inv.grantId));
  assert.equal(grant.userId, invitee.id);
  assert.equal(grant.status, "ACCEPTED");
  assert.equal(grant.relationship, "caregiver");
  const perms = await db.select().from(accessGrantPermissions).where(eq(accessGrantPermissions.grantId, grant.id));
  assert.ok(perms.length > 0, "permission rows must exist for the committed grant");
  const history = await db.select().from(relationshipStatusHistory).where(eq(relationshipStatusHistory.grantId, grant.id));
  assert.equal(history.length, 1);
  assert.equal(history[0].toStatus, "ACCEPTED");
  assert.equal(history[0].actorUserId, invitee.id);

  // Parent-side: exactly ONE accepted caregiver grant for THIS user; the
  // older user's grant is a separate row and is not counted against it.
  const parentGrants = await app.inject({
    method: "GET",
    url: `/api/access/learner/${learner.id}/grants`,
    headers: { authorization: `Bearer ${parentJwt}` },
  });
  assert.equal(parentGrants.statusCode, 200, parentGrants.body);
  const rows = (parentGrants.json() as any).grants as any[];
  assert.equal(rows.filter((g) => g.userId === invitee.id && g.status === "ACCEPTED").length, 1);
  assert.equal(rows.filter((g) => g.userId === olderUser.id && g.status === "ACCEPTED").length, 1);
});

test("9. the recipient resolves the EXACT invitation from its link after consumption; strangers see 404", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-resolve")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-resolve", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });
  const stranger = await mkUser("CAREGIVER", "atom-resolve-stranger");
  const strangerJwt = await tokenFor({ sub: stranger.id, tenantId, role: "CAREGIVER", email: stranger.email });
  const resolve = (jwt: string, token: string) =>
    app.inject({ method: "POST", url: "/api/access/invitations/resolve", headers: { authorization: `Bearer ${jwt}` }, payload: { token } });

  // Live token: PENDING, matched by the live hash.
  const pending = await resolve(inviteeJwt, created.token);
  assert.equal(pending.statusCode, 200, pending.body);
  assert.equal((pending.json() as any).invitation.id, created.id);
  assert.equal((pending.json() as any).invitation.status, "PENDING");
  assert.equal((pending.json() as any).invitation.matchedBy, "token");
  assert.equal((pending.json() as any).grant, null);
  assert.equal((pending.json() as any).invitation.tokenHash, undefined, "never leak a hash");

  // Accept (the response is "lost"); the consumed link still names THIS invitation.
  assert.equal((await accept(app, created.id, inviteeJwt, created.token)).statusCode, 201);
  const after = await invitationById(db, created.id);
  assert.equal(after.tokenHash, null, "single-use hash cleared");
  assert.equal(after.consumedTokenHash, hashToken(created.token), "consumed fingerprint recorded");
  const resolved = await resolve(inviteeJwt, created.token);
  assert.equal(resolved.statusCode, 200, resolved.body);
  const body = resolved.json() as any;
  assert.equal(body.invitation.id, created.id);
  assert.equal(body.invitation.status, "ACCEPTED");
  assert.equal(body.invitation.matchedBy, "consumed_token");
  assert.ok(body.invitation.acceptedAt);
  assert.equal(body.grant?.id, after.grantId, "the resolver binds the invitation to ITS grant");
  assert.equal(body.grant?.status, "ACCEPTED");
  assert.equal(body.grant?.learnerId, learner.id);
  // Resolving never accepts: still exactly one grant, and a replay is still 409.
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 1);
  assert.equal((await accept(app, created.id, inviteeJwt, created.token)).statusCode, 409);

  // A stranger (not the recipient) sees the same 404 an unknown token gets.
  assert.equal((await resolve(strangerJwt, created.token)).statusCode, 404);
  assert.equal((await resolve(inviteeJwt, "not-a-real-token")).statusCode, 404);
  // Unauthenticated callers never reach the lookup.
  const anon = await app.inject({ method: "POST", url: "/api/access/invitations/resolve", payload: { token: created.token } });
  assert.ok(anon.statusCode === 401 || anon.statusCode === 403, `anonymous resolve must be refused, got ${anon.statusCode}`);
});

test("10. a cancelled (revoked) link resolves to CANCELLED for its recipient, with no grant and no acceptance", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-resolve-revoked")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-resolve-revoked", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });
  const cancel = await app.inject({ method: "DELETE", url: `/api/access/invitations/${created.id}`, headers: { authorization: `Bearer ${parentJwt}` } });
  assert.equal(cancel.statusCode, 200, cancel.body);
  const row = await invitationById(db, created.id);
  assert.equal(row.status, "CANCELLED");
  assert.equal(row.tokenHash, null);
  assert.equal(row.consumedTokenHash, hashToken(created.token));

  const resolved = await app.inject({ method: "POST", url: "/api/access/invitations/resolve", headers: { authorization: `Bearer ${inviteeJwt}` }, payload: { token: created.token } });
  assert.equal(resolved.statusCode, 200, resolved.body);
  assert.equal((resolved.json() as any).invitation.id, created.id);
  assert.equal((resolved.json() as any).invitation.status, "CANCELLED");
  assert.equal((resolved.json() as any).grant, null);
  // The real acceptance endpoint still refuses it and no grant appears.
  assert.equal((await accept(app, created.id, inviteeJwt, created.token)).statusCode, 409);
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
});

test("12. a PENDING invitation resolves for its recipient BEFORE acceptance: 200, matchedBy token, grant null", { skip: SKIP }, async () => {
  // Deploy — Staging #928: the accept page's first read of a fresh link is
  // exactly this call (the identity preview answers 403 for collaboration
  // tokens by design, so /resolve is the ONLY source of the invitation id
  // the accept CTA needs). A 500 here strands the recipient on the legacy
  // accept path. Tests 9–11 resolve consumed rows; this one resolves the
  // live, unconsumed row through the response schema.
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-pending")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-pending", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });
  const resolved = await app.inject({ method: "POST", url: "/api/access/invitations/resolve", headers: { authorization: `Bearer ${inviteeJwt}` }, payload: { token: created.token } });
  assert.equal(resolved.statusCode, 200, resolved.body);
  const body = resolved.json() as any;
  assert.equal(body.invitation.id, created.id);
  assert.equal(body.invitation.status, "PENDING");
  assert.equal(body.invitation.matchedBy, "token");
  assert.equal(body.invitation.grantId, null);
  assert.equal(body.invitation.acceptedAt, null);
  assert.equal(body.grant, null);
  assert.equal(body.invitation.tokenHash, undefined, "the live hash never leaves the service");
});

test("11. grantId is on the WIRE of the parent's invitation list: null before acceptance, the grant id after", { skip: SKIP }, async () => {
  // Load-bearing for the staging fixture controller's lease hygiene, which
  // binds each accepted E2E invitation to the grant it produced through this
  // exact response. A sanitizer or response-schema change that drops the key
  // must fail here, not silently turn hygiene into a no-op.
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const inviteeEmail = `${uniq("cg-wire")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, inviteeEmail);
  const invitee = await mkUser("CAREGIVER", "atom-cg-wire", true, inviteeEmail);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email: invitee.email });
  const listForLearner = async () => {
    const res = await app.inject({ method: "GET", url: `/api/access/learner/${learner.id}/invitations`, headers: { authorization: `Bearer ${parentJwt}` } });
    assert.equal(res.statusCode, 200, res.body);
    return (res.json() as any).invitations.find((i: any) => i.id === created.id);
  };
  const before = await listForLearner();
  assert.ok(before, "the parent lists the invitation");
  assert.ok("grantId" in before, "grantId must be present on the wire even before acceptance");
  assert.equal(before.grantId, null);
  assert.equal(before.tokenHash, undefined);

  const accepted = await accept(app, created.id, inviteeJwt, created.token);
  assert.equal(accepted.statusCode, 201, accepted.body);
  const after = await listForLearner();
  assert.equal(after.status, "ACCEPTED");
  assert.equal(after.grantId, (accepted.json() as any).grantId, "the listed grantId is the grant the acceptance created");
  // Same key on the recipient's own feed and on the resolve receipt.
  const mine = await app.inject({ method: "GET", url: "/api/access/invitations/me?status=all", headers: { authorization: `Bearer ${inviteeJwt}` } });
  assert.equal((mine.json() as any).invitations.find((i: any) => i.id === created.id)?.grantId, after.grantId);
  const resolved = await app.inject({ method: "POST", url: "/api/access/invitations/resolve", headers: { authorization: `Bearer ${inviteeJwt}` }, payload: { token: created.token } });
  assert.equal(resolved.statusCode, 200, resolved.body);
  assert.equal((resolved.json() as any).invitation.grantId, after.grantId, "the resolve receipt carries the same grantId on the wire");
});
