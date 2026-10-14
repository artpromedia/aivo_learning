import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  learners,
  learnerPlanAssignments,
  learnerSubjectSelections,
  billingPriceSnapshots,
  learnerSubscriptions,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import {
  installEnrollmentPolicy,
  withEnrollmentTransaction,
  authorizeEnrollment,
  configureEnrollmentPolicy,
  UnsupportedEnrollmentError,
} from "../src/lib/enrollment-qualification.js";
import { registerPlanRoutes } from "../src/routes/plans.js";
import { registerLearnerBillingRoutes } from "../src/routes/learner-billing.js";
import {
  applyLearnerSubjectSelections,
  reconcileLearnerAssignment,
} from "../src/lib/learner-assignments.js";
import {
  ensureHouseholdBillingAccount,
  createPricePreview,
  consumePreviewAndCreateSubscription,
} from "../src/lib/household-billing.js";

const skip = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && skip)
  throw new Error("Enrollment qualification requires real Postgres");
let db: any, app: any;
const calls: any[] = [];
before(async () => {
  if (skip) return;
  db = createDb(process.env.DATABASE_URL!);
  const Fastify = (await import("fastify")).default;
  app = Fastify();
  registerPlanRoutes(app, db);
  registerLearnerBillingRoutes(app, db);
  await app.ready();
  installEnrollmentPolicy(db, {
    resolveInput: async (_tx, request) => {
      calls.push(request);
      return request;
    },
    authorize: () => ({ allowed: false, reason: "fixture-unqualified" }),
  });
});
after(async () => {
  if (!skip) {
    await app.close();
    await closeDb(db);
  }
});

async function family() {
  const suffix = randomUUID();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `P07-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "P07 parent",
      email: `p-${suffix}@p07.test`,
      role: "PARENT",
    })
    .returning();
  const children = [];
  for (const index of [1, 2]) {
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: `P07 child ${index}`,
        email: `c${index}-${suffix}@p07.test`,
        role: "LEARNER",
      })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        parentId: parent.id,
        name: `P07 child ${index}`,
      })
      .returning();
    children.push(learner);
  }
  const jwt = await signJWT({
    sub: parent.id,
    role: "PARENT",
    tenantId: tenant.id,
    email: parent.email,
  } as any);
  return {
    tenant,
    parent,
    children,
    headers: { authorization: `Bearer ${jwt}` },
  };
}

async function effects(tenantId: string) {
  const observer = createDb(process.env.DATABASE_URL!);
  try {
    return await observer.execute(
      sql`SELECT (SELECT count(*)::int FROM audit_events WHERE tenant_id = ${tenantId}) AS audits, (SELECT count(*)::int FROM billing_outbox_events WHERE payload->>'tenantId' = ${tenantId}) AS outbox, (SELECT count(*)::int FROM subscriptions WHERE tenant_id = ${tenantId}) AS subscriptions`,
    );
  } finally {
    await closeDb(observer);
  }
}

test(
  "Free denial leaves no audit/outbox/subscription effects across fresh connections",
  { skip },
  async () => {
    const f = await family();
    const before = await effects(f.tenant.id);
    for (const learner of f.children) {
      const response = await app.inject({
        method: "POST",
        url: "/api/billing/free/activate",
        headers: f.headers,
        payload: { tenantId: f.tenant.id, learnerId: learner.id },
      });
      assert.equal(response.statusCode, 409, response.body);
      assert.equal(response.json().code, "UNSUPPORTED_FEATURE");
    }
    assert.deepEqual(await effects(f.tenant.id), before);
  },
);

test(
  "two tenants are denied in BOTH directions before qualification; siblings remain distinct",
  { skip },
  async () => {
    const a = await family(),
      b = await family();
    const count = calls.length;
    for (const [actor, other] of [
      [a, b],
      [b, a],
    ]) {
      const response = await app.inject({
        method: "POST",
        url: "/api/billing/free/activate",
        headers: actor.headers,
        payload: { tenantId: actor.tenant.id, learnerId: other.children[0].id },
      });
      assert.equal(response.statusCode, 404, response.body);
      assert.equal(response.json().error, "learner_not_found");
    }
    assert.equal(calls.length, count);
    for (const learner of a.children)
      await assert.rejects(
        authorizeEnrollment(db, {
          operation: "subjects",
          tenantId: a.tenant.id,
          learnerId: learner.id,
          planId: "pro",
        }),
        UnsupportedEnrollmentError,
      );
    assert.deepEqual(
      calls.slice(-2).map((request) => request.learnerId),
      a.children.map((learner) => learner.id),
    );
  },
);

test(
  "checkout refuses before provider construction; learner-less scope is not fabricated",
  { skip },
  async () => {
    const f = await family();
    const response = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: f.headers,
      payload: { tenantId: f.tenant.id, planId: "pro", termsAccepted: true },
    });
    assert.equal(response.statusCode, 409, response.body);
    assert.equal(calls.at(-1).learnerId, null);
    assert.deepEqual(Array.from(await effects(f.tenant.id)), [
      { audits: 0, outbox: 0, subscriptions: 0 },
    ]);
  },
);

test(
  "Pro subject denial preserves previous selections and cannot affect a sibling",
  { skip },
  async () => {
    const f = await family();
    for (const learner of f.children)
      await db.insert(learnerSubjectSelections).values({
        learnerId: learner.id,
        subjectId: "science",
        status: "active",
      });
    await assert.rejects(
      applyLearnerSubjectSelections(db, {
        learnerId: f.children[0].id,
        subjectIds: ["coding"],
      }),
      UnsupportedEnrollmentError,
    );
    for (const learner of f.children) {
      const rows = await db
        .select()
        .from(learnerSubjectSelections)
        .where(eq(learnerSubjectSelections.learnerId, learner.id));
      assert.deepEqual(
        rows.map((row: any) => [row.subjectId, row.status]),
        [["science", "active"]],
      );
    }
  },
);

test(
  "household denial never consumes a signed preview or creates a subscription",
  { skip },
  async () => {
    const f = await family();
    const learner = f.children[0];
    const household = await ensureHouseholdBillingAccount(db, {
      accountOwnerId: f.parent.id,
      tenantId: f.tenant.id,
    });
    const preview = await createPricePreview(db, {
      householdId: household.id,
      learnerId: learner.id,
      planId: "pro",
      billingInterval: "monthly",
    });
    const [snapshot] = await db
      .select()
      .from(billingPriceSnapshots)
      .where(eq(billingPriceSnapshots.id, preview.previewId.split(".")[0]));
    await assert.rejects(
      consumePreviewAndCreateSubscription(db, { snapshot }),
      UnsupportedEnrollmentError,
    );
    const [unchanged] = await db
      .select()
      .from(billingPriceSnapshots)
      .where(eq(billingPriceSnapshots.id, snapshot.id));
    assert.equal(unchanged.status, "issued");
    assert.equal(unchanged.consumedAt, null);
    assert.equal(
      (
        await db
          .select()
          .from(learnerSubscriptions)
          .where(eq(learnerSubscriptions.learnerId, learner.id))
      ).length,
      0,
    );
  },
);

test(
  "verified provider initial assignment denial writes nothing; cancellations stay available",
  { skip },
  async () => {
    const f = await family();
    const learner = f.children[0];
    const input = {
      learnerId: learner.id,
      tenantId: f.tenant.id,
      accountOwnerId: f.parent.id,
      plan: "premium",
      stripeStatus: "active",
      subscriptionItemId: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    };
    await assert.rejects(
      reconcileLearnerAssignment(db, input),
      UnsupportedEnrollmentError,
    );
    assert.equal(
      (
        await db
          .select()
          .from(learnerPlanAssignments)
          .where(eq(learnerPlanAssignments.learnerId, learner.id))
      ).length,
      0,
    );
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: f.tenant.id,
      planId: "premium",
      planVersion: "test",
      status: "active",
      sponsorshipType: "consumer",
      accountOwnerId: f.parent.id,
    });
    await reconcileLearnerAssignment(db, {
      ...input,
      stripeStatus: "canceled",
    });
    const [row] = await db
      .select()
      .from(learnerPlanAssignments)
      .where(eq(learnerPlanAssignments.learnerId, learner.id));
    assert.equal(row.status, "canceled");
  },
);

test(
  "allowed transaction commits durably; mutation faults roll back and remain faults",
  { skip },
  async () => {
    const f = await family();
    const request = {
      operation: "free" as const,
      tenantId: f.tenant.id,
      learnerId: f.children[0].id,
      planId: "free",
    };
    const allowedDb = createDb(process.env.DATABASE_URL!);
    installEnrollmentPolicy(allowedDb, {
      resolveInput: async () => ({}),
      authorize: () => ({ allowed: true }),
    });
    try {
      await withEnrollmentTransaction(allowedDb, request, async (tx) => {
        await tx
          .update(learners)
          .set({ name: "P07 committed" })
          .where(eq(learners.id, request.learnerId!));
      });
      const fault = new Error("fixture persistence failure");
      await assert.rejects(
        withEnrollmentTransaction(allowedDb, request, async (tx) => {
          await tx
            .update(learners)
            .set({ name: "P07 must roll back" })
            .where(eq(learners.id, request.learnerId!));
          throw fault;
        }),
        (error) => error === fault,
      );
      const [stored] = await db
        .select()
        .from(learners)
        .where(eq(learners.id, request.learnerId!));
      assert.equal(stored.name, "P07 committed");
    } finally {
      await closeDb(allowedDb);
    }
  },
);

test(
  "every selected scope must qualify before the transaction's provider or persistence callback",
  { skip },
  async () => {
    const f = await family();
    let mutations = 0;
    const restore = installEnrollmentPolicy(db, {
      resolveInput: async () => [{ allowed: true }, { allowed: false }],
      authorize: (input: any) => ({ allowed: input.allowed }),
    });
    try {
      await assert.rejects(
        withEnrollmentTransaction(
          db,
          {
            operation: "subjects",
            tenantId: f.tenant.id,
            learnerId: f.children[0].id,
            planId: "pro",
            subjects: ["math", "unqualified"],
          },
          async (tx) => {
            mutations++;
            await tx
              .insert(learnerPlanAssignments)
              .values({
                tenantId: f.tenant.id,
                learnerId: f.children[0].id,
                plan: "pro",
                source: "checkout",
                status: "active",
                subjectAllowance: 2,
              });
          },
        ),
        UnsupportedEnrollmentError,
      );
      assert.equal(mutations, 0);
      assert.equal(
        (
          await db
            .select()
            .from(learnerPlanAssignments)
            .where(eq(learnerPlanAssignments.tenantId, f.tenant.id))
        ).length,
        0,
      );
    } finally {
      restore();
    }
  },
);

test("partial policy configuration fails closed instead of silently disabling qualification", async () => {
  await assert.rejects(
    configureEnrollmentPolicy({}, {
      AIVO_ENROLLMENT_POLICY_ROOT: "/not-installed",
    } as any),
    /requires canonical/,
  );
  assert.equal(await configureEnrollmentPolicy({}, {}), false);
});
