#!/usr/bin/env tsx
/**
 * Import a calibration (scale) artifact into `measurement_scale_artifacts`
 * (migration 0298; implementation contract §5.8). The artifact is validated
 * with @aivo/scoring `validateScaleArtifact` and its digest recomputed BEFORE
 * any database access; an artifact version is immutable — re-importing the
 * identical document is a no-op, changed content under an existing version
 * is refused (publish a new version). Logic: lib/scale-artifact-import.ts.
 *
 * `--production` (implied by NODE_ENV=production / staging) refuses
 * `test_only` artifacts, exactly as every production / staging loader does.
 * No production artifact ships in this repository.
 *
 * Usage (from packages/db):
 *   DATABASE_URL=... tsx scripts/import-scale-artifact.ts <artifact.json> [--production]
 * or from the repo root:
 *   pnpm assessment:scale-artifact:import <artifact.json> [--production]   (a relative path resolves from packages/db)
 *
 * Exit codes: 0 imported / unchanged; 1 refused (reasons on stderr, nothing
 * written); 2 usage.
 */
import { readFileSync } from "node:fs";

import { createDb } from "../src/index.js";
import {
  ScaleArtifactImportError,
  importScaleArtifact,
  prepareScaleArtifactImport,
} from "./lib/scale-artifact-import.js";

function usage(message: string): never {
  console.error(`${message}\nusage: import-scale-artifact.ts <artifact.json> [--production]`);
  process.exit(2);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a.startsWith("--") && a !== "--production");
  if (unknown.length > 0) usage(`unknown option(s): ${unknown.join(", ")}`);
  const files = args.filter((a) => !a.startsWith("--"));
  if (files.length !== 1) usage("exactly one artifact file is required");
  const production =
    args.includes("--production") || process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";

  let input: unknown;
  try {
    input = JSON.parse(readFileSync(files[0], "utf8"));
  } catch (err) {
    usage(`cannot read ${files[0]} as JSON: ${(err as Error).message}`);
  }
  // Fail before connecting: nothing is written for an artifact that does not validate.
  prepareScaleArtifactImport(input, { production });

  const url = process.env.DATABASE_URL;
  if (!url) usage("DATABASE_URL is required");
  const db = createDb(url, { max: 1 });
  try {
    const r = await importScaleArtifact(db, input, { production });
    console.log(
      r.outcome === "imported"
        ? `Imported scale artifact ${r.key}@${r.version} (${r.scope}, ${r.artifactId}), digest ${r.digest}.`
        : `${r.key}@${r.version} already imported and identical (digest ${r.digest}) - no-op.`,
    );
  } finally {
    await (db as unknown as { $client: { end: (o?: { timeout?: number }) => Promise<void> } }).$client.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err instanceof ScaleArtifactImportError ? err.message : `import failed: ${(err as Error)?.stack ?? err}`);
  process.exit(1);
});
