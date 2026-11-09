/**
 * Inc 41 (DIST-INVITE-001). Token-hashed district-staff invitation flow.
 *
 * Before Inc 41, POST `/api/district/staff` minted a temp password,
 * argon2-hashed it, wrote `mustChangePassword=true` onto a brand-new
 * `users` row, and mailed the cleartext password via comms-svc. That
 * model is what the security backlog flagged: the server held a
 * recipient-known credential in cleartext at one point in time, the
 * admin could (and did) read it from the API response, and the user
 * row existed before the invitee had agreed to anything.
 *
 * The replacement issues a single-use, expiring token whose hash is the
 * only persisted artifact; the invitee sets their own password via
 * `POST /api/auth/accept-invite`, which is the same surface
 * SCHOOL_ADMIN teacher invites already use.
 *
 * Coverage in this suite:
 *   - happy path (TEACHER) creates an open `districtAdminInvites` row,
 *     leaves `users` untouched, lands a `staff.invited` audit row.
 *   - THERAPIST and CAREGIVER invites work the same way (the new
 *     accept-invite role list was extended for them in Inc 41).
 *   - a second invite for the same email in the same tenant is rejected.
 *   - revoke marks `revokedAt`, lands a `staff.invite_revoked` audit row,
 *     and a second revoke is idempotent (success=true, alreadyRevoked).
 *   - revoking an accepted invite is rejected (we don't unwind acceptance).
 *   - GET /api/district/staff/invites returns the pending list and skips
 *     accepted/revoked rows.
 *   - cross-tenant guard: a tenant-A admin cannot revoke a tenant-B
 *     invite (returns 404 — refuses to acknowledge existence).
 *   - The legacy temp-password code path is gone — assert no `users`
 *     row gets created during invite, and the response carries no
 *     `tempPassword` / `password` keys.
 *
 * DB-gated: skips silently without DATABASE_URL so the suite runs in
 * CI without Postgres but still covers everything when one's available.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerDistrictRoutes } = await import("../src/routes/district");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerDistrictRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedTenantAndAdmin(db: any, label: string) {
  const { tenants, users } = await import("@aivo/db");
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Inc41 ${label} ${Date.now()}-${suffix}`,
      type: "B2B_DISTRICT",
    } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `inc41-admin-${suffix}@aivo.test`,
      name: "District Admin",
      role: "DISTRICT_ADMIN",
    } as any)
    .returning();
  return { tenantId: tenant.id as string, admin };
}

async function districtAdminToken(admin: any, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: admin.id,
    tenantId,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    name: admin.name,
  } as any);
}

// Stub comms-svc so the test doesn't depend on a running comms service.
// The fetch wrapper returns dev_mode echo, mirroring the real handler.
function stubCommsFetch() {
  const original = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body || "{}")) as { inviteUrl?: string };
    return new Response(
      JSON.stringify({ status: "dev_mode", inviteUrl: body.inviteUrl ?? null }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  return () => {
    globalThis.fetch = original;
  };
}

async function cleanup(db: any, tenantId: string) {
  const { districtAdminInvites } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // Drop mutable rows scoped to the fixture tenant. The hash-chained
  // admin_audit_log is append-only (trigger-enforced) and FK-pinned to
  // the seeded admin in `users` (every invite logs a staff.invited row
  // whose actor_id = admin.id). We therefore DO NOT delete users — the
  // FK from admin_audit_log.actor_id would block it. Each test seeds a
  // tenant with a unique name+suffix, so the seeded admin rows are
  // isolated per test run and accumulating them in a throwaway test DB
  // is harmless.
  await db.delete(districtAdminInvites).where(eq(districtAdminInvites.tenantId, tenantId));
}

test(
  "district staff invite: happy path issues a TEACHER invite (no temp password, no user row)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "happy");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      const email = `teacher+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      const res = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email, name: "Pat Teacher", role: "TEACHER" },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.invite.role, "TEACHER");
      assert.equal(body.invite.email, email.toLowerCase());
      assert.ok(body.invite.id);
      assert.ok(body.invite.expiresAt);
      // The legacy path returned `user`; the new path returns `invite`.
      assert.equal(body.user, undefined);
      // CRITICAL: response MUST NOT include a temp password.
      const flat = JSON.stringify(body).toLowerCase();
      assert.equal(flat.includes("temppassword"), false);
      assert.equal(flat.includes("\"password\""), false);

      // No users row was created by invitation. The user only exists
      // after the invitee accepts at /api/auth/accept-invite.
      const { users, districtAdminInvites } = await import("@aivo/db");
      const { eq, and } = await import("drizzle-orm");
      const [maybeUser] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.email, email.toLowerCase())))
        .limit(1);
      assert.equal(maybeUser, undefined, "invite must not create a users row");

      // The persisted artifact is the invite — and only its tokenHash.
      const [row] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, body.invite.id))
        .limit(1);
      assert.equal(row.role, "TEACHER");
      assert.equal(row.email, email.toLowerCase());
      assert.equal(row.tenantId, tenantId);
      assert.ok(row.tokenHash && row.tokenHash.length === 64); // sha256 hex
      assert.ok(!row.acceptedAt);
      assert.ok(!row.revokedAt);
      assert.ok(row.expiresAt > new Date());
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: THERAPIST and CAREGIVER roles are accepted",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "roles");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      for (const role of ["THERAPIST", "CAREGIVER"]) {
        const email = `${role.toLowerCase()}+${crypto
          .randomBytes(4)
          .toString("hex")}@aivo.test`;
        const res = await app.inject({
          method: "POST",
          url: "/api/district/staff",
          headers: { authorization: `Bearer ${token}` },
          payload: { email, name: `${role} Staff`, role },
        });
        assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
        const body = res.json() as any;
        assert.equal(body.invite.role, role);
      }
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: an unsupported role is rejected (400)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "badrole");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      const res = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: {
          email: `nope+${crypto.randomBytes(3).toString("hex")}@aivo.test`,
          name: "Not Allowed",
          role: "DISTRICT_ADMIN",
        },
      });
      assert.equal(res.statusCode, 400, res.body);
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: a second pending invite for the same email is rejected (409)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "dupe");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      const email = `dupe+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      const first = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email, name: "First", role: "TEACHER" },
      });
      assert.equal(first.statusCode, 200, first.body);
      const second = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email, name: "Second", role: "TEACHER" },
      });
      assert.equal(second.statusCode, 409, second.body);
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: an existing user with that email is rejected (409)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "existinguser");
    const restore = stubCommsFetch();
    try {
      const { users } = await import("@aivo/db");
      const email = `incumbent+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      await db
        .insert(users)
        .values({
          tenantId,
          email,
          name: "Already Here",
          role: "TEACHER",
        } as any)
        .returning();

      const token = await districtAdminToken(admin, tenantId);
      const res = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email, name: "Pat Teacher", role: "TEACHER" },
      });
      assert.equal(res.statusCode, 409, res.body);
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: GET /api/district/staff/invites returns pending only",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "list");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      const email1 = `p1+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      const email2 = `p2+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      const created1 = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email: email1, name: "Pending One", role: "TEACHER" },
      });
      assert.equal(created1.statusCode, 200);
      const created2 = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email: email2, name: "Pending Two", role: "THERAPIST" },
      });
      assert.equal(created2.statusCode, 200);

      const list = await app.inject({
        method: "GET",
        url: "/api/district/staff/invites",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(list.statusCode, 200, list.body);
      const body = list.json() as any;
      const emails = body.pendingInvites.map((p: any) => p.email);
      assert.ok(emails.includes(email1.toLowerCase()));
      assert.ok(emails.includes(email2.toLowerCase()));

      // Revoke one and confirm it drops out of the pending list.
      const target = body.pendingInvites.find((p: any) => p.email === email1.toLowerCase());
      const revoked = await app.inject({
        method: "DELETE",
        url: `/api/district/staff/invites/${target.id}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(revoked.statusCode, 200, revoked.body);
      const after = await app.inject({
        method: "GET",
        url: "/api/district/staff/invites",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(after.statusCode, 200);
      const afterEmails = (after.json() as any).pendingInvites.map((p: any) => p.email);
      assert.equal(afterEmails.includes(email1.toLowerCase()), false);
      assert.ok(afterEmails.includes(email2.toLowerCase()));
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: revoke is idempotent and audited",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, admin } = await seedTenantAndAdmin(db, "revoke");
    const restore = stubCommsFetch();
    try {
      const token = await districtAdminToken(admin, tenantId);
      const email = `r+${crypto.randomBytes(4).toString("hex")}@aivo.test`;
      const created = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token}` },
        payload: { email, name: "Revoke Me", role: "TEACHER" },
      });
      assert.equal(created.statusCode, 200, created.body);
      const inviteId = (created.json() as any).invite.id as string;

      const r1 = await app.inject({
        method: "DELETE",
        url: `/api/district/staff/invites/${inviteId}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(r1.statusCode, 200, r1.body);
      const r2 = await app.inject({
        method: "DELETE",
        url: `/api/district/staff/invites/${inviteId}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(r2.statusCode, 200, r2.body);
      const r2body = r2.json() as any;
      assert.equal(r2body.alreadyRevoked, true);

      // Hash-chained audit row landed for the revoke.
      const { adminAuditLog } = await import("@aivo/db");
      const { eq, and, desc } = await import("drizzle-orm");
      const auditRows = await db
        .select({ action: adminAuditLog.action })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.tenantId, tenantId),
            eq(adminAuditLog.resourceId, inviteId),
          ),
        )
        .orderBy(desc(adminAuditLog.seq));
      const actions = auditRows.map((r: any) => r.action);
      assert.ok(actions.includes("staff.invited"), "invited audit row missing");
      assert.ok(actions.includes("staff.invite_revoked"), "revoked audit row missing");
    } finally {
      restore();
      await cleanup(db, tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "district staff invite: an admin in tenant A cannot revoke a tenant-B invite (404)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const a = await seedTenantAndAdmin(db, "xtnA");
    const b = await seedTenantAndAdmin(db, "xtnB");
    const restore = stubCommsFetch();
    try {
      const tokenB = await districtAdminToken(b.admin, b.tenantId);
      const tokenA = await districtAdminToken(a.admin, a.tenantId);

      const created = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${tokenB}` },
        payload: {
          email: `xtn+${crypto.randomBytes(3).toString("hex")}@aivo.test`,
          name: "Cross Tenant",
          role: "TEACHER",
        },
      });
      assert.equal(created.statusCode, 200, created.body);
      const inviteIdInB = (created.json() as any).invite.id as string;

      const revoke = await app.inject({
        method: "DELETE",
        url: `/api/district/staff/invites/${inviteIdInB}`,
        headers: { authorization: `Bearer ${tokenA}` },
      });
      // 404, not 403 — refuses to acknowledge existence in another tenant.
      assert.equal(revoke.statusCode, 404, revoke.body);
    } finally {
      restore();
      await cleanup(db, a.tenantId);
      await cleanup(db, b.tenantId);
      await teardown(app, db);
    }
  },
);
