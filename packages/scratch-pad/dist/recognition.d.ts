/**
 * Confidence-aware recognition policy.
 *
 * Guardrails, in order of importance:
 *  1. A learner is NEVER marked wrong solely because recognition failed —
 *     low confidence routes to confirmation (learner, adult, or tutor
 *     follow-up), not to an incorrect score.
 *  2. Scored/mastery decisions require either high confidence + a
 *     deterministic scoring rule, or a human confirmation.
 *  3. Every result records confidence, model version, and whether human
 *     review is required, so downstream evidence is auditable.
 */
import type { RecognitionConfidenceBand, ScratchPadRecognitionPolicy, ScratchPadRecognitionResult, ScratchPadRecognitionType, ScratchPadWorkMode } from "./types.js";
export declare const CONFIDENCE_THRESHOLDS: {
    readonly recognized: 0.85;
    readonly uncertain: 0.5;
    readonly notRecognized: 0.2;
};
export declare function classifyConfidence(confidence: number): RecognitionConfidenceBand;
export type RecognitionNextStep = "accept" | "ask_learner_confirm" | "ask_adult_confirm" | "tutor_follow_up" | "manual_review";
export interface RecognitionDecision {
    band: RecognitionConfidenceBand;
    /** Whether the result may feed automatic scoring / mastery updates. */
    usableForScoring: boolean;
    /** Whether the result may be surfaced as an assistive hint to the tutor. */
    usableAsAssistive: boolean;
    /** True when a human must confirm before ANY grading outcome is recorded. */
    requiresHumanReview: boolean;
    /** Never true for recognition failures — that is the core guardrail. */
    mayMarkIncorrect: boolean;
    nextStep: RecognitionNextStep;
}
export declare function decideRecognitionOutcome(policy: ScratchPadRecognitionPolicy, confidence: number): RecognitionDecision;
export interface BuildRecognitionResultInput {
    recognitionType: ScratchPadRecognitionType;
    result: Record<string, unknown>;
    confidence: number;
    modelVersion: string;
    policy: ScratchPadRecognitionPolicy;
}
export declare function buildRecognitionResult(input: BuildRecognitionResultInput): ScratchPadRecognitionResult;
/**
 * Final scoring gate. Deterministic rule + confident recognition, learner
 * self-confirmation, or adult confirmation — one of these must hold before
 * an answer derived from handwriting can be recorded as incorrect.
 */
export declare function canRecordIncorrect(input: {
    policy: ScratchPadRecognitionPolicy;
    confidence: number;
    learnerConfirmed: boolean;
    adultConfirmed: boolean;
}): boolean;
/**
 * LJ WS7 (INK-05): resolves the runtime recognition policy for a lesson step's
 * `workMode`. Previously every mode defaulted to `"assistive"` or `"none"`, so
 * `"scored"` was unreachable from activity requests.
 *
 *   - `"show_work"` / `"answer_by_ink"`: `"scored"` when recognition is enabled
 *     for the mode, otherwise `"human_review"` (never silently dropped to `"none"`).
 *   - `"scratch"`: keeps the mode's default policy (or `"assistive"` if enabled
 *     and the mode default was `"scored"`).
 *   - `"none"`: `"none"`.
 */
export declare function resolveScratchPadPolicyForWorkMode(workMode: ScratchPadWorkMode | null, modeDefault: ScratchPadRecognitionPolicy, recognitionEnabled: boolean): ScratchPadRecognitionPolicy;
//# sourceMappingURL=recognition.d.ts.map