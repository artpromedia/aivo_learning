/**
 * Clerk lifecycle reconciliation tests (ADR 0022, Phase 13 — backend
 * "lifecycle") + the learner PIN separation guarantee.
 *
 * reconcileClerkDeactivations is state-driven (deactivated user ⨝ active
 * clerk link): these tests inject a stub `revoke` through the function's
 * deps parameter and assert the durable latch semantics — revoke+suspend+audit
 * on success, "leave active, retry next tick" on Clerk API failure, and no
 * touch for active users. The injected stub REFUSES any row it does not own,
 * so concurrently-running suites are never mutated by this one.
 *
 * The PIN-separation test mounts the real auth + users routes next to the
 * Clerk exchange and proves a learner's PIN credential and pin-login flow are
 * byte-identical while Clerk mode is on: learners never touch Clerk.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto, { generateKeyPairSync } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";
import type { ClerkUserProfile } from "../src/lib/clerk/client.js";
import type { ClerkLifecycleDeps, ClerkRestoreDeps } from "../src/services/clerk-lifecycle.js";

const SKIP = !process.env.DATABASE_URL;

const ISSUER = "https://clerk.test.aivo";
const AZP = "https://app.test.aivo";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_lifecycle_suite";
process.env.CLERK_JWT_KEY = publicKey.export({ type: "spki", format: "pem" }) as string;
process.env.CLERK_ISSUER = ISSUER;
process.env.CLERK_AUTHORIZED_PARTIES = AZP;
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }) as string;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function newSubject(): string {
  return `user_2lc${crypto.randomBytes(9).toString("hex")}`;
}

async function signSessionToken(subject: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sid: `sess_2lc${crypto.randomBytes(8).toString("hex")}`, azp: AZP })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setIssuedAt(now - 5)
    .setExpirationTime(now + 600)
    .sign(await importPKCS8(PRIVATE_PEM, "RS256"));
}

const profiles = new Map<string, ClerkUserProfile>();
const fetchProfile = async (clerkUserId: string): Promise<ClerkUserProfile> => {
  const profile = profiles.get(clerkUserId);
  if (!profile) throw new Error("clerk backend api unavailable (test fixture missing)");
  return profile;
};

async function createDbOnly() {
  const { createDb } = await import("@aivo/db");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  _resetClerkConfigCache();
  return createDb(process.env.DATABASE_URL!);
}

async function seedLinkedUser(db: any, over: Record<string, unknown> = {}) {
  const { tenants, users, identityLinks } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Clerk Lifecycle ${stamp()}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `clerk-lc-${stamp()}@example.test`,
      name: "Lifecycle Tester",
      role: "PARENT",
      emailVerified: true,
      ...over,
    } as any)
    .returning();
  const subject = newSubject();
  const [link] = await db
    .insert(identityLinks)
    .values({
      userId: user.id,
      tenantId: tenant.id,
      provider: "clerk",
      issuer: ISSUER,
      externalId: subject,
      status: "active",
      migrationSource: "migration",
      email: user.email,
      emailVerified: true,
    } as any)
    .returning();
  return { tenant, user, link, subject };
}

/**
 * A revoke stub that ONLY acts on subjects this test owns. Foreign rows (from
 * concurrently-running suites) throw, which the reconciler treats as "retry
 * later" — leaving them exactly as they were.
 */
function scopedRevoke(owned: Set<string>, calls: string[]): ClerkLifecycleDeps {
  return {
    revoke: async (clerkUserId: string) => {
      if (!owned.has(clerkUserId)) throw new Error("foreign row — not this test's");
      calls.push(clerkUserId);
    },
  };
}

/**
 * The unlock counterpart of scopedRevoke: acts only on subjects this test
 * owns, records each call, and can be told to fail like a Clerk outage.
 */
function scopedUnlock(owned: Set<string>, calls: string[], opts: { fail?: boolean } = {}): ClerkRestoreDeps {
  return {
    unlock: async (clerkUserId: string) => {
      if (!owned.has(clerkUserId)) throw new Error("foreign row — not this test's");
      calls.push(clerkUserId);
      if (opts.fail) throw new Error("clerk backend api unavailable");
    },
  };
}

async function loadLink(db: any, linkId: string) {
  const { identityLinks } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(identityLinks).where(eq(identityLinks.id, linkId)).limit(1);
  return row;
}

async function cleanup(db: any, ids: { userIds?: string[]; tenantIds?: string[] }) {
  const { users, tenants, sessions, learners } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const { sql } = await import("drizzle-orm");
  const userIds = (ids.userIds ?? []).filter(Boolean);
  const tenantIds = (ids.tenantIds ?? []).filter(Boolean);
  if (userIds.length > 0) {
    await db.execute(
      sql`DELETE FROM learner_pin_credentials WHERE learner_user_id IN ${userIds}`,
    );
    // Learner provisioning writes the parent-consent record too.
    await db.execute(
      sql`DELETE FROM consent_records WHERE parent_id IN ${userIds} OR child_id IN ${userIds}`,
    );
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
  }
  if (tenantIds.length > 0) {
    await db.delete(learners).where(inArray(learners.tenantId, tenantIds));
  }
  if (userIds.length > 0) {
    await db.delete(users).where(inArray(users.id, userIds));
  }
  if (tenantIds.length > 0) {
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  }
}

test(
  "deactivated adult with an active link: revoked in Clerk, link suspended, audited — once",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, auditEvents } = await import("@aivo/db");
    const { reconcileClerkDeactivations } = await import("../src/services/clerk-lifecycle.js");
    const { eq, and } = await import("drizzle-orm");
    const { tenant, user, link, subject } = await seedLinkedUser(db, {
      deactivatedAt: new Date(),
    });
    try {
      const calls: string[] = [];
      const result = await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), calls));
      assert.ok(result.scanned >= 1);
      assert.ok(result.revoked >= 1);
      assert.deepEqual(calls, [subject], "revoke called exactly once for this row");

      const after = await loadLink(db, link.id);
      assert.equal(after.status, "suspended", "link is the durable latch");
      assert.ok((after.metadata as any).revokedAt, "revocation moment recorded in metadata");

      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_ACCESS_REVOKED"),
            eq(auditEvents.resourceId, link.id),
          ),
        );
      assert.equal(audits.length, 1);
      assert.equal(audits[0].userId, user.id);
      assert.equal((audits[0].details as any).trigger, "aivo_deactivation");

      // Second pass: the suspended link no longer matches — nothing re-revoked.
      await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), calls));
      assert.deepEqual(calls, [subject], "idempotent — no second revoke");
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await closeDb(db);
    }
  },
);

test(
  "Clerk API failure: link stays ACTIVE (durable retry by state), succeeds on the next tick",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, auditEvents } = await import("@aivo/db");
    const { reconcileClerkDeactivations } = await import("../src/services/clerk-lifecycle.js");
    const { eq, and } = await import("drizzle-orm");
    const { tenant, user, link, subject } = await seedLinkedUser(db, {
      deactivatedAt: new Date(),
    });
    try {
      // Tick 1: Clerk is down for everyone.
      const failing: ClerkLifecycleDeps = {
        revoke: async () => {
          throw new Error("clerk api outage (test)");
        },
      };
      const first = await reconcileClerkDeactivations(db, failing);
      assert.ok(first.failed >= 1);
      const afterFailure = await loadLink(db, link.id);
      assert.equal(afterFailure.status, "active", "NOT suspended — Clerk was never told");
      const audited = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_ACCESS_REVOKED"),
            eq(auditEvents.resourceId, link.id),
          ),
        );
      assert.equal(audited.length, 0, "no audit until the revocation actually happened");

      // Tick 2: Clerk is back.
      const calls: string[] = [];
      await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), calls));
      assert.deepEqual(calls, [subject]);
      const afterRetry = await loadLink(db, link.id);
      assert.equal(afterRetry.status, "suspended");
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await closeDb(db);
    }
  },
);

test("active (non-deactivated) users are never revoked or touched", { skip: SKIP }, async () => {
  const db = await createDbOnly();
  const { closeDb } = await import("@aivo/db");
  const { reconcileClerkDeactivations } = await import("../src/services/clerk-lifecycle.js");
  const { tenant, user, link, subject } = await seedLinkedUser(db); // NOT deactivated
  try {
    const calls: string[] = [];
    await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), calls));
    assert.equal(calls.length, 0, "revoke never called for an active user");
    const after = await loadLink(db, link.id);
    assert.equal(after.status, "active");
    assert.deepEqual(after.metadata, {}, "metadata untouched");
  } finally {
    await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
    await closeDb(db);
  }
});

test(
  "reactivation restores the suspended link — gate 1 refuses before, resolves after (WS-6 J13 re-runnability)",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, auditEvents, users } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const { reconcileClerkDeactivations, restoreClerkLinksForReactivatedUser } = await import(
      "../src/services/clerk-lifecycle.js"
    );
    const { resolveClerkIdentity } = await import("../src/services/clerk-account-resolution.js");
    const { tenant, user, link, subject } = await seedLinkedUser(db, { deactivatedAt: new Date() });
    // Gate 1 of the exchange reads only {issuer, subject} on the link path.
    const token = { issuer: ISSUER, subject } as any;
    try {
      // A housekeeping tick suspends the link (the durable deactivation latch).
      await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), []));
      assert.equal((await loadLink(db, link.id)).status, "suspended");

      // With the link suspended, resolution refuses even a would-be active
      // sign-in — the exact J13 phase-A failure (403 account_deactivated) that
      // a leaked suspend reproduced on every run before this fix.
      const refused = await resolveClerkIdentity(db, token);
      assert.equal(refused.ok, false, "suspended link must refuse");
      assert.equal((refused as any).reason, "account_deactivated");

      // Reactivate: clear deactivatedAt (what seed-parent already did) AND
      // restore the link (the half that was missing and leaked across runs).
      await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      const unlocks: string[] = [];
      const unlock = scopedUnlock(new Set([subject]), unlocks);
      assert.equal(await restoreClerkLinksForReactivatedUser(db, user.id, unlock), 1);

      const after = await loadLink(db, link.id);
      assert.equal(after.status, "active", "link is active again");
      assert.equal((after.metadata as any).revokedAt, undefined, "suspension marker cleared");
      assert.ok((after.metadata as any).restoredAt, "restoration moment recorded");
      // The deactivation pass LOCKED the Clerk account; a restored link alone
      // does not let the person back in (Clerk refuses a locked user at
      // sign-in), so the restore lifts the lock too.
      assert.deepEqual(unlocks, [subject], "the Clerk account is unlocked exactly once");
      assert.equal((after.metadata as any).clerkUnlockPending, undefined, "no unlock left pending");
      assert.ok((after.metadata as any).clerkUnlockedAt, "unlock moment recorded");

      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_ACCESS_RESTORED"),
            eq(auditEvents.resourceId, link.id),
          ),
        );
      assert.equal(audits.length, 1);
      assert.equal(audits[0].userId, user.id);
      assert.equal((audits[0].details as any).trigger, "aivo_reactivation");

      // The account resolves again — phase A would now get a linked 200.
      const ok = await resolveClerkIdentity(db, token);
      assert.equal(ok.ok, true, "restored link resolves");
      assert.equal((ok as any).resolution, "linked");

      // Idempotent: a second reactivation restores nothing and writes no audit.
      assert.equal(
        await restoreClerkLinksForReactivatedUser(db, user.id, unlock),
        0,
        "idempotent — nothing left to restore",
      );
      assert.deepEqual(unlocks, [subject], "and no second unlock");
      const auditsAfter = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_ACCESS_RESTORED"),
            eq(auditEvents.resourceId, link.id),
          ),
        );
      assert.equal(auditsAfter.length, 1, "no duplicate restore audit");
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await closeDb(db);
    }
  },
);

test(
  "a Clerk outage at reactivation: the link is restored, the unlock stays pending, and the next tick lands it",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { reconcileClerkDeactivations, restoreClerkLinksForReactivatedUser, reconcileClerkUnlocks } =
      await import("../src/services/clerk-lifecycle.js");
    const { tenant, user, link, subject } = await seedLinkedUser(db, { deactivatedAt: new Date() });
    try {
      await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), []));
      await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));

      // Clerk refuses the unlock. Reactivation must not fail on it.
      const refused: string[] = [];
      assert.equal(
        await restoreClerkLinksForReactivatedUser(
          db,
          user.id,
          scopedUnlock(new Set([subject]), refused, { fail: true }),
        ),
        1,
        "the link is still restored",
      );
      assert.deepEqual(refused, [subject], "the unlock was attempted");
      const pending = await loadLink(db, link.id);
      assert.equal(pending.status, "active");
      assert.equal((pending.metadata as any).clerkUnlockPending, true, "left pending for the tick");
      assert.equal((pending.metadata as any).clerkUnlockedAt, undefined);

      // The housekeeping tick retries by state and clears the flag.
      const landed: string[] = [];
      const result = await reconcileClerkUnlocks(db, scopedUnlock(new Set([subject]), landed));
      assert.deepEqual(landed, [subject]);
      assert.ok(result.unlocked >= 1);
      const done = await loadLink(db, link.id);
      assert.equal(done.status, "active", "the retry never changes a link's status");
      assert.equal((done.metadata as any).clerkUnlockPending, undefined);
      assert.ok((done.metadata as any).clerkUnlockedAt);

      // Nothing pending any more: a later tick does not call Clerk for it again.
      const again: string[] = [];
      await reconcileClerkUnlocks(db, scopedUnlock(new Set([subject]), again));
      assert.deepEqual(again, []);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await closeDb(db);
    }
  },
);

test(
  "the unlock retry never unlocks an account that was deactivated again",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { reconcileClerkDeactivations, restoreClerkLinksForReactivatedUser, reconcileClerkUnlocks } =
      await import("../src/services/clerk-lifecycle.js");
    const { tenant, user, link, subject } = await seedLinkedUser(db, { deactivatedAt: new Date() });
    try {
      await reconcileClerkDeactivations(db, scopedRevoke(new Set([subject]), []));
      await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      await restoreClerkLinksForReactivatedUser(
        db,
        user.id,
        scopedUnlock(new Set([subject]), [], { fail: true }),
      );
      assert.equal((await loadLink(db, link.id)).metadata.clerkUnlockPending, true);

      // Deactivated again before any tick could land the unlock.
      await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
      const calls: string[] = [];
      await reconcileClerkUnlocks(db, scopedUnlock(new Set([subject]), calls));
      assert.deepEqual(calls, [], "a deactivated account is not unlocked");
      const after = await loadLink(db, link.id);
      assert.equal(after.status, "active", "left for the deactivation pass to lock and suspend");
      assert.equal((after.metadata as any).clerkUnlockedAt, undefined);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await closeDb(db);
    }
  },
);

test(
  "retryClerkUnlockForUser: an ACTIVE link of an active user is unlocked; suspended links and deactivated users are not",
  { skip: SKIP },
  async () => {
    const db = await createDbOnly();
    const { closeDb, users, identityLinks } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { retryClerkUnlockForUser } = await import("../src/services/clerk-lifecycle.js");
    const active = await seedLinkedUser(db);
    const suspended = await seedLinkedUser(db);
    const deactivated = await seedLinkedUser(db, { deactivatedAt: new Date() });
    await db.update(identityLinks).set({ status: "suspended" }).where(eq(identityLinks.id, suspended.link.id));
    const owned = new Set([active.subject, suspended.subject, deactivated.subject]);
    try {
      const calls: string[] = [];
      const deps = scopedUnlock(owned, calls);

      // The residue the fixture reset has to heal: link active, Clerk user locked.
      assert.equal(await retryClerkUnlockForUser(db, active.user.id, deps), 1);
      assert.deepEqual(calls, [active.subject]);
      const healed = await loadLink(db, active.link.id);
      assert.equal(healed.status, "active");
      assert.equal((healed.metadata as any).clerkUnlockPending, undefined);
      assert.ok((healed.metadata as any).clerkUnlockedAt);

      // A suspended link belongs to the restore, not to this.
      assert.equal(await retryClerkUnlockForUser(db, suspended.user.id, deps), 0);
      assert.equal((await loadLink(db, suspended.link.id)).status, "suspended");

      // A deactivated account is never unlocked.
      assert.equal(await retryClerkUnlockForUser(db, deactivated.user.id, deps), 0);
      assert.deepEqual(calls, [active.subject], "no Clerk call for either of them");

      // A refused unlock leaves the flag for the tick instead of throwing.
      const refused: string[] = [];
      assert.equal(
        await retryClerkUnlockForUser(db, active.user.id, scopedUnlock(owned, refused, { fail: true })),
        0,
      );
      assert.equal((await loadLink(db, active.link.id)).metadata.clerkUnlockPending, true);
    } finally {
      await cleanup(db, {
        userIds: [active.user.id, suspended.user.id, deactivated.user.id],
        tenantIds: [active.tenant.id, suspended.tenant.id, deactivated.tenant.id],
      });
      await closeDb(db);
    }
  },
);

test("AUTH_PROVIDER=legacy: reconciliation is a hard no-op", { skip: SKIP }, async () => {
  const db = await createDbOnly();
  const { closeDb } = await import("@aivo/db");
  const { reconcileClerkDeactivations } = await import("../src/services/clerk-lifecycle.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  const { tenant, user, link } = await seedLinkedUser(db, { deactivatedAt: new Date() });
  const prior = process.env.AUTH_PROVIDER;
  try {
    process.env.AUTH_PROVIDER = "legacy";
    _resetClerkConfigCache();
    const result = await reconcileClerkDeactivations(db, {
      revoke: async () => {
        throw new Error("must never be called in legacy mode");
      },
    });
    assert.deepEqual(result, { scanned: 0, revoked: 0, failed: 0 });
    const after = await loadLink(db, link.id);
    assert.equal(after.status, "active", "row untouched with Clerk off");
  } finally {
    process.env.AUTH_PROVIDER = prior;
    _resetClerkConfigCache();
    await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
    await closeDb(db);
  }
});

test(
  "learner PIN separation: PIN credential + pin-login are byte-identical while Clerk is on",
  { skip: SKIP },
  async () => {
    const Fastify = (await import("fastify")).default;
    const cookie = (await import("@fastify/cookie")).default;
    const { createDb, closeDb, tenants, users, identityLinks, userContactMethods } = await import(
      "@aivo/db"
    );
    const { eq, sql } = await import("drizzle-orm");
    const { signJWT } = await import("@aivo/security");
    const { registerAuthRoutes } = await import("../src/routes/auth.js");
    const { registerUserRoutes } = await import("../src/routes/users.js");
    const { registerClerkExchangeRoutes } = await import("../src/routes/clerk-exchange.js");
    const { reconcileClerkDeactivations } = await import("../src/services/clerk-lifecycle.js");
    const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
    _resetClerkConfigCache();
    const db = createDb(process.env.DATABASE_URL!);
    const app = Fastify();
    await app.register(cookie);
    (app as any).db = db;
    await registerAuthRoutes(app);
    await registerUserRoutes(app);
    await registerClerkExchangeRoutes(app, { fetchProfile });
    await app.ready();

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `PIN Separation ${stamp()}`, type: "B2C_FAMILY" } as any)
      .returning();
    const parentEmail = `clerk-pin-parent-${stamp()}@example.test`;
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: parentEmail,
        name: "PIN Parent",
        role: "PARENT",
        emailVerified: true,
      } as any)
      .returning();
    const parentJwt = await signJWT({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: parentEmail,
      name: parent.name,
    } as any);
    const subject = newSubject();
    profiles.set(subject, {
      clerkUserId: subject,
      verifiedEmails: [parentEmail],
      verifiedPhones: [],
      primaryEmail: parentEmail,
      primaryPhone: null,
      identifierIds: { [parentEmail]: "idn_pin_parent" },
      firstName: "PIN",
      lastName: "Parent",
      imageUrl: null,
      externalId: null,
    });
    await db.insert(identityLinks).values({
      userId: parent.id,
      tenantId: tenant.id,
      provider: "clerk",
      issuer: ISSUER,
      externalId: subject,
      status: "active",
      migrationSource: "migration",
      email: parentEmail,
      emailVerified: true,
    } as any);

    let learnerUserId: string | null = null;
    try {
      // 1. Learner + PIN created through the real parent-facing route.
      const created = await app.inject({
        method: "POST",
        url: "/api/users/learners",
        headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${parentJwt}` },
        payload: { name: "Separated Kid", gradeLevel: "3", pin: "1234" },
      });
      assert.equal(created.statusCode, 200, created.body);
      const learner = (created.json() as any).learner;
      learnerUserId = learner.userId as string;

      const hashBefore: any = await db.execute(
        sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learnerUserId}`,
      );
      const pinRowsBefore = Array.isArray(hashBefore) ? hashBefore : hashBefore.rows;
      assert.equal(pinRowsBefore.length, 1);
      const pinHashBefore = String(pinRowsBefore[0].pin_hash);
      assert.ok(pinHashBefore.startsWith("$argon2"));

      // 2. A full Clerk exchange for the parent while Clerk mode is on.
      const exchanged = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/exchange",
        headers: { authorization: `Bearer ${await signSessionToken(subject)}` },
        payload: {},
      });
      assert.equal(exchanged.statusCode, 200, exchanged.body);
      const learnerContexts = (exchanged.json() as any).contexts.learners as Array<{ id: string }>;
      assert.ok(
        learnerContexts.some((l) => l.id === learner.id),
        "parent's exchange sees the learner context",
      );

      // 3. A lifecycle reconcile pass (nothing here is deactivated).
      await reconcileClerkDeactivations(db, {
        revoke: async () => {
          throw new Error("foreign row — not this test's");
        },
      });

      // 4. PIN login still works, with the exact legacy claim shape.
      const pinLogin = await app.inject({
        method: "POST",
        url: "/api/auth/pin-login",
        payload: { parentId: parent.id, learnerId: learner.id, pin: "1234" },
      });
      assert.equal(pinLogin.statusCode, 200, pinLogin.body);
      const pinBody = pinLogin.json() as any;
      assert.equal(pinBody.user.role, "LEARNER");
      const claims = JSON.parse(
        Buffer.from((pinBody.accessToken as string).split(".")[1]!, "base64url").toString(),
      );
      assert.equal(claims.role, "LEARNER");
      assert.equal(claims.learnerId, learner.id);
      assert.equal(claims.sub, learnerUserId, "learner subject is the AIVO learner-user UUID");

      // 5. The credential store is byte-identical — no Clerk flow touched it.
      const hashAfter: any = await db.execute(
        sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learnerUserId}`,
      );
      const pinRowsAfter = Array.isArray(hashAfter) ? hashAfter : hashAfter.rows;
      assert.equal(pinRowsAfter.length, 1, "still exactly one PIN credential");
      assert.equal(String(pinRowsAfter[0].pin_hash), pinHashBefore, "pin_hash byte-identical");

      // 6. Learners have no Clerk shadow: no identity link, no contact methods.
      const learnerLinks = await db
        .select()
        .from(identityLinks)
        .where(eq(identityLinks.userId, learnerUserId!));
      assert.equal(learnerLinks.length, 0, "learners never get identity links");
      const learnerContacts = await db
        .select()
        .from(userContactMethods)
        .where(eq(userContactMethods.userId, learnerUserId!));
      assert.equal(learnerContacts.length, 0, "learners never get clerk contact projections");
      const [learnerUserRow] = await db
        .select()
        .from(users)
        .where(eq(users.id, learnerUserId!))
        .limit(1);
      assert.equal(learnerUserRow.role, "LEARNER");
      assert.equal(learnerUserRow.provisionedBy, null, "not provisioned by clerk");
    } finally {
      await cleanup(db, {
        userIds: [parent.id, ...(learnerUserId ? [learnerUserId] : [])],
        tenantIds: [tenant.id],
      });
      await app.close();
      await closeDb(db);
    }
  },
);
