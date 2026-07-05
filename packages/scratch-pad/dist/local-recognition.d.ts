/**
 * Pure, deterministic local recognition over structured canvas content.
 *
 * Honesty rules (shared by learning-svc and the web BFF fallback):
 *  - Typed text blocks / tap-placed labels / placed objects are structured
 *    data — they recognize deterministically at high confidence.
 *  - Raw ink is NOT pretend-OCRed: it returns low confidence so the
 *    decision layer routes to learner/adult confirmation, never to a wrong
 *    mark. External recognizers (math-recognizer-svc, future OCR) plug in
 *    above this layer and replace the ink path only.
 */
import type { ScratchPadCanvasSnapshot, ScratchPadRecognitionType } from "./types.js";
export interface LocalRecognitionInput {
    recognitionType: ScratchPadRecognitionType;
    snapshot: ScratchPadCanvasSnapshot;
    /** Expected value(s) for deterministic checks (labels, answer, glyph). */
    expected?: string | string[];
}
export interface LocalRecognitionOutput {
    result: Record<string, unknown>;
    confidence: number;
    modelVersion: string;
    scoringRule: string;
    /** True when this output came from the ink fallback (needs confirmation). */
    inkFallback: boolean;
}
export declare const LOCAL_RECOGNITION_MODEL_VERSION = "scratch-pad-local-v1";
export declare function recognizeSnapshotLocal(input: LocalRecognitionInput): LocalRecognitionOutput;
//# sourceMappingURL=local-recognition.d.ts.map