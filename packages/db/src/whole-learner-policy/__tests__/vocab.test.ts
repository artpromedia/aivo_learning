/**
 * The whole-learner vocabulary: the client's names and orderings are the
 * contract (apps/web/src/lib/api/whole-learner-policy.ts), the pack states
 * are the seven IEP states copied verbatim, and the step → topic mapping
 * fails closed on an unlabelled sensitive card.
 */
import { describe, expect, it } from "vitest";
import {
  WHOLE_LEARNER_CONSENT_MODES,
  WHOLE_LEARNER_GRADE_BANDS,
  WHOLE_LEARNER_PACK_LAYERS,
  WHOLE_LEARNER_PACK_STATES,
  WHOLE_LEARNER_POLICY_STATES,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  WHOLE_LEARNER_TOPICS,
  WHOLE_LEARNER_TOPIC_UNKNOWN,
  atLeastAsStrict,
  gradeBandForGradeLevel,
  strictestConsentMode,
  wholeLearnerConsentType,
  wholeLearnerTopicForStep,
  wholeLearnerTopicFromConsentType,
} from "../vocab.js";

describe("whole-learner vocabulary", () => {
  it("matches the client's topics, modes, bands and states exactly", () => {
    expect(WHOLE_LEARNER_SENSITIVE_TOPICS).toEqual([
      "feelings_checkin",
      "mental_health_literacy",
      "human_growth_puberty",
      "relationships_sexual_health",
      "substance_use",
      "personal_safety_abuse_prevention",
    ]);
    expect(WHOLE_LEARNER_TOPICS).toEqual([...WHOLE_LEARNER_SENSITIVE_TOPICS, "nutrition_general"]);
    expect(WHOLE_LEARNER_CONSENT_MODES).toEqual(["notice_opt_out", "parent_opt_in_written", "parent_opt_in_separate", "not_permitted"]);
    expect(WHOLE_LEARNER_GRADE_BANDS).toEqual(["k2", "g35", "g68", "g912"]);
    expect(WHOLE_LEARNER_POLICY_STATES).toEqual(["proposed", "active", "superseded", "revoked", "rejected"]);
    expect(WHOLE_LEARNER_PACK_STATES).toEqual(["draft", "legal_review", "approved", "scheduled", "active", "rolled_back", "retired"]);
    expect(WHOLE_LEARNER_PACK_LAYERS).toEqual(["federal_baseline", "state_required"]);
  });

  it("orders consent modes loosest → strictest, exactly like the client", () => {
    expect(atLeastAsStrict("parent_opt_in_written", "notice_opt_out")).toBe(true);
    expect(atLeastAsStrict("parent_opt_in_written", "parent_opt_in_written")).toBe(true);
    expect(atLeastAsStrict("notice_opt_out", "parent_opt_in_written")).toBe(false);
    expect(atLeastAsStrict("parent_opt_in_separate", "parent_opt_in_written")).toBe(true);
    expect(atLeastAsStrict("parent_opt_in_written", "parent_opt_in_separate")).toBe(false);
    expect(atLeastAsStrict("not_permitted", "parent_opt_in_separate")).toBe(true);
    expect(atLeastAsStrict("parent_opt_in_separate", "not_permitted")).toBe(false);
    expect(strictestConsentMode("notice_opt_out", "parent_opt_in_separate")).toBe("parent_opt_in_separate");
    expect(strictestConsentMode("not_permitted", "notice_opt_out")).toBe("not_permitted");
  });

  it("round-trips consent types", () => {
    expect(wholeLearnerConsentType("substance_use")).toBe("whole_learner.substance_use");
    expect(wholeLearnerTopicFromConsentType("whole_learner.substance_use")).toBe("substance_use");
    expect(wholeLearnerTopicFromConsentType("whole_learner.marketing")).toBeNull();
    expect(wholeLearnerTopicFromConsentType("ai_personalization")).toBeNull();
    expect(wholeLearnerTopicFromConsentType(null)).toBeNull();
  });

  it("maps lesson steps to topics and fails closed on an unlabelled sensitive card", () => {
    expect(wholeLearnerTopicForStep("HAR-CHECK@v1", {})).toBe("feelings_checkin");
    expect(wholeLearnerTopicForStep("VIG-FEEL@v1", null)).toBe("feelings_checkin");
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { sensitivity: "general" })).toBe("nutrition_general");
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { sensitivity: "sensitive", policyTopic: "substance_use" })).toBe("substance_use");
    // A missing sensitivity is sensitive, never general; a missing or unknown policy topic is unknown.
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { policyTopic: "substance_use" })).toBe("substance_use");
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { sensitivity: "sensitive" })).toBe(WHOLE_LEARNER_TOPIC_UNKNOWN);
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { sensitivity: "sensitive", policyTopic: "nutrition_general" })).toBe(WHOLE_LEARNER_TOPIC_UNKNOWN);
    expect(wholeLearnerTopicForStep("VIG-LIT@v1", { sensitivity: "sensitive", policyTopic: "Restricted health topic" })).toBe(WHOLE_LEARNER_TOPIC_UNKNOWN);
    expect(wholeLearnerTopicForStep("HAR-CALM@v1", {})).toBeNull();
    expect(wholeLearnerTopicForStep("MUSE-CRIT@v1", {})).toBeNull();
    expect(wholeLearnerTopicForStep(undefined, {})).toBeNull();
  });

  it("buckets grade levels like learner-ui, with prek2 named k2, and never guesses", () => {
    for (const g of ["PRE_K", "K", "k", "1", "2", 2]) expect(gradeBandForGradeLevel(g)).toBe("k2");
    for (const g of ["3", "4", "5", 5]) expect(gradeBandForGradeLevel(g)).toBe("g35");
    for (const g of ["6", "7", "8"]) expect(gradeBandForGradeLevel(g)).toBe("g68");
    for (const g of ["9", "10", "11", "12", "ADULT", "adult"]) expect(gradeBandForGradeLevel(g)).toBe("g912");
    for (const g of [null, undefined, "", "13", "grade 3", "prek2"]) expect(gradeBandForGradeLevel(g)).toBeNull();
  });
});
