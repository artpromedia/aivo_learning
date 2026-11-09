import { describe, expect, expectTypeOf, it } from "vitest";
import {
  EVENTS,
  idempotencyKeyFor,
  type AivoEvent,
  type AnalyticsEgressEmittedPayload,
  type AssessmentBaselineCompletedPayload,
  type BrainClonedPayload,
  type HomeworkSessionCompletedPayload,
  type SafetyCrisisDetectedPayload,
  type TutorAddonLifecyclePayload,
  type XpEarnedPayload,
} from "../index.js";

/**
 * The 10 PRD event chains must be first-class typed contracts here: each needs a
 * name in EVENTS and a typed payload interface. This locks the canonical names so
 * a rename across services breaks the build instead of silently dropping events.
 */
const PRD_EVENT_NAMES = [
  "assessment.baseline.completed",
  "brain.cloned",
  "learner.session.completed",
  "tutor.addon.activated",
  "tutor.addon.deactivated",
  "tutor.session.completed",
  "homework.session.completed",
  "engagement.xp_earned",
  "safety.crisis.detected",
  "analytics.egress.emitted",
] as const;

describe("PRD event chains", () => {
  it("registers all 10 canonical PRD event names in EVENTS", () => {
    const names = new Set<string>(Object.values(EVENTS));
    for (const name of PRD_EVENT_NAMES) {
      expect(names.has(name), `EVENTS is missing "${name}"`).toBe(true);
    }
  });

  it("exposes the PRD names under stable EVENTS keys", () => {
    expect(EVENTS.ASSESSMENT_BASELINE_COMPLETED).toBe("assessment.baseline.completed");
    expect(EVENTS.BRAIN_CLONED).toBe("brain.cloned");
    expect(EVENTS.LESSON_SESSION_COMPLETED).toBe("learner.session.completed");
    expect(EVENTS.TUTOR_ADDON_ACTIVATED).toBe("tutor.addon.activated");
    expect(EVENTS.TUTOR_ADDON_DEACTIVATED).toBe("tutor.addon.deactivated");
    expect(EVENTS.TUTOR_SESSION_COMPLETED).toBe("tutor.session.completed");
    expect(EVENTS.HOMEWORK_SESSION_COMPLETED).toBe("homework.session.completed");
    expect(EVENTS.XP_EARNED).toBe("engagement.xp_earned");
    expect(EVENTS.SAFETY_CRISIS_DETECTED).toBe("safety.crisis.detected");
    expect(EVENTS.ANALYTICS_EGRESS_EMITTED).toBe("analytics.egress.emitted");
  });

  it("has no duplicate event-name values (no shadowed contracts)", () => {
    const values = Object.values(EVENTS);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe("PRD payload contracts compile", () => {
  it("AssessmentBaselineCompletedPayload retains the discovery-baseline fields", () => {
    const payload: AssessmentBaselineCompletedPayload = {
      learnerId: "l1",
      baselineId: "b1",
      score: 18,
      total: 24,
      domainScores: { number_sense: 0.7 },
      functioningLevel: "approaching",
    };
    expect(payload.total).toBe(24);
    expectTypeOf(payload.domainScores).toMatchTypeOf<Record<string, number>>();
  });

  it("BrainClonedPayload retains clone-readiness fields", () => {
    const payload: BrainClonedPayload = {
      learnerId: "l1",
      brainStateId: "bs1",
      snapshotId: "snap1",
      version: 1,
      functioningLevel: "approaching",
      approvalStatus: "pending",
    };
    expect(payload.approvalStatus).toBe("pending");
  });

  it("HomeworkSessionCompletedPayload retains mastery write-back fields", () => {
    const payload: HomeworkSessionCompletedPayload = {
      sessionId: "hw1",
      learnerId: "l1",
      subject: "math",
      problemsAttempted: 8,
      problemsCorrect: 6,
      masteryUpdates: { "MATH.GEOM.AREA": 0.8 },
      completionQuality: 0.75,
      xpEarned: 40,
      durationSeconds: 600,
    };
    expect(payload.problemsCorrect).toBe(6);
  });

  it("TutorAddonLifecyclePayload covers both activate and deactivate", () => {
    const payload: TutorAddonLifecyclePayload = {
      learnerId: "l1",
      tutorSku: "tutor-algebra",
      tutorName: "Algebra Coach",
      subscriptionId: "sub1",
      tier: "premium",
      effectiveAt: new Date().toISOString(),
      gracePeriodEndsAt: null,
    };
    expect(payload.tutorSku).toBe("tutor-algebra");
  });

  it("XpEarnedPayload carries the award + optional aggregation fields", () => {
    const payload: XpEarnedPayload = {
      learnerId: "l1",
      amount: 25,
      source: "homework.session.completed",
      sessionId: "hw1",
      totalXp: 1025,
    };
    expect(payload.amount).toBe(25);
  });

  it("SafetyCrisisDetectedPayload is audit-safe (redacted reason, routing ids)", () => {
    const payload: SafetyCrisisDetectedPayload = {
      learnerId: "l1",
      reason: "self_harm_language",
      reviewId: "rev1",
      kind: "crisis",
    };
    expect(payload.reason).toBe("self_harm_language");
  });

  it("AnalyticsEgressEmittedPayload mirrors the emit batch shape", () => {
    const payload: AnalyticsEgressEmittedPayload = { format: "caliper", count: 12 };
    expect(payload.count).toBe(12);
    expectTypeOf(payload.format).toEqualTypeOf<"caliper" | "xapi">();
  });
});

describe("idempotencyKeyFor", () => {
  const baseEvent: AivoEvent<XpEarnedPayload> = {
    id: "evt-1",
    type: EVENTS.XP_EARNED,
    tenantId: "tenant-a",
    timestamp: new Date("2026-06-28T00:00:00.000Z").toISOString(),
    source: "engagement",
    payload: { learnerId: "l1", amount: 10, source: "lesson" },
  };

  it("is stable: same {tenant,type,id} always yields the same key (at-least-once redelivery)", () => {
    const first = idempotencyKeyFor(baseEvent);
    // A redelivery of the SAME logical event — different timestamp, different
    // payload snapshot, different source — must produce the identical key.
    const redelivery: AivoEvent<XpEarnedPayload> = {
      ...baseEvent,
      timestamp: new Date("2026-06-29T11:22:33.000Z").toISOString(),
      source: "engagement-replay",
      payload: { learnerId: "l1", amount: 10, source: "lesson", totalXp: 9999 },
    };
    expect(idempotencyKeyFor(redelivery)).toBe(first);
    expect(idempotencyKeyFor(baseEvent)).toBe(first);
  });

  it("is collision-resistant across a distinct id, type, and tenant", () => {
    const key = idempotencyKeyFor(baseEvent);
    const otherId = idempotencyKeyFor({ ...baseEvent, id: "evt-2" });
    const otherType = idempotencyKeyFor({ ...baseEvent, type: EVENTS.SAFETY_CRISIS_DETECTED });
    const otherTenant = idempotencyKeyFor({ ...baseEvent, tenantId: "tenant-b" });

    const keys = new Set([key, otherId, otherType, otherTenant]);
    expect(keys.size).toBe(4);
  });

  it("generates unique keys across a batch of distinct events", () => {
    const keys = new Set<string>();
    for (const type of Object.values(EVENTS)) {
      for (const tenant of ["t1", "t2"]) {
        for (const id of ["a", "b"]) {
          keys.add(idempotencyKeyFor({ type, id, tenantId: tenant }));
        }
      }
    }
    expect(keys.size).toBe(Object.values(EVENTS).length * 2 * 2);
  });

  it("works on the minimal {type,id} shape and defaults tenant scope", () => {
    const key = idempotencyKeyFor({ type: EVENTS.BRAIN_CLONED, id: "evt-9" });
    expect(key).toBe("_:brain.cloned:evt-9");
    // Untenanted vs tenanted of the same type+id are distinct keys.
    expect(idempotencyKeyFor({ type: EVENTS.BRAIN_CLONED, id: "evt-9", tenantId: "t1" })).not.toBe(key);
  });
});
