/**
 * SCIM token lifecycle (packet A8) — scope/expiry/fingerprint at issue,
 * server-derived status on list, rotation with overlap (+ the lazy sweep
 * that completes it), reasoned/emergency revocation, and the row-level
 * sync-activity feed.
 *
 * Pure helper tests always run; the route tests are DB-backed and skipped
 * without DATABASE_URL (mirrors the other admin-svc suites).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

// ── Pure helpers (always run) ───────────────────────────────────────────────

test("fingerprintOf is sha256:<16 hex>, deterministic, input-sensitive", async () => {
  const { fingerprintOf } = await import("../src/routes/scim-tokens.js");
  const fp = fingerprintOf("aivo-scim_abc");
  assert.match(fp, /^sha256:[0-9a-f]{16}$/);
  assert.equal(fp, fingerprintOf("aivo-scim_abc"));
  assert.notEqual(fp, fingerprintOf("aivo-scim_abd"));
});

test("deriveTokenStatus: revoked wins over expiry; expiry over active", async () => {
  const { deriveTokenStatus } = await import("../src/routes/scim-tokens.js");
  const now = new Date("2026-07-01T00:00:00Z");
  const past = new Date("2026-06-01T00:00:00Z");
  const future = new Date("2026-08-01T00:00:00Z");
  assert.equal(deriveTokenStatus({ revokedAt: past, expiresAt: future }, now), "revoked");
  assert.equal(deriveTokenStatus({ revokedAt: past, expiresAt: past }, now), "revoked");
  assert.equal(deriveTokenStatus({ revokedAt: null, expiresAt: past }, now), "expired");
  assert.equal(deriveTokenStatus({ revokedAt: null, expiresAt: future }, now), "active");
  assert.equal(deriveTokenStatus({ revokedAt: null, expiresAt: null }, now), "active");
});

test("scimActivityKind maps the audit action taxonomy", async () => {
  const { scimActivityKind } = await import("../src/routes/scim-tokens.js");
  assert.equal(scimActivityKind("SCIM_USER_CREATED"), "provision");
  assert.equal(scimActivityKind("SCIM_USER_DEACTIVATED"), "suspend");
  assert.equal(scimActivityKind("SCIM_USER_REPLACED"), "update");
  assert.equal(scimActivityKind("SCIM_USER_PATCHED"), "update");
  assert.equal(scimActivityKind("SCIM_GROUP_CREATED"), "update");
  assert.equal(scimActivityKind("SCIM_TOKEN_ISSUED"), "update");
});

test("scimActivitySubject prefers email, then displayName, then prefix", async () => {
  const { scimActivitySubject } = await import("../src/routes/scim-tokens.js");
  assert.equal(scimActivitySubject({ email: "a@x.io", displayName: "G" }), "a@x.io");
  assert.equal(scimActivitySubject({ displayName: "Grade 4" }), "Grade 4");
  assert.equal(scimActivitySubject({ prefix: "aivo-scim_abcd" }), "aivo-scim_abcd");
  assert.equal(scimActivitySubject({}), "—");
  assert.equal(scimActivitySubject(null), "—");
});

// ── DB-backed route tests ───────────────────────────────────────────────────

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerScimTokenRoutes } = await import("../src/routes/scim-tokens.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerScimTokenRoutes(app, db);
  await app.ready();

  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `SCIM lifecycle A ${Date.now()}-${Math.random()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [adminA] = await db
    .insert(users)
    .values({
      email: `scim-lifecycle-${Date.now()}-${Math.random()}@aivo.dev`,
      name: "District Admin A",
      role: "DISTRICT_ADMIN",
      tenantId: tenantA.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: adminA.id,
    role: "DISTRICT_ADMIN",
    email: adminA.email,
    tenantId: tenantA.id,
  } as any);
  return { app, db, tenantA, adminA, authA: { Authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("issue: validates scope/expiryDays; row carries scope/expiresAt/fingerprint, never token_hash", { skip: SKIP }, async () => {
  const { app, db, authA } = await bootstrap();
  try {
    const badScope = await app.inject({
      method: "POST",
      url: "/api/admin-svc/scim-tokens",
      headers: authA,
      payload: { name: "t", scope: "everything" },
    });
    assert.equal(badScope.statusCode, 400, badScope.body);

    const badExpiry = await app.inject({
      method: "POST",
      url: "/api/admin-svc/scim-tokens",
      headers: authA,
      payload: { name: "t", expiryDays: 999 },
    });
    assert.equal(badExpiry.statusCode, 400, badExpiry.body);

    const res = await app.inject({
      method: "POST",
      url: "/api/admin-svc/scim-tokens",
      headers: authA,
      payload: { name: "Okta prod", scope: "users", expiryDays: 30 },
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    assert.ok(body.plaintext.startsWith("aivo-scim_"));
    assert.equal(body.token.scope, "users");
    assert.match(body.token.fingerprint, /^sha256:[0-9a-f]{16}$/);
    const daysOut = (new Date(body.token.expiresAt).getTime() - Date.now()) / 86400000;
    assert.ok(daysOut > 29 && daysOut <= 30, `expiresAt ~30d out (got ${daysOut})`);
    assert.ok(!("tokenHash" in body.token) || body.token.tokenHash === undefined, "no token_hash");

    const list = await app.inject({ method: "GET", url: "/api/admin-svc/scim-tokens", headers: authA });
    assert.equal(list.statusCode, 200, list.body);
    const row = (list.json() as any).tokens.find((t: any) => t.id === body.token.id);
    assert.equal(row.status, "active");
    assert.equal(row.scope, "users");
    assert.match(row.fingerprint, /^sha256:/);
    assert.ok("lastSourceIp" in row);
    assert.ok(!("tokenHash" in row), "list never returns token_hash");
  } finally {
    await teardown(app, db);
  }
});

test("rotate: successor + overlap window + audit; overlap 0 revokes the old token immediately", { skip: SKIP }, async () => {
  const { app, db, authA } = await bootstrap();
  const { scimTokens, adminAuditLog } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  try {
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/admin-svc/scim-tokens",
        headers: authA,
        payload: { name: "Rotate me", scope: "groups" },
      })
    ).json().token;

    const badOverlap = await app.inject({
      method: "POST",
      url: `/api/admin-svc/scim-tokens/${created.id}/rotate`,
      headers: authA,
      payload: { overlapDays: 90 },
    });
    assert.equal(badOverlap.statusCode, 400, badOverlap.body);

    const missing = await app.inject({
      method: "POST",
      url: "/api/admin-svc/scim-tokens/00000000-0000-0000-0000-000000000000/rotate",
      headers: authA,
      payload: {},
    });
    assert.equal(missing.statusCode, 404, missing.body);

    const res = await app.inject({
      method: "POST",
      url: `/api/admin-svc/scim-tokens/${created.id}/rotate`,
      headers: authA,
      payload: { overlapDays: 7 },
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    // Response shape identical to create.
    assert.ok(body.token && body.plaintext && body.warning, res.body);
    assert.equal(body.token.name, "Rotate me (rotated)");
    assert.equal(body.token.scope, "groups", "successor keeps the scope");

    const [old] = await db.select().from(scimTokens).where(eq(scimTokens.id, created.id)).limit(1);
    assert.equal(old.supersededBy, body.token.id);
    assert.equal(old.revokedAt, null, "old token stays live through the overlap");
    const overlapDays = (new Date(old.scheduledRevokeAt).getTime() - Date.now()) / 86400000;
    assert.ok(overlapDays > 6 && overlapDays <= 7, `scheduled_revoke_at ~7d out (got ${overlapDays})`);

    const audits = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, "SCIM_TOKEN_ROTATED"), eq(adminAuditLog.resourceId, created.id)));
    assert.equal(audits.length, 1, "rotation audited");

    // overlapDays 0 → the old token dies with the rotation itself.
    const created2 = (
      await app.inject({
        method: "POST",
        url: "/api/admin-svc/scim-tokens",
        headers: authA,
        payload: { name: "Hard rotate" },
      })
    ).json().token;
    const res2 = await app.inject({
      method: "POST",
      url: `/api/admin-svc/scim-tokens/${created2.id}/rotate`,
      headers: authA,
      payload: { overlapDays: 0 },
    });
    assert.equal(res2.statusCode, 201, res2.body);
    const [old2] = await db.select().from(scimTokens).where(eq(scimTokens.id, created2.id)).limit(1);
    assert.ok(old2.revokedAt, "overlap 0 revokes immediately");

    // A revoked token cannot be rotated again.
    const rerotate = await app.inject({
      method: "POST",
      url: `/api/admin-svc/scim-tokens/${created2.id}/rotate`,
      headers: authA,
      payload: {},
    });
    assert.equal(rerotate.statusCode, 400, rerotate.body);
  } finally {
    await teardown(app, db);
  }
});

test("lazy sweep: a lapsed overlap window is revoked on list, audited as ROTATION_COMPLETED", { skip: SKIP }, async () => {
  const { app, db, authA } = await bootstrap();
  const { scimTokens, adminAuditLog } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  try {
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/admin-svc/scim-tokens",
        headers: authA,
        payload: { name: "Sweep me" },
      })
    ).json().token;
    await db
      .update(scimTokens)
      .set({ scheduledRevokeAt: new Date(Date.now() - 60_000) })
      .where(eq(scimTokens.id, created.id));

    const list = await app.inject({ method: "GET", url: "/api/admin-svc/scim-tokens", headers: authA });
    assert.equal(list.statusCode, 200, list.body);
    const row = (list.json() as any).tokens.find((t: any) => t.id === created.id);
    assert.equal(row.status, "revoked", "lapsed window revoked by the sweep");

    const audits = await db
      .select()
      .from(adminAuditLog)
      .where(
        and(
          eq(adminAuditLog.action, "SCIM_TOKEN_ROTATION_COMPLETED"),
          eq(adminAuditLog.resourceId, created.id),
        ),
      );
    assert.equal(audits.length, 1, "sweep audited");
  } finally {
    await teardown(app, db);
  }
});

test("revoke: stores reason/emergency; emergency also writes SCIM_TOKEN_EMERGENCY_REVOKED", { skip: SKIP }, async () => {
  const { app, db, authA } = await bootstrap();
  const { scimTokens, adminAuditLog } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  try {
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/admin-svc/scim-tokens",
        headers: authA,
        payload: { name: "Kill me" },
      })
    ).json().token;

    const res = await app.inject({
      method: "POST",
      url: `/api/admin-svc/scim-tokens/${created.id}/revoke`,
      headers: authA,
      payload: { reason: "credential leaked in CI logs", emergency: true },
    });
    assert.equal(res.statusCode, 200, res.body);

    const [row] = await db.select().from(scimTokens).where(eq(scimTokens.id, created.id)).limit(1);
    assert.equal(row.revokeReason, "credential leaked in CI logs");
    assert.equal(row.revokeEmergency, true);
    assert.ok(row.revokedAt);

    const revoked = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, "SCIM_TOKEN_REVOKED"), eq(adminAuditLog.resourceId, created.id)));
    assert.equal(revoked.length, 1);
    assert.equal((revoked[0].details as any).reason, "credential leaked in CI logs");
    assert.equal((revoked[0].details as any).emergency, true);
    const emergency = await db
      .select()
      .from(adminAuditLog)
      .where(
        and(
          eq(adminAuditLog.action, "SCIM_TOKEN_EMERGENCY_REVOKED"),
          eq(adminAuditLog.resourceId, created.id),
        ),
      );
    assert.equal(emergency.length, 1, "emergency action recorded");
  } finally {
    await teardown(app, db);
  }
});

test("scim-activity/rows: tenant-scoped SCIM_* trail mapped to activity rows", { skip: SKIP }, async () => {
  const { app, db, authA, tenantA } = await bootstrap();
  const { adminAuditLog, appendAudit } = await import("@aivo/db");
  try {
    const crypto = await import("node:crypto");
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "SCIM_USER_CREATED",
      actorId: crypto.randomUUID(),
      actorEmail: "scim-provisioner",
      actorRole: "SCIM_TOKEN",
      onBehalfOfId: null,
      resourceType: "user",
      resourceId: "u-row",
      details: { email: "kid@district.k12.us" },
      ipAddress: null,
      userAgent: null,
      tenantId: tenantA.id,
    });
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "SCIM_USER_DEACTIVATED",
      actorId: crypto.randomUUID(),
      actorEmail: "scim-provisioner",
      actorRole: "SCIM_TOKEN",
      onBehalfOfId: null,
      resourceType: "user",
      resourceId: "u-row-2",
      details: { email: "left@district.k12.us" },
      ipAddress: null,
      userAgent: null,
      tenantId: tenantA.id,
    });

    const res = await app.inject({ method: "GET", url: "/api/admin-svc/scim-activity/rows", headers: authA });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.ok(Array.isArray(body.rows));
    assert.ok("nextCursor" in body);
    // Newest first: the deactivation we just wrote leads.
    const suspend = body.rows.find((r: any) => r.subject === "left@district.k12.us");
    assert.ok(suspend, JSON.stringify(body.rows));
    assert.equal(suspend.kind, "suspend");
    assert.equal(suspend.outcome, "ok");
    assert.equal(suspend.errorClass, null);
    assert.equal(suspend.skippedWhy, null);
    const provision = body.rows.find((r: any) => r.subject === "kid@district.k12.us");
    assert.equal(provision.kind, "provision");
    assert.ok(body.rows.every((r: any) => r.at && r.id), "every row carries id + timestamp");
  } finally {
    await teardown(app, db);
  }
});
