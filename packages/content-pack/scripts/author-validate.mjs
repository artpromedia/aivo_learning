#!/usr/bin/env node
/**
 * Authoring-loop validator: compile ONE seed module (plus only the files it
 * imports) to a private temp dir and run the production-authoring floor on
 * every ContentPack it exports.
 *
 * This deliberately avoids the package-wide `pnpm build`: while several
 * packs are being authored in parallel, a syntax error in someone else's
 * seed must not block validating yours.
 *
 * Usage (from packages/content-pack):
 *   node scripts/author-validate.mjs src/seeds/math-k-fall-2026.ts
 *   node scripts/author-validate.mjs /abs/path/to/services/tutor-svc/src/content-packs/nova.pack.ts
 *
 * Requires `dist/validate-floor.js` to exist (built once from the contract
 * sources; seed edits never require rebuilding it).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.join(here, "..");

const input = process.argv[2];
if (!input) {
  console.error("usage: author-validate.mjs <path-to-seed.ts>");
  process.exit(2);
}
const srcFile = path.resolve(input);

// The compiled output must live INSIDE the package that owns the source
// file so Node can resolve its workspace imports (e.g.
// "@aivo/content-pack/authoring" from a tutor-svc starter pack) by walking
// up to that package's node_modules.
function owningPackageRoot(file) {
  let dir = path.dirname(file);
  while (dir !== path.dirname(dir)) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    dir = path.dirname(dir);
  }
  return pkgRoot;
}

const outDir = mkdtempSync(path.join(owningPackageRoot(srcFile), ".author-validate-"));
process.on("exit", () => {
  try {
    rmSync(outDir, { recursive: true, force: true });
  } catch {
    /* best-effort cleanup */
  }
});
try {
  execFileSync(
    "npx",
    [
      "tsc",
      srcFile,
      "--outDir",
      outDir,
      "--module",
      "nodenext",
      "--moduleResolution",
      "nodenext",
      "--target",
      "es2022",
      "--strict",
      "--skipLibCheck",
    ],
    { cwd: pkgRoot, stdio: "inherit" },
  );
} catch {
  console.error("\n✗ TypeScript compilation failed — fix the errors above.");
  process.exit(1);
}

// tsc mirrors the source tree under outDir using the inferred rootDir; find
// the emitted file matching the input basename.
function findEmitted(dir, base) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      const found = findEmitted(full, base);
      if (found) return found;
    } else if (entry === base) {
      return full;
    }
  }
  return null;
}

const emitted = findEmitted(outDir, path.basename(srcFile).replace(/\.ts$/, ".js"));
if (!emitted) {
  console.error(`✗ could not locate compiled output for ${srcFile} under ${outDir}`);
  process.exit(1);
}

const { validateAuthoredPackFloor } = await import(
  path.join(pkgRoot, "dist", "validate-floor.js")
);
const mod = await import(emitted);
const packs = Object.values(mod).filter(
  (v) => v && typeof v === "object" && typeof v.id === "string" && Array.isArray(v.activities),
);
if (packs.length === 0) {
  console.error(`✗ ${path.basename(srcFile)}: no ContentPack export found`);
  process.exit(1);
}

let failures = 0;
for (const pack of packs) {
  const issues = validateAuthoredPackFloor(pack);
  if (issues.length === 0) {
    const phases = {};
    for (const a of pack.activities) phases[a.phase] = (phases[a.phase] ?? 0) + 1;
    console.log(
      `✓ ${pack.id} clears the production-authoring floor — ${pack.activities.length} activities (${Object.entries(
        phases,
      )
        .map(([k, v]) => `${k}:${v}`)
        .join(", ")}), ${pack.assets?.length ?? 0} assets`,
    );
  } else {
    failures += 1;
    console.error(`✗ ${pack.id} — ${issues.length} issue(s):`);
    for (const issue of issues) {
      console.error(`    [${issue.code}]${issue.refId ? ` (${issue.refId})` : ""} ${issue.detail}`);
    }
  }
}
process.exit(failures === 0 ? 0 : 1);
