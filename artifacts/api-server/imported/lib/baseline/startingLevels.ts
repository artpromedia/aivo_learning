import { levelBandIndex, normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";
import type { BaselinePlacement } from "@/lib/api/baseline-new";

/** What one tutor's card says after the baseline (FX01). */
export type StartingLevelKind = "placed" | "finding" | "observation";

export interface StartingLevel {
  tutorSlug: string;
  kind: StartingLevelKind;
  /** Canonical band ("PreK" | "K" | "1".."12"); only set when kind is "placed". */
  band: string | null;
  /** Raw BX02 status of the row the card is built from (test ids, telemetry). */
  status: BaselinePlacement["status"];
}

const KIND_RANK: Record<StartingLevelKind, number> = { placed: 2, observation: 1, finding: 0 };

/**
 * One card per tutor from BX02 placement rows. A tutor that teaches several
 * subjects (Sage) starts at its LOWEST placed band. `earlyDone` (paused or
 * incomplete baseline) keeps only placed rows; everything else becomes "find
 * your level in your first lesson".
 */
export function startingLevels(
  placements: readonly BaselinePlacement[],
  opts: { earlyDone?: boolean } = {},
): StartingLevel[] {
  const byTutor = new Map<string, StartingLevel>();
  for (const p of placements) {
    if (!p.tutorSlug) continue;
    const band = p.status === "placed" ? normalizeLevelBand(p.deliveryBand) : null;
    let kind: StartingLevelKind =
      p.status === "placed" && band ? "placed" : p.status === "observation" ? "observation" : "finding";
    if (opts.earlyDone && kind !== "placed") kind = "finding";
    const next: StartingLevel = { tutorSlug: p.tutorSlug, kind, band: kind === "placed" ? band : null, status: p.status };
    const prev = byTutor.get(p.tutorSlug);
    if (!prev || KIND_RANK[kind] > KIND_RANK[prev.kind]) {
      byTutor.set(p.tutorSlug, next);
    } else if (kind === "placed" && prev.kind === "placed") {
      const a = levelBandIndex(prev.band) ?? Infinity;
      const b = levelBandIndex(band) ?? Infinity;
      if (b < a) byTutor.set(p.tutorSlug, next);
    }
  }
  return [...byTutor.values()];
}
