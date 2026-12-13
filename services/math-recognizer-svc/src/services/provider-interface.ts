import type { InkStrokeLike } from "./stroke-feature-extractor.js";
import type { StepVerificationEntry, VerificationVerdict } from "./verification.js";

export interface RecognizeInput {
  learnerId?: string;
  problemSessionId?: string;
  subject: "math";
  skillCode?: string;
  prompt?: string;
  expectedAnswer?: string | number;
  finalAnswer?: string | number;
  strokes?: InkStrokeLike[];
  surfaceSnapshot?: Record<string, unknown>;
  typedWork?: string;
  geometryContext?: Record<string, unknown>;
}

export interface RecognizedStep {
  id: string;
  type: "formula" | "calculation" | "diagram_annotation" | "answer";
  value: string;
  /**
   * Derived from real recognition signals, never a hardcoded constant:
   * high for an exact deterministic parse of typed input, low when a
   * heuristic reading was assumed (with an ambiguity span), null when the
   * provider genuinely does not know what the input says.
   */
  confidence: number | null;
  /** True when this step's recognition needs learner confirmation. */
  needsConfirmation?: boolean;
}

export interface RecognizedMisconception {
  id: string;
  label: string;
  evidence: string;
}

/** Identity of the provider that produced a recognition result. */
export interface ProviderIdentity {
  id: string;
  version: string;
  kind: "deterministic-rule-based" | "ml-vision" | "unknown";
}

export type CapabilityState =
  | "live"
  | "degraded"
  | "unavailable"
  | "not-enough-evidence"
  | "unsupported";

/** Self-description a provider publishes for capability discovery. */
export interface ProviderDescriptor extends ProviderIdentity {
  description: string;
  /** Honest per-input-mode state (e.g. strokes: "degraded" = features only). */
  inputModes: Record<string, CapabilityState>;
}

/**
 * A region of the input whose recognition is ambiguous and requires learner
 * confirmation before it may be scored. Offsets refer to the normalized
 * text echoed in the recognized step / verification entry.
 */
export interface AmbiguitySpan {
  source: "typedWork" | "finalAnswer" | "strokes";
  start?: number;
  end?: number;
  text?: string;
  assumed?: string;
  alternative?: string;
  reason: string;
}

/** Deterministic verification attached to every recognition response. */
export interface VerificationReport {
  verifier: { id: string; version: string };
  /** finalAnswer vs expectedAnswer — the correctness authority. */
  answerEquivalence?: VerificationVerdict;
  steps: StepVerificationEntry[];
  firstDivergenceIndex: number | null;
  unitConsistency: VerificationVerdict;
}

export type CorrectnessBasis =
  | "deterministic-equivalence"
  | "exact-string-match"
  | "withheld-needs-confirmation"
  | "not-verifiable";

export interface RecognizeOutput {
  recognizedExpression?: string;
  recognizedSteps: RecognizedStep[];
  misconceptions: RecognizedMisconception[];
  feedbackHint?: string;
  /**
   * Set only by the deterministic verifier (equivalence of finalAnswer vs
   * expectedAnswer) or exact string match — never by a heuristic or LLM.
   * Undefined means honestly unknown (see correctnessBasis).
   */
  correctness?: boolean;
  correctnessBasis?: CorrectnessBasis;
  /** Overall recognition confidence; null when honestly unknown. */
  confidence: number | null;
  /** Which provider produced this result. */
  provider: ProviderIdentity;
  /** Honest state of this recognition (live = every provided input channel
   * fully recognized; degraded = partial/heuristic; not-enough-evidence =
   * nothing recognizable; unavailable/unsupported per capability truth). */
  state: CapabilityState;
  /** Convenience mirror of the platform envelope convention. */
  degraded: boolean;
  /** True when low-confidence/ambiguous recognition requires learner
   * confirmation before any scoring may consume this result. */
  needsConfirmation: boolean;
  ambiguities: AmbiguitySpan[];
  verification: VerificationReport;
}

export interface MathRecognizerProvider {
  /** Optional honest self-description for capability discovery; the server
   * substitutes an "unknown" descriptor for providers that omit it. */
  readonly descriptor?: ProviderDescriptor;
  recognize(input: RecognizeInput): Promise<RecognizeOutput>;
}
