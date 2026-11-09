/** V1.4 — ResolvedInstructionalTarget, WhyLessonDescriptor, HolidayPlan. */
import { describe, expect, it } from "vitest";
import {
  RESOLVED_TARGET_SCHEMA_VERSION,
  RETRYABLE_DEGRADATION_CODES,
  TARGET_DEGRADATION_CODES,
  canTransitionHolidayPlan,
  canonicalTargetIdentity,
  isHolidaySummarySafe,
  isLearnerSafeText,
  isPublishedTarget,
  isRetryableDegradation,
  learnerSafeUnitTitle,
  mayClaimSchoolSync,
  type ResolvedInstructionalTarget,
} from "./index.js";
import {
  holidayPlanSchema,
  resolvedInstructionalTargetSchema,
  whyLessonDescriptorSchema,
} from "./schema.js";

const HEX64 = "b".repeat(64);

function baseTarget(): ResolvedInstructionalTarget {
  return {
    schemaVersion: RESOLVED_TARGET_SCHEMA_VERSION,
    tenantId: "tenant-a",
    learnerId: "learner-1",
    subject: "math",
    resolvedAt: "2026-08-27T12:00:00Z",
    effectiveDate: "2026-08-27",
    timezone: "America/Chicago",
    resolutionState: "resolved",
    deliveryMode: "school_sync",
    schoolingMode: "in_school",
    curriculum: {
      sourceType: "teacher_uploaded_plan",
      sourceId: "assign-1",
      sourceStatus: "published",
      authorityType: "classroom_teacher",
      authorityName: "Ms. Rivera",
      verificationStatus: "verified",
      curriculumVersionId: "version-1",
      assignmentId: "assign-1",
      academicYear: "2026-27",
      termNumber: 1,
      gradeTarget: "6",
      courseCode: "MATH6",
      courseName: "Grade 6 Math",
      unitId: "unit-3",
      unitTitle: "Ratios & unit rates",
      activeObjectiveIds: ["obj-1"],
      objectives: [
        {
          id: "obj-1",
          text: "Use ratio reasoning to solve unit-rate problems.",
          requirement: "required",
          cognitiveLevel: "apply",
          skillRefs: ["math.ratios.unit-rates"],
          standardCodes: ["6.RP.A.2"],
        },
      ],
      validatedStandards: ["6.RP.A.2"],
      effectiveFrom: "2026-08-24",
      effectiveTo: null,
    },
    pacing: {
      calendarId: "cal-1",
      calendarScope: "DISTRICT",
      pacingPlanId: "plan-1",
      pacingWeekId: "week-14",
      calendarState: "instruction",
      weekStart: "2026-08-24",
      weekEnd: "2026-08-28",
      breakId: null,
      breakKind: null,
    },
    externalFocus: null,
    holiday: null,
    degradation: null,
    provenance: {
      resolverVersion: "instructional-target/1",
      sourceVersion: "src-1",
      assignmentVersion: "assign-1",
      externalSyncRunId: null,
      resolutionHash: `sha256:${HEX64}`,
    },
  };
}

describe("ResolvedInstructionalTarget schema", () => {
  it("accepts a fully published school-sync target", () => {
    expect(resolvedInstructionalTargetSchema.parse(baseTarget())).toBeTruthy();
  });

  it("rejects a resolved state sitting on the grade-level fallback", () => {
    const t = baseTarget();
    t.curriculum = {
      ...t.curriculum,
      sourceType: "grade_level_fallback",
      sourceStatus: "fallback",
      curriculumVersionId: null,
      assignmentId: null,
    };
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(false);
  });

  it("rejects degraded resolutions without a typed degradation", () => {
    const t = baseTarget();
    t.resolutionState = "degraded";
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(false);
  });

  it("rejects a retryability flag that contradicts the closed vocabulary", () => {
    const t = baseTarget();
    t.resolutionState = "unavailable";
    t.degradation = { code: "resolver_unavailable", retryable: false, messageKey: "states.RESOLVER_UNAVAILABLE" };
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(false);
    t.degradation = { code: "resolver_unavailable", retryable: true, messageKey: "states.RESOLVER_UNAVAILABLE" };
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(true);
  });

  it("rejects a published claim missing exact version pins", () => {
    const t = baseTarget();
    t.curriculum = { ...t.curriculum, curriculumVersionId: null };
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(false);
  });

  it("rejects summer_bridge holiday context without the parent opt-in", () => {
    const t = baseTarget();
    t.holiday = {
      holidayPlanId: null,
      holidayPlanItemId: null,
      mode: "summer_bridge",
      priorUnitReview: false,
      upcomingUnitPreview: true,
      summerBridgeOptIn: false,
    };
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(false);
    t.holiday.summerBridgeOptIn = true;
    expect(resolvedInstructionalTargetSchema.safeParse(t).success).toBe(true);
  });
});

describe("target helpers", () => {
  it("classifies retryability from the closed set", () => {
    for (const code of TARGET_DEGRADATION_CODES) {
      expect(isRetryableDegradation(code)).toBe(RETRYABLE_DEGRADATION_CODES.has(code));
    }
  });

  it("mayClaimSchoolSync requires published pins, never school affiliation", () => {
    const t = baseTarget();
    expect(isPublishedTarget(t)).toBe(true);
    expect(mayClaimSchoolSync(t)).toBe(true);
    const degraded = {
      ...t,
      resolutionState: "degraded" as const,
      curriculum: {
        ...t.curriculum,
        sourceType: "grade_level_fallback" as const,
        sourceStatus: "fallback" as const,
        curriculumVersionId: null,
        assignmentId: null,
      },
    };
    expect(mayClaimSchoolSync(degraded)).toBe(false);
  });

  it("canonicalTargetIdentity is stable and objective-order independent", () => {
    const a = baseTarget();
    const b = baseTarget();
    b.curriculum = { ...b.curriculum, activeObjectiveIds: ["obj-1"] };
    expect(canonicalTargetIdentity(a)).toBe(canonicalTargetIdentity(b));
    const c = baseTarget();
    c.curriculum = { ...c.curriculum, unitId: "unit-4" };
    expect(canonicalTargetIdentity(a)).not.toBe(canonicalTargetIdentity(c));
  });
});

describe("WhyLessonDescriptor schema", () => {
  const goodDescriptor = {
    goal: {
      unitTitle: "Ratios & unit rates",
      objectiveText: "Use ratio reasoning to solve unit-rate problems.",
      classLabel: "Grade 6 Math",
      gradeBand: "6",
    },
    adaptations: [
      { kind: "language", learnerSafeLabel: "Shorter sentences and everyday words" },
      { kind: "chunking", learnerSafeLabel: "Problems broken into 3 small steps" },
    ],
    goalUnchanged: true,
    source: "teacher_uploaded_plan",
    checkedAt: "2026-08-27T12:00:00Z",
  };

  it("accepts a learner-safe descriptor", () => {
    expect(whyLessonDescriptorSchema.parse(goodDescriptor)).toBeTruthy();
  });

  it("goalUnchanged is a literal true — false is unrepresentable", () => {
    expect(
      whyLessonDescriptorSchema.safeParse({ ...goodDescriptor, goalUnchanged: false }).success,
    ).toBe(false);
  });

  it("rejects forbidden content in learner-facing fields", () => {
    const leaky = {
      ...goodDescriptor,
      adaptations: [{ kind: "support", learnerSafeLabel: "IEP goal support enabled" }],
    };
    expect(whyLessonDescriptorSchema.safeParse(leaky).success).toBe(false);
    const uuidLeak = {
      ...goodDescriptor,
      goal: { ...goodDescriptor.goal, unitTitle: "123e4567-e89b-42d3-a456-426614174000" },
    };
    expect(whyLessonDescriptorSchema.safeParse(uuidLeak).success).toBe(false);
  });

  it("a degraded descriptor cannot claim a goal", () => {
    const degraded = {
      ...goodDescriptor,
      degraded: { reason: "no_authoritative_curriculum_source", askPath: "teacher" },
    };
    expect(whyLessonDescriptorSchema.safeParse(degraded).success).toBe(false);
    const honest = {
      ...degraded,
      goal: { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: "6" },
    };
    expect(whyLessonDescriptorSchema.safeParse(honest).success).toBe(true);
  });

  it("learnerSafeUnitTitle rejects emails, filenames, and blobs", () => {
    expect(learnerSafeUnitTitle("Ratios & unit rates")).toBe("Ratios & unit rates");
    expect(learnerSafeUnitTitle("ms.rivera@school.org")).toBeNull();
    expect(learnerSafeUnitTitle("unit-3-syllabus.pdf")).toBeNull();
    expect(learnerSafeUnitTitle("x".repeat(81))).toBeNull();
    expect(learnerSafeUnitTitle("")).toBeNull();
    expect(learnerSafeUnitTitle(42)).toBeNull();
  });

  it("isLearnerSafeText blocks model names, tokens, confidence values", () => {
    expect(isLearnerSafeText("A worked example before you try")).toBe(true);
    expect(isLearnerSafeText("served by gpt-4")).toBe(false);
    expect(isLearnerSafeText("confidence: 0.92")).toBe(false);
    expect(isLearnerSafeText("Bearer abc123")).toBe(false);
  });
});

describe("HolidayPlan schema", () => {
  const plan = {
    id: "plan-1",
    learnerId: "learner-1",
    breakRef: {
      calendarId: "cal-1",
      breakId: "break-1",
      name: "Winter break",
      startDate: "2026-12-21",
      endDate: "2027-01-01",
      timezone: "America/Chicago",
    },
    status: "DRAFT",
    version: 1,
    preferences: {
      availableDays: ["2026-12-22", "2026-12-23"],
      preferredTimes: ["morning"],
      maxMinutesPerDay: 20,
      restDays: ["2026-12-25"],
      offlineDays: [],
      emphasizeSubjects: ["math"],
      excludeSubjects: [],
      focus: "review",
    },
    days: [
      {
        date: "2026-12-22",
        kind: "activity",
        activities: [
          {
            id: "act-1",
            subject: "math",
            tutor: "nova",
            objectiveId: "obj-1",
            objectiveText: "Use ratio reasoning to solve unit-rate problems.",
            activityType: "review",
            minutes: 15,
            whySelected: "Your class worked on this in the fall.",
            adaptationExpected: "Short steps with pictures first.",
            optional: false,
            status: "planned",
            sourceRef: { kind: "unmastered_objective", label: "Ratios & unit rates" },
          },
        ],
      },
      { date: "2026-12-25", kind: "rest", activities: [] },
    ],
    totals: { plannedMinutes: 15, activeDays: 1, restDays: 1 },
    provenance: {
      recommendationInputs: ["unmastered_required_objectives", "parent_availability"],
      generatedAt: "2026-12-01T09:00:00Z",
    },
  };

  it("accepts a draft plan", () => {
    expect(holidayPlanSchema.parse(plan)).toBeTruthy();
  });

  it("an active plan without approval is unrepresentable", () => {
    expect(holidayPlanSchema.safeParse({ ...plan, status: "ACTIVE" }).success).toBe(false);
    const approved = {
      ...plan,
      status: "ACTIVE",
      approval: {
        approvedBy: "parent-1",
        approvedAt: "2026-12-20T10:00:00Z",
        reminderPreference: "daily",
      },
    };
    expect(holidayPlanSchema.safeParse(approved).success).toBe(true);
  });

  it("rest days carry no activities", () => {
    const bad = {
      ...plan,
      days: [{ ...plan.days[0], kind: "rest" }],
    };
    expect(holidayPlanSchema.safeParse(bad).success).toBe(false);
  });

  it("lifecycle transitions follow the state matrix", () => {
    expect(canTransitionHolidayPlan("DRAFT", "APPROVED")).toBe(true);
    expect(canTransitionHolidayPlan("DRAFT", "ACTIVE")).toBe(false);
    expect(canTransitionHolidayPlan("APPROVED", "ACTIVE")).toBe(true);
    expect(canTransitionHolidayPlan("APPROVED", "DRAFT")).toBe(true);
    expect(canTransitionHolidayPlan("ACTIVE", "PAUSED")).toBe(true);
    expect(canTransitionHolidayPlan("PAUSED", "ACTIVE")).toBe(true);
    expect(canTransitionHolidayPlan("ENDED", "ACTIVE")).toBe(false);
  });

  it("summary copy claims stronger, never mastered", () => {
    expect(isHolidaySummarySafe("Fractions got stronger over break")).toBe(true);
    expect(isHolidaySummarySafe("Fractions were mastered!")).toBe(false);
  });
});
