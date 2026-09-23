/**
 * GET /api/family/internal/learners/:learnerId/guardians — the canonical
 * guardian roster the web app's child-safety authority check consumes
 * (apps/web/src/server/services/safety/authority.ts canonicalGuardianRoster).
 * C09 cross-slice route in C01's service.
 *
 *  - key gate: 401 without / with a wrong x-internal-key, before any query;
 *  - the roster is the owner plus every seat holder the CANONICAL resolver
 *    (lib/policy.ts resolveGuardianSeat) allows now: ACCEPTED / ACTIVE
 *    parent seats and ACCEPTED unexpired guardian grants; PENDING, REVOKED,
 *    SUSPENDED, time-expired rows, non-guardian grants and a user whose two
 *    stores conflict (ACCEPTED grant beside a REVOKED seat) are NOT guardians;
 *  - ids only — no name, no email;
 *  - an unknown learner, a learner of another tenant and a non-uuid id are
 *    404 (not `[]`): "not my learner" is not "no guardians"; the web side
 *    reads it as unavailable and fails closed;
 *  - the body parses under the exact rule the web client applies.
 *
 * Skipped without DATABASE_URL (repo pattern).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const KEY = "c09-internal-test-key";
const ROUTE = (learnerId: string, tenantId: string) =>
  `/api/family/internal/learners/${learnerId}/guardians?tenantId=${encodeURIComponent(tenantId)}`;

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { registerInternalGuardianRoutes } = await import("../src/routes/internal-guardians.js");
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerInternalGuardianRoutes(app);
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

/** The parse rule apps/web applies to this endpoint's body (authority.ts). */
function webParses(body: unknown): body is { guardianIds: string[] } {
  const b = body as { guardianIds?: unknown } | null;
  return !!b && Array.isArray(b.guardianIds) && b.guardianIds.every((id) => typeof id === "string");
}

test("internal guardians: 401 without or with a wrong key, before any query", async () => {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const { registerInternalGuardianRoutes } = await import("../src/routes/internal-guardians.js");
  const app = Fastify({ logger: false });
  (app as any).db = {
    transaction() {
      throw new Error("no query should run on a refused request");
    },
    select() {
      throw new Error("no query should run on a refused request");
    },
  };
  await registerInternalGuardianRoutes(app);
  await app.ready();
  try {
    const learnerId = "11111111-1111-4111-8111-111111111111";
    const tenantId = "22222222-2222-4222-8222-222222222222";
    const none = await app.inject({ method: "GET", url: ROUTE(learnerId, tenantId) });
    assert.equal(none.statusCode, 401);
    const wrong = await app.inject({ method: "GET", url: ROUTE(learnerId, tenantId), headers: { "x-internal-key": "nope" } });
    assert.equal(wrong.statusCode, 401);
    assert.deepEqual(wrong.json(), { error: "Unauthorized" });
  } finally {
    await app.close();
  }
});

test(
  "internal guardians: owner + canonical seat holders, ids only; tombstoned / pending / conflicting / non-guardian rows are not guardians",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenants, users, learners, learnerParents, learnerAccessGrants } = await import("@aivo/db");

    const [tA] = await db.insert(tenants).values({ name: uniq("c09-a"), type: "B2C_FAMILY" } as any).returning();
    const [tB] = await db.insert(tenants).values({ name: uniq("c09-b"), type: "B2C_FAMILY" } as any).returning();
    const mkUser = async (tenantId: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId, name, role: "PARENT", email: `${uniq(name)}@test.local`, emailVerified: true } as any)
        .returning();
      return u as { id: string; email: string; name: string };
    };
    const owner = await mkUser(tA.id, "c09-owner");
    const kidUser = await mkUser(tA.id, "c09-kid");
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tA.id, userId: kidUser.id, parentId: owner.id, name: "Roster Kid" } as any)
      .returning();

    const seat = async (u: { id: string; email: string }, status: string, expiresAt: Date | null = null) =>
      db.insert(learnerParents).values({
        tenantId: tA.id,
        learnerId: learner.id,
        userId: u.id,
        parentEmail: u.email,
        isPrimary: false,
        source: "family_invitation",
        status,
        invitedBy: owner.id,
        acceptedAt: new Date(),
        expiresAt,
        ...(status === "REVOKED" ? { revokedAt: new Date() } : {}),
      } as any);
    const grant = async (u: { id: string }, relationship: string, status: string, expiresAt: Date | null = null) =>
      db.insert(learnerAccessGrants).values({
        tenantId: tA.id,
        learnerId: learner.id,
        grantedBy: owner.id,
        userId: u.id,
        relationship,
        invitationSource: "parent_invited",
        status,
        expiresAt,
        ...(status === "REVOKED" ? { revokedAt: new Date(), revokedBy: owner.id } : {}),
        ...(status === "SUSPENDED" ? { suspendedAt: new Date() } : {}),
      } as any);

    const seatAccepted = await mkUser(tA.id, "c09-seat-accepted");
    const seatActive = await mkUser(tA.id, "c09-seat-active");
    const grantAccepted = await mkUser(tA.id, "c09-grant-accepted");
    const seatPending = await mkUser(tA.id, "c09-seat-pending");
    const seatRevoked = await mkUser(tA.id, "c09-seat-revoked");
    const grantExpired = await mkUser(tA.id, "c09-grant-expired");
    const grantSuspended = await mkUser(tA.id, "c09-grant-suspended");
    const caregiver = await mkUser(tA.id, "c09-caregiver");
    const conflicting = await mkUser(tA.id, "c09-conflict");
    const seatExpiredStatus = await mkUser(tA.id, "c09-seat-expired-status");
    const seatPastInviteTtl = await mkUser(tA.id, "c09-seat-past-invite-ttl");

    await seat(seatAccepted, "ACCEPTED");
    await seat(seatActive, "ACTIVE");
    await grant(grantAccepted, "guardian", "ACCEPTED");
    await seat(seatPending, "PENDING");
    await seat(seatRevoked, "REVOKED");
    // Seat expiry is a STATUS in canonical policy (resolveGuardianSeat):
    // an EXPIRED seat is a tombstone and leaves the roster.
    await seat(seatExpiredStatus, "EXPIRED");
    // `learner_parents.expires_at` is the INVITE TTL, which survives
    // acceptance (family-svc reads it only on the accept path; comms-svc
    // messaging-authority documents the same). An ACCEPTED seat whose old
    // invite TTL has passed is therefore still a current guardian under
    // canonical policy — the roster must follow the resolver, not re-read the
    // TTL as an access expiry (that would deny every real co-parent once
    // their invite link aged out).
    await seat(seatPastInviteTtl, "ACCEPTED", new Date(Date.now() - 60_000));
    await grant(grantExpired, "guardian", "ACCEPTED", new Date(Date.now() - 60_000)); // live status, past expiry
    await grant(grantSuspended, "guardian", "SUSPENDED");
    await grant(caregiver, "caregiver", "ACCEPTED"); // a caregiver is not a guardian
    await grant(conflicting, "guardian", "ACCEPTED");
    await seat(conflicting, "REVOKED"); // the two stores disagree → denied (policy.ts resolveGuardianSeat)

    const res = await app.inject({ method: "GET", url: ROUTE(learner.id, tA.id), headers: { "x-internal-key": KEY } });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json();
    assert.ok(webParses(body), "the body must parse under the web client's rule");
    assert.deepEqual(Object.keys(body), ["guardianIds"]);
    assert.deepEqual(
      [...body.guardianIds].sort(),
      [owner.id, seatAccepted.id, seatActive.id, grantAccepted.id, seatPastInviteTtl.id].sort(),
    );
    for (const excluded of [seatPending, seatRevoked, seatExpiredStatus, grantExpired, grantSuspended, caregiver, conflicting]) {
      assert.ok(!body.guardianIds.includes(excluded.id), `${excluded.name} must not be a current guardian`);
    }
    // The roster is exactly what the canonical resolver decides for each
    // candidate — including the seat-time-expiry question, which canonical
    // policy answers by status alone today (verify-2 F-2 wording).
    const { resolveGuardianSeat } = await import("../src/lib/policy.js");
    for (const u of [seatPastInviteTtl, seatExpiredStatus, seatAccepted]) {
      const decision = await resolveGuardianSeat(db, { sub: u.id, tenantId: tA.id }, learner.id);
      assert.equal(body.guardianIds.includes(u.id), decision.allow, `${u.name}: roster must follow resolveGuardianSeat`);
    }
    assert.equal((await resolveGuardianSeat(db, { sub: seatPastInviteTtl.id, tenantId: tA.id }, learner.id)).allow, true);
    assert.equal(
      (await resolveGuardianSeat(db, { sub: seatExpiredStatus.id, tenantId: tA.id }, learner.id)).reason,
      "policy.denied_status_expired",
    );
    // Ids only: no name, no email of anyone leaves the service.
    assert.ok(!res.payload.includes("@test.local"));
    assert.ok(!res.payload.includes("Roster Kid"));
    assert.ok(!res.payload.includes("c09-owner"));

    // A learner with only its owner answers [owner] — never [] — and the owner is always current.
    const ownerOnlyKid = await mkUser(tA.id, "c09-kid-2");
    const [lonely] = await db
      .insert(learners)
      .values({ tenantId: tA.id, userId: ownerOnlyKid.id, parentId: owner.id, name: "Only Owner" } as any)
      .returning();
    const lonelyRes = await app.inject({ method: "GET", url: ROUTE(lonely.id, tA.id), headers: { "x-internal-key": KEY } });
    assert.equal(lonelyRes.statusCode, 200);
    assert.deepEqual(lonelyRes.json(), { guardianIds: [owner.id] });

    // Revocation is visible on the NEXT read: the roster is current, not cached.
    const { eq } = await import("drizzle-orm");
    await db
      .update(learnerParents)
      .set({ status: "REVOKED", revokedAt: new Date() })
      .where(eq(learnerParents.userId, seatAccepted.id));
    const after = await app.inject({ method: "GET", url: ROUTE(learner.id, tA.id), headers: { "x-internal-key": KEY } });
    assert.equal(after.statusCode, 200);
    assert.ok(!after.json().guardianIds.includes(seatAccepted.id), "a revoked seat leaves the roster immediately");

    // Unknown learner / other tenant / non-uuid → 404, NOT an empty roster.
    const unknown = await app.inject({
      method: "GET",
      url: ROUTE("33333333-3333-4333-8333-333333333333", tA.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(unknown.statusCode, 404);
    assert.ok(!webParses(unknown.json()), "a 404 body must not parse as a roster");
    const otherTenant = await app.inject({ method: "GET", url: ROUTE(learner.id, tB.id), headers: { "x-internal-key": KEY } });
    assert.equal(otherTenant.statusCode, 404);
    const notUuid = await app.inject({ method: "GET", url: ROUTE("liam", tA.id), headers: { "x-internal-key": KEY } });
    assert.equal(notUuid.statusCode, 404);
    const notUuidTenant = await app.inject({ method: "GET", url: ROUTE(learner.id, "tenant-demo"), headers: { "x-internal-key": KEY } });
    assert.equal(notUuidTenant.statusCode, 404);
  },
);
