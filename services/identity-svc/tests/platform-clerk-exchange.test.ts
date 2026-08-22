/**
 * WS-R2 — dedicated CONTROL-PLANE Clerk exchange
 * (src/routes/platform-clerk-exchange.ts).
 *
 * Proves the enforcement list the red-team required, against a real
 * database (skips without DATABASE_URL, same as the customer-exchange
 * suite):
 *   - dark by default: unprovisioned → non-disclosing 404;
 *   - separate instance pinning: customer-issuer tokens and azp-less tokens
 *     are refused (the control plane is browser-only);
 *   - pre-existing privileged link ONLY: a Clerk-verified operator with a
 *     matching verified email but no identity_links row is refused —
 *     platform_link_required, never email adoption;
 *   - platform role only: a platform-issuer link pointing at a customer
 *     role is refused;
 *   - MFA forced: a linked PLATFORM_ADMIN gets mfaPending (never a token),
 *     and when the challenge cannot even be delivered the route fails
 *     closed (502) rather than minting anything;
 *   - deactivated operators are refused with the generic 401.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { generateKeyPairSync } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";

const SKIP = !process.env.DATABASE_URL;

const PLATFORM_ISSUER = "https://clerk.platform.test.aivo";
const PLATFORM_AZP = "https://admin.test.aivo";
const CUSTOMER_ISSUER = "https://clerk.test.aivo";

const platformKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const customerKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });

process.env.PLATFORM_CLERK_ENABLED = "true";
process.env.CLERK_PLATFORM_ISSUER = PLATFORM_ISSUER;
process.env.CLERK_PLATFORM_JWT_KEY = platformKeys.publicKey.export({
  type: "spki",
  format: "pem",
}) as string;
process.env.CLERK_PLATFORM_AUTHORIZED_PARTIES = PLATFORM_AZP;

const PLATFORM_PRIVATE_PEM = platformKeys.privateKey.export({
  type: "pkcs8",
  format: "pem",
}) as string;
const CUSTOMER_PRIVATE_PEM = customerKeys.privateKey.export({
  type: "pkcs8",
  format: "pem",
}) as string;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}
function newSubject(): string {
  return `user_2p${crypto.randomBytes(9).toString("hex")}`;
}

async function signPlatformToken(
  subject: string,
  opts: { issuer?: string; azp?: string | null; privatePem?: string } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const { issuer = PLATFORM_ISSUER, azp = PLATFORM_AZP, privatePem = PLATFORM_PRIVATE_PEM } = opts;
  const jwt = new SignJWT({
    sid: `sess_2p${crypto.randomBytes(8).toString("hex")}`,
    ...(azp === null ? {} : { azp }),
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject(subject)
    .setIssuer(issuer)
    .setIssuedAt(now - 5)
    .setNotBefore(now - 5)
    .setExpirationTime(now + 600);
  return jwt.sign(await importPKCS8(privatePem, "RS256"));
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerPlatformClerkExchangeRoutes } = await import(
    "../src/routes/platform-clerk-exchange.js"
  );
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerPlatformClerkExchangeRoutes(app);
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedTenant(db: any) {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Platform Clerk ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return tenant;
}

async function seedUser(db: any, tenantId: string | null, over: Record<string, unknown> = {}) {
  const { users } = await import("@aivo/db");
  const [user] = await db
    .insert(users)
    .values({
      tenantId,
      email: `platform-clerk-${stamp()}@example.test`,
      name: "Platform Clerk Tester",
      role: "PLATFORM_ADMIN",
      emailVerified: true,
      ...over,
    } as any)
    .returning();
  return user;
}

async function seedLink(
  db: any,
  input: { userId: string; tenantId: string | null; subject: string; status?: string },
) {
  const { identityLinks } = await import("@aivo/db");
  await db.insert(identityLinks).values({
    userId: input.userId,
    tenantId: input.tenantId,
    provider: "clerk",
    issuer: PLATFORM_ISSUER,
    externalId: input.subject,
    email: null,
    emailVerified: true,
    displayName: "Platform Clerk Tester",
    status: input.status ?? "active",
    migrationSource: "migration",
    lastUsedAt: new Date(),
  } as any);
}

async function seedVerifiedEmail(db: any, userId: string, email: string) {
  const { userContactMethods } = await import("@aivo/db");
  await db
    .insert(userContactMethods)
    .values({
      userId,
      type: "email",
      value: email,
      valueNormalized: email.toLowerCase(),
      verifiedAt: new Date(),
      isPrimary: true,
      source: "e2e-fixture",
      updatedAt: new Date(),
    } as any)
    .onConflictDoNothing();
}

async function cleanup(db: any, ids: { userIds?: string[]; tenantIds?: string[] }) {
  const { sessions, users, tenants, mfaCodes } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const userIds = (ids.userIds ?? []).filter(Boolean);
  const tenantIds = (ids.tenantIds ?? []).filter(Boolean);
  if (userIds.length > 0) {
    // admin_audit_log carries no FK by design — rows never block deletion.
    // The failed email-MFA path still writes its mfa_codes row (the code is
    // created before the send is attempted) — no cascade, delete first.
    await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds)); // links cascade
  }
  if (tenantIds.length > 0) {
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  }
}

function exchange(app: any, token?: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/platform/clerk-exchange",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

async function withEnv(
  patch: Record<string, string | undefined>,
  fn: () => Promise<void>,
): Promise<void> {
  const prior = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(patch)) {
    prior.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const [k, v] of prior) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

// ---------------------------------------------------------------------------

test("dark by default: without the flag (or with incomplete pinning) the door is a 404", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    await withEnv({ PLATFORM_CLERK_ENABLED: undefined }, async () => {
      const res = await exchange(app, await signPlatformToken(newSubject()));
      assert.equal(res.statusCode, 404, res.body);
      assert.deepEqual(res.json(), { error: "Not found" });
    });
    await withEnv({ CLERK_PLATFORM_AUTHORIZED_PARTIES: "" }, async () => {
      const res = await exchange(app, await signPlatformToken(newSubject()));
      assert.equal(res.statusCode, 404, "incomplete pinning must stay dark");
    });
  } finally {
    await teardown(app, db);
  }
});

test("instance pinning: customer-issuer tokens and azp-less tokens are refused 401", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    // Signed by the CUSTOMER instance key + issuer — signature fails against
    // the platform key: the strongest cross-instance guarantee.
    const foreign = await signPlatformToken(newSubject(), {
      issuer: CUSTOMER_ISSUER,
      privatePem: CUSTOMER_PRIVATE_PEM,
    });
    assert.equal((await exchange(app, foreign)).statusCode, 401);

    // Right key, wrong issuer claim.
    const wrongIss = await signPlatformToken(newSubject(), { issuer: CUSTOMER_ISSUER });
    assert.equal((await exchange(app, wrongIss)).statusCode, 401);

    // No azp: allowed on the customer exchange (native apps), REFUSED here.
    const azpless = await signPlatformToken(newSubject(), { azp: null });
    assert.equal((await exchange(app, azpless)).statusCode, 401);

    // Foreign azp.
    const wrongAzp = await signPlatformToken(newSubject(), { azp: "https://app.test.aivo" });
    assert.equal((await exchange(app, wrongAzp)).statusCode, 401);

    // No bearer at all.
    assert.equal((await exchange(app)).statusCode, 401);
  } finally {
    await teardown(app, db);
  }
});

test("no adoption lane: verified-email match without a link is platform_link_required", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const tenant = await seedTenant(db);
  const user = await seedUser(db, tenant.id);
  await seedVerifiedEmail(db, user.id, user.email);
  try {
    const res = await exchange(app, await signPlatformToken(newSubject()));
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(res.json(), { error: "platform_link_required" });
  } finally {
    await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});

test("linked PLATFORM_ADMIN: MFA is forced — mfaPending, never a token; TOTP needs no comms", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const tenant = await seedTenant(db);
  // TOTP-enrolled so the challenge has no email side-effect in this env.
  const user = await seedUser(db, tenant.id, {
    mfaEnabled: true,
    mfaMethod: "totp",
    totpSecretEncrypted: "test-secret",
  });
  const subject = newSubject();
  await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
  try {
    const res = await exchange(app, await signPlatformToken(subject));
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.mfaPending, true);
    assert.equal(body.mfaMethod, "totp");
    assert.ok(typeof body.mfaToken === "string" && body.mfaToken.length > 0);
    assert.ok(!("accessToken" in body), "never a token before the MFA step");
    assert.ok(!("user" in body), "never a profile before the MFA step");
    // P1-3: the VERIFIED Clerk identity rides the challenge response so the
    // BFF can anchor the eventual session to it.
    const clerk = body.clerk as Record<string, unknown>;
    assert.equal(clerk?.issuer, PLATFORM_ISSUER);
    assert.equal(clerk?.subject, subject);
    assert.match(String(clerk?.sessionId), /^sess_/);
  } finally {
    await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});

test("email-MFA delivery failure fails CLOSED (502) — nothing minted", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const tenant = await seedTenant(db);
  // Default email method; no comms-svc is reachable in this environment, so
  // the challenge send throws — the route must refuse, not continue.
  const user = await seedUser(db, tenant.id);
  const subject = newSubject();
  await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
  try {
    const res = await exchange(app, await signPlatformToken(subject));
    assert.equal(res.statusCode, 502, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.ok(!("accessToken" in body) && !("mfaToken" in body));
  } finally {
    await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});

test("platform-issuer link onto a customer role is ROLE_NOT_AUTHORIZED; deactivated is generic 401", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const tenant = await seedTenant(db);
  const parent = await seedUser(db, tenant.id, { role: "PARENT" });
  const parentSubject = newSubject();
  await seedLink(db, { userId: parent.id, tenantId: tenant.id, subject: parentSubject });
  const gone = await seedUser(db, tenant.id, { deactivatedAt: new Date() });
  const goneSubject = newSubject();
  await seedLink(db, { userId: gone.id, tenantId: tenant.id, subject: goneSubject });
  try {
    const res = await exchange(app, await signPlatformToken(parentSubject));
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(res.json(), { error: "ROLE_NOT_AUTHORIZED" });

    const res2 = await exchange(app, await signPlatformToken(goneSubject));
    assert.equal(res2.statusCode, 401, res2.body);
    assert.deepEqual(res2.json(), { error: "unauthorized" });
  } finally {
    await cleanup(db, { userIds: [parent.id, gone.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});
