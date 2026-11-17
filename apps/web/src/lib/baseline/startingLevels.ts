import { levelBandIndex, normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";
import type { BaselinePlacement } from "@/lib/api/baseline-new";

/** What one tutor's card says after the baseline (FX01 / C5). */
export type StartingLevelKind = "placed" | "provisional" | "deferred" | "finding" | "observation";

export interface StartingLevel {
  tutorSlug: string;
  kind: StartingLevelKind;
  /** Canonical band ("PreK" | "K" | "1".."12"); set when kind is "placed" or "provisional". */
  band: string | null;
  /** Raw BX02/C5 status of the row the card is built from (test ids, telemetry). */
  status: BaselinePlacement["status"];
  /** Optional C5 machine reason (e.g. "no_independent_evidence", "below_min_items", "no_items_in_bank"). */
  reason?: string | null;
}

const KIND_RANK: Record<StartingLevelKind, number> = {
  placed: 4,
  provisional: 3,
  observation: 2,
  deferred: 1,
  finding: 0,
};

const isBandedKind = (k: StartingLevelKind): k is "placed" | "provisional" =>
  k === "placed" || k === "provisional";

/**
 * One card per tutor from BX02/C5 placement rows. A tutor that teaches several
 * subjects (Sage) starts at its LOWEST placed/provisional band; if any of its
 * banded subjects is provisional, the tutor card stays provisional (never
 * claiming sufficient). `earlyDone` (paused or incomplete baseline) keeps only
 * sufficient/placed rows; everything else becomes "find your level in your
 * first lesson".
 */
export function startingLevels(
  placements: readonly BaselinePlacement[],
  opts: { earlyDone?: boolean } = {},
): StartingLevel[] {
  const byTutor = new Map<string, StartingLevel>();
  for (const p of placements) {
    if (!p.tutorSlug) continue;
    const hasSufficient = p.status === "sufficient" || p.status === "placed";
    const hasProvisional = p.status === "provisional";
    const band = hasSufficient || hasProvisional ? normalizeLevelBand(p.deliveryBand) : null;
    let kind: StartingLevelKind =
      hasSufficient && band
        ? "placed"
        : hasProvisional && band
          ? "provisional"
          : p.status === "observation"
            ? "observation"
            : p.status === "deferred"
              ? "deferred"
              : "finding";
    if (opts.earlyDone && kind !== "placed") kind = "finding";
    const next: StartingLevel = {
      tutorSlug: p.tutorSlug,
      kind,
      band: isBandedKind(kind) ? band : null,
      status: p.status,
      ...(p.reason !== undefined ? { reason: p.reason } : {}),
    };
    const prev = byTutor.get(p.tutorSlug);
    if (!prev) {
      byTutor.set(p.tutorSlug, next);
      continue;
    }
    if (isBandedKind(kind) && isBandedKind(prev.kind)) {
      const a = levelBandIndex(prev.band) ?? Infinity;
      const b = levelBandIndex(next.band) ?? Infinity;
      const pick = b < a ? next : prev;
      const combinedKind: StartingLevelKind =
        prev.kind === "provisional" || next.kind === "provisional" ? "provisional" : "placed";
      const combinedStatus =
        combinedKind === "provisional"
          ? next.kind === "provisional" && (b < a || prev.kind !== "provisional")
            ? next.status
            : prev.status
          : pick.status;
      byTutor.set(p.tutorSlug, {
        ...pick,
        kind: combinedKind,
        status: combinedStatus,
      });
    } else if (KIND_RANK[kind] > KIND_RANK[prev.kind]) {
      byTutor.set(p.tutorSlug, next);
    }
  }
  return [...byTutor.values()];
}
