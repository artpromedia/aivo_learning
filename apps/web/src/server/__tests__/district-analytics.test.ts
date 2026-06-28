/**
 * District analytics (PRD gap H) — READ-ONLY tenant-scoped KPI aggregation.
 *
 * Seeds two tenants with overlapping shapes (learners, brain_states, consents, event_log) and
 * asserts every KPI is exactly right for tenant 1, that tenant 2's rows are excluded (isolation),
 * and that out-of-window events are not counted. The 30-day window is driven by an injected `now`.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import type { Actor } from "../core/rbac";
import { getDistrictAnalytics } from "../services/analytics/district";

const T1 = "tenant-one";
const T2 = "tenant-two";
const NOW = new Date("2026-06-28T12:00:00.000Z");
const inWindow = new Date("2026-06-20T00:00:00.000Z"); // 8 days ago
const outWindow = new Date("2026-04-01T00:00:00.000Z"); // ~88 days ago

const admin: Actor = { id: "admin-1", role: "district_admin", tenantId: T1 };

let db: Db;

beforeAll(async () => {
  db = await createTestDb();

  await db.insert(s.tenants).values([
    { id: T1, name: "District One", type: "district" },
    { id: T2, name: "District Two", type: "district" },
  ]);

  // --- Tenant 1 learners: 2 STANDARD, 1 COMPLEX -----------------------------------------
  await db.insert(s.learners).values([
    { id: "t1-l1", tenantId: T1, firstName: "A", lastName: "A", functioningLevel: "STANDARD" },
    { id: "t1-l2", tenantId: T1, firstName: "B", lastName: "B", functioningLevel: "STANDARD" },
    { id: "t1-l3", tenantId: T1, firstName: "C", lastName: "C", functioningLevel: "COMPLEX" },
  ]);
  // Tenant 2 learners (must be excluded everywhere)
  await db.insert(s.learners).values([
    { id: "t2-l1", tenantId: T2, firstName: "X", lastName: "X", functioningLevel: "STANDARD" },
    { id: "t2-l2", tenantId: T2, firstName: "Y", lastName: "Y", functioningLevel: "COMPLEX" },
  ]);

  // --- Tenant 1 brain_states: 2 approved, 1 pending_parent_review -----------------------
  await db.insert(s.brainStates).values([
    { tenantId: T1, learnerId: "t1-l1", approvalStatus: "approved" },
    { tenantId: T1, learnerId: "t1-l2", approvalStatus: "approved" },
    { tenantId: T1, learnerId: "t1-l3", approvalStatus: "pending_parent_review" },
  ]);
  // Tenant 2 brains (excluded)
  await db.insert(s.brainStates).values([
    { tenantId: T2, learnerId: "t2-l1", approvalStatus: "declined" },
    { tenantId: T2, learnerId: "t2-l2", approvalStatus: "pending_parent_review" },
  ]);

  // --- Tenant 1 consents: l1 active, l2 revoked, l3 none --------------------------------
  await db.insert(s.consents).values([
    { tenantId: T1, learnerId: "t1-l1", guardianId: "g1", status: "active" },
    { tenantId: T1, learnerId: "t1-l2", guardianId: "g2", status: "revoked" },
  ]);
  // Tenant 2 consents (excluded)
  await db.insert(s.consents).values([
    { tenantId: T2, learnerId: "t2-l1", guardianId: "gx", status: "active" },
    { tenantId: T2, learnerId: "t2-l2", guardianId: "gy", status: "active" },
  ]);

  // --- Tenant 1 events --------------------------------------------------------------------
  // In-window: l1 + l2 each complete a learner session; l1 completes a homework session;
  // l1 earns xp once. l3 has only an OUT-of-window session (must NOT count as active).
  await db.insert(s.eventLog).values([
    { tenantId: T1, type: "learner.session.completed", subjectId: "t1-l1", occurredAt: inWindow },
    { tenantId: T1, type: "learner.session.completed", subjectId: "t1-l2", occurredAt: inWindow },
    { tenantId: T1, type: "homework.session.completed", subjectId: "t1-l1", occurredAt: inWindow },
    { tenantId: T1, type: "engagement.xp_earned", subjectId: "t1-l1", occurredAt: inWindow },
    // out-of-window session for l3 — excluded from counts and active learners
    { tenantId: T1, type: "learner.session.completed", subjectId: "t1-l3", occurredAt: outWindow },
    // out-of-window xp — excluded
    { tenantId: T1, type: "engagement.xp_earned", subjectId: "t1-l2", occurredAt: outWindow },
    // an unrelated event type — never counted
    { tenantId: T1, type: "iep.proposal.created", subjectId: "t1-l1", occurredAt: inWindow },
  ]);
  // Tenant 2 in-window events (excluded by isolation)
  await db.insert(s.eventLog).values([
    { tenantId: T2, type: "learner.session.completed", subjectId: "t2-l1", occurredAt: inWindow },
    { tenantId: T2, type: "homework.session.completed", subjectId: "t2-l2", occurredAt: inWindow },
    { tenantId: T2, type: "engagement.xp_earned", subjectId: "t2-l1", occurredAt: inWindow },
  ]);
});

describe("getDistrictAnalytics — tenant-scoped READ-ONLY KPIs", () => {
  it("aggregates enrollment by functioning level for tenant 1 only", async () => {
    const a = await getDistrictAnalytics(db, admin, NOW);
    expect(a.tenantId).toBe(T1);
    expect(a.learners.total).toBe(3);
    expect(a.learners.byFunctioningLevel).toEqual({ STANDARD: 2, COMPLEX: 1 });
  });

  it("aggregates brain-clone approval posture incl. pending review", async () => {
    const a = await getDistrictAnalytics(db, admin, NOW);
    expect(a.brains.total).toBe(3);
    expect(a.brains.byApprovalStatus).toEqual({ approved: 2, pending_parent_review: 1 });
    expect(a.brains.pendingReview).toBe(1);
  });

  it("computes consent coverage (active + learners without active consent)", async () => {
    const a = await getDistrictAnalytics(db, admin, NOW);
    expect(a.consent.active).toBe(1); // only l1 active (l2 revoked, l3 none)
    expect(a.consent.learnersWithoutActiveConsent).toBe(2); // l2 + l3
  });

  it("counts in-window engagement only (out-of-window excluded)", async () => {
    const a = await getDistrictAnalytics(db, admin, NOW);
    // active = distinct learners with an in-window session completion → l1, l2 (l3 is out-of-window)
    expect(a.engagement.windowDays).toBe(30);
    expect(a.engagement.activeLearners).toBe(2);
    expect(a.engagement.eventsByType).toEqual({
      "learner.session.completed": 2,
      "homework.session.completed": 1,
      "engagement.xp_earned": 1, // l2's xp was out-of-window, so only l1's counts
    });
  });

  it("isolates tenant 2 — none of its rows leak into tenant 1's KPIs", async () => {
    const a = await getDistrictAnalytics(db, admin, NOW);
    // tenant 2 has a 'declined' brain and 2 active consents; if leaked these counts would differ
    expect(a.brains.byApprovalStatus.declined).toBeUndefined();
    expect(a.consent.active).toBe(1);
    expect(a.learners.total).toBe(3);

    // and tenant 2's own analytics are independent
    const a2 = await getDistrictAnalytics(db, { ...admin, tenantId: T2 }, NOW);
    expect(a2.learners.total).toBe(2);
    expect(a2.consent.active).toBe(2);
    expect(a2.brains.pendingReview).toBe(1);
    expect(a2.engagement.activeLearners).toBe(2);
  });

  it("audits the read (view_district_analytics)", async () => {
    await getDistrictAnalytics(db, admin, NOW);
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T1), eq(s.auditEvents.action, "view_district_analytics")));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].resource).toBe("analytics/district");
  });
});
