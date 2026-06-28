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

describe("summarizeCompletedSession", () => {
  it("computes real counts, quality, mastery, duration and XP from session state", () => {
    const session = baseSession({
      problems: [
        { id: "p1", skill: "addition", attempted: true, correct: true },
        { id: "p2", skill: "addition", attempted: true, correct: false },
        { id: "p3", skill: "subtraction", attempted: true, correct: true },
        // not attempted -> excluded from attempted/correct counts and mastery
        { id: "p4", skill: "subtraction", attempted: false },
      ],
    });

    const payload = summarizeCompletedSession(session, NOW);

    expect(payload.sessionId).toBe("sess-1");
    expect(payload.learnerId).toBe("learner-1");
    expect(payload.subject).toBe("math");

    // 3 attempted, 2 correct
    expect(payload.problemsAttempted).toBe(3);
    expect(payload.problemsCorrect).toBe(2);

    // completionQuality = 2/3
    expect(payload.completionQuality).toBeCloseTo(2 / 3, 10);

    // per-skill correctness ratios; unattempted p4 does not pull subtraction to 1/2
    expect(payload.masteryUpdates).toEqual({
      addition: 1 / 2,
      subtraction: 1,
    });

    // duration: STARTED_AT -> NOW = 300 seconds
    expect(payload.durationSeconds).toBe(300);

    // XP: 2 correct * 10 + 5 completion bonus = 25 (not perfect, no perfect bonus)
    expect(payload.xpEarned).toBe(25);
  });

  it("guards an empty session: zero attempts => quality 0, no NaN, no mastery", () => {
    const payload = summarizeCompletedSession(baseSession(), NOW);
    expect(payload.problemsAttempted).toBe(0);
    expect(payload.problemsCorrect).toBe(0);
    expect(payload.completionQuality).toBe(0);
    expect(Number.isNaN(payload.completionQuality)).toBe(false);
    expect(payload.masteryUpdates).toEqual({});
    // only the completion bonus when nothing was attempted
    expect(payload.xpEarned).toBe(5);
  });

  it("awards the perfect-run bonus when every attempted problem is correct", () => {
    const session = baseSession({
      problems: [
        { id: "p1", skill: "addition", attempted: true, correct: true },
        { id: "p2", skill: "addition", attempted: true, correct: true },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(2);
    expect(payload.completionQuality).toBe(1);
    // 2*10 + 5 completion + 20 perfect = 45
    expect(payload.xpEarned).toBe(45);
  });

  it("treats a recorded correctness verdict as an attempt and folds skill-less problems under subject", () => {
    const session = baseSession({
      subject: "reading",
      problems: [
        // no explicit `attempted`, but has a `correct` verdict -> counts as attempted
        { id: "p1", correct: true },
        { id: "p2", correct: false },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    expect(payload.problemsAttempted).toBe(2);
    expect(payload.problemsCorrect).toBe(1);
    // skill-less problems fold under the session subject
    expect(payload.masteryUpdates).toEqual({ reading: 1 / 2 });
  });

  it("derives duration from the earliest event when startedAt is absent", () => {
    const session = baseSession({
      startedAt: undefined,
      events: [
        { at: "2026-06-28T10:03:00.000Z", eventType: "step_advance" },
        { at: "2026-06-28T10:01:00.000Z", eventType: "step_advance" }, // earliest
        { at: "2026-06-28T10:05:00.000Z", eventType: "session_complete" },
      ],
    });
    const payload = summarizeCompletedSession(session, NOW);
    // earliest event 10:01 -> NOW 10:05 = 240s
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
        problems: [{ id: "p1", skill: "addition", attempted: true, correct: true }],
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
