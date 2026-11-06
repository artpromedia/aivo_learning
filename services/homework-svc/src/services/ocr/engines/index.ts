/**
 * OCR engine composition root.
 *
 * HW-1 / owner decision HW-D1 (2026-11-06): homework photos are read by a
 * model Aivo hosts — no hosted vendor model and no hosted fallback. The
 * Google Vision and AWS Textract engines that used to register here are
 * DELETED. That mattered in practice: the shared production env carries AWS
 * credentials for object storage, which was enough for the Textract engine
 * to register itself and send a child's homework photo to AWS.
 *
 * The one remaining engine is local Tesseract (printed text only), explicitly
 * opt-in (OCR_TESSERACT=on) and kept only until the HW-1 bake-off shows
 * whether it helps; the platform's photo path is ai-svc's Aivo reading model
 * (aivo-vision). homework-svc's own OCR orchestrator is folded into that path
 * in HW-2 (owner decision HW-D5).
 */
import type { MultiProviderOcrOrchestrator } from "../orchestrator.js";
import { isTesseractConfigured, tesseractEngine } from "./tesseract.js";

export { tesseractEngine, isTesseractConfigured, parseTesseractResult } from "./tesseract.js";

/** Engine names that must never register again (HW-D1); asserted in tests. */
export const REMOVED_HOSTED_ENGINES = ["google-vision", "textract"] as const;

/**
 * Register every configured OCR engine onto `orchestrator`. Returns the names
 * of the engines that were registered (empty when none are configured — the
 * orchestrator then serves text-only, returning a safe empty result for
 * images). Cloud credentials in the environment register nothing.
 */
export function registerConfiguredEngines(
  orchestrator: MultiProviderOcrOrchestrator,
  env: Record<string, string | undefined> = process.env,
): string[] {
  const registered: string[] = [];
  if (isTesseractConfigured(env)) {
    orchestrator.registerOcrEngine(tesseractEngine({ enabled: true, lang: env.TESSERACT_LANG }));
    registered.push("tesseract");
  }
  return registered;
}
