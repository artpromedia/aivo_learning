/**
 * Scratch pad learning-event payloads.
 *
 * Privacy contract: these payloads carry ONLY counts, ids, durations, and
 * registry names (mode/template/tool). Raw stroke data, point coordinates,
 * recognized text, learner writing, prompts, and feedback text must never
 * appear here — the @aivo/scratch-pad sanitizeAnalyticsPayload helper strips
 * them defensively and tests assert it.
 */

export interface ScratchPadOpenedPayload {
  scratchPadSessionId: string;
  lessonId?: string;
  tutorKey?: string;
  subjectId?: string;
  mode: string;
  template: string;
  deviceType?: string;
  pointerType?: string;
  usedAlternativeInput?: boolean;
}

export interface ScratchPadToolSelectedPayload {
  scratchPadSessionId: string;
  tool: string;
}

export interface ScratchPadAutosavedPayload {
  scratchPadSessionId: string;
  seq: number;
  strokeCount: number;
  objectCount: number;
  offline?: boolean;
}

export interface ScratchPadSubmittedPayload {
  scratchPadSessionId: string;
  lessonId?: string;
  tutorKey?: string;
  mode: string;
  template: string;
  strokeCount: number;
  objectCount: number;
  durationMs: number;
  pageCount: number;
  usedAlternativeInput?: boolean;
}

export interface ScratchPadRecognitionCompletedPayload {
  scratchPadSessionId: string;
  recognitionType: string;
  confidenceBand: string;
  requiresHumanReview: boolean;
  modelVersion: string;
}

export interface ScratchPadFeedbackGivenPayload {
  scratchPadSessionId: string;
  actorType: string;
}

export interface ScratchPadReviewedPayload {
  scratchPadSessionId: string;
  actorType: string;
  action: string;
}

export interface ScratchPadExportedPayload {
  scratchPadSessionId: string;
  format: string;
  actorType: string;
}
