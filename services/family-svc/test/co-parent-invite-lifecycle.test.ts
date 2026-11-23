/**
 * Invited co-parent ("Other parent or guardian") lifecycle — route-level
 * tests across the canonical seat surface and the collaboration invite
 * responder:
 *
 *   POST /api/learners/:learnerId/team/parents/invite  (seat-checked create)
 *     → GET  /api/family/collaboration/pending-invites  (role "parent")
 *     → POST /api/family/collaboration/accept-invite    (verified email)
 *       → learner_parents ACCEPTED + userId bound + durable readiness mirror
 *     → POST /api/family/collaboration/decline-invite   → DECLINED
 *   duplicate invite → idempotent short-circuit (no second seat)
 *   accept while already holding a seat → idempotent success, duplicate
 *     invite released (uniq_learner_parents_user_active never trips)
 *   Free plan → the second parent seat is denied (recommends Premium)
 *   legacy /api/family/invite-guardian → reserves the canonical seat and
 *     honors the same limits
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Fixture pattern mirrors learner-team-seats.test.ts
 * (bootstrap ONCE, unique tenants per test).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; teardown: () => Promise<void> } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerGuardianAndPinHelpRoutes } = await import("../src/routes/guardian-and-pin-help.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
  await registerGuardianAndPinHelpRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, teardown: async () => {} };
  return _shared;
}

after(async () => {
  if (_realTeardown) await _realTeardown();
  _shared = null;
  _realTeardown = null;
});

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

/** Create a tenant + primary parent + learner on the given plan. */
async function setupLearner(
  db: any,
  opts: { planId?: "free" | "pro" | "premium" | "enterprise" } = {},
) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("cop"), type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Primary Parent",
      role: "PARENT",
      email: `${uniq("parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Kid",
      role: "LEARNER",
      email: `${uniq("kid")}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();

  const planId = opts.planId ?? "free";
  if (planId !== "free") {
    await db
      .insert(learnerPlanAssignments)
      .values({
        learnerId: learner.id,
        tenantId: t.id,
        accountOwnerId: parent.id,
        planId,
        planVersion: PLAN_CATALOG_VERSION,
        status: "active",
        sponsorshipType: "consumer",
      } as any)
      .returning();
  }

  const token = await tokenFor({
    sub: parent.id,
    tenantId: t.id,
    role: "PARENT",
    email: parent.email,
  });
  return { tenantId: t.id, parentId: parent.id, learnerId: learner.id, token };
}

/** Register the invitee's account (verified email) and mint their token. */
async function registerInvitee(db: any, tenantId: string, email: string) {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({
      tenantId,
      name: "Other Guardian",
      role: "PARENT",
      email,
      emailVerified: true,
    } as any)
    .returning();
  const token = await tokenFor({ sub: u.id, tenantId, role: "PARENT", email });
  return { id: u.id as string, token };
}

function inviteParent(app: any, token: string, learnerId: string, email: string) {
  return app.inject({
    method: "POST",
    url: `/api/learners/${learnerId}/team/parents/invite`,
    headers: { authorization: `Bearer ${token}` },
    payload: { email },
  });
}

async function seatRowFor(db: any, learnerId: string, email: string) {
  const { learnerParents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.parentEmail, email)));
  return row;
}

// ── invite → pending → accept ────────────────────────────────────────────────

test("co-parent invite is listed as pending and accepting binds the seat + mirrors readiness", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenantId, learnerId, token } = await setupLearner(db, { planId: "premium" });
    const email = `${uniq("coparent")}@test.local`.toLowerCase();

    const invited = await inviteParent(app, token, learnerId, email);
    assert.equal(invited.statusCode, 201, invited.body);
    const inviteRow = invited.json();
    assert.equal(inviteRow.status, "PENDING");
    assert.equal(inviteRow.isPrimary, false);

    const invitee = await registerInvitee(db, tenantId, email);

    const pending = await app.inject({
      method: "GET",
      url: "/api/family/collaboration/pending-invites",
      headers: { authorization: `Bearer ${invitee.token}` },
    });
    assert.equal(pending.statusCode, 200, pending.body);
    const invites = pending.json().invites;
    assert.ok(
      invites.some((i: any) => i.role === "parent" && i.learnerId === learnerId),
      `pending-invites must list the parent invite: ${JSON.stringify(invites)}`,
    );

    const accepted = await app.inject({
      method: "POST",
      url: "/api/family/collaboration/accept-invite",
      headers: { authorization: `Bearer ${invitee.token}` },
      payload: {},
    });
    assert.equal(accepted.statusCode, 200, accepted.body);
    assert.ok(
      accepted.json().accepted.some((a: any) => a.role === "parent" && a.learnerId === learnerId),
      accepted.body,
    );

    const seat = await seatRowFor(db, learnerId, email);
    assert.equal(seat.status, "ACCEPTED");
    assert.equal(seat.userId, invitee.id, "the seat binds to the accepting user");
    assert.ok(seat.acceptedAt, "acceptedAt stamped");

    // The legacy members view lists the guardian seat (web/mobile team hub
    // reads this payload) — projected WITHOUT the invite token hash.
    const members = await app.inject({
      method: "GET",
      url: `/api/family/collaboration/${learnerId}/members`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(members.statusCode, 200, members.body);
    const membersJson = members.json() as any;
    const coParentRow = (membersJson.parents ?? []).find((p: any) => p.parentEmail === email);
    assert.ok(coParentRow, `members.parents must list the accepted co-parent: ${members.body}`);
    assert.equal(coParentRow.status, "ACCEPTED");
    assert.equal(coParentRow.isPrimary, false);
    assert.equal(coParentRow.memberType, "parent");
    assert.equal(coParentRow.tokenHash, undefined, "invite token hash must never leave the service");
    assert.ok(membersJson.seats?.parent, "seat summary includes the parent role");

    // The acceptance is mirrored durably for assessment-svc readiness
    // (ADR 0014 D4) — same tx as the status write.
    const { adaptiveEventOutbox } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    const mirrored = await db
      .select({ eventType: adaptiveEventOutbox.eventType })
      .from(adaptiveEventOutbox)
      .where(
        and(
          eq(adaptiveEventOutbox.aggregateId, seat.id),
          eq(adaptiveEventOutbox.eventType, "relationship.accepted"),
        ),
      );
    assert.ok(mirrored.length >= 1, "relationship.accepted enqueued to the outbox");
  } finally {
    await teardown();
  }
});

// ── decline ──────────────────────────────────────────────────────────────────

test("declining a co-parent invite marks the seat DECLINED (released)", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenantId, learnerId, token } = await setupLearner(db, { planId: "premium" });
    const email = `${uniq("decliner")}@test.local`.toLowerCase();

    assert.equal((await inviteParent(app, token, learnerId, email)).statusCode, 201);
    const invitee = await registerInvitee(db, tenantId, email);

    const declined = await app.inject({
      method: "POST",
      url: "/api/family/collaboration/decline-invite",
      headers: { authorization: `Bearer ${invitee.token}` },
      payload: {},
    });
    assert.equal(declined.statusCode, 200, declined.body);
    assert.ok(
      declined.json().declined.some((d: any) => d.role === "parent" && d.learnerId === learnerId),
      declined.body,
    );

    const seat = await seatRowFor(db, learnerId, email);
    assert.equal(seat.status, "DECLINED");
    assert.equal(seat.userId, null, "a declined invite never binds the user");

    // The released seat can be re-invited (a fresh row preserves history).
    const reinvite = await inviteParent(app, token, learnerId, `${uniq("next")}@test.local`);
    assert.equal(reinvite.statusCode, 201, "declined seat no longer occupies the slot");
  } finally {
    await teardown();
  }
});

// ── duplicate invite ─────────────────────────────────────────────────────────

test("re-inviting the same email short-circuits idempotently (no second seat)", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "premium" });
    const email = `${uniq("dup")}@test.local`.toLowerCase();

    const first = await inviteParent(app, token, learnerId, email);
    assert.equal(first.statusCode, 201, first.body);
    const second = await inviteParent(app, token, learnerId, email);
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().idempotent, true);
    assert.equal(second.json().id, first.json().id, "the existing row is returned");

    const { learnerParents } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    const rows = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.parentEmail, email)));
    assert.equal(rows.length, 1, "exactly one seat row for the email");
  } finally {
    await teardown();
  }
});

// ── accept conflict path ─────────────────────────────────────────────────────

test("accepting while already holding an active seat releases the duplicate invite (idempotent success)", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenantId, learnerId, token } = await setupLearner(db, { planId: "premium" });
    const email = `${uniq("held")}@test.local`.toLowerCase();

    assert.equal((await inviteParent(app, token, learnerId, email)).statusCode, 201);
    const invitee = await registerInvitee(db, tenantId, email);

    // The invitee already holds an ACCEPTED seat on this learner (bound out
    // of band) — claiming the pending invite would trip
    // uniq_learner_parents_user_active, so accept must release it instead.
    const { learnerParents } = await import("@aivo/db");
    await db.insert(learnerParents).values({
      tenantId,
      learnerId,
      userId: invitee.id,
      parentEmail: `${uniq("other-address")}@test.local`,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);

    const accepted = await app.inject({
      method: "POST",
      url: "/api/family/collaboration/accept-invite",
      headers: { authorization: `Bearer ${invitee.token}` },
      payload: {},
    });
    assert.equal(accepted.statusCode, 200, accepted.body);
    assert.ok(
      accepted.json().accepted.some((a: any) => a.role === "parent" && a.learnerId === learnerId),
      "idempotent success still reports the parent acceptance",
    );

    const dup = await seatRowFor(db, learnerId, email);
    assert.equal(dup.status, "CANCELLED", "the duplicate invite is released, not claimed");
    assert.equal(dup.userId, null);
  } finally {
    await teardown();
  }
});

// ── Free plan two-parent cap ─────────────────────────────────────────────────

test("Free plan: 2 parents included (1 co-parent allowed); a 3rd parent invite is denied", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "free" });
    const allowed = await inviteParent(app, token, learnerId, `${uniq("free-cop1")}@test.local`);
    assert.equal(allowed.statusCode, 201, allowed.body);
    const denied = await inviteParent(app, token, learnerId, `${uniq("free-cop2")}@test.local`);
    assert.equal(denied.statusCode, 409, denied.body);
    assert.equal(denied.json().recommendedPlanId, null);
  } finally {
    await teardown();
  }
});

// ── legacy guardian route rides the same seat checks ─────────────────────────

test("legacy invite-guardian reserves the canonical seat and honors the plan limit", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    // Premium: the co-parent invite lands as an access invitation AND a
    // PENDING learner_parents seat sharing the same single-use token.
    const premium = await setupLearner(db, { planId: "premium" });
    const email = `${uniq("legacy-cop")}@test.local`.toLowerCase();
    const created = await app.inject({
      method: "POST",
      url: "/api/family/invite-guardian",
      headers: { authorization: `Bearer ${premium.token}` },
      payload: { email, role: "co-parent" },
    });
    assert.equal(created.statusCode, 201, created.body);

    const seat = await seatRowFor(db, premium.learnerId, email);
    assert.ok(seat, "the canonical parent seat is reserved");
    assert.equal(seat.status, "PENDING");
    assert.equal(seat.isPrimary, false);
    assert.ok(seat.tokenHash, "seat carries the invitation token");

    // Accepting through the shared responder claims the seat too.
    const invitee = await registerInvitee(db, premium.tenantId, email);
    const accepted = await app.inject({
      method: "POST",
      url: "/api/family/collaboration/accept-invite",
      headers: { authorization: `Bearer ${invitee.token}` },
      payload: {},
    });
    assert.equal(accepted.statusCode, 200, accepted.body);
    const claimed = await seatRowFor(db, premium.learnerId, email);
    assert.equal(claimed.status, "ACCEPTED");
    assert.equal(claimed.userId, invitee.id);

    // Free: the same route rides the canonical 2-parent cap — first co-parent
    // succeeds (seat 2), second co-parent (3rd parent) is denied.
    const free = await setupLearner(db, { planId: "free" });
    const first = await app.inject({
      method: "POST",
      url: "/api/family/invite-guardian",
      headers: { authorization: `Bearer ${free.token}` },
      payload: { email: `${uniq("legacy-ok")}@test.local`, role: "co-parent" },
    });
    assert.equal(first.statusCode, 201, first.body);
    const denied = await app.inject({
      method: "POST",
      url: "/api/family/invite-guardian",
      headers: { authorization: `Bearer ${free.token}` },
      payload: { email: `${uniq("legacy-denied")}@test.local`, role: "co-parent" },
    });
    assert.equal(denied.statusCode, 409, denied.body);
    assert.equal(denied.json().recommendedPlanId, null);
  } finally {
    await teardown();
  }
});
