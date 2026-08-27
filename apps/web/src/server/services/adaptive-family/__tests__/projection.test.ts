/**
 * Parent family projections (PARENT-OVERVIEW-01 / TIMELINE-04 / DIGEST-05) —
 * DB-backed acceptance over the REAL web-local stores.
 *
 * Pinned rules (doc 03 + the Day-One acceptance matrix):
 *   • every overview section is real evidence or `not-enough-evidence` with
 *     an EMPTY list — a week with no data never renders zeros as measurement
 *     (activeDays.count is null, learningDays is null);
 *   • timeline rows derive ONLY from recorded events (check created, outcome
 *     recorded, learner choice, plan composed) and each carries why-params
 *     with REAL values plus an explicit what-did-NOT-change key;
 *   • the digest lists every dimension without evidence EXPLICITLY in
 *     `missing` — never a zero, never an invented percentage;
 *   • tenancy: another tenant's learner reads as `unavailable`, and foreign
 *     evidence never crosses into a projection;
 *   • guardianship: the same scope seam the routes call
 *     (assertCanReadLearner) admits only guardians of THIS learner.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Step } from "@aivo/lesson-shell";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";
import { assertCanReadLearner } from "../../../core/scope";
import {
  readFamilyOverview,
  readPlanChanges,
  readWeeklyDigest,
  weekWindow,
} from "../projection";

const NOW = new Date("2026-08-27T12:00:00.000Z"); // Thursday
const WEEK_START = "2026-08-24T00:00:00.000Z"; // Monday of that week
const TENANT_A = "tenant-a";
const TENANT_B = "tenant-b";
const LEARNER_A = "learner-a";
const LEARNER_B = "learner-b";
const LEARNER_EMPTY = "learner-empty";
const PARENT_A = "parent-a";

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const daysAhead = (n: number) => new Date(NOW.getTime() + n * DAY);

const mcqCheck: Step = {
  id: "check-1",
  stage: "show",
  kind: "mcq",
  prompt: "Where does the water in clouds mostly come from?",
  choices: [{ t: "Evaporation", correct: true }, { t: "Rain falling up" }],
  hints: ["Think of a puddle on a sunny day."],
  anotherWay: "Water rises as vapor and gathers into clouds.",
  isCheck: true,
} as Step;

function lessonWith(title: string, skillCode: string) {
  return {
    title,
    objective: "obj",
    why: "why",
    already: [],
    byEnd: "byEnd",
    skillCode,
    steps: [mcqCheck],
    nextUp: "next",
    homeworkTie: null,
  };
}

async function seedLearner(
  db: Db,
  tenantId: string,
  learnerId: string,
  guardianIds: string[] = [],
) {
  await db.insert(s.learners).values({
    id: learnerId,
    tenantId,
    firstName: "Maya",
    lastName: "Q",
    grade: "5",
    guardianIds,
  });
}

async function seedCompletedLesson(
  db: Db,
  opts: {
    id: string;
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    subject: string;
    completedAt: Date;
    title: string;
    skillCode: string;
  },
) {
  await db.insert(s.webLessonShellSessions).values({
    id: opts.id,
    tenantId: opts.tenantId,
    learnerId: opts.learnerId,
    tutorSlug: opts.tutorSlug,
    subject: opts.subject,
    mode: "lesson",
    status: "completed",
    startedAt: new Date(opts.completedAt.getTime() - 600_000),
    completedAt: opts.completedAt,
    sessionData: {
      lesson: lessonWith(opts.title, opts.skillCode),
      state: { stepIndex: 1 },
    },
  });
}

interface CheckSeed {
  id: string;
  sessionId: string;
  stepId: string;
  cycle?: number;
  createdAt: Date;
  scheduledFor: Date;
  outcome?: string | null;
  attemptCount?: number;
  respondedAt?: Date | null;
  nextReviewAt?: Date | null;
}

async function seedCheck(db: Db, tenantId: string, learnerId: string, c: CheckSeed) {
  await db.insert(s.webRetentionChecks).values({
    id: c.id,
    tenantId,
    learnerId,
    sessionId: c.sessionId,
    tutorSlug: "spark",
    subject: "Science",
    stepId: c.stepId,
    skillCode: "SCI.5.WC",
    stepJson: mcqCheck,
    cycle: c.cycle ?? 1,
    scheduledFor: c.scheduledFor,
    attemptCount: c.attemptCount ?? 0,
    outcome: c.outcome ?? null,
    respondedAt: c.respondedAt ?? null,
    nextReviewAt: c.nextReviewAt ?? null,
    policyVersion: "web-retention-v1",
    createdAt: c.createdAt,
  });
}

/** Seed the full real-evidence scenario for learner A in tenant A. */
async function seedScenario(db: Db) {
  await seedLearner(db, TENANT_A, LEARNER_A, [PARENT_A]);

  // A lesson finished BEFORE this week (donates the retention checks).
  await seedCompletedLesson(db, {
    id: "sess-old",
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "spark",
    subject: "Science",
    completedAt: daysAgo(17), // 2026-08-10
    title: "The water cycle",
    skillCode: "SCI.5.WC",
  });
  // A lesson finished THIS week (Tuesday).
  await seedCompletedLesson(db, {
    id: "sess-week",
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    subject: "Math",
    completedAt: daysAgo(2), // Tue 2026-08-25
    title: "Equivalent fractions",
    skillCode: "MATH.5.EF",
  });

  // Remembered at a real 15-day delay (responded Tue, lesson done Aug 10).
  await seedCheck(db, TENANT_A, LEARNER_A, {
    id: "chk-remembered",
    sessionId: "sess-old",
    stepId: "check-1",
    createdAt: daysAgo(14),
    scheduledFor: daysAgo(14),
    outcome: "remembered",
    attemptCount: 1,
    respondedAt: daysAgo(2),
    nextReviewAt: daysAhead(19),
  });
  // Support restored this week (Wednesday), next look in 3 days.
  await seedCheck(db, TENANT_A, LEARNER_A, {
    id: "chk-restored",
    sessionId: "sess-old",
    stepId: "check-2",
    createdAt: daysAgo(11),
    scheduledFor: daysAgo(11),
    outcome: "restored",
    attemptCount: 1,
    respondedAt: daysAgo(1),
    nextReviewAt: daysAhead(2),
  });
  // Due now (scheduled yesterday, unanswered).
  await seedCheck(db, TENANT_A, LEARNER_A, {
    id: "chk-due",
    sessionId: "sess-old",
    stepId: "check-3",
    createdAt: daysAgo(4),
    scheduledFor: daysAgo(1),
  });
  // Scheduled 3 days out (inside the 7-day lookahead).
  await seedCheck(db, TENANT_A, LEARNER_A, {
    id: "chk-future",
    sessionId: "sess-old",
    stepId: "check-4",
    createdAt: daysAgo(3),
    scheduledFor: daysAhead(3),
  });

  // A composed day plan + a learner choice applied to it (Wednesday).
  await db.insert(s.webAdaptiveDailyPlans).values({
    id: "plan-1",
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    planDate: "2026-08-26",
    itemsJson: [{ id: "a" }, { id: "b" }, { id: "c" }],
    policyVersion: "web-plan-v1",
    createdAt: daysAgo(1),
  });
  await db.insert(s.webAdaptivePlanEvents).values({
    id: "evt-chosen",
    tenantId: TENANT_A,
    planId: "plan-1",
    learnerId: LEARNER_A,
    itemId: "choice:nova",
    eventType: "chosen",
    payload: { choiceId: "nova" },
    createdAt: daysAgo(1),
  });
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe("weekWindow", () => {
  it("starts on Monday 00:00Z of the current ISO week", () => {
    const { start, end } = weekWindow(NOW);
    expect(start.toISOString()).toBe(WEEK_START);
    expect(end.toISOString()).toBe(NOW.toISOString());
    // Sunday still belongs to the week started the previous Monday.
    const sunday = new Date("2026-08-30T10:00:00.000Z");
    expect(weekWindow(sunday).start.toISOString()).toBe(WEEK_START);
  });
});

describe("readFamilyOverview", () => {
  it("projects the real week: activities, skills, remembered (with measured delay), restored, upcoming, choices", async () => {
    await seedScenario(db);
    const env = await readFamilyOverview(db, TENANT_A, LEARNER_A, NOW);
    expect(env.state).toBe("live");
    const o = env.data!;
    expect(o.learnerFirstName).toBe("Maya");
    expect(o.weekStartISO).toBe(WEEK_START);

    // This week's completed activities — only the in-window session.
    expect(o.completed.state).toBe("live");
    expect(o.completed.items.map((x) => x.sessionId)).toEqual(["sess-week"]);
    expect(o.completed.items[0].title).toBe("Equivalent fractions");

    // Skills touched — from the real lesson's skillCode.
    expect(o.skillsTouched.items).toEqual([
      { skillCode: "MATH.5.EF", subject: "Math", lessonTitle: "Equivalent fractions" },
    ]);

    // Remembered later — REAL measured delay (Aug 10 lesson → Aug 25 recall).
    expect(o.remembered.state).toBe("live");
    expect(o.remembered.items).toHaveLength(1);
    expect(o.remembered.items[0].checkId).toBe("chk-remembered");
    expect(o.remembered.items[0].delayDays).toBe(15);
    expect(o.remembered.items[0].lessonTitle).toBe("The water cycle");

    // We're bringing back — the restored check, support as a tool.
    expect(o.broughtBack.items.map((x) => x.checkId)).toEqual(["chk-restored"]);
    expect(o.broughtBack.items[0].upgradedToAlmost).toBe(false);
    expect(o.broughtBack.items[0].nextReviewAtISO).not.toBeNull();

    // Upcoming — due first, then scheduled, nothing answered.
    expect(o.upcomingReviews.items.map((x) => [x.checkId, x.dueState])).toEqual([
      ["chk-due", "due"],
      ["chk-future", "scheduled"],
    ]);

    // Learner choices — the chosen plan event, registry-resolved.
    expect(o.choices.items).toHaveLength(1);
    expect(o.choices.items[0].chosenTutor.id).toBe("nova");

    // Active days — exactly the one real learning day this week.
    expect(o.activeDays).toEqual({ state: "live", count: 1 });
  });

  it("an empty week is honest: every section not-enough-evidence, counts null — never zeros", async () => {
    await seedLearner(db, TENANT_A, LEARNER_EMPTY, [PARENT_A]);
    const env = await readFamilyOverview(db, TENANT_A, LEARNER_EMPTY, NOW);
    expect(env.state).toBe("not-enough-evidence");
    const o = env.data!;
    for (const section of [
      o.completed,
      o.skillsTouched,
      o.remembered,
      o.broughtBack,
      o.upcomingReviews,
      o.choices,
    ]) {
      expect(section.state).toBe("not-enough-evidence");
      expect(section.items).toEqual([]);
    }
    expect(o.activeDays.count).toBeNull();
    expect(o.activeDays.state).toBe("not-enough-evidence");
  });

  it("tenant isolation: a foreign-tenant learner reads unavailable, and foreign evidence never crosses", async () => {
    await seedScenario(db);
    await seedLearner(db, TENANT_B, LEARNER_B);
    await seedCompletedLesson(db, {
      id: "sess-b",
      tenantId: TENANT_B,
      learnerId: LEARNER_B,
      tutorSlug: "sage",
      subject: "Reading",
      completedAt: daysAgo(1),
      title: "B lesson",
      skillCode: "ELA.5.X",
    });
    // Learner B does not exist in tenant A → unavailable, no data.
    const cross = await readFamilyOverview(db, TENANT_A, LEARNER_B, NOW);
    expect(cross.state).toBe("unavailable");
    expect(cross.data).toBeNull();
    // Learner A's projection never contains tenant B's session.
    const own = await readFamilyOverview(db, TENANT_A, LEARNER_A, NOW);
    expect(JSON.stringify(own)).not.toContain("sess-b");
  });

  it("guardianship: the routes' scope seam admits only this learner's guardians", async () => {
    await seedScenario(db);
    const guardian: Actor = { id: PARENT_A, role: "parent", tenantId: TENANT_A };
    const strangerParent: Actor = { id: "parent-x", role: "parent", tenantId: TENANT_A };
    const wrongTenant: Actor = { id: PARENT_A, role: "parent", tenantId: TENANT_B };
    expect(await assertCanReadLearner(db, guardian, LEARNER_A)).toBe(true);
    expect(await assertCanReadLearner(db, strangerParent, LEARNER_A)).toBe(false);
    expect(await assertCanReadLearner(db, wrongTenant, LEARNER_A)).toBe(false);
  });
});

describe("readPlanChanges", () => {
  it("derives every row kind from real events, newest first, each naming what did NOT change", async () => {
    await seedScenario(db);
    const env = await readPlanChanges(db, TENANT_A, LEARNER_A, NOW);
    expect(env.state).toBe("live");
    const rows = env.data!.rows;

    const kinds = rows.map((r) => r.kind);
    expect(kinds).toContain("reviewScheduled");
    expect(kinds).toContain("supportRestored");
    expect(kinds).toContain("reviewVerified");
    expect(kinds).toContain("choiceApplied");
    expect(kinds).toContain("planComposed");

    // Newest first, and every row names its evidence time + unchanged key.
    const times = rows.map((r) => r.atISO);
    expect([...times].sort().reverse()).toEqual(times);
    for (const r of rows) {
      expect(r.atISO).toBeTruthy();
      expect(r.unchangedKey).toBeTruthy();
    }

    // Real params, never invented: verified carries the measured 15-day
    // delay; restored carries the real 3-day next look; the choice carries
    // the registry tutor name; the plan carries its real date + item count.
    const verified = rows.find((r) => r.kind === "reviewVerified")!;
    expect(verified.whyParams).toMatchObject({ subject: "Science", days: 15 });
    const restored = rows.find((r) => r.kind === "supportRestored")!;
    expect(restored.whyParams).toMatchObject({ subject: "Science", days: 3 });
    const chosen = rows.find((r) => r.kind === "choiceApplied")!;
    expect(chosen.whyParams).toMatchObject({ tutor: "Nova" });
    const composed = rows.find((r) => r.kind === "planComposed")!;
    expect(composed.whyParams).toMatchObject({ date: "2026-08-26", count: 3 });
  });

  it("no events → not-enough-evidence with an empty row list, never an invented history", async () => {
    await seedLearner(db, TENANT_A, LEARNER_EMPTY, [PARENT_A]);
    const env = await readPlanChanges(db, TENANT_A, LEARNER_EMPTY, NOW);
    expect(env.state).toBe("not-enough-evidence");
    expect(env.data!.rows).toEqual([]);
  });
});

describe("readWeeklyDigest", () => {
  it("grounds every section in real evidence and reports no missing dimensions when all have some", async () => {
    await seedScenario(db);
    const env = await readWeeklyDigest(db, TENANT_A, LEARNER_A, NOW);
    expect(env.state).toBe("live");
    const d = env.data!;
    expect(d.learningDays).toBe(1);
    expect(d.missing).toEqual([]);

    const byKey = new Map(d.sections.map((x) => [x.key, x]));
    expect(byKey.get("celebrations")!.items.map((i) => i.key)).toEqual([
      "rememberedSkill",
      "activitiesCompleted",
    ]);
    expect(byKey.get("celebrations")!.items[0].params).toMatchObject({
      title: "The water cycle",
      days: 15,
    });
    expect(byKey.get("newLearning")!.items[0].params).toMatchObject({
      title: "Equivalent fractions",
      subject: "Math",
    });
    expect(byKey.get("rememberedLater")!.items[0].key).toBe("heldOnto");
    expect(byKey.get("supportsHelped")!.items[0].key).toBe("supportBack");
    expect(byKey.get("upcoming")!.items.map((i) => i.key)).toEqual([
      "reviewDue",
      "reviewScheduled",
    ]);
  });

  it("an empty week lists EVERY dimension in the explicit partial-data section — no zeros, no percentages", async () => {
    await seedLearner(db, TENANT_A, LEARNER_EMPTY, [PARENT_A]);
    const env = await readWeeklyDigest(db, TENANT_A, LEARNER_EMPTY, NOW);
    expect(env.state).toBe("not-enough-evidence");
    const d = env.data!;
    expect(d.learningDays).toBeNull();
    expect(d.missing).toEqual([
      "celebrations",
      "newLearning",
      "rememberedLater",
      "supportsHelped",
      "upcoming",
    ]);
    for (const section of d.sections) {
      expect(section.state).toBe("not-enough-evidence");
      expect(section.items).toEqual([]);
    }
    // The wire shape carries no zero-count or percentage fields at all.
    const wire = JSON.stringify(env);
    expect(wire).not.toContain('"learningDays":0');
    expect(wire).not.toMatch(/percent|pct/i);
  });

  it("a week with SOME evidence is partial: present dimensions live, absent ones listed missing", async () => {
    await seedLearner(db, TENANT_A, LEARNER_A, [PARENT_A]);
    await seedCompletedLesson(db, {
      id: "sess-only",
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Math",
      completedAt: daysAgo(2),
      title: "Equivalent fractions",
      skillCode: "MATH.5.EF",
    });
    const env = await readWeeklyDigest(db, TENANT_A, LEARNER_A, NOW);
    expect(env.state).toBe("partial");
    const d = env.data!;
    expect(d.missing).toEqual(["rememberedLater", "supportsHelped", "upcoming"]);
    expect(d.sections.find((x) => x.key === "celebrations")!.state).toBe("live");
    expect(d.sections.find((x) => x.key === "newLearning")!.state).toBe("live");
  });
});
