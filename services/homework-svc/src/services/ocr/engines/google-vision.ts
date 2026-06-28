/**
 * Google Cloud Vision OCR engine.
 *
 * Implements the orchestrator's `OcrEngine` seam against the Vision REST API
 * (`images:annotate` with `DOCUMENT_TEXT_DETECTION`, which handles both printed
 * and handwritten content well — hence capability "handwritten"). Credentials
 * are read from the environment and NEVER hardcoded; `isAvailable()` returns
 * false when the key is missing so the orchestrator transparently fails over.
 *
 * Env:
 *   GOOGLE_VISION_API_KEY   (required)  — API key for the Vision endpoint
 *   GOOGLE_VISION_ENDPOINT  (optional)  — override the base URL (tests / proxies)
 *
 * The network call is injectable (`fetchFn`) and the response parser is a pure
 * exported function, so the gating + parsing logic is unit-tested without
 * real credentials or network access.
 */
import type { OcrExtractInput } from "../../homework-ocr.js";
import type { OcrEngine, OcrEngineResult } from "../orchestrator.js";

const DEFAULT_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";

export interface GoogleVisionDeps {
  apiKey?: string;
  endpoint?: string;
  fetchFn?: typeof fetch;
}

/** True when a Vision API key is configured. */
export function isGoogleVisionConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return !!env.GOOGLE_VISION_API_KEY && env.GOOGLE_VISION_API_KEY.trim().length > 0;
}

/** Strip a `data:<mime>;base64,` prefix if present — Vision wants raw base64. */
function stripDataUrl(b64: string): string {
  const comma = b64.indexOf(",");
  return b64.startsWith("data:") && comma >= 0 ? b64.slice(comma + 1) : b64;
}

/**
 * Shape of the bits of the Vision `annotate` response we consume. The API
 * returns far more; we only read the full text + page confidences.
 */
export interface VisionAnnotateResponse {
  responses?: Array<{
    error?: { message?: string };
    fullTextAnnotation?: {
      text?: string;
      pages?: Array<{ confidence?: number }>;
    };
  }>;
}

/** Pure parser: Vision annotate JSON → engine result. Exported for unit testing. */
export function parseVisionResponse(json: VisionAnnotateResponse): OcrEngineResult {
  const first = json.responses?.[0];
  if (first?.error?.message) {
    throw new Error(`google-vision: ${first.error.message}`);
  }
  const text = first?.fullTextAnnotation?.text ?? "";
  const pages = first?.fullTextAnnotation?.pages ?? [];
  const confidences = pages.map((p) => p.confidence).filter((c): c is number => typeof c === "number");
  // Vision page confidence is 0..1. Default to a high-but-not-perfect value when
  // text is present without a reported confidence, and 0 for empty text.
  const confidence =
    confidences.length > 0
      ? confidences.reduce((a, b) => a + b, 0) / confidences.length
      : text.trim().length > 0
        ? 0.9
        : 0;
  return { text, confidence };
}

/** Build the request body for a given input (base64 content preferred, else an image URI source). */
function buildVisionRequest(input: OcrExtractInput): Record<string, unknown> {
  const image = input.base64
    ? { content: stripDataUrl(input.base64) }
    : input.fileUrl
      ? { source: { imageUri: input.fileUrl } }
      : {};
  return {
    requests: [
      {
        image,
        features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
      },
    ],
  };
}

/** Construct a Google Vision OCR engine. */
export function googleVisionEngine(deps: GoogleVisionDeps = {}): OcrEngine {
  const apiKey = deps.apiKey ?? process.env.GOOGLE_VISION_API_KEY ?? "";
  const endpoint = deps.endpoint ?? process.env.GOOGLE_VISION_ENDPOINT ?? DEFAULT_ENDPOINT;
  const doFetch = deps.fetchFn ?? globalThis.fetch;

  return {
    name: "google-vision",
    capability: "handwritten",
    isAvailable() {
      return apiKey.trim().length > 0 && typeof doFetch === "function";
    },
    async recognize(input: OcrExtractInput): Promise<OcrEngineResult> {
      if (!input.base64 && !input.fileUrl) {
        return { text: "", confidence: 0 };
      }
      const res = await doFetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildVisionRequest(input)),
      });
      if (!res.ok) {
        throw new Error(`google-vision: HTTP ${res.status}`);
      }
      const json = (await res.json()) as VisionAnnotateResponse;
      return parseVisionResponse(json);
    },
  };
}
