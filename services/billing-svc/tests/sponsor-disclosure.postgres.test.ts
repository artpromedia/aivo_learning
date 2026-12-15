import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import {
  closeDb,
  createDb,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learners,
  learningUsageSessions,
  sponsorCohortLearners,
  sponsorCohorts,
  tenants,
  users,
} from "@aivo/db";
import {
  buildSponsorDashboard,
  buildSponsorImpactReport,
} from "../src/lib/sponsor-vouchers.js";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) {
  throw new Error("sponsor disclosure Postgres tests require DATABASE_URL");
}

test("Finding 7b: four cohort members without seats do not inflate a one-seat cell", { skip: SKIP }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  const sponsorTenantId = randomUUID();
  const familyTenantId = randomUUID();
  const contractId = randomUUID();
  const cohortId = randomUUID();
  const parentId = randomUUID();
  const learnerIds = Array.from({ length: 5 }, () => randomUUID());
  const learnerUserIds = Array.from({ length: 5 }, () => randomUUID());
  const now = new Date("2026-12-13T12:00:00.000Z");

  try {
    await db.insert(tenants).values([
      { id: sponsorTenantId, name: "Finding 7b Sponsor", type: "B2B_FOUNDATION" },
      { id: familyTenantId, name: "Finding 7b Family", type: "B2C_FAMILY" },
    ] as any);
    await db.insert(users).values([
      {
        id: parentId,
        tenantId: familyTenantId,
        name: "Finding 7b Parent",
        email: `parent-${parentId}@sponsor.test`,
        role: "PARENT",
      },
      ...learnerUserIds.map((id, index) => ({
        id,
        tenantId: familyTenantId,
        name: `Finding 7b Learner ${index}`,
        email: `learner-${id}@sponsor.test`,
        role: "LEARNER",
      })),
    ] as any);
    await db.insert(learners).values(
      learnerIds.map((id, index) => ({
        id,
        tenantId: familyTenantId,
        userId: learnerUserIds[index],
        parentId,
        name: `Finding 7b Learner ${index}`,
      })),
    );
    await db.insert(enterpriseContracts).values({
      id: contractId,
      tenantId: sponsorTenantId,
      seatLimit: 1,
      status: "active",
      startsAt: new Date(now.getTime() - 30 * 86_400_000),
      endsAt: new Date(now.getTime() + 60 * 86_400_000),
      createdAt: now,
    });
    await db.insert(enterpriseSeatAssignments).values({
      contractId,
      learnerId: learnerIds[0],
      tenantId: familyTenantId,
      status: "active",
      assignedAt: now,
    });
    await db.insert(learningUsageSessions).values({
      learnerId: learnerIds[0],
      tenantId: familyTenantId,
      usageWeek: "2026-12-07",
      activeSeconds: 432 * 60,
      createdAt: now,
    });
    await db.insert(sponsorCohorts).values({
      id: cohortId,
      tenantId: sponsorTenantId,
      name: "One seat holder plus four non-seat members",
      status: "active",
    });
    await db.insert(sponsorCohortLearners).values(
      learnerIds.map((learnerId) => ({
        tenantId: sponsorTenantId,
        cohortId,
        learnerId,
        status: "active",
      })),
    );

    const report = await buildSponsorImpactReport(db, sponsorTenantId, { windowDays: 30, now });
    assert.ok(report);
    assert.equal(report.overall.learnerCount, 1);
    assert.equal(report.cohorts.length, 1);
    assert.equal(report.cohorts[0].state, "suppressed");
    assert.equal(report.cohorts[0].suppressed, true);
    assert.equal(report.cohorts[0].learnerCount, null);
    assert.equal(report.cohorts[0].suppressionReason, "small_cell_n_lt_5");
    assert.equal(report.cohorts[0].usageState, "suppressed");
    assert.equal(report.cohorts[0].usageSuppressionReason, "small_cell_n_lt_5");
    assert.equal(report.cohorts[0].learningMinutes, null);
    assert.equal(report.cohorts[0].attendanceRatePct, null);
  } finally {
    try {
      await db.delete(learningUsageSessions).where(inArray(learningUsageSessions.learnerId, learnerIds));
      await db.delete(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.contractId, contractId));
      await db.delete(sponsorCohortLearners).where(eq(sponsorCohortLearners.tenantId, sponsorTenantId));
      await db.delete(sponsorCohorts).where(eq(sponsorCohorts.tenantId, sponsorTenantId));
      await db.delete(enterpriseContracts).where(eq(enterpriseContracts.tenantId, sponsorTenantId));
      await db.delete(learners).where(inArray(learners.id, learnerIds));
      await db.delete(users).where(inArray(users.id, [parentId, ...learnerUserIds]));
      await db.delete(tenants).where(inArray(tenants.id, [sponsorTenantId, familyTenantId]));
    } finally {
      await closeDb(db);
    }
  }
});

test("zero-second usage is inactive on the dashboard and impact report", { skip: SKIP }, async () => {
  const db = createDb(process.env.DATABASE_URL!);
  const sponsorTenantId = randomUUID();
  const familyTenantId = randomUUID();
  const contractId = randomUUID();
  const parentId = randomUUID();
  const learnerIds = Array.from({ length: 10 }, () => randomUUID());
  const learnerUserIds = Array.from({ length: 10 }, () => randomUUID());
  const now = new Date("2026-12-13T12:00:00.000Z");

  try {
    await db.insert(tenants).values([
      { id: sponsorTenantId, name: "Zero Seconds Sponsor", type: "B2B_FOUNDATION" },
      { id: familyTenantId, name: "Zero Seconds Family", type: "B2C_FAMILY" },
    ] as any);
    await db.insert(users).values([
      {
        id: parentId,
        tenantId: familyTenantId,
        name: "Zero Seconds Parent",
        email: `parent-${parentId}@sponsor.test`,
        role: "PARENT",
      },
      ...learnerUserIds.map((id, index) => ({
        id,
        tenantId: familyTenantId,
        name: `Zero Seconds Learner ${index}`,
        email: `learner-${id}@sponsor.test`,
        role: "LEARNER",
      })),
    ] as any);
    await db.insert(learners).values(
      learnerIds.map((id, index) => ({
        id,
        tenantId: familyTenantId,
        userId: learnerUserIds[index],
        parentId,
        name: `Zero Seconds Learner ${index}`,
      })),
    );
    await db.insert(enterpriseContracts).values({
      id: contractId,
      tenantId: sponsorTenantId,
      seatLimit: learnerIds.length,
      status: "active",
      startsAt: new Date(now.getTime() - 30 * 86_400_000),
      endsAt: new Date(now.getTime() + 60 * 86_400_000),
      createdAt: now,
    });
    await db.insert(enterpriseSeatAssignments).values(
      learnerIds.map((learnerId) => ({
        contractId,
        learnerId,
        tenantId: familyTenantId,
        status: "active" as const,
        assignedAt: now,
      })),
    );
    await db.insert(learningUsageSessions).values([
      ...learnerIds.slice(0, 5).map((learnerId) => ({
        learnerId,
        tenantId: familyTenantId,
        usageWeek: "2026-12-07",
        activeSeconds: 60,
        createdAt: now,
      })),
      {
        learnerId: learnerIds[5],
        tenantId: familyTenantId,
        usageWeek: "2026-12-07",
        activeSeconds: 0,
        createdAt: now,
      },
    ]);

    const dashboard = await buildSponsorDashboard(db, sponsorTenantId, now);
    const report = await buildSponsorImpactReport(db, sponsorTenantId, { windowDays: 30, now });
    assert.ok(report);
    assert.equal(dashboard.seats.assigned, 10);
    assert.equal(dashboard.seats.activityState, "ok");
    assert.equal(dashboard.seats.active, 5);
    assert.equal(dashboard.seats.dormant, 5);
    assert.equal(report.overall.learnerCount, 10);
    assert.equal(report.overall.usageState, "ok");
    assert.equal(report.overall.attendanceRatePct, 50);
    assert.equal(report.overall.learningMinutes, 5);
    const reportActiveCount = Math.round(
      report.overall.learnerCount! * report.overall.attendanceRatePct! / 100,
    );
    assert.equal(reportActiveCount, 5);
    assert.equal(dashboard.seats.active, reportActiveCount);
  } finally {
    try {
      await db.delete(learningUsageSessions).where(inArray(learningUsageSessions.learnerId, learnerIds));
      await db.delete(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.contractId, contractId));
      await db.delete(enterpriseContracts).where(eq(enterpriseContracts.tenantId, sponsorTenantId));
      await db.delete(learners).where(inArray(learners.id, learnerIds));
      await db.delete(users).where(inArray(users.id, [parentId, ...learnerUserIds]));
      await db.delete(tenants).where(inArray(tenants.id, [sponsorTenantId, familyTenantId]));
    } finally {
      await closeDb(db);
    }
  }
});
