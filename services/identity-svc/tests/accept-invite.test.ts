/**
 * Sprint 1 (invite-flows): staff invite acceptance endpoint tests.
 *
 * Covers GET /api/auth/invite/:token (preview) and
 * POST /api/auth/accept-invite (create account + auto-login). These are the
 * production token-acceptance step for DISTRICT_ADMIN / SCHOOL_ADMIN /
 * TEACHER invites created via the admin consoles.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/**
 * DDR-0001: no invite-endpoint FAILURE body may leak learner, school,
 * district (or tenant) fields — check the raw payload, not just known keys.
 */
function assertNoOrgFields(res: { body: string; statusCode: number }) {
  const raw = res.body.toLowerCase();
  for (const word of ["learner", "school", "district", "tenant"]) {
    assert.ok(
      !raw.includes(word),
      `failure body (HTTP ${res.statusCode}) must not mention "${word}": ${res.body}`,
    );
  }
}

/** Clear the durable per-IP buckets so rate-limit assertions are exact. */
async function resetRateLimits(db: any): Promise<void> {
  const { resetInviteRateLimitsForTest } = await import("../src/lib/invite-rate-limit");
  await resetInviteRateLimitsForTest(db);
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

type Seed = {
  tenantId: string;
  inviterId: string;
  schoolId: string | null;
  inviteId: string;
  rawToken: string;
  email: string;
};

async function seedInvite(
  db: any,
  opts: {
    role: string;
    withSchool?: boolean;
    expiresAt?: Date;
    acceptedAt?: Date;
    revokedAt?: Date;
  },
): Promise<Seed> {
  const { tenants, schools, users, districtAdminInvites } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Invite Test ${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      type: "B2B_DISTRICT",
    } as any)
    .returning();
  const [inviter] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `inviter+${crypto.randomBytes(4).toString("hex")}@example.com`,
      name: "Inviter Admin",
      role: "DISTRICT_ADMIN",
    } as any)
    .returning();
  let schoolId: string | null = null;
  if (opts.withSchool) {
    const [school] = await db
      .insert(schools)
      .values({ tenantId: tenant.id, name: "Lincoln Elementary" } as any)
      .returning();
    schoolId = school.id;
  }
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const email = `invitee+${crypto.randomBytes(4).toString("hex")}@example.com`;
  const [invite] = await db
    .insert(districtAdminInvites)
    .values({
      tenantId: tenant.id,
      email,
      name: "New Staffer",
      role: opts.role,
      schoolId,
      invitedBy: inviter.id,
      tokenHash: hashToken(rawToken),
      expiresAt: opts.expiresAt ?? new Date(Date.now() + 72 * 3600 * 1000),
      acceptedAt: opts.acceptedAt ?? null,
      revokedAt: opts.revokedAt ?? null,
    } as any)
    .returning();
  return {
    tenantId: tenant.id,
    inviterId: inviter.id,
    schoolId,
    inviteId: invite.id,
    rawToken,
    email,
  };
}

async function cleanup(db: any, seed: Seed) {
  const {
    tenants,
    schools,
    users,
    districtAdminInvites,
    sessions,
    passwordHistory,
    adminAuditLog,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // Only mutable rows are removed. The admin audit ledger is append-only
  // (hash-chained, UPDATE/DELETE blocked by trigger — that is the product
  // guarantee, and tests must live with it), and its tenant FK pins the
  // tenant row, so audit/users/schools/tenants stay. Every fixture uses a
  // unique email + tenant name, so retained rows cannot collide.
  await db.delete(districtAdminInvites).where(eq(districtAdminInvites.tenantId, seed.tenantId));
  const tenantUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.tenantId, seed.tenantId));
  for (const u of tenantUsers) {
    await db.delete(passwordHistory).where(eq(passwordHistory.userId, u.id));
    await db.delete(sessions).where(eq(sessions.userId, u.id));
  }
  void adminAuditLog;
  void schools;
  void tenants;
}

test(
  "invite preview: returns invitee + school for a valid SCHOOL_ADMIN token",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "SCHOOL_ADMIN", withSchool: true });
    try {
      const res = await app.inject({ method: "GET", url: `/api/auth/invite/${seed.rawToken}` });
      assert.equal(res.statusCode, 200);
      const body = res.json() as any;
      assert.equal(body.invite.email, seed.email);
      assert.equal(body.invite.role, "SCHOOL_ADMIN");
      assert.equal(body.invite.schoolName, "Lincoln Elementary");
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test("invite preview: rejects an unknown token with a plain 404", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/auth/invite/${crypto.randomBytes(32).toString("base64url")}`,
    });
    assert.equal(res.statusCode, 404);
    const body = res.json() as any;
    assert.ok(body.error);
    // Plain not-found carries NO machine-readable code — only the
    // collaboration-token class does (enumeration-safe discriminator).
    assert.equal(body.code, undefined);
    assertNoOrgFields(res);
  } finally {
    await teardown(app, db);
  }
});

test(
  "accept-invite: creates the account, accepts the invite, and auto-logs in",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "SCHOOL_ADMIN", withSchool: true });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/accept-invite",
        payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
      });
      assert.equal(res.statusCode, 200);
      const body = res.json() as any;
      assert.equal(body.ok, true);
      assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
      assert.equal(body.user.email, seed.email);
      assert.equal(body.user.role, "SCHOOL_ADMIN");
      assert.equal(body.user.schoolId, seed.schoolId);
      // Refresh cookie set for the new session.
      assert.ok(String(res.headers["set-cookie"] ?? "").includes("refreshToken="));

      // The user row exists and the invite is marked accepted.
      const { users, districtAdminInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [created] = await db.select().from(users).where(eq(users.id, body.user.id)).limit(1);
      assert.ok(created);
      assert.equal(created.role, "SCHOOL_ADMIN");
      assert.equal(created.schoolId, seed.schoolId);
      assert.equal(created.mustChangePassword, false);
      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, seed.inviteId))
        .limit(1);
      assert.ok(invite.acceptedAt);
      assert.equal(invite.acceptedUserId, body.user.id);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "accept-invite: a second acceptance with the same token is rejected",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "DISTRICT_ADMIN" });
    try {
      const first = await app.inject({
        method: "POST",
        url: "/api/auth/accept-invite",
        payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
      });
      assert.equal(first.statusCode, 200);
      const second = await app.inject({
        method: "POST",
        url: "/api/auth/accept-invite",
        payload: { token: seed.rawToken, password: "An0ther-Passw0rd!42xz" },
      });
      assert.equal(second.statusCode, 409);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "accept-invite: concurrent acceptances create one account and the loser gets 409",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "DISTRICT_ADMIN" });
    try {
      const accept = () =>
        app.inject({
          method: "POST",
          url: "/api/auth/accept-invite",
          payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
        });
      const statuses = (await Promise.all([accept(), accept()])).map((r) => r.statusCode).sort();
      assert.deepEqual(statuses, [200, 409]);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "accept-invite: an address held by a platform account answers the typed contract, never 'sign in instead' (red-team round 3)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "TEACHER" });
    const { users, districtAdminInvites, sessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    // Same tenant + same email as the invite, but the row is platform-plane:
    // the customer completion door must hand off, not point at customer login.
    const [platformUser] = await db
      .insert(users)
      .values({
        tenantId: seed.tenantId,
        email: seed.email,
        name: "Platform Collision",
        role: "PLATFORM_ADMIN",
        emailVerified: true,
      } as any)
      .returning();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/accept-invite",
        payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
      });
      assert.equal(res.statusCode, 403, res.body);
      const body = res.json() as any;
      assert.equal(body.error, "platform_surface_required");
      assert.equal(body.next, "https://admin.aivolearning.com/login");
      assert.ok(!("accessToken" in body) && !("user" in body), "nothing minted");
      assert.ok(
        !String(res.headers["set-cookie"] ?? "").includes("refreshToken="),
        "no refresh cookie",
      );

      // The invite is closed (no replay probe), and the platform row is
      // untouched — no password was set on it.
      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, seed.inviteId))
        .limit(1);
      assert.ok(invite.acceptedAt, "invite closed so the token can't be replayed");
      const [row] = await db.select().from(users).where(eq(users.id, platformUser.id)).limit(1);
      assert.equal(row.passwordHash, null, "platform account not mutated");
      assert.equal(row.role, "PLATFORM_ADMIN");
    } finally {
      // The closed invite's accepted_user_id FK pins the platform row —
      // remove invites (via cleanup) before the user.
      await cleanup(db, seed);
      await db.delete(sessions).where(eq(sessions.userId, platformUser.id));
      await db.delete(users).where(eq(users.id, platformUser.id));
      await teardown(app, db);
    }
  },
);

test("accept-invite: an expired invite is rejected with 410", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "TEACHER", expiresAt: new Date(Date.now() - 1000) });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
    });
    assert.equal(res.statusCode, 410);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("accept-invite: a revoked invite is rejected with 403 + REVOKED", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "DISTRICT_ADMIN", revokedAt: new Date() });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: seed.rawToken, password: "Str0ng-Passw0rd!42xz" },
    });
    assert.equal(res.statusCode, 403);
    assert.equal((res.json() as any).code, "REVOKED");
    assertNoOrgFields(res);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("accept-invite: a weak password is rejected by policy", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "SCHOOL_ADMIN", withSchool: true });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: seed.rawToken, password: "password" },
    });
    assert.equal(res.statusCode, 400);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

// ---------------------------------------------------------------------------
// DDR-0001 (invite gate): machine-readable token classes on the preview +
// aligned accept statuses + the public request-new rotation endpoint.
// ---------------------------------------------------------------------------

type TpSeed = {
  tenantId: string;
  teacherId: string;
  learnerId: string;
  inviteId: string;
  rawToken: string;
  parentEmail: string;
};

/** Seed a family-svc-style teacher→parent COLLABORATION invite (the
 *  non-identity token store the preview must discriminate). */
async function seedTeacherParentInvite(
  db: any,
  opts: { acceptedAt?: Date } = {},
): Promise<TpSeed> {
  const { tenants, users, learners, teacherParentInvites } = await import("@aivo/db");
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `TP Invite Test ${Date.now()}-${suffix}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `teacher+${suffix}@example.com`,
      name: "Inviting Teacher",
      role: "TEACHER",
    } as any)
    .returning();
  const [parentUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `guardian+${suffix}@example.com`,
      name: "Guardian",
      role: "PARENT",
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `learner+${suffix}@example.com`,
      name: "Learner",
      role: "LEARNER",
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parentUser.id,
      name: "Sky Learner",
    } as any)
    .returning();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const parentEmail = `invited-parent+${suffix}@example.com`;
  const [invite] = await db
    .insert(teacherParentInvites)
    .values({
      tenantId: tenant.id,
      teacherUserId: teacher.id,
      learnerId: learner.id,
      parentEmail,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
      ...(opts.acceptedAt ? { acceptedAt: opts.acceptedAt, status: "ACCEPTED" } : {}),
    } as any)
    .returning();
  return {
    tenantId: tenant.id,
    teacherId: teacher.id,
    learnerId: learner.id,
    inviteId: invite.id,
    rawToken,
    parentEmail,
  };
}

async function cleanupTpSeed(db: any, seed: TpSeed) {
  const { teacherParentInvites, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(teacherParentInvites).where(eq(teacherParentInvites.id, seed.inviteId));
  await db.delete(learners).where(eq(learners.id, seed.learnerId));
  // users/tenant retained — the append-only audit ledger pins the tenant row
  // (same reasoning as cleanup() above); unique emails avoid collisions.
}

test(
  "invite preview: collaboration token → 404 NOT_IDENTITY_INVITE with copy identical to garbage",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tp = await seedTeacherParentInvite(db);
    try {
      await resetRateLimits(db);
      const collab = await app.inject({ method: "GET", url: `/api/auth/invite/${tp.rawToken}` });
      assert.equal(collab.statusCode, 404);
      const collabBody = collab.json() as any;
      assert.equal(collabBody.code, "NOT_IDENTITY_INVITE");

      const garbage = await app.inject({
        method: "GET",
        url: `/api/auth/invite/${crypto.randomBytes(32).toString("base64url")}`,
      });
      assert.equal(garbage.statusCode, 404);
      const garbageBody = garbage.json() as any;
      assert.equal(garbageBody.code, undefined);

      // ENUMERATION-SAFE: byte-identical user-facing copy; only the code
      // differs, and neither body leaks learner/school/district fields.
      assert.equal(collabBody.error, garbageBody.error);
      assertNoOrgFields(collab);
      assertNoOrgFields(garbage);
    } finally {
      await cleanupTpSeed(db, tp);
      await teardown(app, db);
    }
  },
);

test(
  "invite preview: a parent-issued access_invitations token → 404 NOT_IDENTITY_INVITE",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tp = await seedTeacherParentInvite(db);
    const { accessInvitations } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const [invite] = await db
      .insert(accessInvitations)
      .values({
        tenantId: tp.tenantId,
        learnerId: tp.learnerId,
        relationship: "caregiver",
        invitationSource: "parent",
        invitedBy: tp.teacherId,
        recipientEmail: `caregiver+${crypto.randomBytes(4).toString("hex")}@example.com`,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
      } as any)
      .returning();
    try {
      await resetRateLimits(db);
      const res = await app.inject({ method: "GET", url: `/api/auth/invite/${rawToken}` });
      assert.equal(res.statusCode, 404);
      assert.equal((res.json() as any).code, "NOT_IDENTITY_INVITE");
      assertNoOrgFields(res);
    } finally {
      await db.delete(accessInvitations).where(eq(accessInvitations.id, invite.id));
      await cleanupTpSeed(db, tp);
      await teardown(app, db);
    }
  },
);

test("invite preview: an expired invite is 410", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "TEACHER", expiresAt: new Date(Date.now() - 1000) });
  try {
    await resetRateLimits(db);
    const res = await app.inject({ method: "GET", url: `/api/auth/invite/${seed.rawToken}` });
    assert.equal(res.statusCode, 410);
    assertNoOrgFields(res);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("invite preview: a consumed invite is 409", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "TEACHER", acceptedAt: new Date() });
  try {
    await resetRateLimits(db);
    const res = await app.inject({ method: "GET", url: `/api/auth/invite/${seed.rawToken}` });
    assert.equal(res.statusCode, 409);
    assertNoOrgFields(res);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("invite preview: a revoked invite is 403 + REVOKED", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "TEACHER", revokedAt: new Date() });
  try {
    await resetRateLimits(db);
    const res = await app.inject({ method: "GET", url: `/api/auth/invite/${seed.rawToken}` });
    assert.equal(res.statusCode, 403);
    assert.equal((res.json() as any).code, "REVOKED");
    assertNoOrgFields(res);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test(
  "request-new: rotates a staff invite token, audits, and never returns the token",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "SCHOOL_ADMIN", withSchool: true });
    try {
      await resetRateLimits(db);
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/invite/request-new",
        payload: { token: seed.rawToken },
      });
      assert.equal(res.statusCode, 202);
      // Enumeration-safe body: exactly {ok:true} — no token, no invite data.
      assert.deepEqual(res.json(), { ok: true });
      assert.ok(!res.body.includes(seed.rawToken));

      const { districtAdminInvites, adminAuditLog } = await import("@aivo/db");
      const { eq, and } = await import("drizzle-orm");
      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, seed.inviteId))
        .limit(1);
      // Old hash no longer matches; TTL was reset to ~72h out.
      assert.notEqual(invite.tokenHash, hashToken(seed.rawToken));
      assert.ok(new Date(invite.expiresAt).getTime() > Date.now() + 71 * 3600 * 1000);

      // The old link is now dead: preview answers the plain not-found class.
      const stale = await app.inject({ method: "GET", url: `/api/auth/invite/${seed.rawToken}` });
      assert.equal(stale.statusCode, 404);
      assert.equal((stale.json() as any).code, undefined);

      // Rotation is on the audit ledger.
      const audits = await db
        .select({ action: adminAuditLog.action, details: adminAuditLog.details })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "staff_invite.renew_requested"),
            eq(adminAuditLog.resourceId, seed.inviteId),
          ),
        );
      assert.equal(audits.length, 1);
      assert.equal((audits[0].details as any)?.rotated, true);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "request-new: rotates a teacher_parent_invites token and audits it",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tp = await seedTeacherParentInvite(db);
    try {
      await resetRateLimits(db);
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/invite/request-new",
        payload: { token: tp.rawToken },
      });
      assert.equal(res.statusCode, 202);
      assert.deepEqual(res.json(), { ok: true });
      assert.ok(!res.body.includes(tp.rawToken));

      const { teacherParentInvites, adminAuditLog } = await import("@aivo/db");
      const { eq, and } = await import("drizzle-orm");
      const [invite] = await db
        .select()
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.id, tp.inviteId))
        .limit(1);
      assert.notEqual(invite.tokenHash, hashToken(tp.rawToken));
      assert.ok(new Date(invite.expiresAt).getTime() > Date.now() + 71 * 3600 * 1000);

      const audits = await db
        .select({ action: adminAuditLog.action })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "teacher_parent_invite.renew_requested"),
            eq(adminAuditLog.resourceId, tp.inviteId),
          ),
        );
      assert.equal(audits.length, 1);
    } finally {
      await cleanupTpSeed(db, tp);
      await teardown(app, db);
    }
  },
);

test(
  "request-new: replaying the old token after rotation is an idempotent-safe 202 no-op",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedInvite(db, { role: "TEACHER" });
    try {
      await resetRateLimits(db);
      const first = await app.inject({
        method: "POST",
        url: "/api/auth/invite/request-new",
        payload: { token: seed.rawToken },
      });
      assert.equal(first.statusCode, 202);

      const { districtAdminInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [afterFirst] = await db
        .select({ tokenHash: districtAdminInvites.tokenHash })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, seed.inviteId))
        .limit(1);

      // The old token no longer matches anything, so replaying it is a
      // generic 202 no-op — no second rotation, no distinguishable response.
      const replay = await app.inject({
        method: "POST",
        url: "/api/auth/invite/request-new",
        payload: { token: seed.rawToken },
      });
      assert.equal(replay.statusCode, 202);
      assert.deepEqual(replay.json(), { ok: true });
      const [afterReplay] = await db
        .select({ tokenHash: districtAdminInvites.tokenHash })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, seed.inviteId))
        .limit(1);
      assert.equal(afterReplay.tokenHash, afterFirst.tokenHash);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test("request-new: a consumed invite is a 202 no-op without rotation", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedInvite(db, { role: "TEACHER", acceptedAt: new Date() });
  try {
    await resetRateLimits(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/invite/request-new",
      payload: { token: seed.rawToken },
    });
    assert.equal(res.statusCode, 202);
    assert.deepEqual(res.json(), { ok: true });
    const { districtAdminInvites } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [invite] = await db
      .select({ tokenHash: districtAdminInvites.tokenHash })
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.id, seed.inviteId))
      .limit(1);
    assert.equal(invite.tokenHash, hashToken(seed.rawToken));
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("request-new: an unknown token still answers 202 {ok:true}", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    await resetRateLimits(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/invite/request-new",
      payload: { token: crypto.randomBytes(32).toString("base64url") },
    });
    assert.equal(res.statusCode, 202);
    assert.deepEqual(res.json(), { ok: true });
    assertNoOrgFields(res);
  } finally {
    await teardown(app, db);
  }
});

test("request-new: rate-limited past the stricter per-IP cap", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    await resetRateLimits(db);
    const { INVITE_REQUEST_NEW_HOUR_LIMIT } = await import("../src/lib/invite-rate-limit");
    for (let i = 0; i < INVITE_REQUEST_NEW_HOUR_LIMIT; i++) {
      const ok = await app.inject({
        method: "POST",
        url: "/api/auth/invite/request-new",
        payload: { token: crypto.randomBytes(32).toString("base64url") },
      });
      assert.equal(ok.statusCode, 202, ok.body);
    }
    const limited = await app.inject({
      method: "POST",
      url: "/api/auth/invite/request-new",
      payload: { token: crypto.randomBytes(32).toString("base64url") },
    });
    assert.equal(limited.statusCode, 429, limited.body);
    assert.ok(Number(limited.headers["retry-after"]) > 0, "Retry-After header present");
    assertNoOrgFields(limited);
  } finally {
    await resetRateLimits(db);
    await teardown(app, db);
  }
});

test("invitation context records a private receipt only for a successful disclosure", { skip: SKIP }, async (t) => {
  const { auditEvents, districtAdminInvites } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const { app, db } = await bootstrap();
  t.after(() => teardown(app, db));
  const seed = await seedInvite(db, { role: "TEACHER" });
  const flag = process.env.AIVO_AUTH_ENTRY_V2;
  process.env.AIVO_AUTH_ENTRY_V2 = "true";
  try {
    const view = (token: string) => app.inject({
      method: "POST", url: "/api/auth/invitations/context", remoteAddress: "192.0.2.9", payload: { token },
    });
    const ok = await view(seed.rawToken);
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.headers["cache-control"], "no-store");
    assert.equal(ok.json().email, seed.email);
    assert.equal(Object.hasOwn(ok.json(), "auditTenantId"), false);

    await db.update(districtAdminInvites).set({ revokedAt: new Date() }).where(eq(districtAdminInvites.id, seed.inviteId));
    assert.equal((await view(seed.rawToken)).statusCode, 410);
    assert.equal((await view(crypto.randomBytes(32).toString("hex"))).statusCode, 404);
    const receipts = await db.select({
      actor: auditEvents.userId, resource: auditEvents.resourceType, resourceId: auditEvents.resourceId,
      details: auditEvents.details, ip: auditEvents.ipAddress, agent: auditEvents.userAgent,
    }).from(auditEvents).where(and(eq(auditEvents.tenantId, seed.tenantId), eq(auditEvents.eventType, "invitation_context_viewed")));
    assert.deepEqual(receipts, [{ actor: null, resource: "invitation", resourceId: null, details: {}, ip: null, agent: null }]);
  } finally {
    if (flag === undefined) delete process.env.AIVO_AUTH_ENTRY_V2;
    else process.env.AIVO_AUTH_ENTRY_V2 = flag;
    await cleanup(db, seed);
  }
});

// Kept LAST: it deliberately exhausts the preview bucket for this IP hash.
test("invite preview: rate-limited past the per-IP cap with Retry-After", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    await resetRateLimits(db);
    const { INVITE_PREVIEW_HOUR_LIMIT } = await import("../src/lib/invite-rate-limit");
    const token = crypto.randomBytes(32).toString("base64url");
    for (let i = 0; i < INVITE_PREVIEW_HOUR_LIMIT; i++) {
      const res = await app.inject({ method: "GET", url: `/api/auth/invite/${token}` });
      assert.equal(res.statusCode, 404, res.body);
    }
    const limited = await app.inject({ method: "GET", url: `/api/auth/invite/${token}` });
    assert.equal(limited.statusCode, 429, limited.body);
    assert.ok(Number(limited.headers["retry-after"]) > 0, "Retry-After header present");
    assertNoOrgFields(limited);
  } finally {
    await resetRateLimits(db);
    await teardown(app, db);
  }
});
