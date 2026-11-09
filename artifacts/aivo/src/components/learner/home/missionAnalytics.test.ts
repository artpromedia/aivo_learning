/**
 * Every learner event this slice (D0 client wiring + D2 mission) emits, run
 * through the real closed validator.
 *
 * Batch rejection is TOTAL, so one malformed prop from the home would take
 * every co-batched event down with it. This suite is the deploy guard: if a
 * name or a prop value here stops validating, the home stops reporting.
 */
import { describe, it, expect } from "vitest";
import {
  LEARNER_ANALYTICS_SCHEMA_VERSION,
  validateLearnerEventBatch,
  type LearnerAnalyticsEvent,
} from "@/lib/learner-analytics";
import { MISSION_KIND_EVENT_ID } from "./MissionCard";

function event(name: string, props: Record<string, string | number>): LearnerAnalyticsEvent {
  return {
    name: name as LearnerAnalyticsEvent["name"],
    at: new Date().toISOString(),
    idempotencyKey: "abcdefgh12345678",
    props,
  };
}

const EMITTED: LearnerAnalyticsEvent[] = [
  // Mission card and home (D2)
  event("mission_shown", { state: "ready", kind: "continue", mode: "standard" }),
  event("mission_shown", { state: "resume", kind: "continue", mode: "safe_unknown" }),
  event("mission_shown", { state: "empty", kind: "choose_tutor", mode: "supported" }),
  event("mission_shown", { state: "stale", kind: "continue", mode: "standard" }),
  event("mission_shown", { state: "offline", kind: "homework_first", mode: "standard" }),
  event("mission_resumed", { kind: "continue", tutor: "nova" }),
  event("why_expanded", { why: "resume_saved", kind: "continue" }),
  // Presentation resolution (D0)
  event("profile_resolution", { state: "known", mode: "standard", band: "g35" }),
  event("profile_resolution", { state: "cached_safe", mode: "low_verbal", band: "g68" }),
  event("profile_resolution", { state: "safe_unknown", mode: "safe_unknown", band: "g35" }),
  event("safe_unknown_entered", { state: "safe_unknown", mode: "safe_unknown" }),
  event("safe_unknown_entered", { state: "unavailable", mode: "safe_unknown" }),
  event("safe_unknown_recovered", { state: "safe_unknown", mode: "standard" }),
  event("profile_read_failed", { reason: "network" }),
  event("profile_read_failed", { reason: "forbidden" }),
  event("profile_read_failed", { reason: "not_found" }),
  event("profile_read_failed", { reason: "unauthorized" }),
  event("profile_read_failed", { reason: "server" }),
  event("profile_read_failed", { reason: "parse" }),
  event("profile_read_failed", { reason: "unavailable" }),
  event("profile_read_failed", { reason: "unknown" }),
];

describe("the learner events the home emits", () => {
  it("all validate against the closed contract in one batch", () => {
    const result = validateLearnerEventBatch({
      schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
      surface: "web",
      events: EMITTED.slice(0, 25),
    });
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("maps every mission rung to a value the contract accepts", () => {
    for (const id of Object.values(MISSION_KIND_EVENT_ID)) {
      const result = validateLearnerEventBatch({
        schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
        surface: "web",
        events: [event("mission_shown", { state: "ready", kind: id, mode: "standard" })],
      });
      expect(result.problems).toEqual([]);
    }
  });

  it("would refuse a why key sent in the wire's camelCase form", () => {
    // The MissionDTO why keys are camelCase; the analytics plane only accepts
    // bounded lowercase identifiers, which is why the card maps them.
    const result = validateLearnerEventBatch({
      schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
      surface: "web",
      events: [event("why_expanded", { why: "resumeSaved", kind: "continue" })],
    });
    expect(result.ok).toBe(false);
  });
});
