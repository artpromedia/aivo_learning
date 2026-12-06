import { describe, expect, it } from "vitest";
import {
  EVENTS,
  SUPPORT_EVENT_FORBIDDEN_KEYS,
  supportEventPayloadIssues,
  type IepPlanAccommodationsChanged,
  type LearnerAdultAlertRaised,
  type LearnerContentExclusionChanged,
  type LearnerSupportProfileUpdated,
  type LearnerTrialRecorded,
} from "../index.js";

const SUPPORT_EVENT_NAMES = [
  "learner.support_profile.updated",
  "iep.plan.accommodations_changed",
  "learner.adult_alert.raised",
  "learner.trial.recorded",
  "learner.content_exclusion.changed",
] as const;

const occurredAt = "2026-12-05T12:00:00Z";

const profileUpdated: LearnerSupportProfileUpdated = {
  learnerId: "learner-1",
  tenantId: "tenant-1",
  profileRevisionId: "revision-1",
  supportProfileVersion: 1,
  changedSections: ["communication", "access"],
  source: "assessment_synthesis",
  actorId: null,
  actorRole: "system",
  occurredAt,
};

const accommodationsChanged: IepPlanAccommodationsChanged = {
  learnerId: "learner-1",
  tenantId: "tenant-1",
  planId: "plan-1",
  planVersionId: "plan-version-2",
  planType: "section_504",
  change: "activated",
  added: ["chunking", "visual_timer"],
  removed: [],
  unmappedCount: 1,
  occurredAt,
};

const alertRaised: LearnerAdultAlertRaised = {
  alertId: "alert-1",
  learnerId: "learner-1",
  tenantId: "tenant-1",
  reason: "safety_concern",
  urgency: "immediate",
  context: "school_session",
  safetyCategory: "abuse_disclosure",
  deliveredTo: [{ role: "designated_reporter", status: "sent" }],
  occurredAt,
};

const trialRecorded: LearnerTrialRecorded = {
  trialId: "trial-1",
  learnerId: "learner-1",
  tenantId: "tenant-1",
  sessionId: "session-1",
  goalId: "goal-1",
  objectiveId: null,
  skillId: "early.cause_effect.switch_activate",
  taskAnalysisStepId: null,
  promptLevel: "gestural",
  response: "correct",
  setting: "school",
  source: "adult_observation",
  evidenceKind: "observational",
  recordedByRole: "paraprofessional",
  occurredAt,
};

const exclusionChanged: LearnerContentExclusionChanged = {
  learnerId: "learner-1",
  tenantId: "tenant-1",
  topic: "death_and_grief",
  source: "parent",
  change: "set",
  actorId: "user-1",
  actorRole: "parent",
  occurredAt,
};

describe("learner-support events", () => {
  it("registers the five event names in EVENTS", () => {
    const names = new Set<string>(Object.values(EVENTS));
    for (const name of SUPPORT_EVENT_NAMES) expect(names.has(name), name).toBe(true);
    expect(EVENTS.LEARNER_SUPPORT_PROFILE_UPDATED).toBe("learner.support_profile.updated");
    expect(EVENTS.IEP_PLAN_ACCOMMODATIONS_CHANGED).toBe("iep.plan.accommodations_changed");
    expect(EVENTS.LEARNER_ADULT_ALERT_RAISED).toBe("learner.adult_alert.raised");
    expect(EVENTS.LEARNER_TRIAL_RECORDED).toBe("learner.trial.recorded");
    expect(EVENTS.LEARNER_CONTENT_EXCLUSION_CHANGED).toBe("learner.content_exclusion.changed");
  });

  it("keeps every event name unique", () => {
    const values = Object.values(EVENTS);
    expect(new Set(values).size).toBe(values.length);
  });

  it("the typed payloads carry ids and codes only", () => {
    for (const payload of [profileUpdated, accommodationsChanged, alertRaised, trialRecorded, exclusionChanged]) {
      expect(supportEventPayloadIssues(payload)).toEqual([]);
    }
  });

  it("finds a child's words or a diagnosis at any depth", () => {
    expect(supportEventPayloadIssues({ ...alertRaised, excerpt: "..." })).toEqual(["excerpt"]);
    expect(supportEventPayloadIssues({ ...alertRaised, context: { transcript: "..." } })).toEqual(["context.transcript"]);
    expect(supportEventPayloadIssues({ ...profileUpdated, details: [{ diagnosis: "x" }] })).toEqual(["details[0].diagnosis"]);
    for (const key of SUPPORT_EVENT_FORBIDDEN_KEYS) {
      expect(supportEventPayloadIssues({ [key]: "x" })).toEqual([key]);
    }
  });

  it("never throws on odd input", () => {
    expect(supportEventPayloadIssues(null)).toEqual([]);
    expect(supportEventPayloadIssues("text")).toEqual([]);
    expect(supportEventPayloadIssues(42)).toEqual([]);
  });
});
