/**
 * Beat-progress cursor — the durable record of how far a learner got through a
 * lesson's beats. Persisted on the lesson session (sessionData.beatProgress) on
 * every beat capture, so a resumed session can pick up where the learner left
 * off and analytics can see per-beat progress + accuracy. Pure + side-effect
 * free so it unit-tests without a DB.
 */
export interface BeatProgress {
  /** Highest beat index the learner has reached (0-based; -1 = none yet). */
  lastBeatIndex: number;
  /** Distinct beat ids the learner has captured a response on. */
  completedBeatIds: string[];
  /** Total captures recorded (includes retries). */
  captures: number;
  /** How many captures were correct. */
  correctCount: number;
  updatedAt: string;
}

export interface BeatCapturePayload {
  beatId?: unknown;
  beatIndex?: unknown;
  correct?: unknown;
}

/** Fold a single beat capture into the running cursor. */
export function mergeBeatProgress(
  prev: BeatProgress | undefined,
  payload: BeatCapturePayload | undefined,
  now: string,
): BeatProgress {
  const base: BeatProgress = prev ?? {
    lastBeatIndex: -1,
    completedBeatIds: [],
    captures: 0,
    correctCount: 0,
    updatedAt: now,
  };
  const beatId = typeof payload?.beatId === "string" ? payload.beatId : undefined;
  const beatIndex = typeof payload?.beatIndex === "number" ? payload.beatIndex : base.lastBeatIndex;
  const completedBeatIds =
    beatId && !base.completedBeatIds.includes(beatId)
      ? [...base.completedBeatIds, beatId]
      : base.completedBeatIds;
  return {
    lastBeatIndex: Math.max(base.lastBeatIndex, beatIndex),
    completedBeatIds,
    captures: base.captures + 1,
    correctCount: base.correctCount + (payload?.correct === true ? 1 : 0),
    updatedAt: now,
  };
}
