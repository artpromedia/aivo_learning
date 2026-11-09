/**
 * Care-team adaptive overview projection — scoping + aggregate-only truth
 * (design_handoff_aivo_day_one_intelligence CARE-OVERVIEW-01; data contract
 * "## Care team").
 *
 * Pinned rules:
 *   • relationship scope: a caregiver reads ONLY learners whose guardianIds
 *     include them; a therapist ONLY their IEP-service caseload; same-tenant
 *     is never sufficient, cross-tenant never leaks (F-15 negatives);
 *   • non-care roles are refused as such (typed reason, no VM);
 *   • aggregate-only: the VM carries counts/dates/subjects — never the
 *     stored step content, prompts, choices or correctness keys;
 *   • unknown stays unknown: no data composes zero-count facts and a null
 *     plan (never a fabricated plan or score);
 *   • read-only: projecting the overview never creates retention checks or
 *     plan rows (an adult read must not mutate learner state).
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Step } from "@aivo/lesson-shell";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";
import { readCareAdaptiveOverview } from "../projection";

const NOW = new Date("2026-08-27T12:00:00.000Z");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const daysAhead = (n: number) => new Date(NOW.getTime() + n * DAY);

const TENANT_A = "tenant-a";
const TENANT_B = "tenant-b";
const LEARNER_A = "learner-a";
const LEARNER_B = "learner-b";
const CAREGIVER = "caregiver-1";
const THERAPIST = "therapist-1";

const caregiverActor: Actor = { id: CAREGIVER, role: "caregiver", tenantId: TENANT_A };
const therapistActor: Actor = { id: THERAPIST, role: "therapist", tenantId: TENANT_A };

/** The stored check step — its prompt/choices/correctness must NEVER surface. */
const secretStep = {
  id: "check-1",
  stage: "show",
  kind: "mcq",
  prompt: "SECRET-PROMPT where does cloud water come from?",
  choices: [{ t: "SECRET-CHOICE evaporation", correct: true }, { t: "SECRET-CHOICE rain up" }],
  hints: ["SECRET-HINT puddle"],
  anotherWay: "SECRET-SUPPORT vapor rises",
  isCheck: true,
} as unknown as Step;

async function seedLearner(db: Db, tenantId: string, id: string, guardianIds: string[] = []) {
  await db.insert(s.learners).values({
    id,
    tenantId,
    firstName: "Maya",
    lastName: "Q",
    grade: "5",
    guardianIds,
  });
}

async function seedTherapistCaseload(db: Db, tenantId: string, learnerId: string, providerId: string) {
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId, learnerId, reviewDate: daysAhead(120) })
    .returning();
  await db.insert(s.iepServices).values({
    tenantId,
    profileId: profile.id,
    name: "Speech therapy",
    providerId,
  });
}

async function seedCheck(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    scheduledFor: Date;
    outcome?: "remembered" | "almost" | "restored";
    respondedAt?: Date;
    nextReviewAt?: Date;
    stepId?: string;
    sessionId?: string;
  },
) {
  await db.insert(s.webRetentionChecks).values({
    tenantId: opts.tenantId,
    learnerId: opts.learnerId,
    sessionId: opts.sessionId ?? "sess-" + Math.random().toString(36).slice(2),
    tutorSlug: "spark",
    subject: "Science",
    stepId: opts.stepId ?? "check-1",
    skillCode: "SCI.5.WC",
    stepJson: secretStep,
    cycle: 1,
    scheduledFor: opts.scheduledFor,
    outcome: opts.outcome ?? null,
    respondedAt: opts.respondedAt ?? null,
    nextReviewAt: opts.nextReviewAt ?? null,
    policyVersion: "web-retention-v1",
  });
}

async function seedCompletedLesson(db: Db, tenantId: string, learnerId: string, completedAt: Date, subject = "Science") {
  await db.insert(s.webLessonShellSessions).values({
    tenantId,
    learnerId,
    tutorSlug: "spark",
    subject,
    mode: "lesson",
    status: "completed",
    startedAt: new Date(completedAt.getTime() - 600_000),
    completedAt,
    sessionData: { lesson: { title: "SECRET-LESSON", steps: [secretStep] }, state: { stepIndex: 1 } },
  });
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seedLearner(db, TENANT_A, LEARNER_A, [CAREGIVER]);
  await seedLearner(db, TENANT_A, LEARNER_B, []); // same tenant, NOT guarded
  await seedLearner(db, TENANT_B, "learner-c", [CAREGIVER]); // other tenant
  await seedTherapistCaseload(db, TENANT_A, LEARNER_A, THERAPIST);
});

describe("relationship scope (F-15 negatives)", () => {
  it("caregiver reads a guarded learner, is refused an unguarded same-tenant learner", async () => {
    const okRead = await readCareAdaptiveOverview(db, caregiverActor, LEARNER_A, NOW);
    expect(okRead.ok).toBe(true);
    const denied = await readCareAdaptiveOverview(db, caregiverActor, LEARNER_B, NOW);
    expect(denied).toEqual({ ok: false, reason: "forbidden" });
  });

  it("cross-tenant access never resolves, even for a listed guardian id", async () => {
    // learner-c lists the caregiver in guardianIds but lives in tenant B —
    // the actor's tenant scoping must refuse before guardianship is consulted.
    const denied = await readCareAdaptiveOverview(db, caregiverActor, "learner-c", NOW);
    expect(denied).toEqual({ ok: false, reason: "forbidden" });
  });

  it("therapist reads only their IEP-service caseload", async () => {
    const okRead = await readCareAdaptiveOverview(db, therapistActor, LEARNER_A, NOW);
    expect(okRead.ok).toBe(true);
    const denied = await readCareAdaptiveOverview(db, therapistActor, LEARNER_B, NOW);
    expect(denied).toEqual({ ok: false, reason: "forbidden" });
  });

  it("non-care roles are refused as such — even a guardian parent on this wire", async () => {
    const parent: Actor = { id: CAREGIVER, role: "parent", tenantId: TENANT_A };
    const denied = await readCareAdaptiveOverview(db, parent, LEARNER_A, NOW);
    expect(denied).toEqual({ ok: false, reason: "not-care-role" });
  });
});

describe("aggregate-only truth", () => {
  it("projects real schedule/outcome/plan/practice facts as counts and dates", async () => {
    await seedCheck(db, { tenantId: TENANT_A, learnerId: LEARNER_A, scheduledFor: daysAgo(1) }); // due
    await seedCheck(db, { tenantId: TENANT_A, learnerId: LEARNER_A, scheduledFor: daysAhead(4), stepId: "check-2" }); // ahead
    await seedCheck(db, {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      scheduledFor: daysAgo(6),
      outcome: "remembered",
      respondedAt: daysAgo(2),
      nextReviewAt: daysAhead(19),
      stepId: "check-3",
    });
    await seedCheck(db, {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      scheduledFor: daysAgo(6),
      outcome: "restored",
      respondedAt: daysAgo(3),
      nextReviewAt: daysAhead(1),
      stepId: "check-4",
    });
    await db.insert(s.webAdaptiveDailyPlans).values({
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      planDate: "2026-08-27",
      itemsJson: [{ id: "review:x" }, { id: "build:spark" }],
      policyVersion: "web-plan-v1",
    });
    await seedCompletedLesson(db, TENANT_A, LEARNER_A, daysAgo(2), "Science");
    await seedCompletedLesson(db, TENANT_A, LEARNER_A, daysAgo(4), "Math");

    const read = await readCareAdaptiveOverview(db, caregiverActor, LEARNER_A, NOW);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const o = read.overview;
    expect(o.relationship).toBe("caregiver");
    expect(o.learnerFirstName).toBe("Maya");
    expect(o.review.dueNow).toBe(1);
    expect(o.review.scheduledAhead).toBe(1);
    // Earliest upcoming review: the restored check's +1d spaced follow-up.
    expect(o.review.nextReviewAt).toBe(daysAhead(1).toISOString());
    expect(o.outcomes).toMatchObject({ remembered: 1, almost: 0, restored: 1, total: 2 });
    expect(o.plan).toEqual({ present: true, itemCount: 2, planDate: "2026-08-27" });
    expect(o.practice.completedLessons).toBe(2);
    expect(o.practice.subjects.sort()).toEqual(["Math", "Science"]);
  });

  it("never leaks stored step content, prompts, choices or correctness", async () => {
    await seedCheck(db, { tenantId: TENANT_A, learnerId: LEARNER_A, scheduledFor: daysAgo(1) });
    await seedCompletedLesson(db, TENANT_A, LEARNER_A, daysAgo(2));
    const read = await readCareAdaptiveOverview(db, caregiverActor, LEARNER_A, NOW);
    expect(read.ok).toBe(true);
    const wire = JSON.stringify(read);
    expect(wire).not.toContain("SECRET");
    expect(wire).not.toContain("correct");
    expect(wire).not.toContain("prompt");
    expect(wire).not.toContain("choices");
  });

  it("with no data, facts stay honestly empty — and the read mutates nothing", async () => {
    const read = await readCareAdaptiveOverview(db, therapistActor, LEARNER_A, NOW);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.overview.review).toEqual({ dueNow: 0, scheduledAhead: 0, nextReviewAt: null });
    expect(read.overview.outcomes.total).toBe(0);
    expect(read.overview.plan).toEqual({ present: false, itemCount: null, planDate: null });
    expect(read.overview.practice.completedLessons).toBe(0);
    // Read-only: an adult read composes no plan and schedules no checks.
    expect(await db.select().from(s.webAdaptiveDailyPlans)).toHaveLength(0);
    expect(await db.select().from(s.webRetentionChecks)).toHaveLength(0);
  });

  it("a completed-but-eligible lesson still schedules nothing on an adult read", async () => {
    // 5 days old — the LEARNER surface would materialize a retention check
    // for this; the care read must not.
    await seedCompletedLesson(db, TENANT_A, LEARNER_A, daysAgo(5));
    const read = await readCareAdaptiveOverview(db, caregiverActor, LEARNER_A, NOW);
    expect(read.ok).toBe(true);
    expect(await db.select().from(s.webRetentionChecks)).toHaveLength(0);
  });
});
