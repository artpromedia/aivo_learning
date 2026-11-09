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

export interface InkAssessment {
  /** Recognized value, or null when nothing legible was found. */
  value: number | string | null;
  /** 0..1; below the caller's threshold the coach asks for a pad tap. */
  confidence: number;
}

/**
 * Handwriting assessor boundary (ADR-003). Implementations receive the
 * raw strokes plus a rendered PNG of the answer box; they must resolve
 * quickly and NEVER be awaited on the critical path — the engine treats a
 * pending/low-confidence result as "ask the learner to also tap the pad".
 */
export interface InkAssessor {
  assess(input: { strokes: InkStroke[]; png: Blob | Uint8Array | null }): Promise<InkAssessment>;
}

/**
 * v1 stub: recognition is design intent only. Always returns confidence 0
 * so the coach warmly falls back to the number pad, exactly as designed.
 */
export class StubInkAssessor implements InkAssessor {
  assess(_input?: { strokes: InkStroke[]; png: Blob | Uint8Array | null }): Promise<InkAssessment> {
    return Promise.resolve({ value: null, confidence: 0 });
  }
}
