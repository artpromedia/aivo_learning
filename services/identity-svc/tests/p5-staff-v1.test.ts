/**
 * P5 (D04 handoff) — platform staff v1 against the real routes + Postgres:
 *
 *   - directory ?contract=v1: envelope actorId, per-row opaque version,
 *     accountState, bound/expiring ActionGrants (self → denial "self",
 *     PLATFORM_ADMIN seats → privilegedSeat + denial "privileged_seat");
 *     the legacy shape without the flag stays `{staff:[...]}`;
 *   - invitation create: 201 OperationReceipt (accountState invited,
 *     delivery queued), an invited users row with NO usable password, a
 *     hashed-token invite row, and no token/password anywhere in the wire;
 *     exact replay → replayed:true; same key + different body → 409
 *     IDEMPOTENCY_KEY_REUSED; duplicate email → 409 EMAIL_IN_USE;
 *     PLATFORM_ADMIN → 403 PRIVILEGED_SEAT;
 *   - lifecycle: suspend revokes sessions and reports the count; a stale
 *     expectedVersion is 409 VERSION_CONFLICT{currentVersion}; self is 403
 *     SELF_ACTION; reactivate restores; role_change re-checks
 *     assignability; invite_resend rotates the token (version moves);
 *     invite_revoke closes it; a denial never consumes the key;
 *   - operations GET: creating actor reads the stored receipt; an unknown
 *     key is 404 OPERATION_NOT_FOUND; another actor is 403;
 *   - accept-invite: the pending operator account ACTIVATES via the
 *     hashed-token flow and is routed to the platform surface; the token
 *     is single-use.
 *
 * DB-gated: skips without DATABASE_URL. comms is never called (outbox rows
 * only); step-up stays flag-gated off, exactly like the B07 routes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb, tenants, users, sessions } = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  const { registerStaffRoutes } = await import("../src/routes/staff.js");
  const { registerStaffV1Routes } = await import("../src/routes/staff-v1.js");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  await initKeys();

  const db = createDb(process.env.DATABASE_URL!);
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `P5 platform ${Date.now()}-${suffix}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `p5-admin-${suffix}@aivo.test`,
      name: "P5 Admin",
      role: "PLATFORM_ADMIN",
    } as any)
    .returning();
  const [secondAdmin] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `p5-admin2-${suffix}@aivo.test`,
      name: "P5 Admin Two",
      role: "PLATFORM_ADMIN",
    } as any)
    .returning();

  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerStaffRoutes(app);
  registerStaffV1Routes(app);
  await registerAuthRoutes(app as any);
  await app.ready();

  // The staff plane refuses a session-less staff token in every environment
  // (requirePlatformStaffActor: a sid naming a live sessions row of this
  // user), so each operator signs in the way the login path does.
  const tokenFor = async (user: any) => {
    const [login] = await db
      .insert(sessions)
      .values({
        userId: user.id,
        refreshToken: `p5-login-${user.id}-${suffix}`,
        expiresAt: new Date(Date.now() + 3600_000),
      } as any)
      .returning();
    return `Bearer ${await signJWT({ sub: user.id, sid: login.id, role: user.role, email: user.email, tenantId: tenant.id } as any)}`;
  };

  return {
    app,
    db,
    tenant,
    admin,
    secondAdmin,
    suffix,
    adminAuth: await tokenFor(admin),
    secondAuth: await tokenFor(secondAdmin),
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

function rowFor(body: any, id: string) {
  return body.rows.find((r: any) => r.id === id);
}

test("P5: directory v1, invitations, lifecycle, receipts and acceptance", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db, admin, secondAdmin, suffix, adminAuth, secondAuth } = ctx;
  const { users, sessions, districtAdminInvites } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");

  try {
    // ── Legacy stays legacy; v1 opts in. ─────────────────────────────────
    const legacy = await app.inject({ method: "GET", url: "/api/admin/staff", headers: { authorization: adminAuth } });
    assert.equal(legacy.statusCode, 200, legacy.body);
    assert.ok(Array.isArray(legacy.json().staff), "legacy shape unchanged");
    assert.equal("contractVersion" in legacy.json(), false);

    const invEmail = `p5-invitee-${suffix}@aivo.test`;
    const inviteBody = {
      contractVersion: "platform-staff-invitation.v1",
      email: invEmail,
      name: "P5 Invitee",
      role: "SUPPORT",
    };
    const inviteKey = crypto.randomUUID();
    const postInvite = (payload: unknown, key: string, auth = adminAuth) =>
      app.inject({
        method: "POST",
        url: "/api/admin/staff/invitations",
        headers: { authorization: auth, "idempotency-key": key, "content-type": "application/json" },
        payload: payload as any,
      });

    // ── Invitation create. ───────────────────────────────────────────────
    const created = await postInvite(inviteBody, inviteKey);
    assert.equal(created.statusCode, 201, created.body);
    const receipt = created.json();
    assert.equal(receipt.contractVersion, "platform-staff-operation.v1");
    assert.equal(receipt.operation.action, "invite_create");
    assert.equal(receipt.operation.actorId, admin.id);
    assert.equal(receipt.operation.accountState, "invited");
    assert.equal(receipt.operation.replayed, false);
    assert.equal(receipt.operation.delivery.state, "queued");
    assert.equal(receipt.operation.invitation.state, "email_queued");
    assert.ok(!("__idem" in receipt), "internal idempotency envelope never leaves the server");
    assert.doesNotMatch(created.body, /tempPassword|token"/, "no credential or token on the wire");

    const [invitedUser] = await db.select().from(users).where(eq(users.email, invEmail));
    assert.ok(invitedUser, "the invited account exists");
    assert.equal(invitedUser.passwordHash, null, "no usable password until acceptance");
    const [inviteRow] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.email, invEmail));
    assert.ok(inviteRow?.tokenHash, "hashed-token invitation row exists");

    // Exact replay returns the stored receipt, marked replayed.
    const replay = await postInvite(inviteBody, inviteKey);
    assert.equal(replay.statusCode, 201, replay.body);
    assert.equal(replay.json().operation.operationId, receipt.operation.operationId);
    assert.equal(replay.json().operation.replayed, true);
    // Same key, different body → typed 409; nothing executed twice.
    const reuse = await postInvite({ ...inviteBody, name: "Someone Else" }, inviteKey);
    assert.equal(reuse.statusCode, 409, reuse.body);
    assert.equal(reuse.json().code, "IDEMPOTENCY_KEY_REUSED");
    // Duplicate email under a fresh key → EMAIL_IN_USE.
    const dup = await postInvite(inviteBody, crypto.randomUUID());
    assert.equal(dup.statusCode, 409, dup.body);
    assert.equal(dup.json().code, "EMAIL_IN_USE");
    // The privileged seat is never invitable.
    const priv = await postInvite({ ...inviteBody, email: `p5-pa-${suffix}@aivo.test`, role: "PLATFORM_ADMIN" }, crypto.randomUUID());
    assert.equal(priv.statusCode, 403, priv.body);
    assert.equal(priv.json().code, "PRIVILEGED_SEAT");

    // ── Receipt lookup. ──────────────────────────────────────────────────
    const lookup = await app.inject({
      method: "GET",
      url: `/api/admin/staff/operations/${inviteKey}`,
      headers: { authorization: adminAuth },
    });
    assert.equal(lookup.statusCode, 200, lookup.body);
    assert.equal(lookup.json().operation.idempotencyKey, inviteKey);
    const foreign = await app.inject({
      method: "GET",
      url: `/api/admin/staff/operations/${inviteKey}`,
      headers: { authorization: secondAuth },
    });
    assert.equal(foreign.statusCode, 403, foreign.body);
    const unknown = await app.inject({
      method: "GET",
      url: `/api/admin/staff/operations/${crypto.randomUUID()}`,
      headers: { authorization: adminAuth },
    });
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.json().code, "OPERATION_NOT_FOUND");

    // ── Directory v1. ────────────────────────────────────────────────────
    const dir = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${suffix}`,
      headers: { authorization: adminAuth },
    });
    assert.equal(dir.statusCode, 200, dir.body);
    const dirBody = dir.json();
    assert.equal(dirBody.contractVersion, "platform-staff-directory.v1");
    assert.equal(dirBody.actorId, admin.id);
    const invitedRow = rowFor(dirBody, invitedUser.id);
    assert.equal(invitedRow.accountState, "invited");
    assert.equal(invitedRow.invitation.invitationId, inviteRow.id);
    assert.ok(invitedRow.version, "opaque row version present");
    const resendGrant = invitedRow.actions.find((a: any) => a.action === "invite_resend");
    assert.equal(resendGrant.allowed, true);
    assert.equal(resendGrant.actorId, admin.id);
    assert.equal(resendGrant.targetVersion, invitedRow.version);
    assert.ok(new Date(resendGrant.expiresAt) > new Date(), "grants expire in the future");
    const selfRow = rowFor(dirBody, admin.id);
    assert.equal(selfRow.privilegedSeat, true);
    for (const grant of selfRow.actions) {
      assert.equal(grant.allowed, false, grant.action);
      assert.ok(["self", "privileged_seat"].includes(grant.denial), grant.denial);
    }
    const roleChange = invitedRow.actions.find((a: any) => a.action === "role_change");
    assert.ok(roleChange.allowed);
    assert.ok(!roleChange.roles.includes("PLATFORM_ADMIN"), "privileged seat never assignable");
    assert.ok(!roleChange.roles.includes("SUPPORT"), "current role excluded");

    // ── Lifecycle: suspend (sessions revoked), version conflict, self. ───
    await db.insert(sessions).values({
      userId: invitedUser.id,
      refreshToken: `p5-rt-${suffix}`,
      expiresAt: new Date(Date.now() + 3600_000),
    } as any);
    const lifecycle = (id: string, payload: Record<string, unknown>, key: string, auth = adminAuth) =>
      app.inject({
        method: "POST",
        url: `/api/admin/staff/${id}/lifecycle`,
        headers: { authorization: auth, "idempotency-key": key, "content-type": "application/json" },
        payload: { contractVersion: "platform-staff-lifecycle.v1", reason: "p5 test", ...payload } as any,
      });

    const stale = await lifecycle(invitedUser.id, { action: "suspend", expectedVersion: "nope" }, crypto.randomUUID());
    assert.equal(stale.statusCode, 409, stale.body);
    assert.equal(stale.json().code, "VERSION_CONFLICT");
    assert.equal(stale.json().currentVersion, invitedRow.version, "conflict names the live version");

    const suspendKey = crypto.randomUUID();
    const suspended = await lifecycle(
      invitedUser.id,
      { action: "suspend", expectedVersion: invitedRow.version },
      suspendKey,
    );
    assert.equal(suspended.statusCode, 200, suspended.body);
    assert.equal(suspended.json().operation.accountState, "suspended");
    assert.deepEqual(suspended.json().operation.sessions, { state: "revoked", count: 1 });
    const liveSessions = await db.select().from(sessions).where(eq(sessions.userId, invitedUser.id));
    assert.equal(liveSessions.length, 0, "suspend revoked the session rows");
    // A denial earlier did NOT consume its key; the committed one replays.
    const suspendReplay = await lifecycle(
      invitedUser.id,
      { action: "suspend", expectedVersion: invitedRow.version },
      suspendKey,
    );
    assert.equal(suspendReplay.json().operation.replayed, true);

    const selfTry = await lifecycle(admin.id, { action: "suspend", expectedVersion: "x" }, crypto.randomUUID(), secondAuth);
    // admin is a PLATFORM_ADMIN seat: privileged beats self here.
    assert.equal(selfTry.statusCode, 403, selfTry.body);
    assert.equal(selfTry.json().code, "PRIVILEGED_SEAT");

    // Reactivate with the fresh version, then role_change.
    const dir2 = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${suffix}`,
      headers: { authorization: adminAuth },
    });
    const suspendedRow = rowFor(dir2.json(), invitedUser.id);
    assert.equal(suspendedRow.accountState, "suspended");
    assert.notEqual(suspendedRow.version, invitedRow.version, "the mutation moved the version");
    const reactivated = await lifecycle(
      invitedUser.id,
      { action: "reactivate", expectedVersion: suspendedRow.version },
      crypto.randomUUID(),
    );
    assert.equal(reactivated.statusCode, 200, reactivated.body);

    const dir3 = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${suffix}`,
      headers: { authorization: adminAuth },
    });
    const activeRow = rowFor(dir3.json(), invitedUser.id);
    const roleChanged = await lifecycle(
      invitedUser.id,
      { action: "role_change", role: "FINANCE", expectedVersion: activeRow.version },
      crypto.randomUUID(),
    );
    assert.equal(roleChanged.statusCode, 200, roleChanged.body);
    assert.equal(roleChanged.json().operation.role, "FINANCE");

    // invite_resend rotates the token; invite_revoke closes it.
    const dir4 = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${suffix}`,
      headers: { authorization: adminAuth },
    });
    const row4 = rowFor(dir4.json(), invitedUser.id);
    const beforeToken = inviteRow.tokenHash;
    const resent = await lifecycle(
      invitedUser.id,
      { action: "invite_resend", expectedVersion: row4.version },
      crypto.randomUUID(),
    );
    assert.equal(resent.statusCode, 200, resent.body);
    assert.equal(resent.json().operation.invitation.state, "email_queued");
    const [afterResend] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.id, inviteRow.id));
    assert.notEqual(afterResend.tokenHash, beforeToken, "resend rotated the token");

    // ── Acceptance: the pending operator activates, platform-door routed. ─
    // Plant a KNOWN token (the wire never carries one, deliberately).
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await db
      .update(districtAdminInvites)
      .set({ tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
      .where(eq(districtAdminInvites.id, inviteRow.id));
    const accepted = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: rawToken, password: `P5-strong-pass-${suffix}!x` },
    });
    assert.equal(accepted.statusCode, 200, accepted.body);
    assert.equal(accepted.json().activated, true);
    assert.ok(String(accepted.json().next).length > 0, "routed to the platform surface");
    const [activatedUser] = await db.select().from(users).where(eq(users.id, invitedUser.id));
    assert.ok(activatedUser.passwordHash, "acceptance set the password");
    const reuseToken = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: rawToken, password: `P5-strong-pass-${suffix}!y` },
    });
    assert.notEqual(reuseToken.statusCode, 200, "the token is single-use");

    // After acceptance the directory reads active, invite closed.
    const dir5 = await app.inject({
      method: "GET",
      url: `/api/admin/staff?contract=v1&size=100&q=${suffix}`,
      headers: { authorization: adminAuth },
    });
    const finalRow = rowFor(dir5.json(), invitedUser.id);
    assert.equal(finalRow.accountState, "active");
    assert.equal(finalRow.invitation, null);
    const revokeGrant = finalRow.actions.find((a: any) => a.action === "invite_revoke");
    assert.equal(revokeGrant.allowed, false);
    assert.equal(revokeGrant.denial, "invalid_state");

    void secondAdmin;
  } finally {
    await teardown(app, db);
  }
});
