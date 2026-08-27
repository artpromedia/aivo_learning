import { randomUUID } from "node:crypto";
import { detectArithmeticMismatch, parseMathExpression } from "./expression-parser.js";
import { analyzeGeometryWork } from "./geometry-work-analyzer.js";
import { extractStrokeFeatures } from "./stroke-feature-extractor.js";
import {
  normalizeMathText,
  verifyEquivalence,
  verifyWork,
  VERIFIER_IDENTITY,
} from "./verification.js";
import type {
  NormalizedMathText,
  StepVerificationEntry,
  VerificationVerdict,
} from "./verification.js";
import type {
  AmbiguitySpan,
  CapabilityState,
  CorrectnessBasis,
  MathRecognizerProvider,
  ProviderDescriptor,
  RecognizeInput,
  RecognizeOutput,
  RecognizedStep,
} from "./provider-interface.js";

/**
 * Confidence is derived from real signals, never invented:
 *  - EXACT: the typed input parsed deterministically with no assumed reading
 *    (typed text is verbatim, so recognition is near-certain);
 *  - ASSUMED: a heuristic reading was applied (e.g. "8 x 4" read as
 *    multiplication) — low, with an ambiguity span, needs confirmation;
 *  - null: the provider genuinely does not know what the input says.
 */
const CONFIDENCE_EXACT_PARSE = 0.97;
const CONFIDENCE_ASSUMED_READING = 0.55;
const NEEDS_CONFIRMATION_BELOW = 0.7;

export const RULE_BASED_PROVIDER_DESCRIPTOR: ProviderDescriptor = {
  id: "rule-based",
  version: "2.0.0",
  kind: "deterministic-rule-based",
  description:
    "Deterministic fallback recognizer: parses typed work and typed final answers, " +
    "extracts stroke features (counts/lengths only — no handwriting shape or symbol " +
    "recognition), and applies geometry misconception rules. Not an ML/vision " +
    "provider; ink content is never guessed and correctness comes only from the " +
    "deterministic verifier.",
  inputModes: {
    typedWork: "live",
    finalAnswer: "live",
    geometryContext: "live",
    strokes: "degraded",
    image: "unavailable",
  },
};

interface ChannelRecognition {
  normalized: NormalizedMathText;
  /** Every statement in the channel parsed in the supported grammar. */
  parsed: boolean;
  /** A heuristic reading was assumed somewhere in the channel. */
  assumed: boolean;
  confidence: number | null;
}

function assessChannel(
  normalized: NormalizedMathText,
  entries: StepVerificationEntry[],
): ChannelRecognition {
  // "invalid" (e.g. division by zero) is still a successful *recognition* —
  // we know exactly what was written; the math itself is undefined. Only
  // "unsupported" means we do not know what the text says.
  const parsed = entries.length > 0 && entries.every((e) => e.parse !== "unsupported");
  const assumed = normalized.substitutions.length > 0;
  const confidence = !parsed
    ? null
    : assumed
      ? CONFIDENCE_ASSUMED_READING
      : CONFIDENCE_EXACT_PARSE;
  return { normalized, parsed, assumed, confidence };
}

export class RuleBasedMathRecognizer implements MathRecognizerProvider {
  readonly descriptor = RULE_BASED_PROVIDER_DESCRIPTOR;

  async recognize(input: RecognizeInput): Promise<RecognizeOutput> {
    const work = parseMathExpression(input.typedWork);
    const features = extractStrokeFeatures(input.strokes);
    const steps: RecognizedStep[] = [];
    const ambiguities: AmbiguitySpan[] = [];
    const misconceptions = analyzeGeometryWork({
      prompt: input.prompt,
      skillCode: input.skillCode,
      finalAnswer: input.finalAnswer,
      typedWork: input.typedWork,
      geometryContext: input.geometryContext,
    }).misconceptions;

    // Deterministic verification authority over typed work + final answer.
    const verification = verifyWork({
      typedWork: input.typedWork,
      finalAnswer: input.finalAnswer,
    });

    let typedChannel: ChannelRecognition | undefined;
    if (input.typedWork) {
      const normalized = normalizeMathText(input.typedWork);
      typedChannel = assessChannel(
        normalized,
        verification.steps.filter((s) => s.source === "typedWork"),
      );
      for (const sub of normalized.substitutions) {
        ambiguities.push({ source: "typedWork", ...sub });
      }
      if (!typedChannel.parsed) {
        ambiguities.push({
          source: "typedWork",
          text: normalized.normalizedText,
          reason: "typed work is outside the supported expression grammar; not recognized",
        });
      }
      steps.push({
        id: randomUUID(),
        type: work.detectedFormula ? "formula" : "calculation",
        value: normalized.normalizedText || work.normalized,
        confidence: typedChannel.confidence,
        ...(typedChannel.confidence === null ||
        typedChannel.confidence < NEEDS_CONFIRMATION_BELOW
          ? { needsConfirmation: true }
          : {}),
      });
    }

    let answerChannel: ChannelRecognition | undefined;
    if (input.finalAnswer !== undefined) {
      const normalized = normalizeMathText(String(input.finalAnswer));
      answerChannel = assessChannel(
        normalized,
        verification.steps.filter((s) => s.source === "finalAnswer"),
      );
      for (const sub of normalized.substitutions) {
        ambiguities.push({ source: "finalAnswer", ...sub });
      }
      if (!answerChannel.parsed) {
        ambiguities.push({
          source: "finalAnswer",
          text: normalized.normalizedText,
          reason: "final answer is outside the supported expression grammar; not recognized",
        });
      }
      steps.push({
        id: randomUUID(),
        type: "answer",
        value: String(input.finalAnswer),
        confidence: answerChannel.confidence,
        ...(answerChannel.confidence === null ||
        answerChannel.confidence < NEEDS_CONFIRMATION_BELOW
          ? { needsConfirmation: true }
          : {}),
      });
    }

    const hasInkContent = (input.strokes?.length ?? 0) > 0 && !features.isBlank;
    if (hasInkContent) {
      // This provider extracts stroke features only — it cannot read ink.
      ambiguities.push({
        source: "strokes",
        reason:
          "handwritten ink content cannot be recognized by the rule-based provider " +
          "(stroke features only); an ML/vision provider is required",
      });
    }

    if (features.isBlank && input.finalAnswer !== undefined && !input.typedWork) {
      misconceptions.push({
        id: "blank_scratchpad_with_answer",
        label: "Final answer submitted with no shown work",
        evidence: "Scratchpad is empty but a final answer was submitted.",
      });
    }

    if (detectArithmeticMismatch(input.typedWork, input.finalAnswer)) {
      misconceptions.push({
        id: "arithmetic_mismatch",
        label: "Final answer does not match the shown work",
        evidence: "The arithmetic of the shown work does not produce the final answer.",
      });
    }

    // Correctness: the deterministic verifier is the only authority. Low
    // confidence / assumed readings are never silently scored.
    let correctness: boolean | undefined;
    let correctnessBasis: CorrectnessBasis | undefined;
    let answerEquivalence: VerificationVerdict | undefined;
    if (input.expectedAnswer !== undefined && input.finalAnswer !== undefined) {
      answerEquivalence = verifyEquivalence(
        String(input.finalAnswer),
        String(input.expectedAnswer),
      );
      if (answerEquivalence.basedOnAssumedReading) {
        // A verdict resting on an assumed reading is never silently scored —
        // unless the two strings are literally identical, which needs no
        // reading at all.
        if (String(input.expectedAnswer).trim() === String(input.finalAnswer).trim()) {
          correctness = true;
          correctnessBasis = "exact-string-match";
        } else {
          correctnessBasis = "withheld-needs-confirmation";
        }
      } else if (answerEquivalence.status === "equivalent") {
        correctness = true;
        correctnessBasis = "deterministic-equivalence";
      } else if (
        answerEquivalence.status === "not-equivalent" ||
        answerEquivalence.status === "invalid"
      ) {
        correctness = false;
        correctnessBasis = "deterministic-equivalence";
      } else if (
        String(input.expectedAnswer).trim() === String(input.finalAnswer).trim()
      ) {
        // Outside the verifier's grammar, exact string identity is still
        // sufficient evidence of a match; inequality proves nothing.
        correctness = true;
        correctnessBasis = "exact-string-match";
      } else {
        correctnessBasis = "not-verifiable";
      }
    }

    const needsConfirmation =
      steps.some((s) => s.needsConfirmation === true) ||
      ambiguities.length > 0 ||
      correctnessBasis === "withheld-needs-confirmation" ||
      // Scoring was requested but could not be verified deterministically:
      // ask the learner to confirm rather than silently returning nothing.
      correctnessBasis === "not-verifiable";

    const state = deriveState({
      typedChannel,
      answerChannel,
      hasInkContent,
      hasAnyInput:
        Boolean(input.typedWork) ||
        input.finalAnswer !== undefined ||
        (input.strokes?.length ?? 0) > 0,
    });

    const stepConfidences = steps.map((s) => s.confidence);
    const confidence =
      stepConfidences.length === 0 || stepConfidences.some((c) => c === null)
        ? null
        : Math.min(...(stepConfidences as number[]));

    const feedbackHint = misconceptions[0]?.label
      ? `Consider: ${misconceptions[0].label.toLowerCase()}.`
      : undefined;

    return {
      recognizedExpression: typedChannel
        ? typedChannel.normalized.normalizedText || work.normalized
        : undefined,
      recognizedSteps: steps,
      misconceptions,
      feedbackHint,
      correctness,
      correctnessBasis,
      confidence,
      provider: {
        id: this.descriptor.id,
        version: this.descriptor.version,
        kind: this.descriptor.kind,
      },
      state,
      degraded: state !== "live",
      needsConfirmation,
      ambiguities,
      verification: {
        verifier: { id: VERIFIER_IDENTITY.id, version: VERIFIER_IDENTITY.version },
        answerEquivalence,
        steps: verification.steps,
        firstDivergenceIndex: verification.firstDivergenceIndex,
        unitConsistency: verification.unitConsistency,
      },
    };
  }
}

function deriveState(signals: {
  typedChannel: ChannelRecognition | undefined;
  answerChannel: ChannelRecognition | undefined;
  hasInkContent: boolean;
  hasAnyInput: boolean;
}): CapabilityState {
  const { typedChannel, answerChannel, hasInkContent, hasAnyInput } = signals;
  if (!hasAnyInput) return "not-enough-evidence";
  const channels = [typedChannel, answerChannel].filter(
    (c): c is ChannelRecognition => c !== undefined,
  );
  if (channels.length === 0) {
    // Ink (or nothing readable) only: this provider cannot recognize content.
    return "not-enough-evidence";
  }
  const anyRecognized = channels.some((c) => c.parsed);
  if (!anyRecognized) return "not-enough-evidence";
  const allClean = channels.every((c) => c.parsed && !c.assumed);
  if (allClean && !hasInkContent) return "live";
  return "degraded";
}
