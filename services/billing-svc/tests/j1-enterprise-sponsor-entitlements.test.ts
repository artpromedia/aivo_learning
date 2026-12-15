/**
 * Prompt J1 automated verification suite:
 *   1. District with 300 learners: every learner (1..300) gets the contract
 *      plan and collaboration caps via ONE seat model (seat_pools FOR UPDATE
 *      + enterprise_seat_assignments + learner_plan_assignments); learner #301
 *      is blocked until seat-request approval expands the pool.
 *   2. Sponsor P3 vouchers: single-use code/link issuance, eligibility
 *      attestation enforcement, redemption preserving the family's own
 *      B2C_FAMILY tenant, Pro tier + caregiver collaboration caps, waitlist
 *      when pool is full, revoke & atomic reassign at full capacity.
 *   3. Sponsor dashboard & funder impact report: bought/assigned/active/dormant,
 *      cost per active learner, term countdown, and small-cell suppression
 *      (n < 5 suppressed in both JSON and CSV).
 *   4. Sponsorship expiry floor: grace window preserves access, past-grace
 *      expiry floors to Free for every tenant type while data stays with family.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  auditEvents,
  billingCouponRedemptions,
  billingCoupons,
  billingOutboxEvents,
  effectiveLearnerPlanAssignments,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerPlanAssignments,
  learnerSubjectSelections,
  learners,
  learningUsageSessions,
  seatPools,
  seatRequests,
  sponsorCohortLearners,
  sponsorCohorts,
  subscriptions,
  tenants,
} from "@aivo/db";
import {
  resolveLearnerCollaborationEntitlement,
  resolveLearnerTutorAccess,
  accessInputsForPlan,
} from "@aivo/billing-entitlements";
import { loadLearnerPlan } from "@aivo/entitlement-runtime";
import {
  assignLearnerEnterpriseSeat,
  reassignLearnerEnterpriseSeat,
  reviewSeatRequest,
  revokeLearnerEnterpriseSeat,
} from "../src/lib/enterprise-seats.js";
import { loadLearnerEffectivePlan } from "../src/lib/learner-assignments.js";
import {
  buildSponsorDashboard,
  buildSponsorImpactReport,
  formatSponsorImpactCsv,
  issueSponsorVouchers,
  listSponsorVouchers,
  redeemSponsorVoucher,
  requestSponsorRenewal,
} from "../src/lib/sponsor-vouchers.js";

/**
 * Lightweight in-memory Drizzle-compatible relational store for fast,
 * deterministic J1 tests covering 300+ learners without needing an external DB.
 */
function createInMemoryBillingDb() {
  const store = new Map<any, any[]>();
  const tables = [
    tenants,
    learners,
    seatPools,
    enterpriseContracts,
    enterpriseSeatAssignments,
    learnerPlanAssignments,
    learnerSubjectSelections,
    subscriptions,
    seatRequests,
    billingCoupons,
    billingCouponRedemptions,
    billingOutboxEvents,
    learningUsageSessions,
    sponsorCohorts,
    sponsorCohortLearners,
    auditEvents,
  ];
  for (const t of tables) store.set(t, []);

  function rowsFor(table: any): any[] {
    if (table === effectiveLearnerPlanAssignments) return store.get(learnerPlanAssignments)!;
    if (!store.has(table)) store.set(table, []);
    return store.get(table)!;
  }

  // Extract simple Drizzle condition trees (eq, and, inArray, gte, sql) into predicates.
  function colNameToJsKey(table: any, colName: string): string {
    for (const [k, v] of Object.entries(table)) {
      if (v && typeof v === "object" && (v as any).name === colName) return k;
    }
    return colName.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  }

  function matchWhere(row: any, table: any, expr: any): boolean {
    if (!expr) return true;
    const chunks = expr.queryChunks;
    if (!Array.isArray(chunks)) return true;

    // Flatten binary / compound SQL AST created by drizzle-orm.
    const flat: any[] = [];
    const collect = (arr: any[]) => {
      for (const c of arr) {
        if (c && Array.isArray(c.queryChunks)) {
          // Inspect operator chunks inside nested expressions
          flat.push(c);
        } else {
          flat.push(c);
        }
      }
    };
    collect(chunks);

    // Check if this is an `and(...)` wrapper: alternating nested sql + ` and ` strings
    const hasAnd = chunks.some(
      (c: any) => c?.value && Array.isArray(c.value) && c.value.some((s: string) => s.includes(" and ")),
    );
    if (hasAnd) {
      const subExprs = chunks.filter((c: any) => c && Array.isArray(c.queryChunks));
      return subExprs.every((sub: any) => matchWhere(row, table, sub));
    }

    // Check for single-condition patterns: col = val, col >= val, col in (...), or maxRedemptions check
    const rawStrings = chunks
      .filter((c: any) => c?.value && Array.isArray(c.value))
      .map((c: any) => c.value.join(""))
      .join(" ");

    if (rawStrings.includes("max_redemptions") || rawStrings.includes("IS NULL OR")) {
      return row.maxRedemptions == null || Number(row.redemptions ?? 0) < Number(row.maxRedemptions);
    }

    const colChunk = chunks.find((c: any) => c && typeof c === "object" && c.name && c.table);
    if (!colChunk) {
      // Recurse into single wrapped chunk
      const inner = chunks.find((c: any) => c && Array.isArray(c.queryChunks));
      if (inner) return matchWhere(row, table, inner);
      return true;
    }

    const key = colNameToJsKey(table === effectiveLearnerPlanAssignments ? learnerPlanAssignments : table, colChunk.name);
    const actual = row[key];

    if (rawStrings.includes(" in ")) {
      const vals: any[] = [];
      const collectParams = (arr: any[]) => {
        for (const c of arr) {
          if (Array.isArray(c)) {
            for (const item of c) {
              if (item && typeof item === "object" && "value" in item) vals.push(item.value);
              else vals.push(item);
            }
          } else if (c && typeof c === "object") {
            if ("value" in c && c.encoder !== undefined) {
              if (Array.isArray(c.value)) vals.push(...c.value);
              else vals.push(c.value);
            } else if (Array.isArray(c.queryChunks)) {
              collectParams(c.queryChunks);
            }
          }
        }
      };
      collectParams(chunks);
      return vals.includes(actual);
    }

    const paramChunk = chunks.find(
      (c: any) => c && typeof c === "object" && "value" in c && !c.table && c.encoder !== undefined,
    );
    const expected = paramChunk ? paramChunk.value : undefined;

    if (rawStrings.includes(">=")) {
      if (actual == null || expected == null) return false;
      return new Date(actual).getTime() >= new Date(expected).getTime();
    }
    if (rawStrings.includes("=")) {
      return actual === expected;
    }
    return true;
  }

  function makeSelectQuery(fields?: Record<string, any>) {
    let targetTable: any = null;
    let whereExpr: any = null;
    let limitN: number | null = null;
    let descOrder = false;

    const execute = () => {
      let rows = rowsFor(targetTable).filter((r) => matchWhere(r, targetTable, whereExpr));
      if (descOrder) rows = [...rows].reverse();
      if (limitN != null) rows = rows.slice(0, limitN);
      if (fields) {
        const isCountOnly = Object.values(fields).some(
          (v: any) => v && typeof v === "object" && Array.isArray(v.queryChunks) && JSON.stringify(v.queryChunks).includes("count("),
        );
        if (isCountOnly) {
          const outKey = Object.keys(fields)[0];
          return [{ [outKey]: rows.length }];
        }
        return rows.map((r) => {
          const proj: Record<string, any> = {};
          for (const [alias, col] of Object.entries(fields)) {
            if (col && typeof col === "object" && (col as any).name) {
              const k = colNameToJsKey(
                targetTable === effectiveLearnerPlanAssignments ? learnerPlanAssignments : targetTable,
                (col as any).name,
              );
              proj[alias] = r[k];
            }
          }
          return proj;
        });
      }
      return rows;
    };

    const builder: any = {
      from(t: any) {
        targetTable = t;
        return builder;
      },
      where(w: any) {
        whereExpr = w;
        return builder;
      },
      orderBy() {
        descOrder = true;
        return builder;
      },
      limit(n: number) {
        limitN = n;
        return builder;
      },
      for() {
        return builder;
      },
      then(resolve: any, reject: any) {
        return Promise.resolve(execute()).then(resolve, reject);
      },
    };
    return builder;
  }

  const db: any = {
    _store: store,
    async execute() {
      return { rows: [] };
    },
    select(fields?: Record<string, any>) {
      return makeSelectQuery(fields);
    },
    insert(table: any) {
      let inserted: any[] = [];
      const builder: any = {
        values(vals: any) {
          const items = Array.isArray(vals) ? vals : [vals];
          const now = new Date();
          inserted = items.map((item) => {
            const row = {
              id: item.id ?? crypto.randomUUID(),
              createdAt: item.createdAt ?? now,
              updatedAt: item.updatedAt ?? now,
              ...item,
            };
            rowsFor(table).push(row);
            return row;
          });
          return builder;
        },
        onConflictDoNothing() {
          return builder;
        },
        returning() {
          return Promise.resolve(inserted);
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(inserted).then(resolve, reject);
        },
      };
      return builder;
    },
    update(table: any) {
      let patch: Record<string, any> = {};
      let whereExpr: any = null;
      const runUpdate = () => {
        const updated: any[] = [];
        for (const r of rowsFor(table)) {
          if (matchWhere(r, table, whereExpr)) {
            for (const [k, v] of Object.entries(patch)) {
              if (v && typeof v === "object" && Array.isArray((v as any).queryChunks)) {
                // Handle sql`${billingCoupons.redemptions} + 1`
                r[k] = Number(r[k] ?? 0) + 1;
              } else {
                r[k] = v;
              }
            }
            updated.push(r);
          }
        }
        return updated;
      };
      const builder: any = {
        set(p: Record<string, any>) {
          patch = p;
          return builder;
        },
        where(w: any) {
          whereExpr = w;
          return builder;
        },
        returning() {
          return Promise.resolve(runUpdate());
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(runUpdate()).then(resolve, reject);
        },
      };
      return builder;
    },
    async transaction(fn: (tx: any) => Promise<any>) {
      return fn(db);
    },
  };
  return db;
}

test("J1.1 & J1.2: a district with 300 learners gives every learner (1..300) the contract plan and collaboration caps, blocks #301, and expands via seat-request approval", async () => {
  const db = createInMemoryBillingDb();
  const districtId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const platformAdminId = crypto.randomUUID();

  await db.insert(tenants).values({
    id: districtId,
    name: "Metro Unified School District",
    type: "B2B_DISTRICT",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 300,
    settings: {},
  });
  await db.insert(seatPools).values({
    tenantId: districtId,
    planId: "enterprise",
    total: 300,
    allocated: 0,
    used: 0,
    metadata: { perSeatCents: 2500 },
  });

  const learnerIds: string[] = [];
  for (let i = 0; i < 301; i++) {
    const lid = crypto.randomUUID();
    learnerIds.push(lid);
    await db.insert(learners).values({
      id: lid,
      tenantId: districtId,
      parentId: crypto.randomUUID(),
      name: `Student ${i + 1}`,
    });
  }

  // Assign learners 1..300 through the canonical locked seat-pool engine.
  let contractId: string | null = null;
  for (let i = 0; i < 300; i++) {
    const res = await assignLearnerEnterpriseSeat(db, {
      sponsorTenantId: districtId,
      learnerId: learnerIds[i],
      assignedBy: adminId,
    });
    assert.equal(res.ok, true, `learner ${i + 1} should succeed`);
    if (res.ok) {
      contractId = res.contractId;
      assert.equal(res.planId, "enterprise");
      assert.equal(res.pool.used, i + 1);
    }
  }

  // Learner #301 must be rejected because pool capacity (300) is full.
  const overflow = await assignLearnerEnterpriseSeat(db, {
    sponsorTenantId: districtId,
    learnerId: learnerIds[300],
    assignedBy: adminId,
  });
  assert.equal(overflow.ok, false);
  if (!overflow.ok) {
    assert.equal(overflow.code, "seat_pool_exhausted");
    assert.equal(overflow.used, 300);
    assert.equal(overflow.total, 300);
  }

  // Verify EVERY learner 1..300 resolves to enterprise + contract collaboration caps
  // in BOTH @aivo/entitlement-runtime AND billing-svc (never Free!).
  const [contract] = db._store.get(enterpriseContracts);
  assert.ok(contract);
  assert.equal(contract.collaborationLimitsProvisioned, true);

  for (let i = 0; i < 300; i++) {
    const lid = learnerIds[i];
    const runtimePlan = await loadLearnerPlan(db, lid, districtId);
    const billingPlan = await loadLearnerEffectivePlan(db, lid, districtId);

    assert.equal(runtimePlan.planId, "enterprise", `runtime learner ${i + 1}`);
    assert.equal(runtimePlan.sponsorshipType, "enterprise", `runtime sponsorship ${i + 1}`);
    assert.equal(runtimePlan.enterpriseContractId, contractId, `runtime contract ${i + 1}`);
    assert.equal(billingPlan.planId, "enterprise", `billing learner ${i + 1}`);
    assert.equal(billingPlan.sponsorshipType, "enterprise", `billing sponsorship ${i + 1}`);

    const collab = resolveLearnerCollaborationEntitlement({
      learnerId: lid,
      planId: runtimePlan.planId,
      planVersion: runtimePlan.planVersion,
      sponsorshipType: runtimePlan.sponsorshipType,
      subscriptionActive: true,
      role: "caregiver",
      source: "family_invitation",
      activeCount: 0,
      pendingReservedCount: 0,
      suspendedCount: 0,
      enterpriseLimits: {
        contractId: contract.id,
        parentsPerLearner: contract.parentsPerLearner,
        caregiversPerLearner: contract.caregiversPerLearner,
        parentInvitedTherapistsPerLearner: contract.parentInvitedTherapistsPerLearner,
        parentInvitedTeachersPerLearner: contract.parentInvitedTeachersPerLearner,
        districtAssignedTeachers: contract.districtAssignedTeachers,
        districtAssignedTherapists: contract.districtAssignedTherapists,
        allowParentInvitations: contract.allowParentInvitations,
        allowCaregiverInvitations: contract.allowCaregiverInvitations,
        allowTeacherInvitations: contract.allowTeacherInvitations,
        allowTherapistInvitations: contract.allowTherapistInvitations,
      },
    });
    assert.equal(collab.allowed, true, `caregiver invite allowed for learner ${i + 1}`);
    assert.ok((collab.limit ?? 0) >= 1, `contract caregiver cap >= 1 for learner ${i + 1}`);
  }

  // Atomic reassignment succeeds even when the 300-seat pool is 100% full.
  const reassigned = await reassignLearnerEnterpriseSeat(db, {
    sponsorTenantId: districtId,
    fromLearnerId: learnerIds[299],
    toLearnerId: learnerIds[300],
    actorId: adminId,
    reason: "student transfer",
  });
  assert.equal(reassigned.ok, true);
  if (reassigned.ok) assert.equal(reassigned.pool.used, 300);

  // Revoked learner #300 immediately floors to Free (family keeps data).
  const revokedPlan = await loadLearnerPlan(db, learnerIds[299], districtId);
  assert.equal(revokedPlan.planId, "free");

  // Seat-request approval expands pool from 300 -> 350 and allows assigning learner #300 again.
  const [reqRow] = await db
    .insert(seatRequests)
    .values({
      tenantId: districtId,
      requestedBy: adminId,
      currentSeats: 300,
      requestedSeats: 350,
      justification: "Mid-year enrollment growth",
      status: "pending",
    })
    .returning();
  const approved = await reviewSeatRequest(db, {
    tenantId: districtId,
    requestId: reqRow.id,
    decision: "approve",
    actorId: platformAdminId,
    resolutionNotes: "Approved PO #4412",
  });
  assert.equal(approved.ok, true);
  if (approved.ok) {
    assert.equal(approved.request.status, "approved");
    assert.equal(approved.pool?.total, 350);
  }
  const reAssignedAfterExpansion = await assignLearnerEnterpriseSeat(db, {
    sponsorTenantId: districtId,
    learnerId: learnerIds[299],
    assignedBy: adminId,
  });
  assert.equal(reAssignedAfterExpansion.ok, true);
  if (reAssignedAfterExpansion.ok) {
    assert.equal(reAssignedAfterExpansion.pool.used, 301);
    assert.equal(reAssignedAfterExpansion.pool.total, 350);
  }
});

test("J1.3, J1.4 & J1.6: Foundation sponsor vouchers keep family B2C_FAMILY account, waitlist when full, and suppress small cells (<5) in impact reports", async () => {
  const db = createInMemoryBillingDb();
  const sponsorTenantId = crypto.randomUUID();
  const foundationAdminId = crypto.randomUUID();
  const now = new Date("2026-11-27T12:00:00Z");

  await db.insert(tenants).values({
    id: sponsorTenantId,
    name: "Bright Futures Foundation",
    type: "B2B_FOUNDATION",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 6,
    settings: {},
  });
  await db.insert(seatPools).values({
    tenantId: sponsorTenantId,
    planId: "pro",
    total: 6,
    allocated: 0,
    used: 0,
    metadata: { perSeatCents: 9900, endsAt: new Date(now.getTime() + 90 * 86_400_000).toISOString() },
  });

  // Issue 7 single-use Pro vouchers with eligibility attestation enabled.
  const issued = await issueSponsorVouchers(db, {
    sponsorTenantId,
    issuedBy: foundationAdminId,
    count: 7,
    tier: "pro",
    requireEligibilityAttestation: true,
    eligibilityPrompt: "I confirm our household meets the scholarship criteria.",
  });
  assert.equal(issued.ok, true);
  if (!issued.ok) return;
  assert.equal(issued.vouchers.length, 7);
  assert.ok(issued.vouchers[0].redeemUrl.includes("/redeem?code="));

  // Create 7 independent families (each owns its own B2C_FAMILY tenant).
  const families = Array.from({ length: 7 }, (_, i) => ({
    familyTenantId: crypto.randomUUID(),
    parentId: crypto.randomUUID(),
    learnerId: crypto.randomUUID(),
    email: `family${i + 1}@example.test`,
  }));
  for (const f of families) {
    await db.insert(tenants).values({
      id: f.familyTenantId,
      name: "Family Household",
      type: "B2C_FAMILY",
      settings: {},
    });
    await db.insert(learners).values({
      id: f.learnerId,
      tenantId: f.familyTenantId,
      parentId: f.parentId,
      name: "Sponsored Learner",
    });
  }

  // Redemption without eligibility attestation fails closed (400).
  const noAttest = await redeemSponsorVoucher(db, {
    code: issued.vouchers[0].code,
    parentUserId: families[0].parentId,
    parentEmail: families[0].email,
    familyTenantId: families[0].familyTenantId,
    learnerId: families[0].learnerId,
    eligibilityAttested: false,
    now,
  });
  assert.equal(noAttest.ok, false);
  if (!noAttest.ok) assert.equal(noAttest.code, "eligibility_attestation_required");

  // Redeem 6 vouchers -> all 6 seats filled, each family stays on its own B2C_FAMILY tenant!
  for (let i = 0; i < 6; i++) {
    const r = await redeemSponsorVoucher(db, {
      code: issued.vouchers[i].code,
      parentUserId: families[i].parentId,
      parentEmail: families[i].email,
      familyTenantId: families[i].familyTenantId,
      learnerId: families[i].learnerId,
      eligibilityAttested: true,
      now,
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.status, "redeemed");
      assert.equal(r.familyTenantId, families[i].familyTenantId, "family keeps its own tenant");
      assert.equal(r.planId, "pro");
      assert.equal(r.dataOwnership, "family");
      assert.equal(r.whatSponsorSees, "aggregate_only");
    }
    const plan = await loadLearnerPlan(db, families[i].learnerId, families[i].familyTenantId, now);
    assert.equal(plan.planId, "pro");
    assert.equal(plan.sponsorshipType, "enterprise");
  }

  // 7th family redemption hits full pool -> placed on durable waitlist (not dropped).
  const waitlisted = await redeemSponsorVoucher(db, {
    code: issued.vouchers[6].code,
    parentUserId: families[6].parentId,
    parentEmail: families[6].email,
    familyTenantId: families[6].familyTenantId,
    learnerId: families[6].learnerId,
    eligibilityAttested: true,
    now,
  });
  assert.equal(waitlisted.ok, true);
  if (waitlisted.ok) {
    assert.equal(waitlisted.status, "waitlisted");
    assert.equal(waitlisted.position, 1);
  }

  const voucherList = await listSponsorVouchers(db, sponsorTenantId);
  assert.equal(voucherList.waitlistCount, 1);

  // Record usage for 4 of the 6 learners (4 active, 2 dormant).
  for (let i = 0; i < 4; i++) {
    await db.insert(learningUsageSessions).values({
      learnerId: families[i].learnerId,
      tenantId: families[i].familyTenantId,
      activeSeconds: 1800,
      createdAt: now,
    });
  }

  // Dashboard reports seats bought/assigned, waitlisted, term countdown, and suppresses
  // the active/dormant pair (4 active, 2 dormant -> both < 5) plus cost per active learner.
  const dash = await buildSponsorDashboard(db, sponsorTenantId, now);
  assert.ok(dash);
  assert.equal(dash.seats.bought, 6);
  assert.equal(dash.seats.assigned, 6);
  assert.equal(dash.seats.active, null);
  assert.equal(dash.seats.dormant, null);
  assert.equal(dash.seats.activityState, "suppressed");
  assert.equal(dash.seats.activitySuppressed, true);
  assert.equal(dash.seats.waitlisted, 1);
  assert.equal(dash.economics.totalContractCents, 6 * 9900);
  assert.equal(dash.economics.costPerActiveLearnerCents, null);
  assert.equal(dash.economics.costPerActiveLearnerState, "suppressed");
  assert.equal(dash.term.daysRemaining, 90);

  // Count suppression is independent from usage suppression: cohort A's count is small,
  // while cohort B's count is visible but its active/dormant pair is not.
  const smallCohortId = crypto.randomUUID();
  const largeCohortId = crypto.randomUUID();
  await db.insert(sponsorCohorts).values([
    { id: smallCohortId, tenantId: sponsorTenantId, name: "Small After-School", siteLabel: "Site A", status: "active" },
    { id: largeCohortId, tenantId: sponsorTenantId, name: "Full Community Lab", siteLabel: "Site B", status: "active" },
  ]);
  for (let i = 0; i < 3; i++) {
    await db.insert(sponsorCohortLearners).values({
      tenantId: sponsorTenantId,
      cohortId: smallCohortId,
      learnerId: families[i].learnerId,
      status: "active",
    });
  }
  for (let i = 0; i < 6; i++) {
    await db.insert(sponsorCohortLearners).values({
      tenantId: sponsorTenantId,
      cohortId: largeCohortId,
      learnerId: families[i].learnerId,
      status: "active",
    });
  }

  const impact = await buildSponsorImpactReport(db, sponsorTenantId, { windowDays: 30, now });
  assert.ok(impact);
  assert.equal(impact.overall.suppressed, false);
  assert.equal(impact.overall.learnerCount, 6);
  assert.equal(impact.overall.state, "ok");
  assert.equal(impact.overall.usageState, "suppressed");
  assert.equal(impact.overall.usageSuppressionReason, "pair_lt_5");
  assert.equal(impact.overall.learningMinutes, null);
  assert.equal(impact.overall.attendanceRatePct, null);

  const small = impact.cohorts.find((c) => c.cohortId === smallCohortId)!;
  assert.equal(small.suppressed, true);
  assert.equal(small.learnerCount, null);
  assert.equal(small.state, "suppressed");
  assert.equal(small.usageState, "suppressed");
  assert.equal(small.usageSuppressionReason, "small_cell_n_lt_5");
  assert.equal(small.learningMinutes, null);
  assert.equal(small.attendanceRatePct, null);

  const large = impact.cohorts.find((c) => c.cohortId === largeCohortId)!;
  assert.equal(large.suppressed, false);
  assert.equal(large.learnerCount, 6);
  assert.equal(large.state, "ok");
  assert.equal(large.usageState, "suppressed");
  assert.equal(large.usageSuppressionReason, "cohort_usage_withheld");
  assert.equal(large.learningMinutes, null);
  assert.equal(large.avgMinutesPerLearner, null);
  assert.equal(large.attendanceRatePct, null);

  const csv = formatSponsorImpactCsv(impact);
  assert.ok(csv.includes("Small After-School,Site A,<5,true"), "CSV must suppress small cells as <5");
  assert.ok(
    csv.includes("Full Community Lab,Site B,6,false,suppressed,suppressed,suppressed"),
    "count remains visible while pair-failing usage is withheld",
  );

  const balancedTenantId = crypto.randomUUID();
  const balancedContractId = crypto.randomUUID();
  const balancedLearnerIds = Array.from({ length: 10 }, () => crypto.randomUUID());
  const balancedNow = new Date(now.getTime() + 1_000);
  await db.insert(tenants).values({
    id: balancedTenantId,
    name: "Balanced Foundation",
    type: "B2B_FOUNDATION",
    seatLimit: 10,
    settings: {},
  });
  await db.insert(seatPools).values({
    tenantId: balancedTenantId,
    planId: "enterprise",
    total: 10,
    allocated: 10,
    used: 10,
    metadata: { perSeatCents: 9900 },
  });
  await db.insert(enterpriseContracts).values({
    id: balancedContractId,
    tenantId: balancedTenantId,
    seatLimit: 10,
    status: "active",
    startsAt: new Date(balancedNow.getTime() - 30 * 86_400_000),
    endsAt: new Date(balancedNow.getTime() + 60 * 86_400_000),
    graceEndsAt: null,
    createdAt: balancedNow,
  });
  await db.insert(enterpriseSeatAssignments).values(
    balancedLearnerIds.map((learnerId) => ({
      contractId: balancedContractId,
      learnerId,
      status: "active",
    })),
  );
  await db.insert(learningUsageSessions).values(
    balancedLearnerIds.slice(0, 5).map((learnerId) => ({
      learnerId,
      activeSeconds: 1800,
      createdAt: balancedNow,
    })),
  );

  const balancedDashboard = await buildSponsorDashboard(db, balancedTenantId, balancedNow);
  assert.equal(balancedDashboard?.seats.assigned, 10);
  assert.equal(balancedDashboard?.seats.active, 5);
  assert.equal(balancedDashboard?.seats.dormant, 5);
  assert.equal(balancedDashboard?.seats.activityState, "ok");
  assert.equal(balancedDashboard?.economics.costPerActiveLearnerCents, 19_800);
  const balancedReport = await buildSponsorImpactReport(db, balancedTenantId, {
    windowDays: 30,
    now: balancedNow,
  });
  assert.equal(balancedReport?.overall.learnerCount, 10);
  assert.equal(balancedReport?.overall.learningMinutes, 150);
  assert.equal(balancedReport?.overall.attendanceRatePct, 50);

  // Renewal request creates a durable seat_requests row + outbox event.
  const renewal = await requestSponsorRenewal(db, {
    sponsorTenantId,
    requestedBy: foundationAdminId,
    requestedSeats: 12,
    notes: "Expanding grant for spring cohort",
    now,
  });
  assert.equal(renewal.ok, true);
  assert.equal(renewal.request.requestedSeats, 12);

  // Revoke seat for family[0] -> learner floors to Free, family data preserved.
  const rev = await revokeLearnerEnterpriseSeat(db, {
    sponsorTenantId,
    learnerId: families[0].learnerId,
    revokedBy: foundationAdminId,
    reason: "grant concluded",
    now,
  });
  assert.equal(rev.ok, true);
  if (rev.ok) assert.equal(rev.pool.used, 5);
  const afterRevoke = await loadLearnerPlan(db, families[0].learnerId, families[0].familyTenantId, now);
  assert.equal(afterRevoke.planId, "free");
});

test("J1.5: Sponsorship grace window preserves access; past-grace expiry floors to Free for every tenant type", async () => {
  const db = createInMemoryBillingDb();
  const sponsorTenantId = crypto.randomUUID();
  const familyTenantId = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  const start = new Date("2026-01-01T00:00:00Z");
  const endsAt = new Date("2026-10-01T00:00:00Z");
  const graceEndsAt = new Date("2026-10-15T00:00:00Z");

  await db.insert(tenants).values([
    { id: sponsorTenantId, name: "Regional Nonprofit", type: "B2B_NONPROFIT", seatLimit: 50, settings: {} },
    { id: familyTenantId, name: "Family", type: "B2C_FAMILY", settings: {} },
  ]);
  await db.insert(seatPools).values({
    tenantId: sponsorTenantId,
    planId: "enterprise",
    total: 50,
    allocated: 0,
    used: 0,
    metadata: { startsAt: start.toISOString(), endsAt: endsAt.toISOString(), graceEndsAt: graceEndsAt.toISOString() },
  });
  await db.insert(learners).values({
    id: learnerId,
    tenantId: familyTenantId,
    parentId: crypto.randomUUID(),
    name: "Learner",
  });

  const assigned = await assignLearnerEnterpriseSeat(db, {
    sponsorTenantId,
    learnerId,
    learnerTenantId: familyTenantId,
    now: new Date("2026-05-01T00:00:00Z"),
  });
  assert.equal(assigned.ok, true);

  // During grace window (Oct 10): still covered under contract.
  const inGrace = await loadLearnerPlan(db, learnerId, familyTenantId, new Date("2026-10-10T00:00:00Z"));
  assert.equal(inGrace.planId, "enterprise");
  assert.equal(inGrace.sponsorshipType, "enterprise");

  // Past grace window (Oct 16): floors to Free (never denied!), data stays with family.
  const pastGraceRuntime = await loadLearnerPlan(db, learnerId, familyTenantId, new Date("2026-10-16T00:00:00Z"));
  const pastGraceBilling = await loadLearnerEffectivePlan(db, learnerId, familyTenantId, new Date("2026-10-16T00:00:00Z"));
  assert.equal(pastGraceRuntime.planId, "free");
  assert.equal(pastGraceBilling.planId, "free");

  const tutorAccess = resolveLearnerTutorAccess({
    learnerId,
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: new Date("2026-10-16T00:00:00Z"),
    selectedSubjects: [],
    usage: { committedSeconds: 0, reservedSeconds: 0 },
    ...accessInputsForPlan(pastGraceRuntime),
  });
  assert.equal(tutorAccess.allowed, true);
  assert.equal(tutorAccess.planId, "free");
});
