/**
 * Teaching act record (`teaching-act/1`).
 *
 * A structured, content-free statement of what ONE tutor turn did, so the
 * teaching act is observable instead of inferred. It answers, per turn:
 * which objective or prerequisite the turn was scoped to, what kind of
 * content (if any) reached the server boundary, what response it asked for,
 * which supports the boundary enforced, what stage of the task it belongs
 * to, what the next decision was, and which model (if any) produced it.
 *
 * The rule this type exists to hold: **an action is not teaching.** A
 * proposed action, a tool result, a grade label in a prompt, a generic
 * reply or an empty animation never completes a teaching assertion.
 *
 *   - `delivery` records how far the content got. The agent path can
 *     establish `validated` (it passed the output boundary) and `served`
 *     (it was returned to the client). It cannot establish `acknowledged`:
 *     only a client render or response receipt can.
 *   - `teachingCredit` is `none` for every act this module classifies. Credit
 *     is conferred elsewhere, by reviewed evidence of the learner's own
 *     response — never by the model's choice of action, and never by a
 *     model verdict alone.
 *   - `freshOwnedInference` is true only for a fresh inference the gateway
 *     attributed to an Aivo-owned artifact. Cached, hosted and deterministic
 *     results are each recorded as what they are and cannot count toward
 *     owned-model acceptance.
 *
 * Pure and zero-dependency.
 */

import type { TeachingContractReceiptView } from "./teaching-contract.js";

export const TEACHING_ACT_VERSION = "teaching-act/1" as const;

/** Where in the task the turn sits. */
export const TEACHING_TASK_STAGES = [
  "explanation",
  "worked_example",
  "guided_attempt",
  "independent_challenge",
  "misconception_reteach",
  "recheck",
  "delayed_transfer",
  "regulation",
  "transition",
  "none",
] as const;
export type TeachingTaskStage = (typeof TEACHING_TASK_STAGES)[number];

/** What kind of content the turn put forward. */
export const TEACHING_CONTENT_CLASSES = [
  /** Model-written learner-visible text (explanation, scaffold, reteach). */
  "model_text",
  /** A registered interactive surface the model selected and parameterized. */
  "model_selected_surface",
  /** A change of presentation channel for the same prepared content. */
  "modality_change",
  /** A pause or an early end: regulation, not instruction. */
  "regulation",
  /** Moving to the next prepared beat. The beat teaches; the turn does not. */
  "progression",
  /** Nothing reached the learner from this turn. */
  "none",
] as const;
export type TeachingContentClass = (typeof TEACHING_CONTENT_CLASSES)[number];

/** How far the turn's content got. `acknowledged` is never set here. */
export const TEACHING_DELIVERY_STATES = ["none", "validated", "served", "acknowledged"] as const;
export type TeachingDeliveryState = (typeof TEACHING_DELIVERY_STATES)[number];

/** What produced the turn's decision. */
export const TEACHING_ACT_SOURCES = [
  "owned_model_fresh",
  "owned_model_cached",
  "hosted_model",
  "deterministic",
] as const;
export type TeachingActSource = (typeof TEACHING_ACT_SOURCES)[number];

export const TEACHING_NEXT_DECISIONS = [
  "advance",
  "reteach",
  "scaffold",
  "switch_modality",
  "present_surface",
  "speak",
  "break",
  "end",
  "hold",
] as const;
export type TeachingNextDecision = (typeof TEACHING_NEXT_DECISIONS)[number];

export interface TeachingActServing {
  mode: "aivo_self_hosted" | "hosted_fallback" | "deterministic_fallback" | "unavailable";
  modelId: string | null;
  deploymentId: string | null;
  artifactDigest: string | null;
  servingStage: string | null;
  promptVersion: string | null;
  cacheHit: boolean;
  freshOwnedInference: boolean;
  /** The ai-svc routing receipt, for joining evidence. */
  receiptId: string | null;
  /** Model outputs produced and rejected before this decision was reached. */
  rejectedAttempts: number;
}

export interface TeachingActSupports {
  /** Whether the output boundary found the required supports respected. */
  passed: boolean;
  /** Supports the boundary checked in the served output. */
  enforced: string[];
  /** Supports only an acknowledged delivery can establish. Never "met". */
  unverified: string[];
}

export interface TeachingActRecord {
  version: typeof TEACHING_ACT_VERSION;
  /** Scope the turn was composed from. Null = legacy turn with no contract. */
  contract: TeachingContractReceiptView | null;
  /** `teaching_contract` when governed, else `legacy_loose_field`. */
  gradeProvenance: "teaching_contract" | "legacy_loose_field";
  /** The objective or prerequisite this turn was scoped to. */
  constructId: string | null;
  stage: TeachingTaskStage;
  contentClass: TeachingContentClass;
  nextDecision: TeachingNextDecision;
  delivery: TeachingDeliveryState;
  source: TeachingActSource;
  serving: TeachingActServing;
  supports: TeachingActSupports | null;
  /**
   * Always `none` here. A turn's action never confers teaching credit, and
   * no model-only verdict confers independent mastery.
   */
  teachingCredit: "none";
  /** Why the act asserts no teaching, in closed terms. */
  creditWithheldBecause: TeachingCreditWithheldReason;
}

export const TEACHING_CREDIT_WITHHELD_REASONS = [
  /** The turn never reached a model, or its output was discarded. */
  "no_model_content",
  /** Regulation or progression is not instruction. */
  "not_instructional",
  /** Content was served but nothing shows the learner received it. */
  "awaiting_client_acknowledgement",
  /** The turn's scope cannot produce scored evidence. */
  "scoring_unavailable",
] as const;
export type TeachingCreditWithheldReason = (typeof TEACHING_CREDIT_WITHHELD_REASONS)[number];

/** The wire action as tutor-svc holds it (snake_case, validated by ai-svc). */
export interface TeachingActActionInput {
  kind: string;
  approach?: unknown;
}

export interface NormalizeTeachingActInput {
  /** `action` when an accepted model action is being served. */
  decisionKind: "action" | "deterministic";
  action: TeachingActActionInput | null;
  contract: TeachingContractReceiptView | null;
  /** As reported upstream. `mode` is re-validated: an unknown value is deterministic. */
  serving: Omit<Partial<TeachingActServing>, "mode"> & { mode?: string | null };
  supports?: TeachingActSupports | null;
  /** The learner's previous response class, when the contract carried one. */
  priorResponseClass?: string | null;
}

const KNOWN_MODES: ReadonlySet<string> = new Set(["aivo_self_hosted", "hosted_fallback", "deterministic_fallback", "unavailable"]);

function sourceOf(decisionKind: "action" | "deterministic", serving: TeachingActServing): TeachingActSource {
  // Only an ACCEPTED model action is attributed to a model. A deterministic
  // decision is deterministic whatever a discarded attempt was served by.
  if (decisionKind !== "action") return "deterministic";
  if (serving.mode === "hosted_fallback") return "hosted_model";
  if (serving.mode !== "aivo_self_hosted") return "deterministic";
  return serving.freshOwnedInference ? "owned_model_fresh" : "owned_model_cached";
}

function classify(action: TeachingActActionInput | null, priorResponseClass: string | null | undefined): {
  stage: TeachingTaskStage;
  contentClass: TeachingContentClass;
  nextDecision: TeachingNextDecision;
} {
  if (!action) return { stage: "none", contentClass: "none", nextDecision: "hold" };
  const afterMisconception = priorResponseClass === "misconception";
  switch (action.kind) {
    case "advance":
      return { stage: "transition", contentClass: "progression", nextDecision: "advance" };
    case "remediate":
      return {
        stage: afterMisconception ? "misconception_reteach" : action.approach === "worked_example" ? "worked_example" : "explanation",
        contentClass: "model_text",
        nextDecision: "reteach",
      };
    case "insert_scaffold":
      return { stage: "guided_attempt", contentClass: "model_text", nextDecision: "scaffold" };
    case "say":
      return { stage: afterMisconception ? "misconception_reteach" : "explanation", contentClass: "model_text", nextDecision: "speak" };
    case "present_surface":
      return { stage: "guided_attempt", contentClass: "model_selected_surface", nextDecision: "present_surface" };
    case "switch_modality":
      return { stage: "transition", contentClass: "modality_change", nextDecision: "switch_modality" };
    case "offer_break":
      return { stage: "regulation", contentClass: "regulation", nextDecision: "break" };
    case "end_early":
      return { stage: "regulation", contentClass: "regulation", nextDecision: "end" };
    default:
      // An action kind this version does not know asserts nothing.
      return { stage: "none", contentClass: "none", nextDecision: "hold" };
  }
}

/**
 * Normalize one turn into its teaching act record. Deterministic and total:
 * every input yields a record, and no input yields teaching credit.
 */
export function normalizeTeachingAct(input: NormalizeTeachingActInput): TeachingActRecord {
  const mode = input.serving.mode && KNOWN_MODES.has(input.serving.mode) ? (input.serving.mode as TeachingActServing["mode"]) : "deterministic_fallback";
  const accepted = input.decisionKind === "action" && input.action !== null;
  const artifactDigest = mode === "aivo_self_hosted" ? (input.serving.artifactDigest ?? null) : null;
  const cacheHit = input.serving.cacheHit === true;
  const serving: TeachingActServing = {
    // A deterministic decision is never reported under a model's mode.
    mode: accepted ? mode : "deterministic_fallback",
    modelId: accepted ? (input.serving.modelId ?? null) : null,
    deploymentId: accepted && mode === "aivo_self_hosted" ? (input.serving.deploymentId ?? null) : null,
    artifactDigest: accepted ? artifactDigest : null,
    servingStage: accepted && mode === "aivo_self_hosted" ? (input.serving.servingStage ?? null) : null,
    promptVersion: input.serving.promptVersion ?? null,
    cacheHit: accepted && cacheHit,
    // Re-derived here rather than trusted: it needs an owned mode, the
    // gateway's artifact identity, and no cache.
    freshOwnedInference: accepted && mode === "aivo_self_hosted" && artifactDigest !== null && !cacheHit && input.serving.freshOwnedInference !== false,
    receiptId: input.serving.receiptId ?? null,
    rejectedAttempts: Math.max(0, Math.trunc(input.serving.rejectedAttempts ?? 0)),
  };
  const shape = classify(accepted ? input.action : null, input.priorResponseClass);
  const instructional = shape.contentClass === "model_text" || shape.contentClass === "model_selected_surface";
  const scoringAvailable = input.contract ? input.contract.scoringMode === "scored" : false;
  const creditWithheldBecause: TeachingCreditWithheldReason = !accepted
    ? "no_model_content"
    : !instructional
      ? "not_instructional"
      : input.contract && !scoringAvailable
        ? "scoring_unavailable"
        : "awaiting_client_acknowledgement";
  return {
    version: TEACHING_ACT_VERSION,
    contract: input.contract,
    gradeProvenance: input.contract ? "teaching_contract" : "legacy_loose_field",
    constructId: input.contract ? (input.contract.prerequisiteId ?? input.contract.targetObjectiveId) : null,
    stage: shape.stage,
    contentClass: shape.contentClass,
    nextDecision: shape.nextDecision,
    // Returned to the client in this response. Whether it rendered, was
    // heard or was used is a client receipt this path does not have.
    delivery: accepted && shape.contentClass !== "none" ? "served" : "none",
    source: sourceOf(input.decisionKind, serving),
    serving,
    supports: accepted ? (input.supports ?? null) : null,
    teachingCredit: "none",
    creditWithheldBecause,
  };
}

/**
 * Whether an act may be counted as a FRESH OWNED-MODEL teaching sample by an
 * evaluation harness: an accepted, instructional, served act from a fresh
 * owned inference, under a governed contract, whose required supports the
 * boundary did not find broken. Everything else — cached, hosted,
 * deterministic, legacy-scoped, regulation, progression — is excluded.
 */
export function countsTowardFreshOwnedAcceptance(act: TeachingActRecord): boolean {
  return (
    act.source === "owned_model_fresh" &&
    act.serving.freshOwnedInference &&
    act.contract !== null &&
    act.delivery === "served" &&
    (act.contentClass === "model_text" || act.contentClass === "model_selected_surface") &&
    (act.supports === null || act.supports.passed)
  );
}
