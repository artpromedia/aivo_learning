/**
 * Deterministic adaptive action policy (Child-Profile Adaptive Teaching
 * pack, Oct 2026 — findings A06, prompts B5/R4, journeys J4/J5).
 *
 * Every meaningful learner signal — a help control, a wrong or missing
 * answer, an input failure, "I understand" — maps to ONE typed teaching
 * action through this policy. The LLM never chooses the action, never sets
 * mastery, never removes an accommodation and never invents a tool: it may
 * only write words inside the action resolved here.
 *
 * Distinctions the policy keeps on every decision (the server persists
 * them; the client renders them):
 *
 *   - ACCESS vs INSTRUCTIONAL support. Read-aloud, a break, or switching to
 *     a different response method is ACCESS — it never charges a hint and
 *     never turns an independent response into a supported one. Breaking a
 *     task down, a worked example, "try with me" are INSTRUCTIONAL support —
 *     the evidence they touch is supported, never independent.
 *   - ANSWER EXPOSURE. An action that models the answer (worked example on
 *     the current item, try-with-me) marks the item exposed: it can no
 *     longer serve as an independent check; a fresh item is required.
 *   - STRUCTURAL vs IN-PLACE. A structural action changes the lesson plan
 *     (new segment / inserted steps / prerequisite branch) and MUST persist
 *     a new, versioned plan revision. A repeated "explain another way" may
 *     not return the same text again: after the stored alternate has been
 *     used the policy escalates to a different representation or to the
 *     prerequisite frontier, structurally.
 *   - UNCERTAIN CAUSE. A timeout, a failed microphone or recognition error,
 *     or an ambiguous answer is NOT evidence of low ability: the policy
 *     offers a different permissible response method or a clarification and
 *     records the cause as uncertain.
 *   - BOUNDED WORK. Reteaches per item and per session are bounded; at the
 *     bound the policy offers a pause or authorized adult help — it never
 *     recurses forever or keeps lowering a level.
 *
 * Pure and deterministic.
 */

export const ADAPTIVE_ACTION_POLICY_VERSION = "adaptive-action-policy/1" as const;

/** What the learner did or what the runtime observed. */
export const LEARNER_SIGNALS = [
  "explain_another_way",
  "explain_again",
  "break_it_down",
  "show_me",
  "read_aloud",
  "try_with_me",
  "ready_to_try",
  "need_break",
  "term_unclear",
  "says_understands",
  "incorrect_attempt",
  "no_response_timeout",
  "input_failure",
] as const;
export type LearnerSignal = (typeof LEARNER_SIGNALS)[number];

export const ADAPTIVE_ACTION_KINDS = [
  "continue",
  "clarify_term",
  "alternate_explanation",
  "smaller_chunks",
  "concrete_example",
  "diagram_model",
  "worked_example",
  "guided_practice",
  "response_mode_change",
  "access_read_aloud",
  "targeted_prerequisite",
  "independent_check",
  "pause",
  "adult_help",
] as const;
export type AdaptiveActionKind = (typeof ADAPTIVE_ACTION_KINDS)[number];

/** Instructional representations the policy rotates through (never repeats a failed one). */
export const REPRESENTATION_LADDER = [
  "alternate_explanation",
  "concrete_example",
  "diagram_model",
  "smaller_chunks",
  "worked_example",
] as const satisfies readonly AdaptiveActionKind[];
export type RepresentationAction = (typeof REPRESENTATION_LADDER)[number];

export type SupportClass = "access" | "instructional" | "none";

/** How the action affects the evidence status of the current item. */
export type EvidenceEffect =
  /** No change: an independent response stays independent. */
  | "none"
  /** Access only — explicitly NOT a hint; independence preserved. */
  | "access_only"
  /** The item's evidence becomes supported (teaching support was given). */
  | "supported"
  /** Cause is unclear: the attempt is recorded with uncertainty, not as a miss. */
  | "uncertain";

export interface AdaptiveActionPolicyLimits {
  version: string;
  /** Structural reteaches allowed on one item before pause/adult help is offered. */
  maxReteachesPerItem: number;
  /** Structural reteaches allowed in one session. */
  maxReteachesPerSession: number;
  /** Consecutive incorrect attempts on an item before the policy changes instruction. */
  incorrectBeforeReteach: number;
}

export const ADAPTIVE_ACTION_LIMITS: AdaptiveActionPolicyLimits = Object.freeze({
  version: "adaptive-action-limits/1",
  maxReteachesPerItem: 3,
  maxReteachesPerSession: 8,
  incorrectBeforeReteach: 2,
});

/** What the current step can actually offer (authored/reviewed content only). */
export interface StepAffordances {
  /** A reviewed alternate explanation exists for this step. */
  hasAlternateExplanation: boolean;
  hasConcreteExample: boolean;
  hasDiagram: boolean;
  /** The teaching content can be split into smaller chunks. */
  hasChunks: boolean;
  hasWorkedExample: boolean;
  /** A guided ("we do") variant can be composed. */
  canGuide: boolean;
  /** Read-aloud of the exact current content is available. */
  canReadAloud: boolean;
  /** Glossary terms defined for this step (term → plain definition exists). */
  glossaryTerms: readonly string[];
  /** Permissible response methods other than the current one. */
  alternateResponseMethods: readonly string[];
  /** A fresh (never-exposed) independent item is available for a check. */
  hasFreshIndependentItem: boolean;
  /** The step is itself an independent check item. */
  isCheck: boolean;
}

/** Strategies already applied to this item this session, with outcomes. */
export interface ItemStrategyHistory {
  /** Representations already shown for this item (in order). */
  representationsTried: readonly RepresentationAction[];
  /** Representations the learner explicitly said did not help (asked again after). */
  representationsNotHelpful: readonly RepresentationAction[];
  /** Structural reteaches on this item. */
  reteachesOnItem: number;
  /** Structural reteaches in the session. */
  reteachesInSession: number;
  /** Consecutive incorrect attempts on this item. */
  consecutiveIncorrect: number;
  /** The current item's answer was modelled/revealed already. */
  answerExposed: boolean;
}

export interface AdaptiveActionInput {
  signal: LearnerSignal;
  /** For term_unclear: the term the learner asked about. */
  term?: string | null;
  /** For incorrect_attempt: a misconception the scorer tagged, when any. */
  misconceptionId?: string | null;
  step: StepAffordances;
  history: ItemStrategyHistory;
  /** A prerequisite frontier item is available to teach (from the walk). */
  prerequisiteAvailable: boolean;
  /** Accommodations that must never be faded (they stay on regardless of action). */
  requiredAccommodations?: readonly string[];
  limits?: AdaptiveActionPolicyLimits;
}

export interface AdaptiveActionDecision {
  policyVersion: typeof ADAPTIVE_ACTION_POLICY_VERSION;
  limitsVersion: string;
  signal: LearnerSignal;
  action: AdaptiveActionKind;
  supportClass: SupportClass;
  /** Charges one rung of the hint ladder (instructional support only). */
  chargesHint: boolean;
  /** Requires a new, persisted, versioned plan revision. */
  structural: boolean;
  /** The current item's answer becomes exposed by this action. */
  exposesAnswer: boolean;
  evidenceEffect: EvidenceEffect;
  /** Accommodations that remain in force through this action (never faded). */
  preservedAccommodations: string[];
  /** Stable machine reason codes. */
  reasonCodes: string[];
  /** Short learner-safe line (no grade labels, no deficit wording). */
  learnerMessage: string;
  /** Adult-facing explanation of what changed and why. */
  adultExplanation: string;
}

const LEARNER_COPY: Record<AdaptiveActionKind, string> = {
  continue: "Let's keep going.",
  clarify_term: "Let's make sure that word makes sense first.",
  alternate_explanation: "Here's another way to think about it.",
  smaller_chunks: "Let's take this one small piece at a time.",
  concrete_example: "Let's look at a real example.",
  diagram_model: "Let's look at a picture of it.",
  worked_example: "Watch how this one is done, step by step.",
  guided_practice: "Let's try one together.",
  response_mode_change: "You can answer a different way if that's easier.",
  access_read_aloud: "I'll read it to you.",
  targeted_prerequisite: "Let's build one idea that will help with this.",
  independent_check: "Your turn — show what you know.",
  pause: "Let's take a break. Your place is saved.",
  adult_help: "Let's ask a grown-up to help with this part. Your place is saved.",
};

/** Whether the step can actually deliver a representation. */
function available(rep: RepresentationAction, step: StepAffordances): boolean {
  switch (rep) {
    case "alternate_explanation":
      return step.hasAlternateExplanation;
    case "concrete_example":
      return step.hasConcreteExample;
    case "diagram_model":
      return step.hasDiagram;
    case "smaller_chunks":
      return step.hasChunks;
    case "worked_example":
      return step.hasWorkedExample;
  }
}

/** The first available representation not yet tried and not marked unhelpful. */
function nextRepresentation(
  step: StepAffordances,
  history: ItemStrategyHistory,
  preferred: readonly RepresentationAction[] = REPRESENTATION_LADDER,
): RepresentationAction | null {
  const tried = new Set<RepresentationAction>([...history.representationsTried, ...history.representationsNotHelpful]);
  return preferred.find((r) => available(r, step) && !tried.has(r)) ?? null;
}

export function decideAdaptiveAction(input: AdaptiveActionInput): AdaptiveActionDecision {
  const limits = input.limits ?? ADAPTIVE_ACTION_LIMITS;
  const { step, history, signal } = input;
  const reasons: string[] = [];
  const preserved = [...(input.requiredAccommodations ?? [])].sort();

  const decision = (
    action: AdaptiveActionKind,
    opts: {
      supportClass: SupportClass;
      structural?: boolean;
      chargesHint?: boolean;
      exposesAnswer?: boolean;
      evidenceEffect: EvidenceEffect;
      adult: string;
    },
  ): AdaptiveActionDecision => ({
    policyVersion: ADAPTIVE_ACTION_POLICY_VERSION,
    limitsVersion: limits.version,
    signal,
    action,
    supportClass: opts.supportClass,
    chargesHint: opts.chargesHint ?? false,
    structural: opts.structural ?? false,
    exposesAnswer: opts.exposesAnswer ?? false,
    evidenceEffect: opts.evidenceEffect,
    preservedAccommodations: preserved,
    reasonCodes: reasons,
    learnerMessage: LEARNER_COPY[action],
    adultExplanation: opts.adult,
  });

  const atItemBound = history.reteachesOnItem >= limits.maxReteachesPerItem;
  const atSessionBound = history.reteachesInSession >= limits.maxReteachesPerSession;

  /** Structural reteach: the next untried representation, else the prerequisite, else stop. */
  const reteach = (preferred?: readonly RepresentationAction[]): AdaptiveActionDecision => {
    if (atItemBound || atSessionBound) {
      reasons.push(atSessionBound ? "session-reteach-bound" : "item-reteach-bound");
      return decision("adult_help", {
        supportClass: "none",
        evidenceEffect: "none",
        adult: `Retaught this item ${history.reteachesOnItem} time(s) (${history.reteachesInSession} this session) without progress; the bounded-work policy (${limits.version}) stops further reteaching and offers a pause or authorized adult help. No level was lowered.`,
      });
    }
    const rep = nextRepresentation(step, history, preferred);
    if (rep) {
      reasons.push(`representation:${rep}`);
      const exposes = rep === "worked_example" && step.isCheck;
      if (exposes) reasons.push("answer-exposed");
      return decision(rep, {
        supportClass: "instructional",
        structural: true,
        chargesHint: true,
        exposesAnswer: exposes,
        evidenceEffect: "supported",
        adult: `Changed the representation to ${rep.replace(/_/g, " ")} (not repeated: already tried ${history.representationsTried.join(", ") || "none"}). Responses on this item now count as supported, not independent.`,
      });
    }
    if (input.prerequisiteAvailable) {
      reasons.push("representations-exhausted", "prerequisite-branch");
      return decision("targeted_prerequisite", {
        supportClass: "instructional",
        structural: true,
        evidenceEffect: "supported",
        adult: "Every reviewed representation for this item was tried; the lesson branches to the next missing building block from the prerequisite frontier, then returns to this goal.",
      });
    }
    reasons.push("representations-exhausted", "no-prerequisite-available");
    return decision("adult_help", {
      supportClass: "none",
      evidenceEffect: "none",
      adult: "No further reviewed representation or prerequisite content is available for this item; offering a pause or authorized adult help rather than repeating the same explanation.",
    });
  };

  switch (signal) {
    case "read_aloud":
      reasons.push("access-not-hint");
      return decision(step.canReadAloud ? "access_read_aloud" : "response_mode_change", {
        supportClass: "access",
        evidenceEffect: "access_only",
        adult: step.canReadAloud
          ? "Read the exact current content aloud. This is an access support: it is not a hint and does not make the response supported."
          : "Read-aloud is unavailable for this content; offered another permissible way to take in and answer the item instead.",
      });

    case "need_break":
      reasons.push("learner-requested-break");
      return decision("pause", {
        supportClass: "access",
        evidenceEffect: "none",
        adult: "The learner asked for a break; the plan cursor and return path are saved.",
      });

    case "input_failure":
      reasons.push("input-failure-not-ability");
      return decision("response_mode_change", {
        supportClass: "access",
        evidenceEffect: "uncertain",
        adult: `The response could not be captured (microphone or recognition failure). This is not evidence about knowledge; offered ${step.alternateResponseMethods.length > 0 ? step.alternateResponseMethods.join(" / ") : "another permissible response method"}.`,
      });

    case "no_response_timeout":
      reasons.push("timeout-not-ability");
      if (step.alternateResponseMethods.length > 0) {
        return decision("response_mode_change", {
          supportClass: "access",
          evidenceEffect: "uncertain",
          adult: "No response arrived in time. A delay is not proof of low ability; offered a different response method and recorded the cause as uncertain.",
        });
      }
      return decision("clarify_term", {
        supportClass: "instructional",
        evidenceEffect: "uncertain",
        adult: "No response arrived in time and no other response method is available; restated the question more simply and recorded the cause as uncertain.",
      });

    case "term_unclear":
      reasons.push("vocabulary-not-concept");
      return decision("clarify_term", {
        supportClass: "instructional",
        evidenceEffect: "none",
        adult: `Defined ${input.term ? `“${input.term}”` : "the unfamiliar word"} in plain language. A vocabulary question is not a concept gap; the science placement is unchanged.`,
      });

    case "explain_again":
    case "explain_another_way": {
      // The first request may use a reviewed alternate (in place); asking
      // AGAIN means it did not help — the next action is structural and
      // must not repeat a representation already shown.
      const firstAsk = history.representationsTried.length === 0;
      if (firstAsk && step.hasAlternateExplanation && !atItemBound) {
        reasons.push("reviewed-alternate");
        return decision("alternate_explanation", {
          supportClass: "instructional",
          chargesHint: true,
          evidenceEffect: "supported",
          adult: "Showed the reviewed alternate explanation for this item.",
        });
      }
      reasons.push(firstAsk ? "no-reviewed-alternate" : "previous-explanation-not-helpful");
      return reteach();
    }

    case "break_it_down":
      return reteach(["smaller_chunks", "worked_example", "concrete_example", "diagram_model", "alternate_explanation"]);

    case "show_me":
      return reteach(["diagram_model", "concrete_example", "worked_example", "alternate_explanation", "smaller_chunks"]);

    case "try_with_me":
      if (!step.canGuide) {
        reasons.push("guided-unavailable");
        return reteach(["worked_example", "smaller_chunks"]);
      }
      reasons.push("guided-practice", ...(step.isCheck ? ["answer-exposed"] : []));
      return decision("guided_practice", {
        supportClass: "instructional",
        structural: true,
        chargesHint: true,
        exposesAnswer: step.isCheck,
        evidenceEffect: "supported",
        adult: "Worked the item together with the learner. The result counts as supported practice; an independent check needs a fresh item.",
      });

    case "ready_to_try":
    case "says_understands":
      // "Yes, I understand" is a request to be checked, never evidence.
      if (history.answerExposed || !step.hasFreshIndependentItem) {
        reasons.push(history.answerExposed ? "item-answer-exposed" : "no-fresh-item");
        if (step.hasFreshIndependentItem) {
          return decision("independent_check", {
            supportClass: "none",
            structural: true,
            evidenceEffect: "none",
            adult: "The current item's answer was already shown, so the check uses a fresh item rather than the exposed one.",
          });
        }
        return decision("continue", {
          supportClass: "none",
          evidenceEffect: "none",
          adult: "No fresh independent item is available; the lesson continues and the claim of understanding is not recorded as mastery.",
        });
      }
      reasons.push("self-report-is-not-evidence");
      return decision("independent_check", {
        supportClass: "none",
        evidenceEffect: "none",
        adult: "The learner said they were ready; an independent, never-exposed item checks it. Saying “I understand” is not itself evidence.",
      });

    case "incorrect_attempt": {
      if (history.consecutiveIncorrect + 1 < limits.incorrectBeforeReteach) {
        reasons.push("retry-allowed");
        return decision("continue", {
          supportClass: "none",
          evidenceEffect: "none",
          adult: "First miss on this item: a fair retry before the instruction changes.",
        });
      }
      if (input.misconceptionId) {
        reasons.push(`misconception:${input.misconceptionId}`);
        // A named misconception wants a CONTRAST: a picture/model first.
        return reteach(["diagram_model", "concrete_example", "alternate_explanation", "smaller_chunks", "worked_example"]);
      }
      reasons.push("repeated-incorrect");
      return reteach();
    }
  }
}
