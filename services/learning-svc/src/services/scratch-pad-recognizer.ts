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
  effectiveInkStrokes,
  recognizeSnapshotLocal,
  type ScratchPadCanvasSnapshot,
  type ScratchPadRecognitionType,
} from "@aivo/scratch-pad";

const DEFAULT_MATH_RECOGNIZER_URL = "http://localhost:3062";
const INTERNAL_SERVICE_TOKEN =
  internalSenderSecret("INTERNAL_SERVICE_TOKEN");

/**
 * Where math-recognizer-svc is (LJ WS7 / INK-04, service side).
 *
 * The cluster's `aivo-svc-urls` ConfigMap names it MATH_RECOGNIZER_SVC_URL
 * (infra/k8s/web/base/svc-urls-configmap.yaml); this service used to read
 * only MATH_RECOGNIZER_URL, so in a deployment that set just the ConfigMap
 * name it called http://localhost:3062 and every math ink read came back
 * "provider unavailable". Both names are read now: the service-specific
 * MATH_RECOGNIZER_URL first (an explicit override, still set by the helm
 * values), then the ConfigMap name.
 *
 * The localhost default is for local development only. A production-like
 * process with neither name set has NO recognizer: `recognizeMathInk` returns
 * null and the caller keeps the low-confidence, learner-confirmed path.
 */
export function resolveMathRecognizerUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = (env.MATH_RECOGNIZER_URL ?? "").trim() || (env.MATH_RECOGNIZER_SVC_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  const nodeEnv = env.NODE_ENV;
  return nodeEnv === "production" || nodeEnv === "staging" ? null : DEFAULT_MATH_RECOGNIZER_URL;
}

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
  providerUnavailable?: boolean;
}

async function recognizeMathInk(
  input: RecognizeSnapshotInput,
): Promise<RecognizeSnapshotOutput | null> {
  const mathRecognizerUrl = resolveMathRecognizerUrl();
  if (!mathRecognizerUrl || !INTERNAL_SERVICE_TOKEN) return null;
  const activeInk = effectiveInkStrokes(input.snapshot.strokes);
  if (activeInk.length === 0) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${mathRecognizerUrl}/api/math-recognizer/recognize`, {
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
        // Send only active post-erasure stroke geometry (never erased strokes
        // or raw eraser tool paths, and never log coordinates).
        strokes: activeInk.map((s) => ({
          id: s.id,
          tool: s.tool,
          points: s.points.map((p) => ({ x: p.x, y: p.y, t: p.t })),
        })),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) {
      return {
        result: {
          kind: "ink_provider_unavailable",
          inkStrokes: activeInk.length,
          providerStatus: `http_${response.status}`,
          hint: "Handwriting recognizer is temporarily unavailable; confirm or enter your answer directly.",
        },
        confidence: 0.1,
        modelVersion: "math-recognizer-svc",
        scoringRule: "provider_unavailable_requires_recourse",
        providerUnavailable: true,
      };
    }
    const body = (await response.json()) as {
      recognizedExpression?: string;
      correctness?: boolean;
      confidence?: number;
      misconceptions?: unknown[];
      feedbackHint?: string;
      refused?: boolean;
    };
    if (body.refused) {
      return {
        result: {
          kind: "ink_provider_refused",
          inkStrokes: activeInk.length,
          recognizedExpression: body.recognizedExpression ?? null,
          correctness: null,
          hint: "Please confirm what you wrote or enter your answer directly.",
        },
        confidence: 0.15,
        modelVersion: "math-recognizer-svc",
        scoringRule: "provider_refused_requires_recourse",
        providerUnavailable: true,
      };
    }
    return {
      result: {
        kind: "math_expression",
        recognizedExpression: body.recognizedExpression ?? null,
        correctness: body.correctness ?? null,
        misconceptions: body.misconceptions ?? [],
        feedbackHint: body.feedbackHint ?? null,
        inkStrokes: activeInk.length,
      },
      confidence: typeof body.confidence === "number" ? body.confidence : 0.4,
      modelVersion: "math-recognizer-svc",
      scoringRule: "math_recognizer_expression_match",
    };
  } catch {
    return {
      result: {
        kind: "ink_provider_unavailable",
        inkStrokes: activeInk.length,
        providerStatus: "network_error",
        hint: "Handwriting recognizer could not be reached; your draft is saved and you can confirm or enter your answer directly.",
      },
      confidence: 0.1,
      modelVersion: "math-recognizer-svc",
      scoringRule: "provider_unavailable_requires_recourse",
      providerUnavailable: true,
    };
  }
}

export async function recognizeSnapshot(
  input: RecognizeSnapshotInput,
): Promise<RecognizeSnapshotOutput> {
  const effectiveSnapshot: ScratchPadCanvasSnapshot = {
    strokes: effectiveInkStrokes(input.snapshot.strokes),
    objects: input.snapshot.objects,
  };
  const local = recognizeSnapshotLocal({
    recognitionType: input.recognitionType,
    snapshot: effectiveSnapshot,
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

