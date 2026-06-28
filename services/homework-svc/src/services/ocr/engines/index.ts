/**
 * OCR engine composition root.
 *
 * Inspects the environment and registers exactly the cloud/local OCR engines
 * whose credentials (or opt-in flags) are present, onto a given orchestrator.
 * This is the ONE place that wires real engines in; the orchestrator itself
 * stays engine-agnostic and the engine modules never read config at import
 * time. Calling this is idempotent — `registerOcrEngine` replaces by name — so
 * it is safe to invoke once per app build.
 *
 * Selection order (registration order, which the orchestrator uses to break
 * ties within a capability group):
 *   1. google-vision  (handwritten-capable; best for mixed/handwritten work)
 *   2. textract       (printed)
 *   3. tesseract      (printed, local fallback)
 */
import type { MultiProviderOcrOrchestrator } from "../orchestrator.js";
import { googleVisionEngine, isGoogleVisionConfigured } from "./google-vision.js";
import { isTextractConfigured, textractEngine } from "./textract.js";
import { isTesseractConfigured, tesseractEngine } from "./tesseract.js";

export {
  googleVisionEngine,
  isGoogleVisionConfigured,
  parseVisionResponse,
} from "./google-vision.js";
export { textractEngine, isTextractConfigured, parseTextractBlocks } from "./textract.js";
export { tesseractEngine, isTesseractConfigured, parseTesseractResult } from "./tesseract.js";

/**
 * Register every configured OCR engine onto `orchestrator`. Returns the names of
 * the engines that were registered (empty when none are configured — the
 * orchestrator then serves text-only, returning a safe empty result for images).
 */
export function registerConfiguredEngines(
  orchestrator: MultiProviderOcrOrchestrator,
  env: Record<string, string | undefined> = process.env,
): string[] {
  const registered: string[] = [];

  if (isGoogleVisionConfigured(env)) {
    orchestrator.registerOcrEngine(googleVisionEngine({ apiKey: env.GOOGLE_VISION_API_KEY }));
    registered.push("google-vision");
  }
  if (isTextractConfigured(env)) {
    orchestrator.registerOcrEngine(
      textractEngine({
        region: env.AWS_REGION,
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      }),
    );
    registered.push("textract");
  }
  if (isTesseractConfigured(env)) {
    orchestrator.registerOcrEngine(tesseractEngine({ enabled: true, lang: env.TESSERACT_LANG }));
    registered.push("tesseract");
  }

  return registered;
}
