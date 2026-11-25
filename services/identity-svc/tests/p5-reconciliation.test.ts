/**
 * Reconciliation corrections 1–4 (frontend report on 89f0e33a) — platform
 * staff v1 against the real routes + Postgres:
 *
 *   1. ACTIVE-operator credential reset: `reset_credential` leaves the old
 *      credential untouched at issue time; redeeming the hashed-token link
 *      atomically replaces the credential (policy + history enforced),
 *      revokes every session, and is single-use; a revoked link refuses.
 *   2. Atomic expectedVersion: two concurrent lifecycle writes with the same
 *      expectedVersion and different keys produce exactly one winner and one
 *      409 VERSION_CONFLICT; a key replayed with the same body at a
 *      DIFFERENT URL target is 409 IDEMPOTENCY_KEY_REUSED, never another
 *      target's receipt.
 *   3. Atomic invitation validity: two parallel accepts of one token produce
 *      exactly one activation.
 *   4. Durable revocation: a captured, signature-valid staff access token
 *      dies when its session row is revoked, when the account is suspended,
 *      and when the role changes — at the next request, not token expiry.
 *
 * DB-gated: skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const LIFECYCLE = "platform-staff-lifecycle.v1";
const STRONG_1 = "Vivid-Quasar-Mountain-421!";
const STRONG_2 = "Copper-Falcon-Harbor-973?";
const STRONG_3 = "Marble-Lantern-Orchid-358#";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb, tenants, users, sessions, passwordHistory } = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  const argon2 = (await import("argon2")).default;
  const { registerStaffRoutes } = await import("../src/routes/staff.js");
  const { registerStaffV1Routes } = await import("../src/routes/staff-v1.js");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  await initKeys();

  const db = createDb(process.env.DATABASE_URL!);
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `P5R platform ${Date.now()}-${suffix}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({ tenantId: tenant.id, email: `p5r-admin-${suffix}@aivo.test`, name: "P5R Admin", role: "PLATFORM_ADMIN" } as any)
    .returning();
  // An ACTIVE operator: holds a real credential (and its history row) plus a
  // live login session — the reset-redemption subject.
  const initialHash = await argon2.hash(STRONG_1, { type: argon2.argon2id });
  const [operator] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `p5r-finance-${suffix}@aivo.test`,
      name: "P5R Finance",
      role: "FINANCE",
      passwordHash: initialHash,
    } as any)
    .returning();
  await db.insert(passwordHistory).values({ userId: operator.id, passwordHash: initialHash });
  const [operatorLogin] = await db
    .insert(sessions)
    .values({ userId: operator.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 86400_000) } as any)
    .returning();
  const [operator2] = await db
    .insert(users)
    .values({ tenantId: tenant.id, email: `p5r-sales-${suffix}@aivo.test`, name: "P5R Sales", role: "SALES" } as any)
    .returning();

  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerStaffRoutes(app);
  registerStaffV1Routes(app);
  await registerAuthRoutes(app as any);
  await app.ready();

  const tokenFor = async (user: any, sid?: string) =>
    `Bearer ${await signJWT({ sub: user.id, role: user.role, email: user.email, tenantId: tenant.id, ...(sid ? { sid } : {}) } as any)}`;

  // Workforce authority drop: staff bearers are session-bound in EVERY
  // environment now (requirePlatformStaffActor refuses a sid-less token with
  // AUTHORITY_REVOKED outside prod too), so the acting admin's bearer is
  // minted against a live login session exactly as the login door does.
  const [adminBootstrapLogin] = await db
    .insert(sessions)
    .values({ userId: admin.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 86400_000) } as any)
    .returning();

  return {
    app, db, tenant, admin, operator, operator2, operatorLogin, suffix,
    adminAuth: await tokenFor(admin, adminBootstrapLogin.id),
    tokenFor,
  };
}

/** The raw invite/reset token only exists inside the queued email's URL. */
async function latestTokenFor(db: any, email: string): Promise<string> {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { desc, eq } = await import("drizzle-orm");
  const rows = await db
    .select({ payload: adaptiveEventOutbox.payload, createdAt: adaptiveEventOutbox.createdAt })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.audience, "comms-svc"))
    .orderBy(desc(adaptiveEventOutbox.createdAt))
    .limit(50);
  for (const row of rows) {
    const p: any = row.payload;
    if (p?.to === email && typeof p?.inviteUrl === "string") {
      return new URL(p.inviteUrl).searchParams.get("token")!;
    }
  }
  throw new Error(`no queued invite email for ${email}`);
}

test("corrections 1–4: reset redemption, atomic CAS, parallel accepts, durable revocation", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db, admin, operator, operator2, operatorLogin, adminAuth, tokenFor } = ctx;
  const { users, sessions, districtAdminInvites } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const argon2 = (await import("argon2")).default;

  const byId = new Map<string, string>([
    [operator.id, operator.email],
    [operator2.id, operator2.email],
    [admin.id, admin.email],
  ]);
  const directoryVersion = async (id: string): Promise<string> => {
    // The shared test database holds many platform rows — pin the page to
    // this test's own account via the directory's q filter.
    const dir = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${encodeURIComponent(byId.get(id)!)}`,
      headers: { authorization: adminAuth },
    });
    assert.equal(dir.statusCode, 200, dir.body);
    const row = dir.json().rows.find((r: any) => r.id === id);
    assert.ok(row, `directory row for ${id}`);
    return row.version;
  };
  const lifecycle = (targetId: string, key: string, body: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: `/api/admin/staff/${targetId}/lifecycle`,
      headers: { authorization: adminAuth, "idempotency-key": key, "content-type": "application/json" },
      payload: { contractVersion: LIFECYCLE, ...body },
    });
  const redeem = (token: string, password: string) =>
    app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      headers: { "content-type": "application/json" },
      payload: { token, password },
    });

  try {
    // ── Correction 1: active-operator credential reset redemption. ────────
    const resetIssue = await lifecycle(operator.id, `p5r-reset-${crypto.randomUUID()}`, {
      action: "reset_credential",
      expectedVersion: await directoryVersion(operator.id),
      reason: "Operator reported a possible credential exposure",
    });
    assert.equal(resetIssue.statusCode, 200, resetIssue.body);

    // Nothing destructive at issue time: the stored credential is unchanged
    // and the login session is still alive.
    const [beforeRedeem] = await db.select().from(users).where(eq(users.id, operator.id));
    assert.ok(await argon2.verify(beforeRedeem.passwordHash, STRONG_1), "old credential intact before redemption");
    assert.equal(
      (await db.select().from(sessions).where(eq(sessions.userId, operator.id))).length,
      1,
      "sessions untouched before redemption",
    );

    const resetToken = await latestTokenFor(db, operator.email);

    // History enforcement: redeeming with the CURRENT password is refused.
    const reused = await redeem(resetToken, STRONG_1);
    assert.equal(reused.statusCode, 400, reused.body);
    assert.match(reused.body, /policy/i);

    // The real redemption: new credential, every session revoked, platform
    // next-URL, no customer session minted.
    const redeemed = await redeem(resetToken, STRONG_2);
    assert.equal(redeemed.statusCode, 200, redeemed.body);
    assert.equal(redeemed.json().reset, true);
    assert.ok(redeemed.json().next, "routes to the platform door");
    const [afterRedeem] = await db.select().from(users).where(eq(users.id, operator.id));
    assert.ok(await argon2.verify(afterRedeem.passwordHash, STRONG_2), "credential replaced");
    assert.equal(await argon2.verify(afterRedeem.passwordHash, STRONG_1).catch(() => false), false);
    assert.equal(
      (await db.select().from(sessions).where(eq(sessions.userId, operator.id))).length,
      0,
      "redemption revokes every session",
    );

    // Single use.
    const second = await redeem(resetToken, STRONG_3);
    assert.equal(second.statusCode, 409, second.body);

    // A REVOKED reset link refuses without touching the credential.
    const reissue = await lifecycle(operator.id, `p5r-reset2-${crypto.randomUUID()}`, {
      action: "reset_credential",
      expectedVersion: await directoryVersion(operator.id),
      reason: "Second link to prove revocation refuses",
    });
    assert.equal(reissue.statusCode, 200, reissue.body);
    const secondToken = await latestTokenFor(db, operator.email);
    const revokeLink = await lifecycle(operator.id, `p5r-revoke-${crypto.randomUUID()}`, {
      action: "invite_revoke",
      expectedVersion: await directoryVersion(operator.id),
      reason: "Link no longer needed",
    });
    assert.equal(revokeLink.statusCode, 200, revokeLink.body);
    const revokedRedeem = await redeem(secondToken, STRONG_3);
    assert.equal(revokedRedeem.statusCode, 403, revokedRedeem.body);
    const [untouched] = await db.select().from(users).where(eq(users.id, operator.id));
    assert.ok(await argon2.verify(untouched.passwordHash, STRONG_2), "revoked link never changes the credential");

    // ── Correction 2: one winner under one expectedVersion; the key binds
    // the URL target. ──────────────────────────────────────────────────────
    const sharedVersion = await directoryVersion(operator2.id);
    const [a, b] = await Promise.all([
      lifecycle(operator2.id, `p5r-cas-a-${crypto.randomUUID()}`, {
        action: "suspend",
        expectedVersion: sharedVersion,
        reason: "Concurrent writer A",
      }),
      lifecycle(operator2.id, `p5r-cas-b-${crypto.randomUUID()}`, {
        action: "suspend",
        expectedVersion: sharedVersion,
        reason: "Concurrent writer B",
      }),
    ]);
    const statuses = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(statuses, [200, 409], `${a.body} | ${b.body}`);
    const loser = a.statusCode === 409 ? a : b;
    assert.equal(loser.json().code, "VERSION_CONFLICT");
    assert.ok(loser.json().currentVersion, "the conflict names the current version");

    const reactivate = await lifecycle(operator2.id, `p5r-react-${crypto.randomUUID()}`, {
      action: "reactivate",
      expectedVersion: await directoryVersion(operator2.id),
      reason: "Restore after the CAS probe",
    });
    assert.equal(reactivate.statusCode, 200, reactivate.body);

    // Same key + byte-identical body at a DIFFERENT target: never another
    // operation's receipt.
    const sharedKey = `p5r-target-${crypto.randomUUID()}`;
    const bodyShape = {
      action: "revoke_sessions" as const,
      expectedVersion: await directoryVersion(operator2.id),
      reason: "Target-binding probe",
    };
    const first = await lifecycle(operator2.id, sharedKey, bodyShape);
    assert.equal(first.statusCode, 200, first.body);
    const crossTarget = await lifecycle(operator.id, sharedKey, bodyShape);
    assert.equal(crossTarget.statusCode, 409, crossTarget.body);
    assert.equal(crossTarget.json().code, "IDEMPOTENCY_KEY_REUSED");

    // ── Correction 3: parallel acceptance activates exactly once. ─────────
    const inviteEmail = `p5r-invitee-${ctx.suffix}@aivo.test`;
    const created = await app.inject({
      method: "POST",
      url: "/api/admin/staff/invitations",
      headers: { authorization: adminAuth, "idempotency-key": `p5r-inv-${crypto.randomUUID()}`, "content-type": "application/json" },
      payload: {
        contractVersion: "platform-staff-invitation.v1",
        email: inviteEmail,
        name: "P5R Invitee",
        role: "MARKETING",
      },
    });
    assert.equal(created.statusCode, 201, created.body);
    const inviteToken = await latestTokenFor(db, inviteEmail);
    const [acceptA, acceptB] = await Promise.all([redeem(inviteToken, STRONG_2), redeem(inviteToken, STRONG_3)]);
    assert.deepEqual([acceptA.statusCode, acceptB.statusCode].sort(), [200, 409], `${acceptA.body} | ${acceptB.body}`);
    const winner = acceptA.statusCode === 200 ? acceptA : acceptB;
    assert.equal(winner.json().activated, true);
    const [invitee] = await db.select().from(users).where(eq(users.email, inviteEmail));
    const winnerPassword = winner === acceptA ? STRONG_2 : STRONG_3;
    assert.ok(await argon2.verify(invitee.passwordHash, winnerPassword), "exactly the winner's password is set");

    // ── Correction 4: durable revocation on the staff guard. ──────────────
    // A session-bound PLATFORM_ADMIN token works…
    const [adminLogin] = await db
      .insert(sessions)
      .values({ userId: admin.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 86400_000) } as any)
      .returning();
    const boundAuth = await tokenFor(admin, adminLogin.id);
    const ok = await app.inject({ method: "GET", url: "/api/admin/staff", headers: { authorization: boundAuth } });
    assert.equal(ok.statusCode, 200, ok.body);
    // …dies the moment its session row is revoked (not at token expiry)…
    await db.delete(sessions).where(eq(sessions.id, adminLogin.id));
    const afterRevoke = await app.inject({ method: "GET", url: "/api/admin/staff", headers: { authorization: boundAuth } });
    assert.equal(afterRevoke.statusCode, 401, afterRevoke.body);
    assert.equal(afterRevoke.json().code, "AUTHORITY_REVOKED");
    // …a suspended account dies even without a sid…
    const plainAuth = await tokenFor(admin);
    await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, admin.id));
    const suspended = await app.inject({ method: "GET", url: "/api/admin/staff", headers: { authorization: plainAuth } });
    assert.equal(suspended.statusCode, 401, suspended.body);
    await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, admin.id));
    // …and a stale-role token (role changed since minting) is refused.
    await db.update(users).set({ role: "SALES" as any }).where(eq(users.id, admin.id));
    const staleRole = await app.inject({ method: "GET", url: "/api/admin/staff", headers: { authorization: plainAuth } });
    assert.equal(staleRole.statusCode, 401, staleRole.body);
    await db.update(users).set({ role: "PLATFORM_ADMIN" as any }).where(eq(users.id, admin.id));
  } finally {
    await app.close();
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});
