#!/usr/bin/env node
/**
 * Generate JSON Schema artifacts (schemas/<Contract>.schema.json) from the
 * Zod contract registry, for non-TypeScript consumers (Python services, data
 * pipelines, OpenAPI components).
 *
 * Usage:
 *   node scripts/generate-json-schemas.mjs          # write files
 *   node scripts/generate-json-schemas.mjs --check  # fail if files are stale
 *
 * Requires a prior `pnpm build` (imports the compiled dist output).
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zodToJsonSchema } from "zod-to-json-schema";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distSchema = join(pkgRoot, "dist", "schema.js");
const outDir = join(pkgRoot, "schemas");

if (!existsSync(distSchema)) {
  console.error("dist/schema.js not found — run `pnpm build` first.");
  process.exit(1);
}

const { CONTRACT_SCHEMAS } = await import(distSchema);
const { CONTRACT_VERSION } = await import(join(pkgRoot, "dist", "version.js"));
const { applyCrossFieldRefinements } = await import(join(pkgRoot, "dist", "json-schema-refinements.js"));

const checkMode = process.argv.includes("--check");
mkdirSync(outDir, { recursive: true });

let stale = 0;
for (const [name, schema] of Object.entries(CONTRACT_SCHEMAS)) {
  // Cross-field refinements (.refine rules) are attached by the shared
  // src/json-schema-refinements.ts — the same code src/artifacts.test.ts uses.
  const json = applyCrossFieldRefinements(
    name,
    zodToJsonSchema(schema, {
      name,
      target: "jsonSchema7",
      errorMessages: false,
    }),
  );
  const artifact = {
    $id: `https://contracts.aivolearning.com/${CONTRACT_VERSION}/${name}.schema.json`,
    contractVersion: CONTRACT_VERSION,
    ...json,
  };
  const body = `${JSON.stringify(artifact, null, 2)}\n`;
  const file = join(outDir, `${name}.schema.json`);
  if (checkMode) {
    const current = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (current !== body) {
      console.error(`STALE: ${name}.schema.json does not match src/schema.ts`);
      stale += 1;
    }
  } else {
    writeFileSync(file, body);
    console.log(`wrote schemas/${name}.schema.json`);
  }
}

if (checkMode) {
  if (stale > 0) {
    console.error(`${stale} artifact(s) stale — run \`pnpm schemas:generate\`.`);
    process.exit(1);
  }
  console.log("JSON Schema artifacts are in sync with src/schema.ts.");
}
