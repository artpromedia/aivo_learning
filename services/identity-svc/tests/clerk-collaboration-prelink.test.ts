/**
 * L-4 (owner decision O-1, 2026-12-11): a collaboration invitation honours the
 * migration ledger's pre-link, and nothing weaker.
 *
 * A pre-Clerk adult imported ahead of cutover holds a clerk_migration_ledger
 * row but no identity link until first sign-in. When that first sign-in came
 * through a collaboration invitation, bootstrapClerkCollaborationInvite
 * answered 409 identity_review on every attempt. It now links the ledger's
 * account when the row is the subject's only one, from the same issuer, in an
 * importer-completed state, for an active verified account whose email and
 * family role are exactly the invitation's. Email possession alone, a provider
 * externalId alone, and every other ledger or account state still answer
 * review and link nothing.
 *
 * LABEL: ci-local-synthetic, real Postgres.
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import {
  auditEvents, clerkMigrationLedger, closeDb, createDb, identityLinks, learnerCaregivers, learners, tenants, users,
} from "@aivo/db";
import type { ClerkUserProfile } from "../src/lib/clerk/client";
import type { VerifiedClerkToken } from "../src/lib/clerk/verify";
import { bootstrapClerkCollaborationInvite as bootstrap } from "../src/services/clerk-collaboration-invite";

const ISSUER = "https://fixture.example.test";
const skip = !process.env.DATABASE_URL;

type Db = ReturnType<typeof createDb>;

interface Scenario {
  role?: "CAREGIVER" | "PARENT" | "TEACHER" | "DISTRICT_ADMIN";
  ledger?: "none" | "created" | "linked" | "quarantined" | "collision" | "failed" | "skipped" | "pending" | "twice";
  ledgerIssuer?: string | null;
  accountEmail?: "invited" | "other";
  emailVerified?: boolean;
  deactivated?: boolean;
  externalId?: "none" | "account" | "other";
}

async function seed(db: Db, s: Scenario) {
  const ns = randomUUID();
  const [family] = await db.insert(tenants).values({ name: ns, type: "B2C_FAMILY" }).returning();
  const [guardian] = await db.insert(users).values({ tenantId: family!.id, name: "Inviter", role: "PARENT" }).returning();
  const [child] = await db.insert(users).values({ tenantId: family!.id, name: "Learner", role: "LEARNER" }).returning();
  const [learner] = await db.insert(learners).values({ tenantId: family!.id, userId: child!.id, parentId: guardian!.id, name: "Learner" }).returning();
  const raw = randomUUID();
  const tokenHash = createHash("sha256").update(raw).digest("hex");
  const invitedEmail = `caregiver-${ns}@example.test`;
  await db.insert(learnerCaregivers).values({
    tenantId: family!.id, learnerId: learner!.id, invitedBy: guardian!.id, tokenHash,
    expiresAt: new Date(Date.now() + 86_400_000), caregiverEmail: invitedEmail,
  });

  // The pre-Clerk adult: their own home workspace, imported ahead of cutover.
  const [home] = await db.insert(tenants).values({ name: `${ns}-home`, type: "B2C_FAMILY" }).returning();
  const [account] = await db.insert(users).values({
    tenantId: home!.id, name: "Migrated Adult", role: s.role ?? "CAREGIVER",
    email: s.accountEmail === "other" ? `someone-else-${ns}@example.test` : invitedEmail,
    emailVerified: s.emailVerified ?? true,
    deactivatedAt: s.deactivated ? new Date() : null,
  }).returning();

  const subject = `user_${randomUUID()}`;
  const ledger = s.ledger ?? "created";
  if (ledger !== "none") {
    const status = ledger === "twice" ? "created" : ledger;
    await db.insert(clerkMigrationLedger).values({
      userId: account!.id, clerkUserId: subject, status,
      issuer: s.ledgerIssuer === undefined ? ISSUER : s.ledgerIssuer,
    });
    if (ledger === "twice") {
      // A second account bound to the same subject: the ledger is ambiguous.
      const [other] = await db.insert(users).values({ tenantId: home!.id, name: "Other", role: "CAREGIVER", email: `other-${ns}@example.test`, emailVerified: true }).returning();
      await db.insert(clerkMigrationLedger).values({ userId: other!.id, clerkUserId: subject, status: "created", issuer: ISSUER });
    }
  }
  const token: VerifiedClerkToken = {
    subject, issuer: ISSUER, sessionId: `sess_${randomUUID()}`,
    expiresAt: Math.floor(Date.now() / 1000) + 60, remainingSeconds: 60, authorizedParty: null,
  };
  const externalId = s.externalId === "account" ? account!.id : s.externalId === "other" ? randomUUID() : null;
  const profile: ClerkUserProfile = {
    clerkUserId: subject, verifiedEmails: [invitedEmail], verifiedPhones: [], primaryEmail: invitedEmail,
    primaryPhone: null, identifierIds: {}, firstName: "Migrated", lastName: null, imageUrl: null, externalId,
  };
  return { raw, token, profile, account: account!, learner: learner!, family: family!, invitedEmail };
}

async function linksFor(db: Db, subject: string) {
  return db.select().from(identityLinks).where(and(eq(identityLinks.externalId, subject), eq(identityLinks.issuer, ISSUER)));
}

async function usersWithEmail(db: Db, email: string) {
  return db.select().from(users).where(eq(users.email, email));
}

test("L-4: a valid ledger pre-link accepts as the existing account, links once, creates nothing else, and is idempotent", { skip }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const s = await seed(db, { ledger: "created" });
    const [first, second] = await Promise.all([
      bootstrap(db, s.raw, s.token, s.profile),
      bootstrap(db, s.raw, s.token, s.profile),
    ]);
    assert.ok(first.ok, JSON.stringify(first));
    assert.ok(second.ok, JSON.stringify(second));
    assert.equal(first.user.id, s.account.id, "the existing account, not a new one");
    assert.equal(second.user.id, s.account.id);
    assert.equal(first.role, "CAREGIVER");
    assert.equal(first.learnerId, s.learner.id);
    const links = await linksFor(db, s.token.subject);
    assert.equal(links.length, 1);
    assert.equal(links[0]!.userId, s.account.id);
    assert.equal(links[0]!.migrationSource, "migration");
    assert.equal((await usersWithEmail(db, s.invitedEmail)).length, 1, "no shadow user");
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.userId, s.account.id), eq(auditEvents.eventType, "CLERK_IDENTITY_LINKED")));
    assert.equal(audits.length, 1, "one link, one audit event");
    // Later attempts read the link it made.
    const again = await bootstrap(db, s.raw, s.token, s.profile);
    assert.ok(again.ok && again.user.id === s.account.id);
    assert.equal((await linksFor(db, s.token.subject)).length, 1);
  } finally {
    await closeDb(db);
  }
});

test("L-4: the importer's `linked` status and a matching externalId are honoured too; PARENT ledger rows accept PARENT seats only", { skip }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const linked = await seed(db, { ledger: "linked", externalId: "account" });
    const out = await bootstrap(db, linked.raw, linked.token, linked.profile);
    assert.ok(out.ok && out.user.id === linked.account.id, JSON.stringify(out));

    const parent = await seed(db, { role: "PARENT" });
    const mismatch = await bootstrap(db, parent.raw, parent.token, parent.profile);
    assert.deepEqual(mismatch, { ok: false, status: 409, error: "account_role_mismatch" });
    assert.equal((await linksFor(db, parent.token.subject)).length, 0);
  } finally {
    await closeDb(db);
  }
});

test("L-4: email possession without a ledger row is still identity_review, links nothing and creates no user", { skip }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const s = await seed(db, { ledger: "none" });
    const out = await bootstrap(db, s.raw, s.token, s.profile);
    assert.deepEqual(out, { ok: false, status: 409, error: "identity_review" });
    assert.equal((await linksFor(db, s.token.subject)).length, 0);
    assert.equal((await usersWithEmail(db, s.invitedEmail)).length, 1);
    // A provider externalId naming the account is not a ledger row.
    const ext = await seed(db, { ledger: "none", externalId: "account" });
    assert.deepEqual(await bootstrap(db, ext.raw, ext.token, ext.profile), { ok: false, status: 409, error: "identity_review" });
    assert.equal((await linksFor(db, ext.token.subject)).length, 0);
  } finally {
    await closeDb(db);
  }
});

test("L-4: every other ledger or account state answers identity_review and links nothing", { skip }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  const cases: Array<[string, Scenario]> = [
    ["ledger row for a different adult's mailbox", { accountEmail: "other" }],
    ["privileged account", { role: "DISTRICT_ADMIN" }],
    ["issuer mismatch", { ledgerIssuer: "https://another-instance.example.test" }],
    ["quarantined", { ledger: "quarantined" }],
    ["collision", { ledger: "collision" }],
    ["failed", { ledger: "failed" }],
    ["skipped", { ledger: "skipped" }],
    ["pending", { ledger: "pending" }],
    ["two ledger rows for one subject", { ledger: "twice" }],
    ["deactivated", { deactivated: true }],
    ["email not verified", { emailVerified: false }],
    ["externalId names another account", { externalId: "other" }],
  ];
  try {
    for (const [name, scenario] of cases) {
      const s = await seed(db, scenario);
      const out = await bootstrap(db, s.raw, s.token, s.profile);
      assert.deepEqual(out, { ok: false, status: 409, error: "identity_review" }, name);
      assert.equal((await linksFor(db, s.token.subject)).length, 0, `${name}: no link`);
    }
    // A ledger row with no issuer recorded is the importer's legacy shape and is honoured.
    const legacy = await seed(db, { ledgerIssuer: null });
    const out = await bootstrap(db, legacy.raw, legacy.token, legacy.profile);
    assert.ok(out.ok && out.user.id === legacy.account.id, JSON.stringify(out));
  } finally {
    await closeDb(db);
  }
});

test("L-4: an invitation already accepted for someone else is review, even with a valid ledger row", { skip }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const s = await seed(db, {});
    const [stranger] = await db.insert(users).values({ tenantId: s.family.id, name: "Stranger", role: "CAREGIVER" }).returning();
    const digest = createHash("sha256").update(s.raw).digest("hex");
    await db.update(learnerCaregivers).set({ caregiverUserId: stranger!.id }).where(eq(learnerCaregivers.tokenHash, digest));
    const out = await bootstrap(db, s.raw, s.token, s.profile);
    assert.deepEqual(out, { ok: false, status: 409, error: "identity_review" });
    assert.equal((await linksFor(db, s.token.subject)).length, 0);
  } finally {
    await closeDb(db);
  }
});
