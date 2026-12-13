/**
 * Clerk → AIVO token-exchange tests (ADR 0022, Phase 13 — backend "exchange").
 *
 * Full-fidelity Clerk simulation without a Clerk account:
 *  - session tokens are signed in-test with a local RSA key whose PUBLIC PEM
 *    is exported into CLERK_JWT_KEY, so the route runs the REAL @clerk/backend
 *    networkless verification path;
 *  - the Backend API is replaced through the route's injectable deps
 *    ({ fetchProfile }) with an in-memory fixture map.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto, { generateKeyPairSync } from "node:crypto";
import argon2 from "argon2";
import { SignJWT, importPKCS8 } from "jose";
import type { ClerkUserProfile } from "../src/lib/clerk/client.js";
import { supportRefFromRequestId } from "../src/lib/support-ref.js";

const SKIP = !process.env.DATABASE_URL;

const ISSUER = "https://clerk.test.aivo";
const AZP = "https://app.test.aivo";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_exchange_suite";
process.env.CLERK_JWT_KEY = publicKey.export({ type: "spki", format: "pem" }) as string;
process.env.CLERK_ISSUER = ISSUER;
process.env.CLERK_AUTHORIZED_PARTIES = AZP;
delete process.env.CLERK_AUDIENCE;
delete process.env.CLERK_PARENT_SIGNUP_ENABLED;
delete process.env.CLERK_MIGRATION_ENABLED;
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }) as string;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function newSubject(): string {
  return `user_2x${crypto.randomBytes(9).toString("hex")}`;
}

async function signSessionToken(
  subject: string,
  opts: { expiresInSeconds?: number; sid?: string; fva?: [number, number] } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const { expiresInSeconds = 600, sid = `sess_2x${crypto.randomBytes(8).toString("hex")}` } = opts;
  return new SignJWT({ sid, azp: AZP, ...(opts.fva ? { fva: opts.fva } : {}) })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setIssuedAt(now - 5)
    .setNotBefore(now - 5)
    .setExpirationTime(now + expiresInSeconds)
    .sign(await importPKCS8(PRIVATE_PEM, "RS256"));
}

/** In-memory Clerk Backend API: fetchProfile resolves from here or throws. */
const profiles = new Map<string, ClerkUserProfile>();
/** Subjects whose profile fetch throws a SPECIFIC error (Clerk-shaped stubs). */
const profileErrors = new Map<string, unknown>();
const fetchProfile = async (clerkUserId: string): Promise<ClerkUserProfile> => {
  const err = profileErrors.get(clerkUserId);
  if (err !== undefined) throw err;
  const profile = profiles.get(clerkUserId);
  if (!profile) throw new Error("clerk backend api unavailable (test fixture missing)");
  return profile;
};

function registerProfile(
  clerkUserId: string,
  over: Partial<ClerkUserProfile> = {},
): ClerkUserProfile {
  const emails = over.verifiedEmails ?? [];
  const phones = over.verifiedPhones ?? [];
  const profile: ClerkUserProfile = {
    clerkUserId,
    verifiedEmails: emails,
    verifiedPhones: phones,
    primaryEmail: emails[0] ?? null,
    primaryPhone: phones[0] ?? null,
    identifierIds: Object.fromEntries(
      [...emails, ...phones].map((v, i) => [v, `idn_${i}_${clerkUserId.slice(-8)}`]),
    ),
    firstName: "Casey",
    lastName: "Parent",
    imageUrl: null,
    externalId: null,
    ...over,
  };
  profiles.set(clerkUserId, profile);
  return profile;
}

async function bootstrap(opts: { withAuthRoutes?: boolean } = {}) {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerClerkExchangeRoutes } = await import("../src/routes/clerk-exchange.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  _resetClerkConfigCache();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerClerkExchangeRoutes(app, { fetchProfile });
  if (opts.withAuthRoutes) {
    const { registerAuthRoutes } = await import("../src/routes/auth.js");
    await registerAuthRoutes(app);
  }
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  const { _resetClerkExchangeLimiter } = await import("../src/routes/clerk-exchange.js");
  _resetClerkExchangeLimiter();
  await app.close();
  await closeDb(db);
}

/** Temporarily flip feature-flag env vars, resetting the config cache both ways. */
async function withFlags(
  flags: Record<string, string | undefined>,
  fn: () => Promise<void>,
): Promise<void> {
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  const saved = new Map<string, string | undefined>();
  for (const key of Object.keys(flags)) saved.set(key, process.env[key]);
  try {
    for (const [key, value] of Object.entries(flags)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    _resetClerkConfigCache();
    await fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    _resetClerkConfigCache();
  }
}

async function seedTenant(db: any, over: Record<string, unknown> = {}) {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Clerk Exchange ${stamp()}`, type: "B2C_FAMILY", ...over } as any)
    .returning();
  return tenant;
}

async function seedUser(db: any, tenantId: string, over: Record<string, unknown> = {}) {
  const { users } = await import("@aivo/db");
  const [user] = await db
    .insert(users)
    .values({
      tenantId,
      email: `clerk-ex-${stamp()}@example.test`,
      name: "Clerk Exchange Tester",
      role: "PARENT",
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
  const [link] = await db
    .insert(identityLinks)
    .values({
      userId: input.userId,
      tenantId: input.tenantId,
      provider: "clerk",
      issuer: ISSUER,
      externalId: input.subject,
      status: input.status ?? "active",
      migrationSource: "migration",
      emailVerified: true,
    } as any)
    .returning();
  return link;
}

/** FK-ordered cleanup for everything a test (or the route) created. */
async function cleanup(db: any, ids: { userIds?: string[]; tenantIds?: string[] }) {
  const { districtAdminInvites, sessions, users, tenants } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const userIds = (ids.userIds ?? []).filter(Boolean);
  const tenantIds = (ids.tenantIds ?? []).filter(Boolean);
  if (tenantIds.length > 0) {
    await db.delete(districtAdminInvites).where(inArray(districtAdminInvites.tenantId, tenantIds));
  }
  if (userIds.length > 0) {
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
    // identity_links / user_contact_methods / clerk_migration_ledger cascade.
    await db.delete(users).where(inArray(users.id, userIds));
  }
  if (tenantIds.length > 0) {
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  }
}

function decodeClaims(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()) as Record<
    string,
    unknown
  >;
}

/** Crockford base32 (lib/support-ref.ts): no I/L/O/U. */
const SUPPORT_REF_RE = /^AIVO-[0-9A-HJKMNP-TV-Z]{4}$/;

/**
 * Deterministic/terminal refusals (403/409/5xx) from the exchange route carry
 * exactly the enumeration-safe error plus a log-only support ref (contract
 * 03), and every refusal echoes the request id for correlation. 401/429 stay
 * ref-free — a retry answers those, not support.
 */
function assertRefusal(res: any, status: number, error: string): Record<string, unknown> {
  assert.equal(res.statusCode, status, res.body);
  const body = res.json() as Record<string, unknown>;
  assert.equal(body.error, error);
  assert.match(String(body.ref), SUPPORT_REF_RE);
  assert.deepEqual(Object.keys(body).sort(), ["error", "ref"], "error + ref, nothing else");
  assert.ok(res.headers["x-request-id"], "request id echoed for correlation");
  return body;
}

async function exchange(app: any, clerkToken: string, body: Record<string, unknown> = {}) {
  return app.inject({
    method: "POST",
    url: "/api/auth/clerk/exchange",
    headers: { authorization: `Bearer ${clerkToken}` },
    payload: body,
  });
}

// ---------------------------------------------------------------------------
// Linked path + claim parity with legacy login
// ---------------------------------------------------------------------------

test(
  "linked identity: 200, sub is the AIVO UUID, claim keys match legacy login, no refresh credential",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap({ withAuthRoutes: true });
    const password = "Str0ng-Passw0rd!42clerk";
    const tenant = await seedTenant(db);
    const user = await seedUser(db, tenant.id, {
      passwordHash: await argon2.hash(password),
      passwordChangedAt: new Date(),
    });
    const subject = newSubject();
    await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
    registerProfile(subject, { verifiedEmails: [user.email] });
    try {
      const res = await exchange(app, await signSessionToken(subject, { expiresInSeconds: 600 }));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;

      // The AIVO UUID stays the subject of AIVO JWTs — never the Clerk id.
      const claims = decodeClaims(body.accessToken);
      assert.equal(claims.sub, user.id);
      assert.match(String(claims.sub), UUID_RE);
      assert.ok(!String(claims.sub).startsWith("user_"));
      assert.equal(claims.tenantId, tenant.id);
      assert.equal(claims.role, "PARENT");
      assert.ok(Array.isArray(claims.availableRoles) && (claims.availableRoles as string[]).includes("PARENT"));
      assert.ok(Array.isArray(claims.permissions), "permissions claim present");

      // Claim parity: the legacy password login mints the SAME claim shape.
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password },
      });
      assert.equal(login.statusCode, 200, login.body);
      const legacyClaims = decodeClaims((login.json() as any).accessToken);
      assert.deepEqual(
        Object.keys(claims).sort(),
        Object.keys(legacyClaims).sort(),
        "clerk-exchange claim KEY SET must equal the legacy login claim key set",
      );

      // TTL: the adult maximum, same as the legacy password path. NOT the
      // verified Clerk token's residual life — that is a 60-second bearer
      // proof, not the session (see aivoTokenTtlSeconds).
      assert.equal(body.expiresIn, 900, "the adult max, independent of the proof");
      assert.equal(body.tokenType, "Bearer");

      // Clerk mode issues NO durable AIVO credential: re-exchange is refresh.
      assert.ok(!("refreshToken" in body), "no refresh token in a clerk exchange");
      assert.equal(res.headers["set-cookie"], undefined, "no cookies on a clerk exchange");

      assert.equal(body.user.id, user.id);
      assert.equal(body.user.role, "PARENT");
      assert.equal(body.activeContext.tenantId, tenant.id);
      assert.ok(Array.isArray(body.contexts.workspaces));
      assert.equal(body.onboarding.resolution, "linked");
      assert.equal(body.onboarding.isNewUser, false);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// A Clerk SESSION TOKEN lives 60 seconds — measured against a live instance,
// where a freshly minted token carries `exp - iat == 60`. The exchange must
// work across that whole window, and hand back the normal 15-minute adult
// token: the proof's freshness is not the session's lifetime. The service
// once required 60 s of REMAINING life and capped the AIVO token by what was
// left, which refused every real token (401, "Your session expired") and
// would have issued 60-second sessions to anyone who slipped through.
test(
  "a real 60s Clerk token exchanges through its whole life for a full adult token",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tenant = await seedTenant(db);
    const user = await seedUser(db, tenant.id);
    const subject = newSubject();
    await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
    registerProfile(subject, { verifiedEmails: [user.email] });
    try {
      // Freshly minted, exactly as Clerk issues it.
      const fresh = await exchange(app, await signSessionToken(subject, { expiresInSeconds: 60 }));
      assert.equal(fresh.statusCode, 200, fresh.body);
      assert.equal((fresh.json() as any).expiresIn, 15 * 60, "full adult TTL, not the proof's");

      // Most of the minute already spent — a handed-on token, a slow device.
      const aging = await exchange(app, await signSessionToken(subject, { expiresInSeconds: 8 }));
      assert.equal(aging.statusCode, 200, aging.body);
      assert.equal((aging.json() as any).expiresIn, 15 * 60);

      // About to die mid-request: still refused, generically.
      const dying = await exchange(app, await signSessionToken(subject, { expiresInSeconds: 3 }));
      assert.equal(dying.statusCode, 401, dying.body);
      assert.deepEqual(dying.json(), { error: "unauthorized" });
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Ledger (pre-migrated) path
// ---------------------------------------------------------------------------

test(
  "migration-ledger pre-link: exchange creates the identity link with migrationSource=migration",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { identityLinks, clerkMigrationLedger } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const user = await seedUser(db, tenant.id);
    const subject = newSubject();
    await db.insert(clerkMigrationLedger).values({
      userId: user.id,
      clerkUserId: subject,
      issuer: ISSUER,
      status: "created",
    } as any);
    registerProfile(subject, { verifiedEmails: [user.email] });
    try {
      const res = await exchange(app, await signSessionToken(subject));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.user.id, user.id);
      assert.equal(body.onboarding.resolution, "ledger");

      const [link] = await db
        .select()
        .from(identityLinks)
        .where(
          and(
            eq(identityLinks.provider, "clerk"),
            eq(identityLinks.issuer, ISSUER),
            eq(identityLinks.externalId, subject),
          ),
        )
        .limit(1);
      assert.ok(link, "identity link created by the ledger path");
      assert.equal(link.userId, user.id);
      assert.equal(link.migrationSource, "migration");
      assert.equal(link.status, "active");

      // Second exchange rides the link (path 1).
      const again = await exchange(app, await signSessionToken(subject));
      assert.equal(again.statusCode, 200, again.body);
      assert.equal((again.json() as any).onboarding.resolution, "linked");
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Invitation path
// ---------------------------------------------------------------------------

async function seedInvite(
  db: any,
  input: {
    tenantId: string;
    inviterId: string;
    email: string;
    role?: string;
    expiresAt?: Date;
    revokedAt?: Date | null;
  },
): Promise<{ invite: any; rawToken: string }> {
  const { districtAdminInvites } = await import("@aivo/db");
  const rawToken = crypto.randomBytes(24).toString("hex");
  const [invite] = await db
    .insert(districtAdminInvites)
    .values({
      tenantId: input.tenantId,
      email: input.email,
      name: "Invited Admin",
      role: input.role ?? "DISTRICT_ADMIN",
      invitedBy: input.inviterId,
      tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: input.expiresAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
      revokedAt: input.revokedAt ?? null,
    } as any)
    .returning();
  return { invite, rawToken };
}

test(
  "invitation: exchange creates the invited user with the invite's role/tenant, single-use",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { districtAdminInvites, users, identityLinks } = await import("@aivo/db");
    const { eq, and, sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const inviteEmail = `clerk-invitee-${stamp()}@example.test`;
    const { invite } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: inviteEmail,
    });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [inviteEmail] });
    let createdUserId: string | null = null;
    try {
      const res = await exchange(app, await signSessionToken(subject));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      createdUserId = body.user.id;
      assert.equal(body.onboarding.resolution, "invitation");
      assert.equal(body.onboarding.isNewUser, true);
      // Scope comes exclusively from the invite row.
      assert.equal(body.user.role, "DISTRICT_ADMIN");
      assert.equal(body.user.tenantId, tenant.id);
      const claims = decodeClaims(body.accessToken);
      assert.equal(claims.role, "DISTRICT_ADMIN");
      assert.equal(claims.tenantId, tenant.id);

      const [inviteRow] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, invite.id))
        .limit(1);
      assert.ok(inviteRow.acceptedAt, "invite consumed");
      assert.equal(inviteRow.acceptedUserId, createdUserId);

      const [userRow] = await db.select().from(users).where(eq(users.id, createdUserId!)).limit(1);
      assert.equal(userRow.role, "DISTRICT_ADMIN");
      assert.equal(userRow.emailVerified, true);

      // Second exchange resolves through the link — no second acceptance.
      const again = await exchange(app, await signSessionToken(subject));
      assert.equal(again.statusCode, 200, again.body);
      assert.equal((again.json() as any).onboarding.resolution, "linked");
      assert.equal((again.json() as any).user.id, createdUserId);
      const linkCount = await db
        .select()
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
      assert.equal(linkCount.length, 1);
      const dupes = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${inviteEmail}`);
      assert.equal(dupes.length, 1, "exactly one invited user row");
    } finally {
      await cleanup(db, {
        userIds: [inviter.id, ...(createdUserId ? [createdUserId] : [])],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "expired or revoked invitations create nothing (fall through to signup_disabled)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const expiredEmail = `clerk-expired-${stamp()}@example.test`;
    const revokedEmail = `clerk-revoked-${stamp()}@example.test`;
    await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: expiredEmail,
      expiresAt: new Date(Date.now() - 60_000),
    });
    await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: revokedEmail,
      revokedAt: new Date(),
    });
    const subjectA = newSubject();
    const subjectB = newSubject();
    registerProfile(subjectA, { verifiedEmails: [expiredEmail] });
    registerProfile(subjectB, { verifiedEmails: [revokedEmail] });
    try {
      // Bootstrap off (default in this suite) → a dead invite grants nothing.
      const expired = await exchange(app, await signSessionToken(subjectA));
      assertRefusal(expired, 403, "signup_disabled");
      const revoked = await exchange(app, await signSessionToken(subjectB));
      assertRefusal(revoked, 403, "signup_disabled");

      for (const email of [expiredEmail, revokedEmail]) {
        const rows = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
        assert.equal(rows.length, 0, `no user may be created for ${email.split("@")[0]}`);
      }
    } finally {
      await cleanup(db, { userIds: [inviter.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Verified-email migration matching
// ---------------------------------------------------------------------------

test(
  "email match links a unique PARENT; a staff account matched by email is 409 identity_review",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { identityLinks } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const parent = await seedUser(db, tenant.id, { role: "PARENT" });
    const teacher = await seedUser(db, tenant.id, { role: "TEACHER" });
    const parentSubject = newSubject();
    const teacherSubject = newSubject();
    registerProfile(parentSubject, { verifiedEmails: [parent.email] });
    registerProfile(teacherSubject, { verifiedEmails: [teacher.email] });
    try {
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const linked = await exchange(app, await signSessionToken(parentSubject));
        assert.equal(linked.statusCode, 200, linked.body);
        const body = linked.json() as any;
        assert.equal(body.user.id, parent.id);
        assert.equal(body.onboarding.resolution, "email");
        const [link] = await db
          .select()
          .from(identityLinks)
          .where(
            and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, parentSubject)),
          )
          .limit(1);
        assert.ok(link);
        assert.equal(link.userId, parent.id);
        assert.equal(link.migrationSource, "login");

        // Privileged roles NEVER auto-link by identifier match.
        const staff = await exchange(app, await signSessionToken(teacherSubject));
        assertRefusal(staff, 409, "identity_review");
        const staffLinks = await db
          .select()
          .from(identityLinks)
          .where(
            and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, teacherSubject)),
          );
        assert.equal(staffLinks.length, 0, "no link for the teacher");
      });

      // With the migration flag OFF the LINK is still inert — but the adult
      // is not therefore unknown. The flag gates auto-linking, not collision
      // detection, so a known address is reviewed (409) rather than falling
      // through to the public bootstrap that would fork a shadow account.
      const offSubject = newSubject();
      const parent2 = await seedUser(db, tenant.id, { role: "PARENT" });
      registerProfile(offSubject, { verifiedEmails: [parent2.email] });
      try {
        const off = await exchange(app, await signSessionToken(offSubject));
        assertRefusal(off, 409, "identity_review");
        const offLinks = await db
          .select()
          .from(identityLinks)
          .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, offSubject)));
        assert.equal(offLinks.length, 0, "migration off links nothing");
      } finally {
        await cleanup(db, { userIds: [parent2.id] });
      }

      // ...and the signup gate itself is untouched: an address AIVO has never
      // seen still gets the signup refusal, not the collision answer.
      const strangerSubject = newSubject();
      registerProfile(strangerSubject, { verifiedEmails: [`clerk-stranger-${stamp()}@example.test`] });
      const stranger = await exchange(app, await signSessionToken(strangerSubject));
      assertRefusal(stranger, 403, "signup_disabled");
    } finally {
      await cleanup(db, { userIds: [parent.id, teacher.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Wrong-surface resolution (red-team round 3, gap B): a platform operator on
// the customer door is a HANDOFF, never a review and never a link
// ---------------------------------------------------------------------------

test(
  "an UNLINKED platform identity gets the wrong-surface door in BOTH migration postures — never review, never a link",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { identityLinks, auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const operator = await seedUser(db, tenant.id, { role: "PLATFORM_ADMIN" });
    const support = await seedUser(db, tenant.id, { role: "SUPPORT" });
    let twinId: string | null = null;

    const assertWrongSurface = async (subject: string) => {
      const res = await exchange(app, await signSessionToken(subject));
      assert.equal(res.statusCode, 403, res.body);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.error, "platform_surface_required");
      assert.equal(body.next, "https://admin.aivolearning.com/login");
      assert.match(String(body.ref), SUPPORT_REF_RE);
      assert.deepEqual(Object.keys(body).sort(), ["error", "next", "ref"]);
      const links = await db
        .select()
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
      assert.equal(links.length, 0, "wrong-surface resolution links NOTHING");
      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "PLATFORM_SURFACE_REFUSED"),
            eq(auditEvents.resourceId, subject),
          ),
        );
      assert.ok(audits.length >= 1, "refusal audited as PLATFORM_SURFACE_REFUSED");
    };

    try {
      // Migration ON: identifier paths 4/5 answer with the door, including
      // for scoped staff roles.
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const s1 = newSubject();
        registerProfile(s1, { verifiedEmails: [operator.email] });
        await assertWrongSurface(s1);
        const s2 = newSubject();
        registerProfile(s2, { verifiedEmails: [support.email] });
        await assertWrongSurface(s2);
      });

      // Migration OFF (the production posture): gate 6 answers with the same
      // door for a UNIQUE platform holder…
      await withFlags({ CLERK_MIGRATION_ENABLED: "false" }, async () => {
        const s3 = newSubject();
        registerProfile(s3, { verifiedEmails: [operator.email] });
        await assertWrongSurface(s3);

        // …while ambiguity (two holders of the identifier) stays the
        // enumeration-safe generic review.
        const twin = await seedUser(db, tenant.id, {
          role: "PLATFORM_ADMIN",
          email: operator.email,
        });
        twinId = twin.id;
        const s4 = newSubject();
        registerProfile(s4, { verifiedEmails: [operator.email] });
        const amb = await exchange(app, await signSessionToken(s4));
        assertRefusal(amb, 409, "identity_review");
      });
    } finally {
      await cleanup(db, {
        userIds: [operator.id, support.id, ...(twinId ? [twinId] : [])],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "account entry v2 with migration ON still detects known addresses: review for adults and staff, the platform door for operators, signup refusal only for strangers",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { identityLinks, auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const parent = await seedUser(db, tenant.id, { role: "PARENT" });
    const teacher = await seedUser(db, tenant.id, { role: "TEACHER" });
    const operator = await seedUser(db, tenant.id, { role: "PLATFORM_ADMIN" });
    const sharedEmail = `clerk-v2-shared-${stamp()}@example.test`;
    const twinA = await seedUser(db, tenant.id, { email: sharedEmail });
    const twinB = await seedUser(db, tenant.id, { email: sharedEmail });
    const linksFor = (subject: string) =>
      db.select().from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
    const auditsFor = (subject: string, eventType: string) =>
      db.select().from(auditEvents)
        .where(and(eq(auditEvents.eventType, eventType), eq(auditEvents.resourceId, subject)));
    try {
      await withFlags({ AIVO_AUTH_ENTRY_V2: "true", CLERK_MIGRATION_ENABLED: "true" }, async () => {
        // v2 never auto-links by address, so each known holder is a review,
        // never a link and never "sign-ups are paused".
        for (const [label, email] of [["parent", parent.email], ["staff", teacher.email], ["duplicate", sharedEmail]] as const) {
          const subject = newSubject();
          registerProfile(subject, { verifiedEmails: [email] });
          assertRefusal(await exchange(app, await signSessionToken(subject)), 409, "identity_review");
          assert.equal((await linksFor(subject)).length, 0, `${label}: nothing is linked`);
          assert.ok((await auditsFor(subject, "CLERK_IDENTITY_COLLISION")).length >= 1, `${label}: the collision is audited`);
        }

        const operatorSubject = newSubject();
        registerProfile(operatorSubject, { verifiedEmails: [operator.email] });
        const wrongSurface = await exchange(app, await signSessionToken(operatorSubject));
        assert.equal(wrongSurface.statusCode, 403, wrongSurface.body);
        assert.equal(wrongSurface.json().error, "platform_surface_required");
        assert.equal((await linksFor(operatorSubject)).length, 0, "the operator is linked to nothing");
        assert.ok((await auditsFor(operatorSubject, "PLATFORM_SURFACE_REFUSED")).length >= 1, "the refusal is audited");

        const strangerSubject = newSubject();
        registerProfile(strangerSubject, { verifiedEmails: [`clerk-v2-stranger-${stamp()}@example.test`] });
        assertRefusal(await exchange(app, await signSessionToken(strangerSubject)), 403, "signup_disabled");
      });
    } finally {
      await cleanup(db, {
        userIds: [parent.id, teacher.id, operator.id, twinA.id, twinB.id],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "ambiguous email (two AIVO users) → 409 identity_review + CLERK_IDENTITY_COLLISION audit",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { auditEvents, identityLinks } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const sharedEmail = `clerk-shared-${stamp()}@example.test`;
    const userA = await seedUser(db, tenant.id, { email: sharedEmail });
    const userB = await seedUser(db, tenant.id, { email: sharedEmail });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [sharedEmail] });
    try {
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const res = await exchange(app, await signSessionToken(subject));
        // Enumeration-safe: the generic body discloses nothing; the ref is
        // resolvable only in server logs.
        assertRefusal(res, 409, "identity_review");
      });
      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_IDENTITY_COLLISION"),
            eq(auditEvents.resourceId, subject),
          ),
        );
      assert.ok(audits.length >= 1, "collision audit row exists");
      assert.equal((audits[0].details as any).kind, "email");
      const links = await db
        .select()
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
      assert.equal(links.length, 0, "no link on a collision");
    } finally {
      await cleanup(db, { userIds: [userA.id, userB.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Public PARENT bootstrap
// ---------------------------------------------------------------------------

test(
  "bootstrap: unknown identity becomes PARENT in a fresh B2C tenant; client input cannot set role",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, tenants, userContactMethods, auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const subject = newSubject();
    const email = `clerk-boot-${stamp()}@example.test`;
    registerProfile(subject, {
      verifiedEmails: [email],
      verifiedPhones: ["+15550100199"],
      firstName: "Boot",
      lastName: "Strap",
    });
    let createdUserId: string | null = null;
    let createdTenantId: string | null = null;
    try {
      await withFlags({ CLERK_PARENT_SIGNUP_ENABLED: "true" }, async () => {
        // Hostile body: role/tenant must be ignored — they are never read.
        const res = await exchange(app, await signSessionToken(subject), {
          role: "PLATFORM_ADMIN",
          tenantId: "11111111-1111-1111-1111-111111111111",
        });
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json() as any;
        createdUserId = body.user.id;
        createdTenantId = body.user.tenantId;
        assert.equal(body.user.role, "PARENT", "public signup mints PARENT only");
        assert.notEqual(body.user.tenantId, "11111111-1111-1111-1111-111111111111");
        assert.equal(decodeClaims(body.accessToken).role, "PARENT");
        assert.equal(body.onboarding.resolution, "bootstrap");
        assert.equal(body.onboarding.state, "parent_onboarding");
        assert.equal(body.onboarding.isNewUser, true);

        const [userRow] = await db.select().from(users).where(eq(users.id, createdUserId!)).limit(1);
        assert.equal(userRow.role, "PARENT");
        assert.equal(userRow.provisionedBy, "clerk");
        const [tenantRow] = await db
          .select()
          .from(tenants)
          .where(eq(tenants.id, createdTenantId!))
          .limit(1);
        assert.equal(tenantRow.type, "B2C_FAMILY", "fresh family tenant, never a client-named one");

        // Verified contact methods are projected.
        const contacts = await db
          .select()
          .from(userContactMethods)
          .where(eq(userContactMethods.userId, createdUserId!));
        const values = contacts.map((c: any) => `${c.type}:${c.valueNormalized}`).sort();
        assert.deepEqual(values, [`email:${email}`, "phone:+15550100199"]);

        // REGISTER audit with source clerk.
        const audits = await db
          .select()
          .from(auditEvents)
          .where(
            and(eq(auditEvents.eventType, "REGISTER"), eq(auditEvents.resourceId, createdUserId!)),
          );
        assert.equal(audits.length, 1);
        assert.equal((audits[0].details as any).source, "clerk");
        assert.equal((audits[0].details as any).role, "PARENT");
      });

      // Same unknown identity with signup disabled → hard refusal.
      const other = newSubject();
      registerProfile(other, { verifiedEmails: [`clerk-noboot-${stamp()}@example.test`] });
      const refused = await exchange(app, await signSessionToken(other));
      assertRefusal(refused, 403, "signup_disabled");
    } finally {
      await cleanup(db, {
        userIds: createdUserId ? [createdUserId] : [],
        tenantIds: createdTenantId ? [createdTenantId] : [],
      });
      await teardown(app, db);
    }
  },
);

// The PRODUCTION posture (infra/helm/aivo-service/values-production.yaml):
// CLERK_PARENT_SIGNUP_ENABLED=true with CLERK_MIGRATION_ENABLED=false — new
// parents may sign up through Clerk, existing adults are NOT auto-linked by
// verified identifier. That combination used to walk an existing adult's very
// first Clerk sign-in straight past paths 4/5 (both flag-gated) into the
// public bootstrap, which happily inserted a SECOND users row for the same
// address: users.email carries only a non-unique lower(email) index
// (0183_normalize_user_emails), so nothing in the database stopped it. The
// adult was then "signed in" — 200, resolution bootstrap — to an empty family
// with none of their learners, subscription, or district membership, and the
// duplicate had to be merged by hand afterwards. Bootstrap is for identities
// AIVO has never seen; an identifier AIVO already knows is a collision to
// review, whatever the migration flag says.
test(
  "production posture (signup ON, migration OFF): a known adult's email never forks a shadow account",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, identityLinks, auditEvents } = await import("@aivo/db");
    const { eq, and, sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const email = `clerk-known-${stamp()}@example.test`;
    const existing = await seedUser(db, tenant.id, { email });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [email] });
    let strays: string[] = [];
    try {
      await withFlags(
        { CLERK_PARENT_SIGNUP_ENABLED: "true", CLERK_MIGRATION_ENABLED: "false" },
        async () => {
          const res = await exchange(app, await signSessionToken(subject));
          // Generic, enumeration-safe: identical to every other collision.
          assertRefusal(res, 409, "identity_review");
        },
      );

      // The decisive assertion: exactly ONE user still holds that address.
      const holders = await db
        .select({ id: users.id, tenantId: users.tenantId })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`);
      strays = holders.map((u: { id: string }) => u.id).filter((id: string) => id !== existing.id);
      assert.deepEqual(
        holders.map((u: { id: string }) => u.id),
        [existing.id],
        "no shadow account was created for an address AIVO already knows",
      );

      // Nothing was linked, and the collision is on the audit trail for review.
      const links = await db
        .select()
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
      assert.equal(links.length, 0, "no identity link on a collision");
      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_IDENTITY_COLLISION"),
            eq(auditEvents.resourceId, subject),
          ),
        );
      assert.ok(audits.length >= 1, "collision audit row exists");
      assert.equal((audits[0].details as any).kind, "email");
    } finally {
      // Sweep any shadow rows the run created so a red test cannot poison the
      // next one (their tenants are unknown here; the users go first).
      if (strays.length > 0) {
        const { inArray } = await import("drizzle-orm");
        await db.delete(users).where(inArray(users.id, strays));
      }
      await cleanup(db, { userIds: [existing.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// Same posture, phone-only Clerk account (the SMS lane AIVO just opened): a
// verified number already recorded in user_contact_methods is just as much a
// known adult as a known email, and path 5 is behind the same flag.
test(
  "production posture (migration OFF): a known adult's verified phone never forks a shadow account",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { userContactMethods, identityLinks } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const phone = `+1555${String(Date.now()).slice(-7)}`;
    const existing = await seedUser(db, tenant.id);
    await db.insert(userContactMethods).values({
      userId: existing.id,
      type: "phone",
      valueNormalized: phone,
      verifiedAt: new Date(),
      isPrimary: true,
      source: "legacy",
    } as any);
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [], verifiedPhones: [phone] });
    // Scoped to THIS test's unique phone, never a global count(*): test files
    // run as parallel processes against one database, so a table-wide count
    // races with every other file's seeds (observed 1092 !== 1091 flake). A
    // shadow fork is visible race-free as a second holder of the phone —
    // bootstrap syncs the verified phone into user_contact_methods — plus the
    // subject-scoped link assertion below (bootstrap creates user + link
    // together, so a linkless shadow cannot exist on that path).
    const phoneHolders = async (): Promise<Array<{ userId: string }>> =>
      db
        .select({ userId: userContactMethods.userId })
        .from(userContactMethods)
        .where(
          and(
            eq(userContactMethods.type, "phone"),
            eq(userContactMethods.valueNormalized, phone),
          ),
        );
    assert.equal((await phoneHolders()).length, 1, "seed: exactly one phone holder");
    try {
      await withFlags(
        { CLERK_PARENT_SIGNUP_ENABLED: "true", CLERK_MIGRATION_ENABLED: "false" },
        async () => {
          const res = await exchange(app, await signSessionToken(subject));
          assertRefusal(res, 409, "identity_review");
        },
      );
      const holders = await phoneHolders();
      assert.equal(holders.length, 1, "the refusal created no user for this phone");
      assert.equal(holders[0]!.userId, existing.id, "the one holder is still the known adult");
      const links = await db
        .select()
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
      assert.equal(links.length, 0, "no identity link on a phone collision");
    } finally {
      await db.delete(userContactMethods).where(eq(userContactMethods.userId, existing.id));
      await cleanup(db, { userIds: [existing.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "concurrent first exchanges for one unknown identity bootstrap exactly ONE user",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, identityLinks } = await import("@aivo/db");
    const { eq, and, sql } = await import("drizzle-orm");
    const subject = newSubject();
    const email = `clerk-race-${stamp()}@example.test`;
    registerProfile(subject, { verifiedEmails: [email] });
    let winnerUserId: string | null = null;
    let winnerTenantId: string | null = null;
    try {
      await withFlags({ CLERK_PARENT_SIGNUP_ENABLED: "true" }, async () => {
        const token = await signSessionToken(subject);
        const responses = await Promise.all(
          Array.from({ length: 5 }, () => exchange(app, token)),
        );
        for (const res of responses) {
          assert.equal(res.statusCode, 200, res.body);
        }
        const userIds = new Set(responses.map((r) => (r.json() as any).user.id as string));
        assert.equal(userIds.size, 1, "every winner and loser resolves the SAME user");

        const links = await db
          .select()
          .from(identityLinks)
          .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
        assert.equal(links.length, 1, "exactly one identity link");
        const rows = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
        assert.equal(rows.length, 1, "exactly one user row — losers rolled back");
        winnerUserId = rows[0].id;
        winnerTenantId = rows[0].tenantId;
      });
    } finally {
      await cleanup(db, {
        userIds: winnerUserId ? [winnerUserId] : [],
        tenantIds: winnerTenantId ? [winnerTenantId] : [],
      });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Gates: deactivation, tenant suspension, per-tenant legacy pinning
// ---------------------------------------------------------------------------

test(
  "deactivated user / suspended tenant / legacy-pinned B2B are refused; legacy B2C is not",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const deactivatedTenant = await seedTenant(db);
    const deactivated = await seedUser(db, deactivatedTenant.id, { deactivatedAt: new Date() });
    const suspendedTenant = await seedTenant(db, { status: "suspended" });
    const suspendedUser = await seedUser(db, suspendedTenant.id);
    const b2bLegacyTenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "legacy" });
    const b2bUser = await seedUser(db, b2bLegacyTenant.id, { role: "DISTRICT_ADMIN" });
    const b2cLegacyTenant = await seedTenant(db, { authProvider: "legacy" });
    const b2cUser = await seedUser(db, b2cLegacyTenant.id);
    const cases: Array<{ user: any; tenant: any; status: number; error: string | null }> = [
      { user: deactivated, tenant: deactivatedTenant, status: 403, error: "account_deactivated" },
      { user: suspendedUser, tenant: suspendedTenant, status: 403, error: "tenant_suspended" },
      { user: b2bUser, tenant: b2bLegacyTenant, status: 403, error: "tenant_legacy_only" },
      // Global mode (dual) governs B2C: per-tenant "legacy" default is inert.
      { user: b2cUser, tenant: b2cLegacyTenant, status: 200, error: null },
    ];
    try {
      for (const c of cases) {
        const subject = newSubject();
        await seedLink(db, { userId: c.user.id, tenantId: c.tenant.id, subject });
        registerProfile(subject, { verifiedEmails: [c.user.email] });
        const res = await exchange(app, await signSessionToken(subject));
        if (c.error) assertRefusal(res, c.status, c.error);
        else assert.equal(res.statusCode, c.status, `ok: ${res.body}`);
      }
    } finally {
      await cleanup(db, {
        userIds: [deactivated.id, suspendedUser.id, b2bUser.id, b2cUser.id],
        tenantIds: [deactivatedTenant.id, suspendedTenant.id, b2bLegacyTenant.id, b2cLegacyTenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "round 2 / R: a suspended district still lets a fully released family sign in; enrolled and mixed families stay refused",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learners, users } = await import("@aivo/db");
    const district = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "clerk", status: "suspended" });
    const released = await seedUser(db, district.id);
    const enrolled = await seedUser(db, district.id);
    const mixed = await seedUser(db, district.id);
    const teacher = await seedUser(db, district.id, { role: "TEACHER" });
    const learner = async (parentId: string, releasedAt: Date | null) => {
      const [lu] = await db
        .insert(users)
        .values({ tenantId: district.id, name: "Kid", role: "LEARNER", email: `kid-${stamp()}@example.test` } as any)
        .returning();
      await db
        .insert(learners)
        .values({ tenantId: district.id, userId: lu.id, parentId, name: "Kid", districtReleasedAt: releasedAt } as any);
      return lu;
    };
    const releasedKid = await learner(released.id, new Date());
    await learner(enrolled.id, null);
    await learner(mixed.id, new Date());
    await learner(mixed.id, null);
    try {
      const cases: Array<{ user: any; ok: boolean }> = [
        { user: released, ok: true },
        { user: releasedKid, ok: true },
        { user: enrolled, ok: false },
        { user: mixed, ok: false },
        { user: teacher, ok: false },
      ];
      for (const c of cases) {
        const subject = newSubject();
        await seedLink(db, { userId: c.user.id, tenantId: district.id, subject });
        registerProfile(subject, { verifiedEmails: [c.user.email] });
        const res = await exchange(app, await signSessionToken(subject));
        if (c.ok) assert.equal(res.statusCode, 200, `released family signs in: ${res.body}`);
        else assertRefusal(res, 403, "tenant_suspended");
      }
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Platform-plane containment (red-team WS-R1): the public exchange never
// returns a customer session for a control-plane role
// ---------------------------------------------------------------------------

test(
  "pre-linked PLATFORM_ADMIN and scoped staff get 403 platform_surface_required with the control-plane door; customer admins are unaffected",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tenant = await seedTenant(db);
    const platformAdmin = await seedUser(db, tenant.id, { role: "PLATFORM_ADMIN" });
    // A scoped internal role must be refused identically — before this gate it
    // would have been minted a token whose web mapping falls back to "parent".
    const support = await seedUser(db, tenant.id, { role: "SUPPORT" });
    const districtTenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "clerk" });
    const districtAdmin = await seedUser(db, districtTenant.id, { role: "DISTRICT_ADMIN" });
    const cases: Array<{ user: any; tenant: any; refused: boolean }> = [
      { user: platformAdmin, tenant, refused: true },
      { user: support, tenant, refused: true },
      { user: districtAdmin, tenant: districtTenant, refused: false },
    ];
    try {
      for (const c of cases) {
        const subject = newSubject();
        await seedLink(db, { userId: c.user.id, tenantId: c.tenant.id, subject });
        registerProfile(subject, { verifiedEmails: [c.user.email] });
        const res = await exchange(app, await signSessionToken(subject));
        if (c.refused) {
          assert.equal(res.statusCode, 403, res.body);
          const body = res.json() as Record<string, unknown>;
          assert.equal(body.error, "platform_surface_required");
          // The typed terminal response points the verified operator at the
          // one supported door; no token, no user projection, no cookie.
          assert.equal(body.next, "https://admin.aivolearning.com/login");
          assert.match(String(body.ref), SUPPORT_REF_RE);
          assert.deepEqual(Object.keys(body).sort(), ["error", "next", "ref"]);
          assert.ok(res.headers["x-request-id"], "request id echoed for correlation");
        } else {
          assert.equal(res.statusCode, 200, res.body);
        }
      }
    } finally {
      await cleanup(db, {
        userIds: [platformAdmin.id, support.id, districtAdmin.id],
        tenantIds: [tenant.id, districtTenant.id],
      });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Rate limiting, provider-off, Clerk API outage
// ---------------------------------------------------------------------------

test(
  "per-subject rate limit: the 31st exchange in a minute is 429",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { _resetClerkExchangeLimiter } = await import("../src/routes/clerk-exchange.js");
    const tenant = await seedTenant(db);
    const user = await seedUser(db, tenant.id);
    const subject = newSubject();
    await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
    registerProfile(subject, { verifiedEmails: [user.email] });
    try {
      _resetClerkExchangeLimiter();
      const token = await signSessionToken(subject);
      const statuses: number[] = [];
      for (let i = 0; i < 31; i++) {
        const res = await exchange(app, token);
        statuses.push(res.statusCode);
        if (res.statusCode === 429) {
          // Retryable, so no support ref — but a truthful Retry-After bound.
          assert.deepEqual(res.json(), { error: "rate_limited" });
          assert.equal(res.headers["retry-after"], "60");
          assert.ok(res.headers["x-request-id"], "request id echoed on 429 too");
        }
      }
      assert.ok(statuses.slice(0, 30).every((s) => s === 200), "first 30 pass");
      assert.equal(statuses[30], 429, "31st is rate limited");
      // The test hook clears the window and service resumes.
      _resetClerkExchangeLimiter();
      const after = await exchange(app, token);
      assert.equal(after.statusCode, 200, after.body);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test("AUTH_PROVIDER=legacy: the exchange endpoint is offline (503)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subject = newSubject();
  registerProfile(subject, { verifiedEmails: [`clerk-off-${stamp()}@example.test`] });
  try {
    const token = await signSessionToken(subject);
    await withFlags({ AUTH_PROVIDER: "legacy" }, async () => {
      const res = await exchange(app, token);
      assertRefusal(res, 503, "auth_provider_unavailable");
    });
  } finally {
    await teardown(app, db);
  }
});

test(
  "Clerk Backend API outage during resolution → 502 identity_temporarily_unavailable",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    // No profile registered for this subject → fetchProfile throws, exactly
    // like a Clerk API outage. Verified-token holders get a retryable 502,
    // never a silent bootstrap.
    const subject = newSubject();
    try {
      const res = await exchange(app, await signSessionToken(subject));
      assertRefusal(res, 502, "identity_temporarily_unavailable");
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /api/auth/clerk/accept-invite
// ---------------------------------------------------------------------------

async function acceptInvite(app: any, clerkToken: string, body: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/auth/clerk/accept-invite",
    headers: { authorization: `Bearer ${clerkToken}` },
    payload: body,
  });
}

test(
  "accept-invite: verified-email match accepts once; role comes from the invite only",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { districtAdminInvites, users } = await import("@aivo/db");
    const { eq, sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const inviteEmail = `clerk-accept-${stamp()}@example.test`;
    const { invite, rawToken } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: inviteEmail,
      role: "SCHOOL_ADMIN",
    });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [inviteEmail] });
    let acceptedUserId: string | null = null;
    try {
      // Hostile extra body fields are inert — scope is the invite row's.
      const res = await acceptInvite(app, await signSessionToken(subject), {
        token: rawToken,
        role: "PLATFORM_ADMIN",
        tenantId: "22222222-2222-2222-2222-222222222222",
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      acceptedUserId = body.user.id;
      assert.equal(body.ok, true);
      assert.equal(body.user.role, "SCHOOL_ADMIN");
      assert.equal(body.user.tenantId, tenant.id);
      const claims = decodeClaims(body.accessToken);
      assert.equal(claims.role, "SCHOOL_ADMIN");
      assert.equal(claims.sub, acceptedUserId);
      assert.match(String(claims.sub), UUID_RE);
      assert.ok(body.expiresIn <= 900);
      assert.ok(!("refreshToken" in body));

      const [row] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, invite.id))
        .limit(1);
      assert.ok(row.acceptedAt);
      assert.equal(row.acceptedUserId, acceptedUserId);

      // Replay: the SAME invite token can never accept twice.
      const replay = await acceptInvite(app, await signSessionToken(subject), { token: rawToken });
      assert.equal(replay.statusCode, 409, replay.body);
      assert.deepEqual(replay.json(), { error: "invite_already_accepted" });
      const rows = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${inviteEmail}`);
      assert.equal(rows.length, 1);
    } finally {
      await cleanup(db, {
        userIds: [inviter.id, ...(acceptedUserId ? [acceptedUserId] : [])],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "accept-invite: identity mismatch 403, unknown token 400, expired 410 — invite never mutated",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { districtAdminInvites, users } = await import("@aivo/db");
    const { eq, sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const inviteEmail = `clerk-mismatch-${stamp()}@example.test`;
    const { invite, rawToken } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: inviteEmail,
    });
    const { rawToken: expiredToken } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: `clerk-expired-inv-${stamp()}@example.test`,
      expiresAt: new Date(Date.now() - 60_000),
    });
    // Signed into the WRONG Clerk account: verified email ≠ invited email.
    const wrongSubject = newSubject();
    registerProfile(wrongSubject, { verifiedEmails: [`clerk-other-${stamp()}@example.test`] });
    try {
      const mismatch = await acceptInvite(app, await signSessionToken(wrongSubject), {
        token: rawToken,
      });
      assert.equal(mismatch.statusCode, 403, mismatch.body);
      assert.deepEqual(mismatch.json(), { error: "identity_mismatch" });
      const [row] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, invite.id))
        .limit(1);
      assert.equal(row.acceptedAt, null, "mismatch never consumes the invitation");

      const unknown = await acceptInvite(app, await signSessionToken(wrongSubject), {
        token: crypto.randomBytes(24).toString("hex"),
      });
      assert.equal(unknown.statusCode, 400, unknown.body);
      assert.deepEqual(unknown.json(), { error: "invite_invalid" });

      const expired = await acceptInvite(app, await signSessionToken(wrongSubject), {
        token: expiredToken,
      });
      assert.equal(expired.statusCode, 410, expired.body);
      assert.deepEqual(expired.json(), { error: "invite_expired" });

      const rows = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${inviteEmail}`);
      assert.equal(rows.length, 0, "no user materialized by any refusal");
    } finally {
      await cleanup(db, { userIds: [inviter.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "round 2 suspension: accept-invite into a suspended workspace is 403 tenant_suspended (+ref) and claims nothing; reactivated it accepts",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { districtAdminInvites, users, tenants } = await import("@aivo/db");
    const { eq, sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const inviteEmail = `clerk-suspended-${stamp()}@example.test`;
    const { invite, rawToken } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: inviteEmail,
      role: "TEACHER",
    });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [inviteEmail] });
    let acceptedUserId: string | null = null;
    try {
      await db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, tenant.id));
      const refused = await acceptInvite(app, await signSessionToken(subject), { token: rawToken });
      assertRefusal(refused, 403, "tenant_suspended");
      const [row] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, invite.id))
        .limit(1);
      assert.equal(row.acceptedAt, null, "the invitation is not claimed");
      const created = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${inviteEmail}`);
      assert.equal(created.length, 0, "no account is created");

      await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, tenant.id));
      const ok = await acceptInvite(app, await signSessionToken(subject), { token: rawToken });
      assert.equal(ok.statusCode, 200, ok.body);
      acceptedUserId = (ok.json() as any).user.id;
    } finally {
      await cleanup(db, {
        userIds: [inviter.id, ...(acceptedUserId ? [acceptedUserId] : [])],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

test(
  "accept-invite: concurrent double-accept has exactly one winner",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const inviter = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const inviteEmail = `clerk-double-${stamp()}@example.test`;
    const { rawToken } = await seedInvite(db, {
      tenantId: tenant.id,
      inviterId: inviter.id,
      email: inviteEmail,
    });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [inviteEmail] });
    let acceptedUserId: string | null = null;
    try {
      const token = await signSessionToken(subject);
      const [a, b] = await Promise.all([
        acceptInvite(app, token, { token: rawToken }),
        acceptInvite(app, token, { token: rawToken }),
      ]);
      const statuses = [a.statusCode, b.statusCode].sort();
      assert.deepEqual(statuses, [200, 409], `${a.body} | ${b.body}`);
      const winner = a.statusCode === 200 ? a : b;
      acceptedUserId = (winner.json() as any).user.id;
      const rows = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${inviteEmail}`);
      assert.equal(rows.length, 1, "exactly one accepted user row");
    } finally {
      await cleanup(db, {
        userIds: [inviter.id, ...(acceptedUserId ? [acceptedUserId] : [])],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// The bootstrap race, deterministically.
//
// CI caught this and a local Postgres cannot: "concurrent first exchanges for
// one unknown identity bootstrap exactly ONE user" went 409 instead of 200
// because a LOSER of the race saw the WINNER's freshly bootstrapped user
// through the known-adult guard and called its own signup a collision. The
// window is between path 1's link lookup and that guard — microseconds against
// a local socket, wide enough on a containerised service. Hammering the DB
// test 12 times reproduced nothing either way, so repetition proves nothing
// here; this drives the interleaving directly instead, with a stub database
// that answers "no link" the first time and "the winner's link" the second.
// No DATABASE_URL needed — it runs everywhere, every time.
// ---------------------------------------------------------------------------
test("a loser of the bootstrap race adopts the winner's link, never a collision", async () => {
  const { users, identityLinks } = await import("@aivo/db");
  const { resolveClerkIdentity } = await import("../src/services/clerk-account-resolution.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");

  const email = "race-loser@example.test";
  const winnerUser = { id: "11111111-2222-4333-8444-555555555555", tenantId: "t-1", role: "PARENT" };
  let linkLookups = 0;

  /** Minimal drizzle-shaped stub: every builder step returns the same thenable,
   *  and the rows are chosen by which TABLE `.from()` was handed. */
  const rowsFor = (table: unknown): unknown[] => {
    if (table === identityLinks) {
      linkLookups += 1;
      // 1st: path 1 sees nothing (the winner has not committed yet).
      // 2nd: the guard's re-check sees the winner's link.
      return linkLookups === 1
        ? []
        : [{ id: "link-1", userId: winnerUser.id, status: "active" }];
    }
    if (table === users) return [winnerUser];
    return [];
  };
  const db: any = {
    select(_projection?: unknown) {
      let table: unknown;
      const chain: any = {
        from(t: unknown) {
          table = t;
          return chain;
        },
        where() {
          return chain;
        },
        limit() {
          return chain;
        },
        then(resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) {
          try {
            return Promise.resolve(rowsFor(table)).then(resolve, reject);
          } catch (e) {
            return Promise.reject(e);
          }
        },
      };
      return chain;
    },
  };

  const savedMigration = process.env.CLERK_MIGRATION_ENABLED;
  delete process.env.CLERK_MIGRATION_ENABLED; // production posture: OFF
  _resetClerkConfigCache();
  try {
    const outcome = await resolveClerkIdentity(
      db,
      {
        subject: newSubject(),
        sessionId: "sess_race",
        issuer: ISSUER,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
        remainingSeconds: 600,
        authorizedParty: null,
      },
      undefined,
      {
        fetchProfile: async () => ({
          clerkUserId: "user_race",
          verifiedEmails: [email],
          verifiedPhones: [],
          primaryEmail: email,
          primaryPhone: null,
          identifierIds: {},
          firstName: "Race",
          lastName: "Loser",
          imageUrl: null,
          externalId: null,
        }),
      },
    );
    assert.equal(outcome.ok, true, JSON.stringify(outcome));
    if (outcome.ok) {
      assert.equal(outcome.user.id, winnerUser.id, "the loser resolves the WINNER's user");
      assert.equal(outcome.resolution, "linked", "adopted, not reviewed and not bootstrapped");
    }
    assert.equal(linkLookups, 2, "the guard re-checked for a concurrent winner");
  } finally {
    if (savedMigration === undefined) delete process.env.CLERK_MIGRATION_ENABLED;
    else process.env.CLERK_MIGRATION_ENABLED = savedMigration;
    _resetClerkConfigCache();
  }
});

// ---------------------------------------------------------------------------
// WS-4: the six-gate hierarchy, adversarially — phone auto-linking, privilege
// boundaries on identifier matches, link precedence, non-active links,
// unverified identifiers, and the known-parent first-exchange race.
// ---------------------------------------------------------------------------

function newPhone(): string {
  return `+1555${String(crypto.randomInt(0, 10_000_000)).padStart(7, "0")}`;
}

/** A number AIVO itself verified earlier — exactly what path 5 requires. */
async function seedVerifiedPhone(db: any, userId: string, phone: string) {
  const { userContactMethods } = await import("@aivo/db");
  await db.insert(userContactMethods).values({
    userId,
    type: "phone",
    valueNormalized: phone,
    verifiedAt: new Date(),
    isPrimary: true,
    source: "legacy",
  } as any);
}

async function linksFor(db: any, subject: string) {
  const { identityLinks } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  return db
    .select()
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.issuer, ISSUER),
        eq(identityLinks.externalId, subject),
      ),
    );
}

async function collisionAuditsFor(db: any, subject: string) {
  const { auditEvents } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  return db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.eventType, "CLERK_IDENTITY_COLLISION"),
        eq(auditEvents.resourceId, subject),
      ),
    );
}

test(
  "migration ON: unique verified PHONE match links a PARENT (resolution phone)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { userContactMethods } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const parent = await seedUser(db, tenant.id, { role: "PARENT" });
    const phone = newPhone();
    await seedVerifiedPhone(db, parent.id, phone);
    const subject = newSubject();
    // Phone-only Clerk account: no email in common with the AIVO row, so
    // ONLY path 5 can answer.
    registerProfile(subject, { verifiedEmails: [], verifiedPhones: [phone] });
    try {
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const res = await exchange(app, await signSessionToken(subject));
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json() as any;
        assert.equal(body.user.id, parent.id);
        assert.equal(body.onboarding.resolution, "phone");
        assert.equal(decodeClaims(body.accessToken).sub, parent.id);
        const links = await linksFor(db, subject);
        assert.equal(links.length, 1, "exactly one identity link");
        assert.equal(links[0].userId, parent.id);
        assert.equal(links[0].migrationSource, "login");
        assert.equal(links[0].status, "active");
      });
    } finally {
      await db.delete(userContactMethods).where(eq(userContactMethods.userId, parent.id));
      await cleanup(db, { userIds: [parent.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "migration ON: staff matched by verified PHONE is 409 identity_review + audit kind=phone",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { userContactMethods } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const teacher = await seedUser(db, tenant.id, { role: "TEACHER" });
    const phone = newPhone();
    await seedVerifiedPhone(db, teacher.id, phone);
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [], verifiedPhones: [phone] });
    try {
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const res = await exchange(app, await signSessionToken(subject));
        // Enumeration-safe: identical to every other collision body.
        assertRefusal(res, 409, "identity_review");
      });
      assert.equal((await linksFor(db, subject)).length, 0, "no link for the teacher");
      const audits = await collisionAuditsFor(db, subject);
      assert.ok(audits.length >= 1, "collision audit row exists");
      const details = audits[0].details as Record<string, unknown>;
      assert.equal(details.kind, "phone");
      assert.ok(details.issuer, "issuer present for review triage");
      assert.deepEqual(
        Object.keys(details).sort(),
        ["issuer", "kind"],
        "kind + issuer ONLY — the audit row carries nothing else",
      );
      // The raw identifiers never reach the audit trail, anywhere in the row.
      const serialized = JSON.stringify(audits[0]);
      assert.ok(!serialized.includes(phone), "raw phone is never audited");
      assert.ok(!serialized.includes(teacher.email), "raw email is never audited");
    } finally {
      await db.delete(userContactMethods).where(eq(userContactMethods.userId, teacher.id));
      await cleanup(db, { userIds: [teacher.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "admin-role email match (DISTRICT_ADMIN) is 409 identity_review — an email is not evidence of privilege",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    // Clerk-enabled B2B tenant: if the code (wrongly) auto-linked, the tenant
    // gate would NOT save the assertion — the 409 must come from resolution.
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const admin = await seedUser(db, tenant.id, { role: "DISTRICT_ADMIN" });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [admin.email] });
    try {
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const res = await exchange(app, await signSessionToken(subject));
        assertRefusal(res, 409, "identity_review");
      });
      assert.equal((await linksFor(db, subject)).length, 0, "no link for the admin");
      const audits = await collisionAuditsFor(db, subject);
      assert.ok(audits.length >= 1, "collision audit row exists");
      const details = audits[0].details as Record<string, unknown>;
      assert.equal(details.kind, "email");
      assert.ok(details.issuer, "issuer present");
    } finally {
      await cleanup(db, { userIds: [admin.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test("existing link WINS over identifier matching", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const tenant = await seedTenant(db);
  const userA = await seedUser(db, tenant.id, { role: "PARENT" });
  const userB = await seedUser(db, tenant.id, { role: "PARENT" });
  const subject = newSubject();
  await seedLink(db, { userId: userA.id, tenantId: tenant.id, subject });
  // Adversarial ordering: the profile's verified email belongs UNIQUELY to
  // user B — bait for paths 4/5. The standing link (path 1) must answer first.
  registerProfile(subject, { verifiedEmails: [userB.email] });
  try {
    await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
      const res = await exchange(app, await signSessionToken(subject));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.user.id, userA.id, "the LINK owner, not the email holder");
      assert.equal(decodeClaims(body.accessToken).sub, userA.id);
      assert.equal(body.onboarding.resolution, "linked");
    });
    const links = await linksFor(db, subject);
    assert.equal(links.length, 1, "no second link minted");
    assert.equal(links[0].userId, userA.id);
    assert.equal((await collisionAuditsFor(db, subject)).length, 0, "no collision audit");
  } finally {
    await cleanup(db, { userIds: [userA.id, userB.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});

test(
  "a non-active link refuses the exchange (account_unavailable), and does NOT fall through to identifier matching",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { sql } = await import("drizzle-orm");
    const tenant = await seedTenant(db);
    const suspendedUser = await seedUser(db, tenant.id, { role: "PARENT" });
    const holder = await seedUser(db, tenant.id, { role: "PARENT" });
    const subject = newSubject();
    await seedLink(db, { userId: suspendedUser.id, tenantId: tenant.id, subject, status: "suspended" });
    // The SAME profile's email uniquely matches a DIFFERENT parent: if the
    // refusal fell through, path 4 would happily 200 as that parent.
    registerProfile(subject, { verifiedEmails: [holder.email] });
    try {
      // Both downstream doors deliberately open — neither may run.
      await withFlags(
        { CLERK_MIGRATION_ENABLED: "true", CLERK_PARENT_SIGNUP_ENABLED: "true" },
        async () => {
          const res = await exchange(app, await signSessionToken(subject));
          assertRefusal(res, 403, "account_unavailable");
        },
      );
      const links = await linksFor(db, subject);
      assert.equal(links.length, 1, "still just the suspended link");
      assert.equal(links[0].status, "suspended");
      assert.equal(links[0].userId, suspendedUser.id);
      // No bootstrap either: nobody new holds the bait address.
      const holders = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${holder.email}`);
      assert.deepEqual(
        holders.map((u: { id: string }) => u.id),
        [holder.id],
        "no user was created or linked by the refusal",
      );
    } finally {
      await cleanup(db, { userIds: [suspendedUser.id, holder.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "a link parked by the deactivation reconciler refuses with account_deactivated, same as users.deactivatedAt",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const tenant = await seedTenant(db);
    const deactivated = await seedUser(db, tenant.id, {
      role: "PARENT",
      deactivatedAt: new Date(),
    });
    const subject = newSubject();
    await seedLink(db, { userId: deactivated.id, tenantId: tenant.id, subject, status: "suspended" });
    registerProfile(subject, { verifiedEmails: [deactivated.email] });
    try {
      await withFlags(
        { CLERK_MIGRATION_ENABLED: "true", CLERK_PARENT_SIGNUP_ENABLED: "true" },
        async () => {
          const res = await exchange(app, await signSessionToken(subject));
          // The envelope must not depend on whether housekeeping parked the
          // link before this sign-in (the route alone would say the same).
          assertRefusal(res, 403, "account_deactivated");
        },
      );
      const links = await linksFor(db, subject);
      assert.equal(links.length, 1, "still just the suspended link");
      assert.equal(links[0].status, "suspended");
    } finally {
      await cleanup(db, { userIds: [deactivated.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test("unverified email resolves NOTHING", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const tenant = await seedTenant(db);
  const parent = await seedUser(db, tenant.id, { role: "PARENT" });
  const subject = newSubject();
  // The injected profile mirrors profileFromClerkUser's verified-only
  // contract: an address that is merely PRESENT on the Clerk account (here
  // primaryEmail) but not in verifiedEmails must be invisible to resolution —
  // even though an AIVO parent holds exactly that address.
  registerProfile(subject, { verifiedEmails: [], verifiedPhones: [], primaryEmail: parent.email });
  try {
    await withFlags(
      { CLERK_MIGRATION_ENABLED: "true", CLERK_PARENT_SIGNUP_ENABLED: undefined },
      async () => {
        const res = await exchange(app, await signSessionToken(subject));
        assertRefusal(res, 403, "signup_disabled"); // nothing matched at all
      },
    );
    assert.equal((await linksFor(db, subject)).length, 0, "nothing linked");
    assert.equal(
      (await collisionAuditsFor(db, subject)).length,
      0,
      "not even a collision — an unverified identifier is no evidence",
    );
    const holders = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${parent.email}`);
    assert.deepEqual(
      holders.map((u: { id: string }) => u.id),
      [parent.id],
      "no user created",
    );
  } finally {
    await cleanup(db, { userIds: [parent.id], tenantIds: [tenant.id] });
    await teardown(app, db);
  }
});

test(
  "concurrent first exchanges for a KNOWN parent (migration ON) converge on ONE link",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { _resetClerkExchangeLimiter } = await import("../src/routes/clerk-exchange.js");
    const tenant = await seedTenant(db);
    const parent = await seedUser(db, tenant.id, { role: "PARENT" });
    const subject = newSubject();
    registerProfile(subject, { verifiedEmails: [parent.email] });
    try {
      _resetClerkExchangeLimiter();
      await withFlags({ CLERK_MIGRATION_ENABLED: "true" }, async () => {
        const token = await signSessionToken(subject);
        const [a, b] = await Promise.all([exchange(app, token), exchange(app, token)]);
        assert.equal(a.statusCode, 200, a.body);
        assert.equal(b.statusCode, 200, b.body);
        assert.equal(decodeClaims((a.json() as any).accessToken).sub, parent.id);
        assert.equal(decodeClaims((b.json() as any).accessToken).sub, parent.id);
        const links = await linksFor(db, subject);
        assert.equal(links.length, 1, "exactly one identity link for (issuer, subject)");
        assert.equal(links[0].userId, parent.id);
      });
    } finally {
      await cleanup(db, { userIds: [parent.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Workstream 3/6 fault semantics, WITHOUT a database. These run everywhere —
// no DATABASE_URL — through the full route (real networkless Clerk token
// verification) against a drizzle-shaped stub db, the same seam the bootstrap
// race test uses. They pin the contract the web bridge depends on: typed
// fault codes, the deterministic flag, support refs, request-id adoption, and
// the audit chain never converting a typed outcome into a 500.
// ---------------------------------------------------------------------------

function pgStubError(code: string): Error & { code: string } {
  // Message carries the SQLSTATE only — never row data, per the payload ban.
  return Object.assign(new Error(`stub pg error ${code}`), { code });
}

/**
 * The shape @clerk/backend's ClerkAPIResponseError presents: numeric HTTP
 * `status` plus an `errors` array parsed from Clerk's JSON body (empty when
 * the body wasn't Clerk's — e.g. an edge/WAF HTML page; the SDK's network
 * throw path yields no `status` at all).
 */
function clerkApiStubError(
  status: number | undefined,
  errors: Array<{ code?: unknown }>,
): Error & { status: number | undefined; errors: Array<{ code?: unknown }> } {
  return Object.assign(new Error("stub clerk api error"), { status, errors });
}

/**
 * Minimal drizzle-shaped stub: every builder step returns one thenable chain;
 * rows are chosen by which TABLE `.from()` was handed. `selectError` rejects
 * every select instead; `transaction` (only appendAudit uses it on these
 * paths) always throws — a broken audit chain by construction.
 */
function stubDb(
  opts: { rowsFor?: (table: unknown) => unknown[]; selectError?: unknown } = {},
) {
  const calls = { transactions: 0 };
  const db: any = {
    select(_projection?: unknown) {
      let table: unknown;
      const chain: any = {
        from(t: unknown) {
          table = t;
          return chain;
        },
        where() {
          return chain;
        },
        limit() {
          return chain;
        },
        then(resolve?: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) {
          const p =
            opts.selectError !== undefined
              ? Promise.reject(opts.selectError)
              : Promise.resolve((opts.rowsFor ?? (() => []))(table));
          return p.then(resolve, reject);
        },
        catch(onRejected: (e: unknown) => unknown) {
          return chain.then(undefined, onRejected);
        },
      };
      return chain;
    },
    transaction: async (_fn: unknown) => {
      calls.transactions += 1;
      throw pgStubError("42P01"); // audit table gone
    },
  };
  return { db, calls };
}

/** bootstrap() without createDb — plus the genReqId mirror (see below). */
async function bootstrapStub(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerClerkExchangeRoutes } = await import("../src/routes/clerk-exchange.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  _resetClerkConfigCache();
  const app = Fastify({
    // Mirrors src/index.ts (workstream 6): adopt a shape-valid inbound
    // x-request-id as req.id so the support ref hashes the same id on both
    // tiers. The harness builds its own Fastify instance, so the adoption in
    // src/index.ts itself is not executed here — this exercises everything
    // downstream of it (echo header + ref derivation in refuse()).
    genReqId: (req) => {
      const h = req.headers["x-request-id"];
      return typeof h === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(h)
        ? h
        : crypto.randomUUID();
    },
  });
  await app.register(cookie);
  (app as any).db = db;
  await registerClerkExchangeRoutes(app, { fetchProfile });
  await app.ready();
  return app;
}

async function teardownStub(app: any) {
  const { _resetClerkExchangeLimiter } = await import("../src/routes/clerk-exchange.js");
  _resetClerkExchangeLimiter();
  await app.close();
}

test("classifyResolutionError: SQLSTATE/errno classes map to the bounded fault vocabulary", async () => {
  const { classifyResolutionError } = await import("../src/routes/clerk-exchange.js");
  assert.equal(classifyResolutionError(pgStubError("42P01")), "schema_missing");
  assert.equal(classifyResolutionError(pgStubError("42703")), "schema_missing");
  assert.equal(classifyResolutionError(pgStubError("42501")), "db_permission");
  for (const code of ["08006", "57P03", "53300", "3D000", "28P01", "ECONNREFUSED", "ETIMEDOUT"]) {
    assert.equal(classifyResolutionError(pgStubError(code)), "db_unavailable", code);
  }
  assert.equal(classifyResolutionError(new Error("plain throw")), "resolution_error");
  assert.equal(classifyResolutionError(undefined), "resolution_error");
  assert.equal(classifyResolutionError({ code: 42 }), "resolution_error", "non-string code");
});

test("classifyResolutionError: Clerk Backend API refusals — the key's fault vs. everything else", async () => {
  const { classifyResolutionError } = await import("../src/routes/clerk-exchange.js");
  // 401 is always a refused credential — api.clerk.com never 401s pre-auth.
  assert.equal(
    classifyResolutionError(clerkApiStubError(401, [{ code: "authentication_invalid" }])),
    "clerk_key_invalid",
  );
  assert.equal(classifyResolutionError(clerkApiStubError(401, [])), "clerk_key_invalid");
  // 403 WITH a parsed Clerk error body → Clerk itself refused the key.
  assert.equal(
    classifyResolutionError(clerkApiStubError(403, [{ code: "authorization_invalid" }])),
    "clerk_key_invalid",
  );
  // Bare 403 (no Clerk body) is an edge/WAF block BEFORE auth — not the key.
  assert.equal(classifyResolutionError(clerkApiStubError(403, [])), "resolution_error");
  // Clerk 5xx and the SDK's network throw path (no status) are not the key.
  assert.equal(classifyResolutionError(clerkApiStubError(500, [{ code: "x" }])), "resolution_error");
  assert.equal(
    classifyResolutionError(clerkApiStubError(undefined, [{ code: "unexpected_error" }])),
    "resolution_error",
  );
});

test("resolution throw (42P01) → 500 exchange_failed, code schema_missing, deterministic, ref from the adopted x-request-id", async () => {
  const { db } = stubDb({ selectError: pgStubError("42P01") });
  const app = await bootstrapStub(db);
  const subject = newSubject();
  registerProfile(subject, { verifiedEmails: [`clerk-fault-${stamp()}@example.test`] });
  try {
    const requestId = "abc-12345-def";
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: {
        authorization: `Bearer ${await signSessionToken(subject)}`,
        "x-request-id": requestId,
      },
      payload: {},
    });
    assert.equal(res.statusCode, 500, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.error, "exchange_failed", "user body stays enumeration-safe");
    assert.equal(body.code, "schema_missing");
    assert.equal(body.deterministic, true, "the bridge must NOT auto-retry this");
    assert.match(String(body.ref), SUPPORT_REF_RE);
    // Correlation end-to-end: the inbound id is adopted, echoed, and the ref
    // hashes exactly that id — one search resolves both tiers' logs.
    assert.equal(res.headers["x-request-id"], requestId);
    assert.equal(body.ref, supportRefFromRequestId(requestId));
    assert.deepEqual(Object.keys(body).sort(), ["code", "deterministic", "error", "ref"]);
  } finally {
    await teardownStub(app);
  }
});

test("resolution throw (ECONNREFUSED) → 500 db_unavailable, NOT deterministic", async () => {
  const { db } = stubDb({ selectError: pgStubError("ECONNREFUSED") });
  const app = await bootstrapStub(db);
  const subject = newSubject();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: { authorization: `Bearer ${await signSessionToken(subject)}` },
      payload: {},
    });
    assert.equal(res.statusCode, 500, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.code, "db_unavailable");
    assert.equal(body.deterministic, false, "transient — the bridge may retry");
    assert.match(String(body.ref), SUPPORT_REF_RE);
  } finally {
    await teardownStub(app);
  }
});

test("Clerk refused the secret key (Backend API 401) → 500 clerk_key_invalid, deterministic", async () => {
  // The 2026-08 outage class: networkless token verification passes, then the
  // profile fetch dies on a revoked/foreign CLERK_SECRET_KEY — for EVERY
  // unlinked adult, on every method, while linked adults still sign in. The
  // envelope must refuse auto-retry (the key does not heal between backoffs).
  const { db } = stubDb(); // link/ledger lookups empty → the profile fetch runs
  const app = await bootstrapStub(db);
  const subject = newSubject();
  profileErrors.set(subject, clerkApiStubError(401, [{ code: "authentication_invalid" }]));
  try {
    const requestId = "key-fault-12345";
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: {
        authorization: `Bearer ${await signSessionToken(subject)}`,
        "x-request-id": requestId,
      },
      payload: {},
    });
    assert.equal(res.statusCode, 500, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.error, "exchange_failed", "user body stays enumeration-safe");
    assert.equal(body.code, "clerk_key_invalid");
    assert.equal(body.deterministic, true, "the bridge must NOT auto-retry a dead key");
    assert.equal(body.ref, supportRefFromRequestId(requestId));
    assert.deepEqual(Object.keys(body).sort(), ["code", "deterministic", "error", "ref"]);
  } finally {
    profileErrors.delete(subject);
    await teardownStub(app);
  }
});

test("edge/WAF 403 with no Clerk body stays TRANSIENT → 502 identity_temporarily_unavailable", async () => {
  // Cloudflare in front of api.clerk.com 403s some datacenter callers BEFORE
  // auth (the clerk_verify_instance.py lesson) — that is egress trouble, not
  // the key, and the retryable 502 contract must hold for it.
  const { db } = stubDb();
  const app = await bootstrapStub(db);
  const subject = newSubject();
  profileErrors.set(subject, clerkApiStubError(403, []));
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: { authorization: `Bearer ${await signSessionToken(subject)}` },
      payload: {},
    });
    assertRefusal(res, 502, "identity_temporarily_unavailable");
  } finally {
    profileErrors.delete(subject);
    await teardownStub(app);
  }
});

test("hot path: an ACTIVE identity link resolves without ever calling the Clerk Backend API", async () => {
  // The property that kept linked adults signing in through the 2026-08-21
  // outage (dead CLERK_SECRET_KEY): resolution path 1 is link → user, no
  // profile fetch. A refactor that adds a Backend API call to the linked
  // path would make every sign-in hostage to api.clerk.com — this pins it.
  const { resolveClerkIdentity } = await import("../src/services/clerk-account-resolution.js");
  const { users, identityLinks } = await import("@aivo/db");
  const linkedUser = {
    id: "55555555-6666-4777-8888-999999999999",
    tenantId: "t-linked",
    role: "PARENT",
    deactivatedAt: null,
  };
  const subject = newSubject();
  const link = { id: "il-hotpath", userId: linkedUser.id, status: "active" };
  const { db } = stubDb({
    rowsFor: (table: unknown) => {
      if (table === identityLinks) return [link];
      if (table === users) return [linkedUser];
      return [];
    },
  });
  // The fire-and-forget lastUsedAt freshness marker (never blocks the path).
  db.update = () => ({ set: () => ({ where: () => Promise.resolve([]) }) });
  let profileCalls = 0;
  const outcome = await resolveClerkIdentity(
    db,
    {
      subject,
      sessionId: "sess_2xhotpath",
      issuer: ISSUER,
      expiresAt: Math.floor(Date.now() / 1000) + 60,
      remainingSeconds: 60,
      authorizedParty: null,
    },
    undefined,
    {
      fetchProfile: async () => {
        profileCalls += 1;
        throw new Error("Backend API must not be called on the linked hot path");
      },
    },
  );
  assert.equal(profileCalls, 0, "no Clerk Backend API call for a linked identity");
  assert.ok(outcome.ok, JSON.stringify(outcome));
  assert.equal(outcome.resolution, "linked");
  assert.equal(outcome.user.id, linkedUser.id);
});

test("audit-append failure never breaks the typed outcome: known-adult collision still 409 with ref", async () => {
  const { users, identityLinks } = await import("@aivo/db");
  const knownParent = {
    id: "33333333-4444-4333-8444-666666666666",
    tenantId: "t-known",
    role: "PARENT",
  };
  // Production posture (migration OFF, suite default): the known-adult guard
  // finds the parent, no concurrent winner's link exists, and auditCollision
  // hits the stub's ALWAYS-THROWING transaction (appendAudit's advisory-lock
  // transaction) — the 409 must stand regardless.
  const { db, calls } = stubDb({
    rowsFor: (table: unknown) => {
      if (table === users) return [knownParent];
      if (table === identityLinks) return [];
      return [];
    },
  });
  const app = await bootstrapStub(db);
  const subject = newSubject();
  registerProfile(subject, { verifiedEmails: [`clerk-audit-fail-${stamp()}@example.test`] });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: { authorization: `Bearer ${await signSessionToken(subject)}` },
      payload: {},
    });
    const body = assertRefusal(res, 409, "identity_review");
    assert.ok(calls.transactions >= 1, "the audit append was attempted (and threw)");
    // The ref hashes the request id refuse() echoed.
    assert.equal(body.ref, supportRefFromRequestId(String(res.headers["x-request-id"])));
  } finally {
    await teardownStub(app);
  }
});

test("per-subject limiter without a db: 31st exchange is 429 with retry-after 60 and NO ref", async () => {
  const { _resetClerkExchangeLimiter } = await import("../src/routes/clerk-exchange.js");
  const { db } = stubDb(); // every table empty → 403 signup_disabled
  const app = await bootstrapStub(db);
  const subject = newSubject();
  registerProfile(subject, { verifiedEmails: [`clerk-429-${stamp()}@example.test`] });
  try {
    _resetClerkExchangeLimiter();
    const token = await signSessionToken(subject);
    for (let i = 0; i < 30; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/exchange",
        headers: { authorization: `Bearer ${token}` },
        payload: {},
      });
      assertRefusal(res, 403, "signup_disabled");
    }
    const limited = await app.inject({
      method: "POST",
      url: "/api/auth/clerk/exchange",
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(limited.statusCode, 429, limited.body);
    // Retryable → ref-free body; the truthful window bound in Retry-After.
    assert.deepEqual(limited.json(), { error: "rate_limited" });
    assert.equal(limited.headers["retry-after"], "60");
    assert.ok(limited.headers["x-request-id"], "request id echoed on 429");
  } finally {
    await teardownStub(app);
  }
});

test("email-first entry requires explicit signup, verified email and a separate invitation claim", { skip: SKIP }, async () => {
  await withFlags({ AIVO_AUTH_ENTRY_V2: "true", CLERK_PARENT_SIGNUP_ENABLED: "true" }, async () => {
    const { app, db } = await bootstrap({ withAuthRoutes: true });
    const subject = newSubject();
    const email = `family-${stamp()}@example.test`;
    const token = await signSessionToken(subject);
    const createdUsers: string[] = [];
    const createdTenants: string[] = [];
    try {
      registerProfile(subject, { verifiedPhones: ["+12025550123"] });
      assertRefusal(await exchange(app, token, { intent: "family_signup" }), 403, "signup_disabled");
      registerProfile(subject, { verifiedEmails: [email] });
      assertRefusal(await exchange(app, token), 403, "signup_disabled");
      const registered = await exchange(app, token, { intent: "family_signup", role: "DISTRICT_ADMIN" });
      assert.equal(registered.statusCode, 200, registered.body);
      const user = registered.json().user;
      createdUsers.push(user.id);
      createdTenants.push(user.tenantId);
      assert.equal(user.role, "PARENT");

      const district = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
      createdTenants.push(district.id);
      const inviter = await seedUser(db, district.id, { role: "DISTRICT_ADMIN" });
      createdUsers.push(inviter.id);
      const { rawToken } = await seedInvite(db, { tenantId: district.id, inviterId: inviter.id, email, role: "TEACHER" });
      const context = await app.inject({ method: "POST", url: "/api/auth/invitations/context", payload: { token: rawToken } });
      assert.equal(context.statusCode, 200, context.body);
      assert.equal(context.json().email, email);
      assert.equal(context.json().role, "TEACHER");
      const accept = () => app.inject({ method: "POST", url: "/api/auth/clerk/accept-invite",
        headers: { authorization: `Bearer ${token}` }, payload: { token: rawToken } });
      const accepted = await accept();
      assert.equal(accepted.statusCode, 200, accepted.body);
      const active = accepted.json().user;
      assert.equal(active.tenantId, district.id);
      assert.equal(active.role, "TEACHER");
      const home = await exchange(app, token);
      assert.equal(home.json().user.tenantId, user.tenantId);
      assert.equal(home.json().user.role, "PARENT");
      assert.equal(home.json().contexts.workspaces.length, 2);
      assert.equal((await accept()).json().alreadyAccepted, true);
      const privileged = await seedInvite(db, { tenantId: district.id, inviterId: inviter.id, email, role: "SCHOOL_ADMIN" });
      const stale = await app.inject({ method: "POST", url: "/api/auth/clerk/accept-invite",
        headers: { authorization: `Bearer ${await signSessionToken(subject, { fva: [1, 11] })}` },
        payload: { token: privileged.rawToken } });
      assertRefusal(stale, 403, "mfa_required");
    } finally {
      await cleanup(db, { userIds: createdUsers, tenantIds: createdTenants });
      await teardown(app, db);
    }
  });
});

test("a migrated-password action clears only on provider-confirmed password presence", { skip: SKIP }, async () => {
  await withFlags({ AIVO_AUTH_ENTRY_V2: "true" }, async () => {
    const { app, db } = await bootstrap();
    const tenant = await seedTenant(db);
    const user = await seedUser(db, tenant.id);
    const subject = newSubject();
    const link = await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
    const { identityLinks } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      await db.update(identityLinks).set({ metadata: { passwordSetupRequired: true } }).where(eq(identityLinks.id, link.id));
      const token = await signSessionToken(subject);
      registerProfile(subject, { verifiedEmails: [user.email], passwordEnabled: false });
      const first = await exchange(app, token);
      assert.equal(first.statusCode, 200, first.body);
      assert.deepEqual(first.json().onboarding.requiredActions, ["set_migrated_password"]);
      registerProfile(subject, { verifiedEmails: [user.email], passwordEnabled: true });
      const completed = await exchange(app, token);
      assert.equal(completed.statusCode, 200, completed.body);
      assert.equal(completed.json().onboarding.requiredActions, undefined);
      const [saved] = await db.select().from(identityLinks).where(eq(identityLinks.id, link.id));
      assert.equal(saved.metadata.passwordSetupRequired, undefined);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  });
});

test("email-first customer admins need signed second factor proof and legacy registration is neutral", { skip: SKIP }, async () => {
  await withFlags({ AIVO_AUTH_ENTRY_V2: "true" }, async () => {
    const { app, db } = await bootstrap({ withAuthRoutes: true });
    const tenant = await seedTenant(db, { type: "B2B_DISTRICT", authProvider: "dual" });
    const user = await seedUser(db, tenant.id, { role: "SCHOOL_ADMIN" });
    const subject = newSubject();
    await seedLink(db, { userId: user.id, tenantId: tenant.id, subject });
    try {
      const noMfa = await exchange(app, await signSessionToken(subject, { fva: [1, -1] }));
      assertRefusal(noMfa, 403, "mfa_required");
      const proved = await exchange(app, await signSessionToken(subject, { fva: [1, 1] }));
      assert.equal(proved.statusCode, 200, proved.body);
      const claims = decodeClaims(proved.json().accessToken);
      assert.equal(claims.acr, "aal2");
      assert.ok(Number(claims.auth_time) <= Math.floor(Date.now() / 1000) - 60);
      assertRefusal(await exchange(app, await signSessionToken(subject, { fva: [0, 721] })), 403, "mfa_required");
      const { users, userRoles } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      await db.update(users).set({ role: "PARENT" }).where(eq(users.id, user.id));
      await db.insert(userRoles).values({ userId: user.id, tenantId: tenant.id, role: "SPED_LEAD" });
      assertRefusal(await exchange(app, await signSessionToken(subject, { fva: [0, -1] })), 403, "mfa_required");
      const secondRole = await exchange(app, await signSessionToken(subject, { fva: [2, 1] }));
      assert.equal(secondRole.statusCode, 200, secondRole.body);
      assert.ok(secondRole.json().availableRoles.includes("SPED_LEAD"));
      await db.delete(userRoles).where(eq(userRoles.userId, user.id));
      const register = async (email: string) => app.inject({ method: "POST", url: "/api/auth/register",
        payload: { role: "SCHOOL_ADMIN", email, password: "not-an-existing-password", name: "Adult" } });
      const known = await register(user.email);
      const unknown = await register(`unknown-${stamp()}@example.test`);
      assert.equal(known.statusCode, 410);
      assert.equal(known.statusCode, unknown.statusCode);
      assert.deepEqual(known.json(), unknown.json());
      // Customer auth entry v2 alone no longer closes the platform staff
      // password door; only PLATFORM_STAFF_SSO_REQUIRED="true" does.
      const staff = await app.inject({ method: "POST", url: "/api/auth/admin-login", headers: { "x-internal-key": "aivo-internal-dev-key" }, payload: { email: user.email, password: "test" } });
      assert.equal(staff.statusCode, 401);
      assert.notEqual(staff.json().error, "workforce_sso_required");
      await withFlags({ PLATFORM_STAFF_SSO_REQUIRED: "true" }, async () => {
        const sso = await app.inject({ method: "POST", url: "/api/auth/admin-login", headers: { "x-internal-key": "aivo-internal-dev-key" }, payload: { email: user.email, password: "test" } });
        assert.equal(sso.statusCode, 403);
        assert.equal(sso.json().error, "workforce_sso_required");
      });
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  });
});

test("CMP1: co-parent linked via active learner_parents resolves family learners and stays active (not parent_onboarding)", { skip: SKIP }, async () => {
  await withFlags({ AIVO_AUTH_ENTRY_V2: "true" }, async () => {
    const { app, db } = await bootstrap();
    const { learners, learnerParents } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const tenant = await seedTenant(db, { type: "B2C_FAMILY", authProvider: "dual" });
    const primaryParent = await seedUser(db, tenant.id, { role: "PARENT" });
    const coParent = await seedUser(db, tenant.id, { role: "PARENT" });
    const learnerUser = await seedUser(db, tenant.id, { role: "LEARNER" });
    const learnerId = crypto.randomUUID();
    const revokedLearnerUser = await seedUser(db, tenant.id, { role: "LEARNER" });
    const revokedLearnerId = crypto.randomUUID();
    const subject = newSubject();
    await seedLink(db, { userId: coParent.id, tenantId: tenant.id, subject });
    try {
      await db.insert(learners).values([
        {
          id: learnerId,
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: primaryParent.id,
          name: "Leo CoParentTest",
          gradeLevel: "2",
        } as any,
        {
          id: revokedLearnerId,
          tenantId: tenant.id,
          userId: revokedLearnerUser.id,
          parentId: primaryParent.id,
          name: "Revoked LearnerTest",
          gradeLevel: "5",
        } as any,
      ]);
      await db.insert(learnerParents).values([
        {
          tenantId: tenant.id,
          learnerId,
          userId: coParent.id,
          parentEmail: coParent.email,
          isPrimary: false,
          source: "family_invitation",
          status: "ACTIVE",
        } as any,
        {
          tenantId: tenant.id,
          learnerId: revokedLearnerId,
          userId: coParent.id,
          parentEmail: coParent.email,
          isPrimary: false,
          source: "family_invitation",
          status: "REVOKED",
        } as any,
      ]);

      const res = await exchange(app, await signSessionToken(subject));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(body.onboarding.state, "active");
      assert.deepEqual(body.contexts.learners, [{ id: learnerId, name: "Leo CoParentTest" }]);
    } finally {
      await db.delete(learnerParents).where(eq(learnerParents.tenantId, tenant.id));
      await db.delete(learners).where(eq(learners.tenantId, tenant.id));
      await cleanup(db, {
        userIds: [primaryParent.id, coParent.id, learnerUser.id, revokedLearnerUser.id],
        tenantIds: [tenant.id],
      });
      await teardown(app, db);
    }
  });
});

