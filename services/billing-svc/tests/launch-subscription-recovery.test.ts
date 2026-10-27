import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDb, tenants, users, subscriptions, learners, learnerPlanAssignments, learnerSubscriptions, householdBillingAccounts } from "@aivo/db";
import { eq } from "drizzle-orm";
import { readRecoverySubscription, revokePlanAccess } from "../src/lib/subscription-recovery.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => { await (db as any)?.$client?.end?.(); });
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") throw new Error("DATABASE_URL required");

test("support revocation is exact-subscription, versioned, audited and retry-idempotent", { skip: !db }, async () => {
  const [tenant] = await db!.insert(tenants).values({ name: "Recovery", type: "B2C_FAMILY" }).returning();
  const [actor] = await db!.insert(users).values({ tenantId: tenant.id, name: "Operator", role: "PLATFORM_ADMIN" }).returning();
  const [a, sibling] = await db!.insert(subscriptions).values([
    { tenantId: tenant.id, userId: actor.id, plan: "pro", status: "ACTIVE", stripeStatus: "active", stripeSubscriptionId: `sub_${randomUUID()}` },
    { tenantId: tenant.id, userId: actor.id, plan: "premium", status: "ACTIVE", stripeStatus: "active" },
  ]).returning();
  const [childUser] = await db!.insert(users).values({ tenantId: tenant.id, name: "Child", role: "LEARNER" }).returning();
  const [learner] = await db!.insert(learners).values({ tenantId: tenant.id, userId: childUser.id, parentId: actor.id, name: "Child" }).returning();
  await db!.insert(learnerPlanAssignments).values({ tenantId: tenant.id, learnerId: learner.id, accountOwnerId: actor.id, subscriptionId: a.id, planId: "pro", planVersion: "test" });
  const [household] = await db!.insert(householdBillingAccounts).values({ tenantId: tenant.id, accountOwnerId: actor.id }).returning();
  await db!.insert(learnerSubscriptions).values({ householdBillingAccountId: household.id, learnerId: learner.id, planId: "pro", planVersion: "test", provider: "stripe", providerSubscriptionId: a.stripeSubscriptionId, status: "active", listAmountCents: 1000, netAmountCents: 1000 });
  const preview = await readRecoverySubscription(db, tenant.id, a.id);
  const input = { tenantId: tenant.id, subscriptionId: a.id, actorId: actor.id, expectedVersion: preview.version, operationKey: randomUUID(), reason: "Authorized support request" };
  let calls = 0;
  const cancel = async () => { calls++; return { status: "canceled" }; };
  const result = await revokePlanAccess(db, input, cancel);
  assert.equal(result.refundPerformed, false);
  assert.equal(calls, 1);
  assert.equal((await revokePlanAccess(db, input, cancel)).replayed, true);
  assert.equal(calls, 1);
  await assert.rejects(revokePlanAccess(db, { ...input, reason: "changed request" }, cancel), /idempotency_conflict/);
  await assert.rejects(revokePlanAccess(db, { ...input, operationKey: randomUUID() }, cancel), /version_conflict/);
  const [saved] = await db!.select().from(subscriptions).where(eq(subscriptions.id, a.id));
  const [other] = await db!.select().from(subscriptions).where(eq(subscriptions.id, sibling.id));
  assert.equal(saved.stripeStatus, "canceled");
  assert.equal(other.stripeStatus, "active");
  const [assignment] = await db!.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.learnerId, learner.id));
  const [householdSub] = await db!.select().from(learnerSubscriptions).where(eq(learnerSubscriptions.learnerId, learner.id));
  assert.equal(assignment.status, "revoked");
  assert.equal(householdSub.status, "canceled");
});

test("unconfirmed provider cancellation never changes local access or records success", { skip: !db }, async () => {
  const [tenant] = await db!.insert(tenants).values({ name: "Recovery failure", type: "B2C_FAMILY" }).returning();
  const [actor] = await db!.insert(users).values({ tenantId: tenant.id, name: "Operator", role: "PLATFORM_ADMIN" }).returning();
  const [row] = await db!.insert(subscriptions).values({ tenantId: tenant.id, userId: actor.id, plan: "pro", status: "ACTIVE", stripeStatus: "active", stripeSubscriptionId: `sub_${randomUUID()}` }).returning();
  const preview = await readRecoverySubscription(db, tenant.id, row.id);
  await assert.rejects(revokePlanAccess(db, { tenantId: tenant.id, subscriptionId: row.id, actorId: actor.id, expectedVersion: preview.version, operationKey: randomUUID(), reason: "test" }, async () => ({ status: "active" })), /provider_cancellation_pending/);
  const [saved] = await db!.select().from(subscriptions).where(eq(subscriptions.id, row.id));
  assert.equal(saved.stripeStatus, "active");
  assert.equal((saved.metadata as any)?.recoveryOperation, undefined);
});

test("a provider id shared with another tenant is refused before any cancellation", { skip: !db }, async () => {
  const [tenant, foreign] = await db!.insert(tenants).values([{ name: "Recovery owner", type: "B2C_FAMILY" }, { name: "Foreign", type: "B2C_FAMILY" }]).returning();
  const [actor] = await db!.insert(users).values({ tenantId: tenant.id, name: "Operator", role: "PLATFORM_ADMIN" }).returning();
  const providerId = `sub_${randomUUID()}`;
  const [row] = await db!.insert(subscriptions).values({ tenantId: tenant.id, userId: actor.id, plan: "pro", status: "ACTIVE", stripeSubscriptionId: providerId }).returning();
  const [foreignUser] = await db!.insert(users).values({ tenantId: foreign.id, name: "Foreign child", role: "LEARNER" }).returning();
  const [foreignLearner] = await db!.insert(learners).values({ tenantId: foreign.id, userId: foreignUser.id, parentId: actor.id, name: "Foreign child" }).returning();
  const [household] = await db!.insert(householdBillingAccounts).values({ tenantId: foreign.id, accountOwnerId: actor.id }).returning();
  await db!.insert(learnerSubscriptions).values({ householdBillingAccountId: household.id, learnerId: foreignLearner.id, planId: "pro", planVersion: "test", provider: "stripe", providerSubscriptionId: providerId, status: "active", listAmountCents: 1000, netAmountCents: 1000 });
  const preview = await readRecoverySubscription(db, tenant.id, row.id);
  let calls = 0;
  await assert.rejects(revokePlanAccess(db, { tenantId: tenant.id, subscriptionId: row.id, actorId: actor.id, expectedVersion: preview.version, operationKey: randomUUID(), reason: "test scope" }, async () => { calls++; return { status: "canceled" }; }), /ambiguous_provider_scope/);
  assert.equal(calls, 0);
});
