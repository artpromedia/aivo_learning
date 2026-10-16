/**
 * D04 ended-access decision (web + mobile share this via the `@/` alias).
 *
 * `GET /api/access/learners` returns `{ learners, endedGrants }`: grants that
 * ENDED for the caller in the last 30 days. A revoked caregiver must never
 * land on the generic "no learners yet" empty state — the ended grant proves
 * access existed and ended, which is the AccessEndedGate's job to say.
 *
 * The decision is pure and identical on every surface:
 *   - the stored/selected learner is in endedGrants → "ended"
 *   - no active learner at all and endedGrants is non-empty → "ended" (first)
 *   - no learners and no ended grants → generic "empty"
 *   - learners remain → "active"
 */
import type { EndedGrantRef } from "@/lib/api/wire/access";

export type EndedAccessDecision =
  | { kind: "ended"; grant: EndedGrantRef }
  | { kind: "empty" }
  | { kind: "active" };

export function endedAccessDecision(input: {
  learners: Array<{ learnerId: string }>;
  endedGrants?: EndedGrantRef[] | null;
  selectedLearnerId?: string | null;
}): EndedAccessDecision {
  const ended = input.endedGrants ?? [];
  if (input.selectedLearnerId) {
    const sel = ended.find((g) => g.learnerId === input.selectedLearnerId);
    if (sel) return { kind: "ended", grant: sel };
  }
  if (input.learners.length === 0) {
    return ended.length > 0 ? { kind: "ended", grant: ended[0] } : { kind: "empty" };
  }
  return { kind: "active" };
}

/** Purge learner-scoped client storage for each ended learner id (web). */
export function purgeEndedGrantStorage(endedGrants: EndedGrantRef[]): void {
  try {
    for (const store of [window.sessionStorage, window.localStorage]) {
      const doomed: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && endedGrants.some((g) => k.includes(g.learnerId))) doomed.push(k);
      }
      doomed.forEach((k) => store.removeItem(k));
    }
  } catch {
    // storage unavailable (SSR/test) — nothing to purge.
  }
}
