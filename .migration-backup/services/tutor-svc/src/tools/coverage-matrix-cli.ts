/**
 * Coverage-matrix CLI (B02/BR02). Prints the tutor × subject × K-12
 * coverage matrix computed from the planner's own candidate resolver.
 *
 *   pnpm --filter @aivo/tutor-svc exec tsx src/tools/coverage-matrix-cli.ts [out.json]
 *
 * With DATABASE_URL set the published CMS catalog is included; without it
 * the output is seeds-only and says so (`includesCmsCatalog: false`) — a
 * seeds-only run is NOT the production coverage answer.
 */
import { writeFileSync } from "node:fs";
import { computeTutorCoverageMatrix } from "../lib/coverageMatrix.js";

async function main(): Promise<number> {
  let db: any = null;
  let closeDb: ((db: any) => Promise<void>) | null = null;
  if (process.env.DATABASE_URL) {
    const dbModule = await import("@aivo/db");
    db = dbModule.createDb(process.env.DATABASE_URL);
    closeDb = dbModule.closeDb;
  }
  try {
    const matrix = await computeTutorCoverageMatrix(db);
    const json = JSON.stringify(matrix, null, 2);
    const outPath = process.argv[2];
    if (outPath) {
      writeFileSync(outPath, `${json}\n`);
      console.error(`coverage matrix written to ${outPath}`);
    } else {
      console.log(json);
    }
    console.error(
      `cells=${matrix.summary.total} exact=${matrix.summary.covered_exact} ` +
        `group=${matrix.summary.covered_band_group} starter_only=${matrix.summary.starter_only} ` +
        `unresolvable=${matrix.summary.unresolvable} cms=${matrix.includesCmsCatalog}`,
    );
    return 0;
  } finally {
    if (db && closeDb) await closeDb(db);
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
