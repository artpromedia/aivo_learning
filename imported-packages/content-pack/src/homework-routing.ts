import {
  getDomainExperienceCapability,
  type CanonicalSubject,
  type DomainExperienceCapability,
} from "./domain-capabilities.js";

export type HomeworkRouteUnavailableReason =
  | "CLASSIFICATION_REQUIRED"
  | "CLASS_CONTEXT_REQUIRED"
  | "CAPABILITY_UNAVAILABLE"
  | "ANSWER_DUMPING_BLOCKED";

export interface HomeworkRoutingInput {
  captureArtifactRef: string;
  /** Supplied by the governed classification service, never guessed here. */
  classifiedSubject?: CanonicalSubject;
  identifiedSkillRef?: string;
  classContextRef?: string;
  requestedBehavior: "GUIDE" | "REVEAL_ANSWER";
}

export type HomeworkRoutingDecision =
  | {
      status: "ROUTED";
      subject: CanonicalSubject;
      capability: DomainExperienceCapability;
      captureArtifactRef: string;
      skillRef: string;
      classContextRef: string;
      guidancePolicy: "SCAFFOLD_WITHOUT_ANSWER_DUMPING";
      evidenceSubject: CanonicalSubject;
    }
  | { status: "UNAVAILABLE"; reason: HomeworkRouteUnavailableReason };

/**
 * Product-plane portion of capture → classify → context → tutor routing.
 * Classification and class-context retrieval remain governed core operations;
 * this function never guesses either and never reveals a final answer.
 */
export function routeHomework(
  input: HomeworkRoutingInput,
): HomeworkRoutingDecision {
  if (input.requestedBehavior === "REVEAL_ANSWER") {
    return { status: "UNAVAILABLE", reason: "ANSWER_DUMPING_BLOCKED" };
  }
  if (!input.classifiedSubject || !input.identifiedSkillRef) {
    return { status: "UNAVAILABLE", reason: "CLASSIFICATION_REQUIRED" };
  }
  if (!input.classContextRef) {
    return { status: "UNAVAILABLE", reason: "CLASS_CONTEXT_REQUIRED" };
  }
  const capability = getDomainExperienceCapabilityForSubject(
    input.classifiedSubject,
  );
  if (!capability) {
    return { status: "UNAVAILABLE", reason: "CAPABILITY_UNAVAILABLE" };
  }
  return {
    status: "ROUTED",
    subject: input.classifiedSubject,
    capability,
    captureArtifactRef: input.captureArtifactRef,
    skillRef: input.identifiedSkillRef,
    classContextRef: input.classContextRef,
    guidancePolicy: "SCAFFOLD_WITHOUT_ANSWER_DUMPING",
    evidenceSubject: input.classifiedSubject,
  };
}

function getDomainExperienceCapabilityForSubject(
  subject: CanonicalSubject,
): DomainExperienceCapability | undefined {
  const tutorBySubject: Record<
    CanonicalSubject,
    DomainExperienceCapability["tutor"]
  > = {
    math: "nova",
    reading: "sage",
    writing: "sage",
    science: "spark",
    "social-studies": "chrono",
    coding: "pixel",
    speech: "echo",
    social: "harmony",
    geography: "atlas",
    music: "cadence",
    "physical-education": "vigor",
    "world-languages": "lingua",
    engineering: "forge",
    "executive-function": "compass",
    life: "compass",
    art: "muse",
  };
  return getDomainExperienceCapability(tutorBySubject[subject], subject);
}
