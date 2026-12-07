/**
 * D13c — the deep link written on each care-team task points at the
 * recipient role's OWN surface for the learner's recommendations:
 *
 *   parent    → /parent/learners/{id}?recommendation={recId}
 *   teacher   → /teacher/students/{id}/adaptive?recommendation={recId}
 *               (TeacherAdaptiveView → TeacherRecommendationDecisions)
 *   therapist → /therapist/clients/{id}/adaptive?recommendation={recId}
 *               (CareTeamRecommendationList audience="therapist")
 *   caregiver → /caregiver/brain?recommendation={recId}
 *               (CareTeamRecommendationList audience="caregiver")
 *
 * Teachers/therapists/caregivers cannot open /parent/** routes, so a parent
 * link on their task was a dead end. Decision-outcome tasks use the same
 * per-role default; the parent's profile_change override is unchanged.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  caseloadAssignments,
  createDb,
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  learners,
  notificationTasks,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import {
  notifyCareTeamOfPending,
  notifyDecisionOutcome,
  recommendationDeepLinkPath,
} from "../services/recommendation-notifier.js";
import type { ProfileRecommendation } from "../services/types.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

describe("recommendationDeepLinkPath", () => {
  it("builds a role-appropriate link for every care-team role", () => {
    expect(recommendationDeepLinkPath("parent", "L1", "R1")).toBe(
      "/parent/learners/L1?recommendation=R1",
    );
    expect(recommendationDeepLinkPath("teacher", "L1", "R1")).toBe(
      "/teacher/students/L1/adaptive?recommendation=R1",
    );
    expect(recommendationDeepLinkPath("therapist", "L1", "R1")).toBe(
      "/therapist/clients/L1/adaptive?recommendation=R1",
    );
    expect(recommendationDeepLinkPath("caregiver", "L1", "R1")).toBe(
      "/caregiver/brain?recommendation=R1",
    );
  });
});

describeDb("care-team task deep links per role (Postgres)", () => {
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let teacherId: string;
  let therapistId: string;
  let caseloadTherapistId: string;
  let caregiverId: string;
  let learnerUserId: string;
  let learnerId: string;
  const log = { info: vi.fn(), warn: vi.fn() };

  function rec(overrides: Partial<ProfileRecommendation> = {}): ProfileRecommendation {
    const now = new Date().toISOString();
    return {
      id: randomUUID(),
      learnerId,
      tenantId,
      type: "self_regulation_support_add",
      title: "Deep-link test recommendation",
      parentSummary: "Parent summary",
      teacherSummary: "Teacher summary",
      therapistSummary: "Therapist summary",
      caregiverSummary: "Caregiver summary",
      currentValue: null,
      proposedValue: "calming_corner",
      confidence: 0.8,
      evidenceSufficiency: "adequate",
      severity: "notice",
      evidence: [{ source: "lesson", summary: "observed" }],
      safety: {
        requiresParentApproval: true,
        affectsIEP: false,
        affectsInstructionalAccess: true,
        reversible: true,
      },
      status: "PENDING",
      requiredRecipients: [
        { role: "parent" },
        { role: "teacher" },
        { role: "therapist" },
        { role: "caregiver" },
      ],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    teacherId = randomUUID();
    therapistId = randomUUID();
    caseloadTherapistId = randomUUID();
    caregiverId = randomUUID();
    learnerUserId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "deep-links", type: "B2C_FAMILY" });
    await db.insert(users).values([
      { id: parentId, tenantId, name: "P", role: "PARENT", email: `p-${tenantId}@t.local` },
      { id: teacherId, tenantId, name: "T", role: "TEACHER", email: `t-${tenantId}@t.local` },
      { id: therapistId, tenantId, name: "Th", role: "THERAPIST", email: `th-${tenantId}@t.local` },
      {
        id: caseloadTherapistId,
        tenantId,
        name: "Th2",
        role: "THERAPIST",
        email: `th2-${tenantId}@t.local`,
      },
      { id: caregiverId, tenantId, name: "C", role: "CAREGIVER", email: `c-${tenantId}@t.local` },
      { id: learnerUserId, tenantId, name: "L", role: "LEARNER", email: `l-${tenantId}@t.local` },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: learnerUserId,
      parentId,
      name: "Deep Link Learner",
      gradeLevel: "4",
    });
    await db.insert(learnerTeachers).values({
      tenantId,
      learnerId,
      teacherEmail: `t-${tenantId}@t.local`,
      teacherUserId: teacherId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    await db.insert(learnerTherapists).values({
      tenantId,
      learnerId,
      therapistEmail: `th-${tenantId}@t.local`,
      therapistUserId: therapistId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    await db.insert(caseloadAssignments).values({
      tenantId,
      learnerId,
      therapistUserId: caseloadTherapistId,
      status: "active",
      assignedBy: parentId,
    });
    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId,
      caregiverEmail: `c-${tenantId}@t.local`,
      caregiverUserId: caregiverId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ status: "created", id: randomUUID() }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (!db) return;
    await db.delete(notificationTasks).where(eq(notificationTasks.learnerId, learnerId));
    await db.delete(caseloadAssignments).where(eq(caseloadAssignments.learnerId, learnerId));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.learnerId, learnerId));
    await db.delete(learnerTherapists).where(eq(learnerTherapists.learnerId, learnerId));
    await db.delete(learnerCaregivers).where(eq(learnerCaregivers.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  async function pathsByUser(recommendationId: string): Promise<Map<string, string>> {
    const tasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, recommendationId));
    return new Map(
      tasks.map((t) => [t.audienceUserId!, (t.deepLink as { path: string }).path]),
    );
  }

  it("pending-review tasks link each role to its own recommendations surface", async () => {
    const r = rec();
    await notifyCareTeamOfPending(db, log, { learnerId, recommendations: [r] });
    const paths = await pathsByUser(r.id);
    expect(paths.get(parentId)).toBe(`/parent/learners/${learnerId}?recommendation=${r.id}`);
    expect(paths.get(teacherId)).toBe(
      `/teacher/students/${learnerId}/adaptive?recommendation=${r.id}`,
    );
    expect(paths.get(therapistId)).toBe(
      `/therapist/clients/${learnerId}/adaptive?recommendation=${r.id}`,
    );
    expect(paths.get(caseloadTherapistId)).toBe(
      `/therapist/clients/${learnerId}/adaptive?recommendation=${r.id}`,
    );
    expect(paths.get(caregiverId)).toBe(`/caregiver/brain?recommendation=${r.id}`);
    for (const [userId, path] of paths) {
      if (userId !== parentId) expect(path.startsWith("/parent/")).toBe(false);
    }
  });

  it("decision-outcome tasks use the same per-role links (parent profile_change kept)", async () => {
    const r = rec({ status: "APPLIED", decidedRole: "teacher" });
    await notifyDecisionOutcome(db, log, r, "approved");
    const paths = await pathsByUser(r.id);
    expect(paths.get(parentId)).toBe(`/parent/learners/${learnerId}/brain-profile`);
    expect(paths.get(teacherId)).toBe(
      `/teacher/students/${learnerId}/adaptive?recommendation=${r.id}`,
    );
    expect(paths.get(therapistId)).toBe(
      `/therapist/clients/${learnerId}/adaptive?recommendation=${r.id}`,
    );
    expect(paths.get(caregiverId)).toBe(`/caregiver/brain?recommendation=${r.id}`);
  });

  it("sends level-change notices with role-specific in-app links and parent-only push", async () => {
    const notices: Record<string, unknown>[] = [];
    process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      notices.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ status: "created" }), { status: 200 });
    }));
    try {
      const r = rec({ type: "delivery_level_change", proposedValue: { subjectKey: "math", to: "4" } });
      await notifyCareTeamOfPending(db, log, { learnerId, recommendations: [r] });
      expect(notices).toHaveLength(3);
      for (const [userId, role, push] of [
        [parentId, "parent", true], [teacherId, "teacher", false], [caregiverId, "caregiver", false],
      ] as const) {
        expect(notices.find((notice) => notice.userId === userId)).toMatchObject({
          template: "recommendation_pending",
          body: expect.stringContaining("grade 4 work for lessons in Math"),
          link: recommendationDeepLinkPath(role, learnerId, r.id),
          push,
        });
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
