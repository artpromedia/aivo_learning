/**
 * Confidence-aware scratch pad recognition (service layer).
 *
 * Structured content recognizes deterministically via the shared pure
 * recognizer (@aivo/scratch-pad recognizeSnapshotLocal — same semantics as
 * the web BFF fallback). Math ink additionally delegates to
 * math-recognizer-svc when configured; every other ink path stays
 * low-confidence so the decision layer routes to learner/adult
 * confirmation. We never overclaim handwriting recognition accuracy, and a
 * failed recognition can never mark a learner wrong (enforced by
 * decideRecognitionOutcome in the caller).
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import {
  recognizeSnapshotLocal,
  type ScratchPadCanvasSnapshot,
  type ScratchPadRecognitionType,
} from "@aivo/scratch-pad";

const MATH_RECOGNIZER_URL = process.env.MATH_RECOGNIZER_URL ?? "http://localhost:3062";
const INTERNAL_SERVICE_TOKEN =
  internalSenderSecret("INTERNAL_SERVICE_TOKEN");

export interface RecognizeSnapshotInput {
  recognitionType: ScratchPadRecognitionType;
  snapshot: ScratchPadCanvasSnapshot;
  expected?: string | string[];
  learnerId: string;
  subjectId?: string;
  prompt?: string;
  /**
   * K-T3: the expected answer's locale and the learner's response language,
   * passed to the shared local recognizer. Scratch-pad sessions record no
   * lesson language yet, so the routes pass none (English match, unchanged).
   */
  answerLocale?: string | null;
  inputLocale?: string | null;
}

export interface RecognizeSnapshotOutput {
  result: Record<string, unknown>;
  confidence: number;
  modelVersion: string;
  scoringRule: string;
}

async function recognizeMathInk(
  input: RecognizeSnapshotInput,
): Promise<RecognizeSnapshotOutput | null> {
  if (!MATH_RECOGNIZER_URL || !INTERNAL_SERVICE_TOKEN) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${MATH_RECOGNIZER_URL}/api/math-recognizer/recognize`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": INTERNAL_SERVICE_TOKEN,
        "x-internal-service": "learning-svc",
      },
      body: JSON.stringify({
        learnerId: input.learnerId,
        subject: "math",
        prompt: input.prompt,
        expectedAnswer: Array.isArray(input.expected) ? input.expected[0] : input.expected,
        // Send the minimum necessary: stroke shapes/counts, never raw
        // coordinates of anything beyond what recognition needs.
        strokes: input.snapshot.strokes.map((s) => ({
          id: s.id,
          points: s.points.length,
          tool: s.tool,
        })),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    const body = (await response.json()) as {
      recognizedExpression?: string;
      correctness?: boolean;
      confidence?: number;
      misconceptions?: unknown[];
      feedbackHint?: string;
    };
    return {
      result: {
        kind: "math_expression",
        recognizedExpression: body.recognizedExpression ?? null,
        correctness: body.correctness ?? null,
        misconceptions: body.misconceptions ?? [],
        feedbackHint: body.feedbackHint ?? null,
      },
      confidence: typeof body.confidence === "number" ? body.confidence : 0.4,
      modelVersion: "math-recognizer-svc",
      scoringRule: "math_recognizer_expression_match",
    };
  } catch {
    return null;
  }
}

export async function recognizeSnapshot(
  input: RecognizeSnapshotInput,
): Promise<RecognizeSnapshotOutput> {
  const local = recognizeSnapshotLocal({
    recognitionType: input.recognitionType,
    snapshot: input.snapshot,
    expected: input.expected,
    ...(input.answerLocale ? { answerLocale: input.answerLocale } : {}),
    ...(input.inputLocale ? { inputLocale: input.inputLocale } : {}),
  });
  // Math ink (no typed content) gets a chance at the real recognizer.
  if (input.recognitionType === "math_expression" && local.inkFallback) {
    const delegated = await recognizeMathInk(input);
    if (delegated) return delegated;
  }
  return {
    result: local.result,
    confidence: local.confidence,
    modelVersion: local.modelVersion,
    scoringRule: local.scoringRule,
  };
}
