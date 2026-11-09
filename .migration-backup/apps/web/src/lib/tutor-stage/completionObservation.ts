/**
 * Completion OBSERVATION payload (CC-08 — shared by web and mobile; the
 * mobile app reuses this module through its `@/lib` alias).
 *
 * The stage runtime submits what it observed — one record per captured
 * beat (item id, response identity, advisory correctness, time-on-item,
 * capture time), the session timings, a client-generated attempt id, the
 * server-issued content version, and a SHA-256 evidence hash over the
 * canonical body — and NOTHING about mastery. Mastery is recomputed
 * server-side by the owning services; a client that sends a mastery value
 * is refused (400 CLIENT_MASTERY_REJECTED). Pure and React-free so it is
 * unit-tested directly.
 */
import {
  LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
  OBSERVATION_TIMING_BOUNDS,
  computeObservationEvidenceHash,
  type LessonCompletionObservation,
  type LessonItemObservation,
  type ObservationResponseKind,
} from "@aivo/aivo-intelligence-contracts";

/** One captured beat, as the runtime records it while the lesson runs. */
export interface CapturedBeat {
  beatId: string;
  responseKind: ObservationResponseKind;
  /** Answer identity only (choice id / value) — never prose or transcripts. */
  responseKey?: string;
  /** The runtime's advisory verdict; the server re-grades against its key. */
  correct?: boolean;
  /** Time-on-beat in ms (shown → captured). */
  responseMs: number;
  capturedAt: string;
  supported?: boolean;
  hintsUsed?: number;
}

export interface CompletionObservationInput {
  sessionId: string;
  attemptId: string;
  /** Server-issued digest of the beats rendered (LessonStageSession.contentVersion). */
  contentVersion: string;
  curriculumVersionId?: string | null;
  startedAt: string;
  completedAt: string;
  /** Active learner time in ms; clamped to the wall-clock span. */
  activeMs: number;
  captures: CapturedBeat[];
}

/** Map a stage surface response to the contract's response kind. */
export function responseKindOf(kind: string): ObservationResponseKind {
  switch (kind) {
    case "choice":
    case "math":
    case "number_line":
    case "free_text":
    case "voice":
    case "scratch_pad":
      return kind;
    default:
      return "none";
  }
}

/** The answer identity the server can re-grade; never free text. */
export function responseKeyOf(response: {
  kind: string;
  choiceId?: string;
  value?: unknown;
}): string | undefined {
  if (response.kind === "choice" && typeof response.choiceId === "string") return response.choiceId;
  if ((response.kind === "math" || response.kind === "number_line") && response.value !== undefined) {
    return String(response.value).slice(0, 256);
  }
  return undefined;
}

/** Stable client attempt id (idempotency key of this completion). */
export function newAttemptId(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => void } }).crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `attempt-${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function clampInt(value: number, lo: number, hi: number): number {
  if (!Number.isFinite(value)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(value)));
}

/**
 * Build the versioned payload. Observations are de-duplicated on
 * (beatId, capturedAt), per-beat times are bounded, `activeMs` never exceeds
 * the wall-clock span, and the evidence hash is computed last over the
 * canonical body. The result has no mastery field — by type.
 */
export function buildCompletionObservationPayload(
  input: CompletionObservationInput,
): LessonCompletionObservation {
  const started = Date.parse(input.startedAt);
  const completed = Date.parse(input.completedAt);
  const span = Math.max(1, completed - started);
  const seen = new Set<string>();
  const observations: LessonItemObservation[] = [];
  for (const c of input.captures) {
    const key = `${c.beatId}@${c.capturedAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const responseMs = clampInt(c.responseMs, 0, OBSERVATION_TIMING_BOUNDS.maxResponseMs);
    observations.push({
      itemId: c.beatId,
      responseKind: c.responseKind,
      ...(c.responseKey !== undefined ? { responseKey: c.responseKey } : {}),
      ...(typeof c.correct === "boolean" ? { correct: c.correct } : {}),
      responseMs,
      capturedAt: c.capturedAt,
      ...(c.supported !== undefined ? { supported: c.supported } : {}),
      ...(c.hintsUsed !== undefined ? { hintsUsed: clampInt(c.hintsUsed, 0, 1000) } : {}),
    });
    if (observations.length >= OBSERVATION_TIMING_BOUNDS.maxObservations) break;
  }
  const body: Omit<LessonCompletionObservation, "evidenceHash"> = {
    contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
    attemptId: input.attemptId,
    sessionId: input.sessionId,
    contentVersion: input.contentVersion,
    curriculumVersionId: input.curriculumVersionId ?? null,
    timings: {
      startedAt: input.startedAt,
      completedAt: input.completedAt,
      activeMs: clampInt(input.activeMs, 0, Math.min(span, OBSERVATION_TIMING_BOUNDS.maxSessionMs)),
    },
    observations,
  };
  return { ...body, evidenceHash: computeObservationEvidenceHash(body) };
}

/** Legacy count-only stats derived from the same captures (for XP/quality). */
export function legacyStatsFromCaptures(captures: CapturedBeat[]): {
  correctAnswers: number;
  attemptedAnswers: number;
} {
  const graded = captures.filter((c) => typeof c.correct === "boolean");
  return {
    correctAnswers: graded.filter((c) => c.correct === true).length,
    attemptedAnswers: graded.length,
  };
}

/** Beat-count stats the completion call may carry next to the observation. */
export interface CompletionStats {
  beatsCompleted: number;
  beatsTotal: number;
  /** DEPRECATED (CC-08): client-claimed counts — XP/quality only, never mastery. */
  correctAnswers?: number;
  attemptedAnswers?: number;
}

/**
 * The wire body of POST /api/learning/sessions/:id/complete.
 *
 * With a v2 observation the body is the observation plus the beat counts —
 * the client-claimed `correctAnswers/attemptedAnswers` are STRIPPED (the
 * server re-grades every item against the keys it served; the legacy
 * counts are a deprecated fallback that only a pre-contract session, which
 * has no server-issued contentVersion, still sends). Pure, so the "no
 * client correctness travels with an observation" rule is unit-tested.
 */
export function buildCompletionRequestBody(
  stats: CompletionStats,
  observation?: LessonCompletionObservation,
): Record<string, unknown> {
  if (!observation) return { ...stats };
  const { correctAnswers: _correct, attemptedAnswers: _attempted, ...counts } = stats;
  return { ...counts, ...observation };
}
