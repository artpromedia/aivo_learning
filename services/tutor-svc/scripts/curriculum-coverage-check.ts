/**
 * `pnpm curriculum:coverage` — the honest-coverage machine gate.
 *
 * Every tutor mode file, the item-bank coverage-query header, and the
 * tutor-registry test cite this check: *a `coverageMatrix` band may claim
 * `"authored"` only when ≥ MIN_AUTHORED_ITEMS_PER_BAND real, active
 * production items back it (summed over the tutor's subjects) AND a
 * production-ready (non-draft, attested) skill graph covers the band.*
 *
 * This script is that check, executable: it walks the live tutor
 * registry, counts through `@aivo/item-bank`'s coverage-query (the single
 * counting authority), resolves graph readiness through
 * `@aivo/skill-graphs` attestations, and FAILS (exit 1) on any authored
 * band the evidence does not support. It also reports — without failing —
 * scaffold bands whose evidence would now support promotion, so honest
 * promotion is a reviewed diff away, never a silent metadata flip.
 *
 * Run:  pnpm curriculum:coverage           (root)
 *       pnpm exec tsx scripts/curriculum-coverage-check.ts   (tutor-svc)
 * Flags: --json   machine-readable report on stdout
 */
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
import type { Subject } from "@aivo/skill-graphs";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";

/** Mirror of the constant the tutor-registry test pins. */
export const MIN_AUTHORED_ITEMS_PER_BAND = 3;

interface BandReport {
  tutorKey: string;
  band: string;
  declared: string;
  items: number;
  graphReady: boolean;
  graphIds: string[];
  verdict: "ok" | "violation" | "promotable" | "scaffold";
  detail: string;
}

function bandCountsFor(subjects: readonly string[]): Record<CoverageGradeBand, number> {
  const totals = Object.fromEntries(
    COVERAGE_GRADE_BANDS.map((band) => [band, 0]),
  ) as Record<CoverageGradeBand, number>;
  for (const subject of subjects) {
    let counts: Partial<Record<CoverageGradeBand, number>>;
    try {
      counts = authoredItemCountsByBand(subject as never);
    } catch {
      continue; // a subject slug outside the item bank counts as zero
    }
    for (const band of COVERAGE_GRADE_BANDS) {
      totals[band] += counts[band] ?? 0;
    }
  }
  return totals;
}

function main(): void {
  const json = process.argv.includes("--json");
  const reports: BandReport[] = [];
  const graphsById = new Map(SEED_GRAPHS.map((g) => [g.id, g]));

  for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
    const counts = bandCountsFor(def.subjects as readonly Subject[]);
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
      const items =
        band === "ADULT" ? 0 : (counts[band as CoverageGradeBand] ?? 0);
      const graphReady = readyBandCoverage.has(band);
      const itemsOk = items >= MIN_AUTHORED_ITEMS_PER_BAND;
      let verdict: BandReport["verdict"];
      let detail: string;
      if (declared === "authored") {
        if (itemsOk && graphReady) {
          verdict = "ok";
          detail = `${items} items, graph-backed`;
        } else {
          verdict = "violation";
          detail = !itemsOk
            ? `only ${items} active items (< ${MIN_AUTHORED_ITEMS_PER_BAND})`
            : "no production-ready (non-draft, attested) graph covers this band";
        }
      } else if (itemsOk && graphReady) {
        verdict = "promotable";
        detail = `${items} items + ready graph — promotion is a reviewed diff away`;
      } else {
        verdict = "scaffold";
        detail = `${items} items, graph ${graphReady ? "ready" : "not ready"}`;
      }
      reports.push({
        tutorKey,
        band,
        declared,
        items,
        graphReady,
        graphIds: readyGraphIds,
        verdict,
        detail,
      });
    }
  }

  const violations = reports.filter((r) => r.verdict === "violation");
  const promotable = reports.filter((r) => r.verdict === "promotable");

  if (json) {
    process.stdout.write(
      JSON.stringify(
        {
          minAuthoredItemsPerBand: MIN_AUTHORED_ITEMS_PER_BAND,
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
      `curriculum:coverage — authored bands need ≥${MIN_AUTHORED_ITEMS_PER_BAND} active items + a production-ready graph\n`,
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
                  : "·";
          return `${r.band}:${mark}${r.items}`;
        })
        .join(" ");
      console.log(`${pad(tutorKey, 9)} ${cells}`);
    }
    console.log("\n✓ authored+proven  ✗ authored VIOLATION  △ promotable  · scaffold");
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

main();
