/**
 * Machine-readable tutor × subject × grade coverage matrix (B02/BR02).
 *
 * The audit's probe found 118/182 tutor-grade cells with no grade-matched
 * registered candidate while the tutor DECLARED the band. This matrix makes
 * that drift visible from the SAME authority the planner uses — the real
 * candidate resolver (published CMS catalog + seed registry, quarantine and
 * review gates applied) — so a declared band whose content cannot actually
 * resolve reads `unresolvable`, and a band served only by the starter floor
 * reads `starter_only`, never "covered".
 *
 * Every intended cell is INCLUDED, whatever its status: unsupported cells
 * are rows, not omissions. One practice set (a starter) is not a year of
 * curriculum; this matrix never claims otherwise.
 */
import { listTutorDefinitions } from "../modes/registry.js";
import {
  resolvePlanContentPacks,
  resolvePlanContentPacksWithCms,
  type PlanContentPackCandidate,
} from "../routes/learningPlan.js";

/** The K-12 grade cells every intended tutor is checked against. */
export const COVERAGE_BANDS: readonly string[] = [
  "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
] as const;

export type CoverageResolution =
  /** ≥1 reviewed candidate authored at exactly this band. */
  | "covered_exact"
  /** Only band-group coverage (e.g. a K-2 pack for grade 1). */
  | "covered_band_group"
  /** Only the starter floor resolves — one practice set, NOT coverage. */
  | "starter_only"
  /** The tutor declares the band but no candidate resolves at all. */
  | "unresolvable";

export interface CoverageCell {
  tutorKey: string;
  subject: string;
  gradeBand: string;
  /** What the tutor definition CLAIMS for the band. */
  declared: "authored" | "scaffold" | "missing" | "not_declared";
  /** What the planner's own resolver can actually serve. */
  resolution: CoverageResolution;
  /** Honest provenance for covered cells (cms:…/default:…/starter). */
  candidateSources: string[];
}

export interface CoverageMatrix {
  generatedAt: string;
  /** Whether the published CMS catalog was consulted (db available). */
  includesCmsCatalog: boolean;
  cells: CoverageCell[];
  summary: Record<CoverageResolution | "total", number>;
}

function classify(
  candidates: readonly PlanContentPackCandidate[],
  subject: string,
  band: string,
): { resolution: CoverageResolution; sources: string[] } {
  const subjectLower = subject.toLowerCase();
  const inSubject = candidates.filter(
    (c) => String(c.pack.subject ?? "").toLowerCase() === subjectLower,
  );
  const exact = inSubject.filter((c) => c.source !== "starter" && c.pack.gradeBand === band);
  if (exact.length > 0) {
    return { resolution: "covered_exact", sources: exact.map((c) => c.source) };
  }
  const group = inSubject.filter((c) => c.source !== "starter");
  if (group.length > 0) {
    return { resolution: "covered_band_group", sources: group.map((c) => c.source) };
  }
  const starter = inSubject.filter((c) => c.source === "starter");
  if (starter.length > 0) {
    return { resolution: "starter_only", sources: starter.map((c) => c.source) };
  }
  return { resolution: "unresolvable", sources: [] };
}

/**
 * Compute the full matrix. With a db handle the published CMS catalog is a
 * first-class source (platform-global scope); without one, seeds only —
 * `includesCmsCatalog` records which, so a seeds-only run can never pass as
 * the production answer.
 */
export async function computeTutorCoverageMatrix(db: any | null): Promise<CoverageMatrix> {
  const cells: CoverageCell[] = [];
  for (const [tutorKey, def] of listTutorDefinitions()) {
    for (const subject of def.subjects) {
      for (const band of COVERAGE_BANDS) {
        const declaredRaw = (def.coverageMatrix as Record<string, string> | undefined)?.[band];
        const declared: CoverageCell["declared"] = !def.gradeBands.includes(band as never)
          ? "not_declared"
          : declaredRaw === "authored" || declaredRaw === "scaffold" || declaredRaw === "missing"
            ? declaredRaw
            : "missing";
        const candidates = db
          ? await resolvePlanContentPacksWithCms(db, null, tutorKey, undefined, band)
          : resolvePlanContentPacks(tutorKey, undefined, band);
        const { resolution, sources } = classify(candidates, subject, band);
        cells.push({
          tutorKey,
          subject,
          gradeBand: band,
          declared,
          resolution,
          candidateSources: sources,
        });
      }
    }
  }
  const summary: CoverageMatrix["summary"] = {
    covered_exact: 0,
    covered_band_group: 0,
    starter_only: 0,
    unresolvable: 0,
    total: cells.length,
  };
  for (const cell of cells) summary[cell.resolution] += 1;
  return {
    generatedAt: new Date().toISOString(),
    includesCmsCatalog: !!db,
    cells,
    summary,
  };
}
