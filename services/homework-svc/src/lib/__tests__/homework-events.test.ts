import { describe, expect, it } from "vitest";
import {
  HOMEWORK_SESSION_COMPLETED_SUBJECT,
  InMemoryHomeworkEventPublisher,
  summarizeCompletedSession,
  type SummarizableSession,
} from "../homework-events.js";

/**
 * Deterministic fixtures: an injected `now` and explicit `startedAt` make
 * durationSeconds reproducible with no real clock or network.
 */
const STARTED_AT = "2026-06-28T10:00:00.000Z";
const NOW = new Date("2026-06-28T10:05:00.000Z"); // +5 minutes => 300s

function baseSession(
  overrides: Partial<SummarizableSession> = {},
): SummarizableSession {
  return {
    id: "sess-1",
    learnerId: "learner-1",
    subject: "math",
    startedAt: STARTED_AT,
    events: [],
    problems: [],
    ...overrides,
  };
}

describe("summarizeCompletedSession (BH05 / HW-04 evidence boundary)", () => {
  it("suppresses masteryUpdates and verified correctness for unverified caller booleans (participation_only)", () => {
    const session = baseSession({
      problems: [
        { id: "p1", skill: "addition", attempted: true, selfReportedCorrect: true },
        { id: "p2", skill: "addition", attempted: true, correct: true, serverVerified: false },
        { id: "p3", skill: "subtraction", attempted: false },
      ],
    });

    const payload = summarizeCompletedSession(session, NOW);

    expect(payload.sessionId).toBe("sess-1");
    expect(payload.learnerId).toBe("learner-1");
    expect(payload.subject).toBe("math");
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(0);
    expect(payload.completionQuality).toBe(0);
    expect(payload.masteryUpdates).toEqual({});
    expect(payload.evidenceAuthority).toBe("participation_only");
    expect(payload.durationSeconds).toBe(300);
    expect(payload.xpEarned).toBe(5);
  });

  it("records server-verified homework accuracy as practice_only with empty masteryUpdates (HW-04)", () => {
    const session = baseSession({
      problems: [
        { id: "p1", skill: "addition", attempted: true, correct: true, serverVerified: true, evidenceRole: "practice_only" },
        { id: "p2", skill: "addition", attempted: true, correct: false, serverVerified: true, evidenceRole: "practice_only" },
      ],
    });

    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(1);
    expect(payload.completionQuality).toBeCloseTo(0.5, 10);
    expect(payload.masteryUpdates).toEqual({});
    expect(payload.evidenceAuthority).toBe("practice_only");
    expect(payload.xpEarned).toBe(15);
  });

  it("emits masteryUpdates ONLY for server-verified independent target checks with explicit skill", () => {
    const session = baseSession({
      problems: [
        {
          id: "p1",
          skill: "addition",
          attempted: true,
          correct: true,
          serverVerified: true,
          independentEvidenceEligible: true,
          evidenceRole: "independent_target",
        },
        {
          id: "p2",
          skill: "addition",
          attempted: true,
          correct: false,
          serverVerified: true,
          independentEvidenceEligible: true,
          evidenceRole: "independent_target",
        },
        {
          id: "p3",
          skill: "subtraction",
          attempted: true,
          correct: true,
          serverVerified: true,
          independentEvidenceEligible: true,
          evidenceRole: "independent_target",
        },
        { id: "p4", skill: "subtraction", attempted: false },
      ],
    });

    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(3);
    expect(payload.problemsCorrect).toBe(2);
    expect(payload.completionQuality).toBeCloseTo(2 / 3, 10);
    expect(payload.masteryUpdates).toEqual({
      addition: 1 / 2,
      subtraction: 1,
    });
    expect(payload.evidenceAuthority).toBe("verified_independent");
    expect(payload.durationSeconds).toBe(300);
    expect(payload.xpEarned).toBe(25);
  });

  it("guards an empty session: zero attempts => quality 0, no NaN, no mastery", () => {
    const payload = summarizeCompletedSession(baseSession(), NOW);
    expect(payload.problemsAttempted).toBe(0);
    expect(payload.problemsCorrect).toBe(0);
    expect(payload.completionQuality).toBe(0);
    expect(Number.isNaN(payload.completionQuality)).toBe(false);
    expect(payload.masteryUpdates).toEqual({});
    expect(payload.evidenceAuthority).toBe("participation_only");
    expect(payload.xpEarned).toBe(5);
  });

  it("awards the perfect-run bonus when every attempted problem is server-verified correct", () => {
    const session = baseSession({
      problems: [
        { id: "p1", skill: "addition", attempted: true, correct: true, serverVerified: true },
        { id: "p2", skill: "addition", attempted: true, correct: true, serverVerified: true },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(2);
    expect(payload.completionQuality).toBe(1);
    expect(payload.xpEarned).toBe(45);
  });

  it("never folds skill-less problems into a subject-aggregate mastery key (BH05 / T03)", () => {
    const session = baseSession({
      subject: "reading",
      problems: [
        { id: "p1", correct: true, serverVerified: true, independentEvidenceEligible: true },
        { id: "p2", correct: false, serverVerified: true, independentEvidenceEligible: true },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(1);
    expect(payload.masteryUpdates).toEqual({});
    expect(payload.evidenceAuthority).toBe("practice_only");
  });

  it("derives duration from the earliest event when startedAt is absent", () => {
    const session = baseSession({
      startedAt: undefined,
      events: [
        { at: "2026-06-28T10:03:00.000Z", eventType: "step_advance" },
        { at: "2026-06-28T10:01:00.000Z", eventType: "step_advance" },
        { at: "2026-06-28T10:05:00.000Z", eventType: "session_complete" },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.durationSeconds).toBe(240);
  });

  it("returns duration 0 when there is no start anchor at all", () => {
    const session = baseSession({ startedAt: undefined, events: [] });
    expect(summarizeCompletedSession(session, NOW).durationSeconds).toBe(0);
  });
});

describe("InMemoryHomeworkEventPublisher", () => {
  it("records published payloads and is invoked exactly once per completion", async () => {
    const publisher = new InMemoryHomeworkEventPublisher();
    const payload = summarizeCompletedSession(
      baseSession({
        problems: [{ id: "p1", skill: "addition", attempted: true, correct: true, serverVerified: true }],
      }),
      NOW,
    );

    await publisher.publishSessionCompleted(payload);

    expect(publisher.published).toHaveLength(1);
    expect(publisher.published[0]).toEqual(payload);
    expect(publisher.last).toEqual(payload);
  });

  it("exposes the canonical NATS subject for prod wiring", () => {
    expect(HOMEWORK_SESSION_COMPLETED_SUBJECT).toBe(
      "aivo.events.homework.session.completed",
    );
  });
});
