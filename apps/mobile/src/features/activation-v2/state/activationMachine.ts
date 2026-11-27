/**
 * Activation v2 state machine (design: A1 §3). Pure + alias-free so it runs
 * under `node --experimental-strip-types --test`, same as onboardingProgress.
 * The reducer is the ONLY place activation step order lives; screens render
 * state, they never decide sequence. Consent gate invariant: no event that
 * writes learner data is accepted while `consent.coppaVersion` is null.
 */

export const ACTIVATION_STEPS = [
  "welcome",
  "auth", // delegated to existing ClerkAuth surfaces; terminal events arrive here
  "authority",
  "coppa",
  "aiDisclosure",
  "receipt",
  "learnerBasics", // C1 basics · C2 priorities · C3 sensory (substep)
  "snapshot", // C4 ×6 (questionIndex)
  "preview",
  "plan", // scope decision: directly after preview; Free = one action
  "handoff", // E1 parent start → E2 intro → E3 activity → E4 gate → E5 recap
  "home",
] as const;
export type ActivationStep = (typeof ACTIVATION_STEPS)[number];

export type BasicsSubstep = "basics" | "priorities" | "sensory";
export type HandoffPhase = "parentStart" | "learnerIntro" | "activity" | "gate" | "recap";
export type PreviewStatus = "idle" | "generating" | "ready" | "delayed" | "failed";
export type PlanStatus =
  | "loading"
  | "choice"
  | "confirmingFree"
  | "purchasePending"
  | "purchaseFailed"
  | "storeUnavailable"
  | "confirmed";

export interface ConsentState {
  authority: "parent" | "caregiver" | "professional" | null;
  /** Version string recorded by the server grant — null means NO consent. */
  coppaVersion: string | null;
  /** Third-party AI processing. Off by default; decline = first-party only. */
  aiProcessingAllowed: boolean;
  receiptId: string | null;
}

export interface ActivationState {
  step: ActivationStep;
  substep: BasicsSubstep;
  questionIndex: number; // 0..5
  handoffPhase: HandoffPhase;
  previewStatus: PreviewStatus;
  planStatus: PlanStatus;
  consent: ConsentState;
  learnerId: string | null;
  /** Set when the server matched an existing learner at basics submit (G2). */
  duplicateOf: string | null;
  offline: boolean;
  /** Consent version drift detected mid-flow (G1) — blocks learner writes. */
  consentStale: boolean;
}

export const initialActivationState: ActivationState = {
  step: "welcome",
  substep: "basics",
  questionIndex: 0,
  handoffPhase: "parentStart",
  previewStatus: "idle",
  planStatus: "loading",
  consent: { authority: null, coppaVersion: null, aiProcessingAllowed: false, receiptId: null },
  learnerId: null,
  duplicateOf: null,
  offline: false,
  consentStale: false,
};

export type ActivationEvent =
  | { type: "GET_STARTED" }
  | { type: "AUTH_SIGNED_IN" }
  | { type: "AUTHORITY_CONFIRMED"; authority: NonNullable<ConsentState["authority"]> }
  | { type: "COPPA_GRANTED"; version: string; receiptId: string }
  | { type: "COPPA_DECLINED" }
  | { type: "AI_DECIDED"; allowed: boolean }
  | { type: "RECEIPT_ACKNOWLEDGED" }
  | { type: "BASICS_SUBMITTED"; learnerId: string }
  | { type: "DUPLICATE_FOUND"; existingLearnerId: string }
  | { type: "DUPLICATE_RESOLVED"; useExisting: boolean }
  | { type: "SUBSTEP_DONE" }
  | { type: "ANSWER_SAVED" }
  | { type: "SNAPSHOT_DONE" }
  | { type: "PREVIEW_STATUS"; status: PreviewStatus }
  | { type: "PREVIEW_CONTINUE" }
  | { type: "PLAN_STATUS"; status: PlanStatus }
  | { type: "PLAN_RESOLVED" } // free confirmed OR purchase confirmed OR unavailable-fallback
  | { type: "HANDOFF_ADVANCE" }
  | { type: "HANDOFF_SKIPPED" } // "Do this later" → home; recap stays honest-empty
  | { type: "GATE_PASSED" }
  | { type: "GATE_FAILED" } // fails CLOSED: back to the learner-safe intro, never parent content
  | { type: "RECAP_DONE" }
  | { type: "OFFLINE"; offline: boolean }
  | { type: "CONSENT_VERSION_CHANGED" }
  | { type: "CONSENT_REAFFIRMED"; version: string; receiptId: string };

/** Steps whose primary action WRITES learner data — gated on consent. */
const LEARNER_WRITE_STEPS: ReadonlySet<ActivationStep> = new Set([
  "learnerBasics",
  "snapshot",
  "preview",
  "handoff",
]);

export function activationReducer(s: ActivationState, e: ActivationEvent): ActivationState {
  // Global guards first — they apply from any step.
  if (e.type === "OFFLINE") return { ...s, offline: e.offline };
  if (e.type === "CONSENT_VERSION_CHANGED") return { ...s, consentStale: true };
  if (e.type === "CONSENT_REAFFIRMED")
    return {
      ...s,
      consentStale: false,
      consent: { ...s.consent, coppaVersion: e.version, receiptId: e.receiptId },
    };
  // Consent gate: while stale or missing, no learner-write step may advance.
  if (s.consentStale && LEARNER_WRITE_STEPS.has(s.step)) return s;

  switch (s.step) {
    case "welcome":
      return e.type === "GET_STARTED" ? { ...s, step: "auth" } : s;
    case "auth":
      return e.type === "AUTH_SIGNED_IN" ? { ...s, step: "authority" } : s;
    case "authority":
      return e.type === "AUTHORITY_CONFIRMED"
        ? { ...s, step: "coppa", consent: { ...s.consent, authority: e.authority } }
        : s;
    case "coppa":
      if (e.type === "COPPA_GRANTED")
        return {
          ...s,
          step: "aiDisclosure",
          consent: { ...s.consent, coppaVersion: e.version, receiptId: e.receiptId },
        };
      if (e.type === "COPPA_DECLINED") return { ...s, step: "welcome" }; // exit; nothing stored
      return s;
    case "aiDisclosure":
      return e.type === "AI_DECIDED"
        ? { ...s, step: "receipt", consent: { ...s.consent, aiProcessingAllowed: e.allowed } }
        : s;
    case "receipt":
      return e.type === "RECEIPT_ACKNOWLEDGED" ? { ...s, step: "learnerBasics" } : s;
    case "learnerBasics": {
      if (s.consent.coppaVersion == null) return s; // invariant: never without consent
      if (e.type === "DUPLICATE_FOUND") return { ...s, duplicateOf: e.existingLearnerId };
      if (e.type === "DUPLICATE_RESOLVED")
        return {
          ...s,
          duplicateOf: null,
          learnerId: e.useExisting ? s.duplicateOf : s.learnerId,
        };
      if (e.type === "BASICS_SUBMITTED" && s.substep === "basics")
        return { ...s, learnerId: e.learnerId, step: "preview", previewStatus: "generating" };
      if (e.type === "SUBSTEP_DONE")
        return s.substep === "priorities"
          ? { ...s, substep: "sensory" }
          : s.substep === "sensory"
            ? { ...s, step: "snapshot", questionIndex: 0 }
            : s;
      return s;
    }
    case "snapshot": {
      if (s.consent.coppaVersion == null) return s;
      if (e.type === "ANSWER_SAVED")
        return { ...s, questionIndex: Math.min(s.questionIndex + 1, 5) };
      if (e.type === "SNAPSHOT_DONE")
        return { ...s, step: "preview", previewStatus: "generating" };
      return s;
    }
    case "preview": {
      if (e.type === "PREVIEW_STATUS") return { ...s, previewStatus: e.status };
      if (e.type === "PREVIEW_CONTINUE" && (s.previewStatus === "ready" || s.previewStatus === "delayed" || s.previewStatus === "failed"))
        return { ...s, step: "plan", planStatus: "loading" };
      return s;
    }
    case "plan": {
      if (e.type === "PLAN_STATUS") return { ...s, planStatus: e.status };
      if (e.type === "PLAN_RESOLVED") return { ...s, step: "handoff", handoffPhase: "parentStart" };
      return s;
    }
    case "handoff": {
      if (e.type === "HANDOFF_SKIPPED") return { ...s, step: "home" };
      if (e.type === "HANDOFF_ADVANCE") {
        const order: HandoffPhase[] = ["parentStart", "learnerIntro", "activity", "gate", "recap"];
        const i = order.indexOf(s.handoffPhase);
        return i < order.length - 1 ? { ...s, handoffPhase: order[i + 1] } : s;
      }
      if (e.type === "GATE_PASSED" && s.handoffPhase === "gate")
        return { ...s, handoffPhase: "recap" };
      if (e.type === "GATE_FAILED" && s.handoffPhase === "gate")
        // Fail CLOSED to learner mode (design E4): whoever failed the adult
        // gate stays on the learner-safe surface; the recap and every parent
        // surface stay behind the gate.
        return { ...s, handoffPhase: "learnerIntro" };
      if (e.type === "RECAP_DONE" && s.handoffPhase === "recap") return { ...s, step: "home" };
      return s;
    }
    case "home":
      return s;
    default:
      return s;
  }
}

/** True when the step's screen may transmit learner data (consent gate met). */
export function canWriteLearnerData(s: ActivationState): boolean {
  return s.consent.coppaVersion != null && !s.consentStale;
}
