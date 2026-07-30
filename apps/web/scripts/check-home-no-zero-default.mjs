#!/usr/bin/env node
/**
 * Role Home Framework state-honesty gate (design_handoff_home_experience
 * doc 13): unavailable data must NEVER render as a zero.
 *
 * `?? 0` (and its `|| 0` sibling) on a read that can fail turns "the service
 * is down" into "Day streak 0" — the exact defect class the recomposed homes
 * exist to remove (audit items P1/C2). Doc 13 keeps eight distinct
 * conditions; a zero is legal only when the server really said zero.
 *
 * Scope is every home surface (the W6 cleanup retired the legacy homes, so
 * the recomposed compositions below are the only ones):
 *   - apps/web/src/components/home/**
 *   - the *V2 role homes (parent/learner/teacher/therapist/caregiver)
 *   - apps/mobile/src/components/home/**
 *
 * Usage: node scripts/check-home-no-zero-default.mjs   (exit 1 on finding)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(webRoot, "..", "..");

const SCAN_DIRS = [
  path.join(webRoot, "src", "components", "home"),
  path.join(repoRoot, "apps", "mobile", "src", "components", "home"),
];

const SCAN_GLOBS = [
  path.join(webRoot, "src", "components", "parent", "ParentHomeV2.tsx"),
  path.join(webRoot, "src", "components", "learner", "LearnerHomeV2.tsx"),
  path.join(webRoot, "src", "components", "teacher", "TeacherHomeV2.tsx"),
  path.join(webRoot, "src", "components", "therapist", "TherapistHomeV2.tsx"),
  path.join(webRoot, "src", "components", "caregiver", "CaregiverHomeV2.tsx"),
];

const ZERO_DEFAULT = /\?\?\s*0(?![.\dxn])|\|\|\s*0(?![.\dxn])/;

function collect(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const files = [...SCAN_DIRS.flatMap((d) => collect(d)), ...SCAN_GLOBS.filter((f) => fs.existsSync(f))];

const failures = [];
for (const file of files) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const code = line.split("//")[0];
    if (ZERO_DEFAULT.test(code)) {
      failures.push(`${path.relative(repoRoot, file)}:${i + 1}  ${line.trim()}`);
    }
  });
}

if (failures.length > 0) {
  console.error(
    "check-home-no-zero-default: zero-defaulted reads on a recomposed home (doc 13 forbids rendering unavailable data as 0):\n",
  );
  for (const f of failures) console.error(`  ${f}`);
  console.error(
    "\nRender the doc-13 state instead (unavailable / still gathering / not shared) — see components/home/HomeBits.tsx.",
  );
  process.exit(1);
}

console.log(`check-home-no-zero-default: ${files.length} files clean.`);
