/**
 * Typed exits of the native adaptive Discovery runner (screens/Baseline.tsx).
 *
 * The runner used to signal every exit — a finalized run, "Save for later",
 * a service error, an unsupported grade band and a declined consent — through
 * one ambiguous `onComplete()`, so hosts advanced into profile review on runs
 * that were never finalized. Each exit is now a distinct outcome bound to the
 * learner it ran for; only a `finalized` outcome carrying the committed
 * profile revision may open profile review, and only for the same learner.
 */
export type BaselineOutcome =
  | {
      kind: "finalized";
      learnerId: string;
      sessionId: string;
      /** The committed adaptive-profile revision the finalize produced (read back). */
      profileVersion: number;
    }
  | {
      kind: "savedForLater";
      learnerId: string;
      sessionId: string | null;
      /** Whether the server acknowledged the pause; answers already sent stay saved either way. */
      pause: "server_paused" | "pause_failed" | "not_started";
    }
  | { kind: "consentDeclined"; learnerId: string }
  | { kind: "unsupported"; learnerId: string; code: string }
  | { kind: "unavailable"; learnerId: string };

export type BaselineOutcomeKind = BaselineOutcome["kind"];

/** True only for a finalization receipt that belongs to `expectedLearnerId`. */
export function opensProfileReview(outcome: BaselineOutcome, expectedLearnerId: string): boolean {
  return (
    outcome.kind === "finalized" &&
    Boolean(expectedLearnerId) &&
    outcome.learnerId === expectedLearnerId &&
    Number.isInteger(outcome.profileVersion) &&
    outcome.profileVersion > 0
  );
}

/** Highest committed revision in a profile-revision list, or null when none is committed. */
export function committedProfileVersion(revisions: ReadonlyArray<{ profileVersion: number }>): number | null {
  let best: number | null = null;
  for (const rev of revisions) {
    if (Number.isInteger(rev.profileVersion) && rev.profileVersion > 0 && (best === null || rev.profileVersion > best)) {
      best = rev.profileVersion;
    }
  }
  return best;
}
