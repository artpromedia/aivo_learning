/**
 * `pnpm curriculum:coverage` — the honest-coverage machine gate.
 *
 * Every tutor mode file, the item-bank coverage-query header, and the
 * tutor-registry test cite this check: *a `coverageMatrix` band may claim
 * `"authored"` only when a production-ready (non-draft, attested) skill
 * graph covers the band AND the item evidence meets BOTH named floors:*
 *
 *   - `MIN_AUTHORED_ITEMS_PER_BAND` (3): one real, active production item
 *     per difficulty rung (intro/core/stretch) across the band — the
 *     seed-content floor;
 *   - `MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND` (1): EVERY subject the tutor
 *     declares must be backed in that band — a subject with zero items
 *     can no longer ride on a sibling subject's count (F12-6: the old
 *     gate summed across subjects and never looked inside).
 *
 * The report also grades each band's CONTENT DEPTH honestly:
 *
 *   registered            — coverage is declared metadata only (< seed floor)
 *   seed_content          — meets the seed floors; enough to demo, NOT a
 *                           full practice pool
 *   full                  — >= MIN_FULL_ITEMS_PER_SUBJECT_BAND (12) active
 *                           items in every subject: one practice set
 *                           without repeats
 *   production_qualified  — full + task-quality evidence for the band.
 *                           NO evidence source exists today, so no band can
 *                           be production_qualified; the rung is here so a
 *                           future evidence store has a place to land, not
 *                           because anything reaches it.
 *   not_measurable        — the item bank has no counting authority for
 *                           the band (ADULT): an authored claim there is a
 *                           loud violation, never a silent zero.
 *
 * Today's bundled content is SEED-LEVEL everywhere: the gate stays green
 * because "authored" is the seed-floor claim, and the depth column says so
 * instead of pretending completeness.
 *
 * This script walks the live tutor registry, counts through
 * `@aivo/item-bank`'s coverage-query (the single counting authority),
 * resolves graph readiness through `@aivo/skill-graphs` attestations, and
 * FAILS (exit 1) on any authored band the evidence does not support. It
 * also reports — without failing — scaffold bands whose evidence would now
 * support promotion, so honest promotion is a reviewed diff away, never a
 * silent metadata flip.
 *
 * Run:  pnpm curriculum:coverage           (root)
 *       pnpm exec tsx scripts/curriculum-coverage-check.ts   (tutor-svc)
 * Flags: --json   machine-readable report on stdout
 */
import { pathToFileURL } from "node:url";
import {
  authoredItemCountsByBand,
  COVERAGE_GRADE_BANDS,
  type CoverageGradeBand,
} from "@aivo/item-bank";
import {
  SEED_GRAPHS,
  graphBandCoverage,
  isGraphProductionReady,
} from "@aivo/skill-graphs";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";

/** Seed-content floor per band (summed over subjects): one real production
 *  item per difficulty rung (intro/core/stretch). Mirror of the constant the
 *  tutor-registry test pins. */
export const MIN_AUTHORED_ITEMS_PER_BAND = 3;

/** Per-subject floor inside an authored band: every subject the tutor
 *  declares must be backed by at least one active item there (F12-6). */
export const MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND = 1;

/** "full" content depth: one practice set without repeats per subject
 *  (4 items x 3 difficulty rungs). Reported, not yet a CI-failing bar —
 *  today's bundled content is seed-level and says so. */
export const MIN_FULL_ITEMS_PER_SUBJECT_BAND = 12;

export type ContentDepth =
  | "registered"
  | "seed_content"
  | "full"
  | "production_qualified"
  | "not_measurable";

export type BandVerdict =
  | "ok"
  | "violation"
  | "promotable"
  | "scaffold"
  | "not-measurable";

export interface BandReport {
  tutorKey: string;
  band: string;
  declared: string;
  items: number;
  /** Active-item count per declared subject; null = the item bank has no
   *  counting authority for that subject slug. */
  perSubjectItems: Record<string, number | null>;
  contentDepth: ContentDepth;
  graphReady: boolean;
  graphIds: string[];
  verdict: BandVerdict;
  detail: string;
}

/** Whether the item bank can count this band at all. ADULT (and any other
 *  band outside the coverage-query vocabulary) has no counting authority —
 *  it must surface as not_measurable, never as a silent zero. */
export function bandIsMeasurable(band: string): boolean {
  return (COVERAGE_GRADE_BANDS as readonly string[]).includes(band);
}

/** Per-subject active-item counts for one band, through the single counting
 *  authority (`@aivo/item-bank`). null = subject slug outside the item bank. */
export function perSubjectBandCounts(
  subjects: readonly string[],
  band: CoverageGradeBand,
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const subject of subjects) {
    try {
      out[subject] = authoredItemCountsByBand(subject as never)[band] ?? 0;
    } catch {
      out[subject] = null; // no counting authority — never counted as zero
    }
  }
  return out;
}

function subjectFloorsMet(
  perSubject: Record<string, number | null>,
  floor: number,
): boolean {
  // A subject the bank cannot count (null) has no evidence and fails any
  // positive floor — UNKNOWN is never treated as zero-is-fine.
  return Object.values(perSubject).every((n) => n !== null && n >= floor);
}

/**
 * Grade a band's content depth from its per-subject counts.
 * `taskQualityEvidence` is the (future) per-band quality-evidence hook; no
 * such evidence store exists today, so every caller passes false and no
 * band can grade production_qualified.
 */
export function contentDepth(
  perSubject: Record<string, number | null>,
  measurable: boolean,
  taskQualityEvidence = false,
): ContentDepth {
  if (!measurable) return "not_measurable";
  const total = Object.values(perSubject).reduce<number>(
    (sum, n) => sum + (n ?? 0),
    0,
  );
  const seed =
    total >= MIN_AUTHORED_ITEMS_PER_BAND &&
    subjectFloorsMet(perSubject, MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND);
  if (!seed) return "registered";
  if (!subjectFloorsMet(perSubject, MIN_FULL_ITEMS_PER_SUBJECT_BAND)) {
    return "seed_content";
  }
  return taskQualityEvidence ? "production_qualified" : "full";
}

/** The pure verdict for one (tutor, band) cell — extracted so the gate's
 *  policy is unit-testable without the item bank. */
export function bandVerdict(
  declared: string,
  perSubject: Record<string, number | null>,
  graphReady: boolean,
  measurable: boolean,
): { verdict: BandVerdict; detail: string } {
  const total = Object.values(perSubject).reduce<number>(
    (sum, n) => sum + (n ?? 0),
    0,
  );
  const perSubjectText = Object.entries(perSubject)
    .map(([s, n]) => `${s}=${n === null ? "unmeasurable" : n}`)
    .join(" ");
  if (!measurable) {
    if (declared === "authored") {
      return {
        verdict: "violation",
        detail:
          "the item bank has no counting authority for this band — an " +
          "authored claim here cannot be evidence-backed",
      };
    }
    return {
      verdict: "not-measurable",
      detail: "no item bank encodes this band; coverage is declared metadata only",
    };
  }
  const bandFloorOk = total >= MIN_AUTHORED_ITEMS_PER_BAND;
  const zeroSubjects = Object.entries(perSubject)
    .filter(([, n]) => n === null || n < MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND)
    .map(([s]) => s);
  const seedOk = bandFloorOk && zeroSubjects.length === 0;
  const depth = contentDepth(perSubject, measurable);
  if (declared === "authored") {
    if (seedOk && graphReady) {
      return {
        verdict: "ok",
        detail: `${depth}: ${total} items (${perSubjectText}), graph-backed`,
      };
    }
    let why: string;
    if (!bandFloorOk) {
      why = `only ${total} active items (< ${MIN_AUTHORED_ITEMS_PER_BAND})`;
    } else if (zeroSubjects.length > 0) {
      why =
        `subject(s) ${zeroSubjects.join(", ")} below the per-subject floor ` +
        `(< ${MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND}; ${perSubjectText})`;
    } else {
      why = "no production-ready (non-draft, attested) graph covers this band";
    }
    return { verdict: "violation", detail: why };
  }
  if (seedOk && graphReady) {
    return {
      verdict: "promotable",
      detail: `${depth}: ${total} items (${perSubjectText}) + ready graph — promotion is a reviewed diff away`,
    };
  }
  return {
    verdict: "scaffold",
    detail: `${total} items (${perSubjectText}), graph ${graphReady ? "ready" : "not ready"}`,
  };
}

/** Walk the live registry and grade every declared band. */
export function buildReports(): BandReport[] {
  const reports: BandReport[] = [];
  const graphsById = new Map(SEED_GRAPHS.map((g) => [g.id, g]));

  for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
    // Which of the tutor's graphs are production-ready, and which bands
    // does each cover?
    const readyBandCoverage = new Set<string>();
    const readyGraphIds: string[] = [];
    for (const graphId of def.skillGraphRefs) {
      const graph = graphsById.get(graphId);
      if (!graph || !isGraphProductionReady(graph)) continue;
      readyGraphIds.push(graphId);
      for (const band of graphBandCoverage(graph)) readyBandCoverage.add(band);
    }

    for (const band of def.gradeBands) {
      const declared = def.coverageMatrix?.[band] ?? "(absent)";
      const measurable = bandIsMeasurable(band);
      const perSubjectItems = measurable
        ? perSubjectBandCounts(def.subjects, band as CoverageGradeBand)
        : Object.fromEntries(def.subjects.map((s) => [s, null]));
      const items = Object.values(perSubjectItems).reduce<number>(
        (sum, n) => sum + (n ?? 0),
        0,
      );
      const graphReady = readyBandCoverage.has(band);
      const { verdict, detail } = bandVerdict(
        declared,
        perSubjectItems,
        graphReady,
        measurable,
      );
      reports.push({
        tutorKey,
        band,
        declared,
        items,
        perSubjectItems,
        contentDepth: contentDepth(perSubjectItems, measurable),
        graphReady,
        graphIds: readyGraphIds,
        verdict,
        detail,
      });
    }
  }
  return reports;
}

function main(): void {
  const json = process.argv.includes("--json");
  const reports = buildReports();

  const violations = reports.filter((r) => r.verdict === "violation");
  const promotable = reports.filter((r) => r.verdict === "promotable");
  const qualified = reports.filter(
    (r) => r.contentDepth === "production_qualified",
  );

  if (json) {
    process.stdout.write(
      JSON.stringify(
        {
          thresholds: {
            minAuthoredItemsPerBand: MIN_AUTHORED_ITEMS_PER_BAND,
            minAuthoredItemsPerSubjectBand: MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND,
            minFullItemsPerSubjectBand: MIN_FULL_ITEMS_PER_SUBJECT_BAND,
          },
          // kept for older consumers of the report shape
          minAuthoredItemsPerBand: MIN_AUTHORED_ITEMS_PER_BAND,
          productionQualifiedBands: qualified,
          violations,
          promotable,
          reports,
        },
        null,
        2,
      ) + "\n",
    );
  } else {
    const pad = (s: string, n: number) => s.padEnd(n);
    console.log(
      `curriculum:coverage — authored bands need ≥${MIN_AUTHORED_ITEMS_PER_BAND} active items ` +
        `(≥${MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND} per subject) + a production-ready graph\n`,
    );
    for (const [tutorKey] of Object.entries(TUTOR_REGISTRY)) {
      const rows = reports.filter((r) => r.tutorKey === tutorKey);
      const cells = rows
        .map((r) => {
          const mark =
            r.verdict === "ok"
              ? "✓"
              : r.verdict === "violation"
                ? "✗"
                : r.verdict === "promotable"
                  ? "△"
                  : r.verdict === "not-measurable"
                    ? "?"
                    : "·";
          return `${r.band}:${mark}${r.items}`;
        })
        .join(" ");
      console.log(`${pad(tutorKey, 9)} ${cells}`);
    }
    console.log(
      "\n✓ authored+proven  ✗ authored VIOLATION  △ promotable  · scaffold  ? not measurable",
    );
    const depths = new Set(reports.map((r) => r.contentDepth));
    console.log(
      `\nContent depth: ${[...depths].sort().join(", ")} — ` +
        `${qualified.length} band(s) production_qualified ` +
        "(no task-quality evidence store exists yet, so 0 is the only honest number).",
    );
    if (promotable.length > 0) {
      console.log(`\nPromotable bands (${promotable.length}):`);
      for (const r of promotable) {
        console.log(`  ${r.tutorKey} ${r.band}: ${r.detail}`);
      }
    }
    if (violations.length > 0) {
      console.error(`\nVIOLATIONS (${violations.length}):`);
      for (const r of violations) {
        console.error(`  ${r.tutorKey} ${r.band}: declared authored but ${r.detail}`);
      }
    }
  }

  if (violations.length > 0) {
    process.exitCode = 1;
  }
}

// Run only as a CLI — the registry test and the gate unit test import the
// exported policy functions without executing the walk.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
