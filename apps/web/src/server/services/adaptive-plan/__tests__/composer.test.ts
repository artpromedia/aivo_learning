/**
 * Day-One Adaptive Intelligence — web-local plan composer + retention
 * scheduler acceptance (design_handoff_aivo_day_one_intelligence backend
 * deps 1–2; AIVO_Day_One_Acceptance_Matrix_v2 negative tests).
 *
 * Pinned rules:
 *   • checks are created only from REAL completed scored lessons, only once
 *     the 3-day delay has elapsed, idempotently (replay-safe scheduler);
 *   • unscored (reflective) tutors never become checks;
 *   • the learner wire shape NEVER carries correctness flags (answer-leakage
 *     negative test);
 *   • server scoring: first-attempt correct → remembered, supported retry →
 *     almost, otherwise → restored — and never a downgrade;
 *   • immediate "remembered" is not permanent: every outcome schedules the
 *     next delayed review;
 *   • the plan is deterministic per (tenant, learner, day): one row, stable
 *     id, same items on re-read; cross-tenant state never leaks in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import type { Step } from "@aivo/lesson-shell";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";
import {
  dueRetentionChecks,
  ensureRetentionChecks,
  nextSpacingDays,
  pickCheckStep,
  readTodayPlan,
  recordReviewResponse,
  scoreReviewChoice,
  toReviewCheckVM,
  RETENTION_POLICY_VERSION,
} from "../composer";

// The family-svc day context is absent by default (no upstream configured),
// exactly as before; individual tests can supply one.
const dayContextMock = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../dayContext", () => ({ readDayContext: async () => dayContextMock.value }));
afterEach(() => {
  dayContextMock.value = null;
});

const NOW = new Date("2026-08-27T12:00:00.000Z");
const TENANT_A = "tenant-a";
const TENANT_B = "tenant-b";
const LEARNER_A = "learner-a";
const LEARNER_B = "learner-b";

const actorA: Actor = { id: LEARNER_A, role: "learner", tenantId: TENANT_A };

const mcqCheck: Step = {
  id: "check-1",
  stage: "show",
  kind: "mcq",
  prompt: "Where does the water in clouds mostly come from?",
  choices: [
    { t: "Evaporation", correct: true },
    { t: "Rain falling up" },
    { t: "Only plants" },
  ],
  hints: ["Think of a puddle on a sunny day."],
  anotherWay: "Water warms up, rises as vapor, and gathers into clouds.",
  isCheck: true,
} as Step;

function lessonWith(steps: Step[]) {
  return {
    title: "The water cycle",
    objective: "Explain where cloud water comes from.",
    why: "Weather starts with the water cycle.",
    already: [],
    byEnd: "You can explain how clouds get their water.",
    skillCode: "SCI.5.WC",
    steps,
    nextUp: "Precipitation",
    homeworkTie: null,
  };
}

async function seedLearner(db: Db, tenantId: string, learnerId: string, grade = "5") {
  await db.insert(s.learners).values({
    id: learnerId,
    tenantId,
    firstName: "Maya",
    lastName: "Q",
    grade,
  });
}

async function seedCompletedLesson(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    tutorSlug?: string;
    completedAt: Date;
    steps?: Step[];
    id?: string;
  },
) {
  const [row] = await db
    .insert(s.webLessonShellSessions)
    .values({
      ...(opts.id ? { id: opts.id } : {}),
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      tutorSlug: opts.tutorSlug ?? "spark",
      subject: "Science",
      mode: "lesson",
      status: "completed",
      startedAt: new Date(opts.completedAt.getTime() - 600_000),
      completedAt: opts.completedAt,
      sessionData: {
        lesson: lessonWith(opts.steps ?? [mcqCheck]),
        state: { stepIndex: 1 },
      },
    })
    .returning();
  return row;
}

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seedLearner(db, TENANT_A, LEARNER_A);
});

describe("pickCheckStep", () => {
  it("prefers the explicit check mcq and requires a correctness key", () => {
    const other: Step = { ...mcqCheck, id: "warmup", isCheck: false, stage: "practice" } as Step;
    expect(pickCheckStep([other, mcqCheck])?.id).toBe("check-1");
    expect(pickCheckStep([{ ...mcqCheck, choices: [{ t: "A" }] } as Step])).toBeNull();
    expect(pickCheckStep([])).toBeNull();
  });
});

describe("ensureRetentionChecks", () => {
  it("creates one cycle-1 check per eligible completed lesson — idempotently", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(5) });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    const rows = await db.select().from(s.webRetentionChecks);
    expect(rows).toHaveLength(1);
    expect(rows[0].cycle).toBe(1);
    expect(rows[0].policyVersion).toBe(RETENTION_POLICY_VERSION);
    // Scheduled exactly completedAt + 3d — already due at NOW.
    const due = await dueRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    expect(due).toHaveLength(1);
  });

  it("does not create checks before the delay has elapsed", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(1) });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    expect(await db.select().from(s.webRetentionChecks)).toHaveLength(0);
  });

  it("never turns unscored reflective tutors into checks", async () => {
    // muse is the registry's unscored_reflective tutor — creative work is
    // never graded, so it never becomes a retrieval check either.
    await seedCompletedLesson(db, {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "muse",
      completedAt: daysAgo(5),
    });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    expect(await db.select().from(s.webRetentionChecks)).toHaveLength(0);
  });
});

describe("answer-leakage guard", () => {
  it("the learner wire shape never carries correctness flags", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(5) });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    const [check] = await db.select().from(s.webRetentionChecks);
    const vm = toReviewCheckVM(check, 5);
    expect(JSON.stringify(vm)).not.toContain("correct");
    expect(vm.choices.map((c) => c.label)).toEqual(["Evaporation", "Rain falling up", "Only plants"]);
  });
});

describe("server scoring + spacing policy", () => {
  it("maps attempts deterministically and never pass/fail", () => {
    expect(scoreReviewChoice(mcqCheck, "c0", 1)).toBe("remembered");
    expect(scoreReviewChoice(mcqCheck, "c0", 2)).toBe("almost");
    expect(scoreReviewChoice(mcqCheck, "c1", 1)).toBe("restored");
    expect(scoreReviewChoice(mcqCheck, "cnope", 1)).toBe("restored");
  });

  it("every outcome schedules the next delayed review (remembered ≠ permanent)", () => {
    expect(nextSpacingDays("remembered", 1)).toBe(21);
    expect(nextSpacingDays("remembered", 3)).toBe(45); // capped
    expect(nextSpacingDays("almost", 1)).toBe(7);
    expect(nextSpacingDays("restored", 1)).toBe(3);
  });

  it("records restored then upgrades monotonically to almost on the supported retry", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(5) });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW);
    let [check] = await db.select().from(s.webRetentionChecks);

    const first = await recordReviewResponse(db, check, "c1", NOW);
    expect(first.outcome.outcome).toBe("restored");
    expect(first.outcome.supportBody).toBe("Think of a puddle on a sunny day.");
    expect(first.check.nextReviewAt).not.toBeNull();

    const second = await recordReviewResponse(db, first.check, "c0", NOW);
    expect(second.outcome.outcome).toBe("almost");
    expect(second.outcome.attempt).toBe(2);

    // Never a downgrade afterwards.
    [check] = await db.select().from(s.webRetentionChecks);
    expect(check.outcome).toBe("almost");
  });

  it("schedules the follow-up cycle once the spacing elapses", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(30) });
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, daysAgo(25));
    const [check] = await db.select().from(s.webRetentionChecks);
    await recordReviewResponse(db, check, "c0", daysAgo(25)); // remembered → +21d
    await ensureRetentionChecks(db, TENANT_A, LEARNER_A, NOW); // 25d later
    const rows = await db.select().from(s.webRetentionChecks).orderBy(s.webRetentionChecks.cycle);
    expect(rows).toHaveLength(2);
    expect(rows[1].cycle).toBe(2);
    expect(rows[1].outcome).toBeNull();
  });
});

describe("readTodayPlan", () => {
  it("composes resume + review + build + reset from real sources, deterministically", async () => {
    await db.insert(s.webLessonShellSessions).values({
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Math",
      mode: "lesson",
      status: "in_progress",
      startedAt: daysAgo(0),
      sessionData: { lesson: lessonWith([mcqCheck]), state: { stepIndex: 1 } },
    });
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, tutorSlug: "sage", completedAt: daysAgo(5) });

    const first = await readTodayPlan(db, actorA, NOW);
    const kinds = first.plan.items.map((i) => i.kind);
    expect(kinds[0]).toBe("resume");
    expect(kinds).toContain("review");
    expect(kinds[kinds.length - 1]).toBe("reset");
    expect(first.plan.items.every((i) => i.href !== null || i.kind === "choice")).toBe(true);
    expect(first.plan.sourceState).toBe("live");

    const second = await readTodayPlan(db, actorA, NOW);
    expect(second.plan.planId).toBe(first.plan.planId);
    expect(second.plan.items.map((i) => i.id)).toEqual(first.plan.items.map((i) => i.id));

    const planRows = await db.select().from(s.webAdaptiveDailyPlans);
    expect(planRows).toHaveLength(1);
  });

  it("younger learners get a shorter plan and no invented data", async () => {
    await db
      .update(s.learners)
      .set({ grade: "1" })
      .where(and(eq(s.learners.tenantId, TENANT_A), eq(s.learners.id, LEARNER_A)));
    const { plan } = await readTodayPlan(db, actorA, NOW);
    expect(plan.ageBand).toBe("younger");
    expect(plan.items.length).toBeLessThanOrEqual(4); // 3 cards + reset
  });

  it("REGRESSION: the plan total sums only KNOWN estimates and reports its coverage", async () => {
    // GL-F11 / D02: "unknown estimate/progress render nothing — never 0".
    // estMinutesForSession clamped with Math.max(3, ...) over
    // `shell?.lesson.steps.length ?? 0`, so a session whose shell could not
    // be resolved produced a confident "about 3 minutes" out of no step data.
    const { plan } = await readTodayPlan(db, actorA, NOW);
    const outstanding = plan.items.filter((i) => i.itemState !== "completed");
    const known = outstanding.filter(
      (i): i is typeof i & { estMinutes: number } =>
        typeof i.estMinutes === "number" && i.estMinutes > 0,
    );

    // Every estimate that exists is a positive number — never 0, never NaN.
    for (const item of known) expect(item.estMinutes).toBeGreaterThan(0);

    if (known.length === 0) {
      // Nothing estimable: the total is null, not 0.
      expect(plan.estMinutesTotal).toBeNull();
    } else {
      expect(plan.estMinutesTotal).toBe(known.reduce((sum, i) => sum + i.estMinutes, 0));
    }
    // The coverage travels with the total so the greeting can be honest
    // about how much of the plan it actually covers.
    expect(plan.estMinutesKnownOf).toEqual({ known: known.length, total: outstanding.length });
  });

  it("cross-tenant evidence never composes into another tenant's plan", async () => {
    await seedLearner(db, TENANT_B, LEARNER_B);
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(5) });
    const actorB: Actor = { id: LEARNER_B, role: "learner", tenantId: TENANT_B };
    const { plan } = await readTodayPlan(db, actorB, NOW);
    expect(plan.items.some((i) => i.kind === "review" || i.kind === "resume")).toBe(false);
    const checksB = await db
      .select()
      .from(s.webRetentionChecks)
      .where(eq(s.webRetentionChecks.tenantId, TENANT_B));
    expect(checksB).toHaveLength(0);
  });

  it("choice binding from a chosen event survives recomposition", async () => {
    const first = await readTodayPlan(db, actorA, NOW);
    const choice = first.plan.items.find((i) => i.kind === "choice");
    if (!choice || !choice.whyThis) return; // entitlement-dependent; nothing to bind
    const target = choice.whyThis.choices[0]?.id;
    expect(target).toBeTruthy();
    await db.insert(s.webAdaptivePlanEvents).values({
      tenantId: TENANT_A,
      planId: first.plan.planId,
      learnerId: LEARNER_A,
      itemId: choice.id,
      eventType: "chosen",
      payload: { choiceId: target },
    });
    const second = await readTodayPlan(db, actorA, NOW);
    const bound = second.plan.items.find((i) => i.id === choice.id);
    expect(bound?.kind).toBe("build");
    expect(bound?.href).toBe("/learner/stage/" + target);
  });
});

describe("E2 project work in the one workload path", () => {
  const P = "11111111-1111-4111-8111-111111111111";
  const M = "22222222-2222-4222-8222-222222222222";
  const item = { id: `project-milestone:${P}:${M}`, projectId: P, milestoneId: M, projectTitle: "My cell guide", title: "Label the parts you know", minutes: 20, dueAt: null, required: false as const };
  const context = (projectWork: unknown[]) => ({
    version: "learner-day-context/v1", learnerId: LEARNER_A, timezone: "UTC", timezoneSource: "family_calendar",
    availableMinutes: 60, restDays: [], offlineDays: [], truncated: false, assignments: [], completed: [], projectWork,
  });

  it("makes a due required assignment primary ahead of an optional lesson", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: LEARNER_A, completedAt: daysAgo(1) });
    dayContextMock.value = { ...context([]), assignments: [{ id: "due-work", assignmentId: "assignment", version: 2,
      title: "Required fractions", subject: "math", dueAt: NOW.toISOString(), minutes: 10, required: true }] };
    const { plan } = await readTodayPlan(db, actorA, NOW);
    expect([plan.todayTasks.primary, ...plan.todayTasks.additional].some((task) => task?.target.kind === "lesson")).toBe(true);
    expect(plan.workload.requiredIds).toContain("due-work");
    expect(plan.todayTasks.primary).toMatchObject({ id: "due-work", target: { kind: "assignment", assignmentId: "assignment", assignmentVersion: 2 } });
  });

  it("plans a project milestone once, under its stable identity, and consumes its time once", async () => {
    // A duplicated identity (e.g. a stale mirror) never doubles the work or its minutes.
    dayContextMock.value = context([item, { ...item }]);
    const { plan } = await readTodayPlan(db, actorA, NOW);
    expect(plan.projectWork).toHaveLength(2);
    expect(new Set(plan.projectWork.map((w) => w.id)).size).toBe(1);
    expect(plan.workload.recommendedIds.filter((id) => id === item.id)).toHaveLength(1);
    expect(plan.workload.requiredIds).not.toContain(item.id);
    expect(plan.projectWork[0]).toMatchObject({ recommended: true, href: `/learner/projects/${P}` });
    // Project work is planned, not a second Today card.
    expect(plan.items.some((i) => i.id === item.id)).toBe(false);
  });

  it("an unknown duration stays unknown and is deferred rather than invented", async () => {
    dayContextMock.value = context([{ ...item, minutes: null }]);
    const { plan } = await readTodayPlan(db, actorA, NOW);
    expect(plan.workload.deferred).toContainEqual({ id: item.id, reason: "duration_unknown" });
    expect(plan.projectWork[0].recommended).toBe(false);
  });

  it("a rest day recommends no project work", async () => {
    dayContextMock.value = { ...context([item]), restDays: ["2026-08-27"] };
    const { plan } = await readTodayPlan(db, actorA, NOW);
    expect(plan.workload.recommendedIds).not.toContain(item.id);
    expect(plan.workload.deferred).toContainEqual({ id: item.id, reason: "rest_day" });
  });
});
