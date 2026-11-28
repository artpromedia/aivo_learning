/**
 * Ink layer contracts + the ADR-003 `InkAssessor` stub.
 *
 * Strokes are stored in normalized stage coordinates (0..1 of the 1280×800
 * design space, ADR-002) so they survive resize and can be re-rendered at
 * any resolution for the assessor's PNG.
 */

/** One ink stroke as captured by the canvas layer. */
export interface InkStroke {
  /** Ink color (theme pack ink slot), or eraser. */
  color: string;
  eraser: boolean;
  /** Normalized [x, y] points, 0..1 of the stage design space. */
  points: Array<[number, number]>;
}

/** Why an assessor did not read the ink. */
export type InkNotAssessedReason =
  /** No owned, qualified recognizer is bound (the v1 state, ADR-003). */
  | "no_recognizer"
  /** Nothing to read (no strokes, or eraser only). */
  | "no_ink"
  /** A recognizer is bound but could not answer (offline, timeout, error). */
  | "recognizer_unavailable";

/**
 * Result of reading ink. Either the ink was assessed and there is a value
 * and a real confidence, or it was NOT assessed. `status` is the authority:
 * branch on it (or use `isConfidentInkReading`). A not-assessed result keeps
 * `confidence: 0` only so callers written against the older numeric field
 * still fall back to the pad; 0 there means "nobody looked", not "read badly".
 *
 * Either way, nothing here is a scoring authority. An assessed value is a
 * proposal the learner confirms through the step's normal input (LJ-D6).
 */
export type InkAssessment =
  | {
      status: "assessed";
      /** Recognized value, or null when nothing legible was found. */
      value: number | string | null;
      /** 0..1; below the caller's threshold the coach asks for a pad tap. */
      confidence: number;
    }
  | {
      status: "not_assessed";
      reason: InkNotAssessedReason;
      value: null;
      /** Always 0. Not a reading: see `status` and `reason`. */
      confidence: 0;
    };

/**
 * Handwriting assessor boundary (ADR-003). Implementations receive the
 * raw strokes plus a rendered PNG of the answer box; they must resolve
 * quickly and NEVER be awaited on the critical path — the engine treats a
 * not-assessed or low-confidence result as "ask the learner to also tap the
 * pad".
 */
export interface InkAssessor {
  assess(input: { strokes: InkStroke[]; png: Blob | Uint8Array | null }): Promise<InkAssessment>;
}

/** True only when the ink was read and the reading clears `threshold`. */
export function isConfidentInkReading(
  assessment: InkAssessment,
  threshold: number,
): assessment is Extract<InkAssessment, { status: "assessed" }> & { value: number | string } {
  return assessment.status === "assessed" && assessment.value != null && assessment.confidence >= threshold;
}

/**
 * v1 stub: recognition is design intent only, so it honestly reports that it
 * did not assess the ink (`status: "not_assessed"`), and the coach warmly falls back to
 * the number pad, exactly as designed.
 */
export class StubInkAssessor implements InkAssessor {
  assess(_input?: { strokes: InkStroke[]; png: Blob | Uint8Array | null }): Promise<InkAssessment> {
    return Promise.resolve({ status: "not_assessed", reason: "no_recognizer", value: null, confidence: 0 });
  }
}
