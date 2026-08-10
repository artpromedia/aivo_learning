#!/usr/bin/env node
/**
 * Emit `data/grade-band-schemes.json` from the TypeScript registry in
 * `src/grade-scheme.ts`.
 *
 * The TS module is the SINGLE source of truth. This artifact exists so the
 * Python side of the platform (curriculum-svc's snapshot compiler) can read
 * the same table at build time without duplicating it — the house pattern
 * for a cross-language constant, with a drift gate rather than trust.
 *
 * Reads from `dist/`, so `pnpm build` must run first.
 *
 *   node scripts/emit-grade-schemes.mjs           # write the artifact
 *   node scripts/emit-grade-schemes.mjs --check   # exit 1 if it has drifted
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(HERE, "..");
const OUT_PATH = resolve(PKG_ROOT, "data", "grade-band-schemes.json");
const DIST_ENTRY = resolve(PKG_ROOT, "dist", "grade-scheme.js");

if (!existsSync(DIST_ENTRY)) {
  console.error(`✗ ${DIST_ENTRY} not found — run \`pnpm build\` first.`);
  process.exit(1);
}

const { gradeSchemeRegistryJson } = await import(DIST_ENTRY);
const rendered = JSON.stringify(gradeSchemeRegistryJson(), null, 2) + "\n";

if (process.argv.includes("--check")) {
  const current = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, "utf8") : "";
  if (current !== rendered) {
    console.error(
      "✗ data/grade-band-schemes.json is stale — run " +
        "`pnpm --filter @aivo/scoring run schemes:generate` and commit.",
    );
    process.exit(1);
  }
  console.log("✓ data/grade-band-schemes.json matches src/grade-scheme.ts");
  process.exit(0);
}

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, rendered, "utf8");
const parsed = JSON.parse(rendered);
console.log(
  `✓ wrote data/grade-band-schemes.json — ${parsed.schemes.length} mapped schemes, ` +
    `${parsed.unmappedSchemeCodes.length} declared-but-unmapped.`,
);
