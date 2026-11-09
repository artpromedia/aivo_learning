#!/usr/bin/env node
/**
 * Anti-mock guardrail for the customer-admin dashboards (ADM-P1-13, extended
 * by the enterprise-admin redesign Phase 10).
 *
 * The admin landing consoles regressed once to hardcoded KPI cards + i18n
 * `t.raw()` fixtures instead of real, tenant-scoped data. This check fails CI
 * when a guarded file reintroduces any of those smells:
 *
 *   - quoted, pre-formatted metric literals ("1,240", "78%", "$5.1M") — real
 *     metrics come from the view model, never quoted formatted constants;
 *   - `t.raw(...)` used to source DATA arrays;
 *   - seeded org/school display names (a real name comes from the payload);
 *   - "coming soon" placeholders (banned everywhere on these surfaces);
 *   - no-data defaulted to zero at RENDER time (`?? 0` / `|| 0` inside the
 *     dashboard components — the honesty rule is state words, never zeros);
 *   - locally fabricated success state (setXxx(true) after a mutation with a
 *     success literal — success must come from a server re-read);
 *   - the PLATFORM compliance register leaking into customer code
 *     (securityControls / SOC-2 references).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readdirSync, statSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");

/** The redesigned dashboard surface: view-model builders + components. */
const GUARDED_DIRS = [
  "src/lib/admin-dashboard",
  "src/components/admin/dashboard",
  "src/components/admin/charts",
];
const GUARDED_FILES = [
  "src/app/admin/page.tsx",
  "src/components/admin/SchoolSpedWorkspace.tsx",
];

function collect(dirRel, out) {
  const abs = join(webRoot, dirRel);
  let entries;
  try {
    entries = readdirSync(abs);
  } catch {
    out.missingDirs.push(dirRel);
    return;
  }
  for (const entry of entries) {
    const rel = `${dirRel}/${entry}`;
    const stat = statSync(join(webRoot, rel));
    // Test-only code (specs + their fixtures) may carry seeded names; the
    // guard protects PRODUCTION paths, and nothing in __tests__ ships.
    if (stat.isDirectory()) {
      if (entry !== "__tests__") collect(rel, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) out.files.push(rel);
  }
}

// "1,240" | "8,900" | "78%" | "112%" | "$428k" | "$5.1M" | "5.1M"
const METRIC_LITERAL = /"(?:\$?\d{1,3}(?:,\d{3})+|\d{1,3}%|\$?\d+(?:\.\d+)?[kKmM])"/;
// t.raw("support") / t.raw('classes') — data-shaped keys. "steps" is allowlisted.
const RAW_DATA = /\bt\.raw\(\s*["'](?!steps\b)(support|classes|activity|learners|billing|rows|kpi|pilots|tenants)["']/;
// Seeded display names that shipped in old fixtures / design comps.
const SEEDED_NAMES =
  /"(Riverbend|Maple Grove|Lakeside|Northgate|Jefferson MS|Corridor K-8|Bright Futures|Harbor Education)[^"]*"/;
// Placeholder promises are banned (ground rule 13).
const COMING_SOON = /coming\s+soon|not\s+implemented\s+yet/i;
// Render-time zero-fabrication in dashboard code: values must flow through
// the null-propagating contract, not be defaulted at the JSX seam. Applies
// to value/count/total/rate expressions only, to stay clear of layout math.
const ZERO_DEFAULT = /\b(?:completionRate|score|total|value|count|rate|pct|percent)\w*\s*(?:\?\?|\|\|)\s*0\b/;
// Fabricated local success after a mutation.
const MOCK_SUCCESS = /set(?:Connected|Success|Done|Imported|Queued)\w*\(\s*(?:true|["'`])/;
// Platform SOC-2 register must never appear in customer admin code (P0-1).
const PLATFORM_COMPLIANCE = /securityControls|SOC\s*-?\s*2\s*(?:score|controls|register)/;

const out = { files: [...GUARDED_FILES], missingDirs: [] };
for (const dir of GUARDED_DIRS) collect(dir, out);

const failures = [];
for (const dirRel of out.missingDirs) {
  failures.push(`${dirRel}: missing (guarded directory moved/renamed — update check-admin-no-mock.mjs)`);
}
for (const rel of out.files) {
  let text;
  try {
    text = readFileSync(join(webRoot, rel), "utf8");
  } catch {
    failures.push(`${rel}: missing (guarded file moved/renamed — update check-admin-no-mock.mjs)`);
    continue;
  }
  text.split("\n").forEach((line, i) => {
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return; // skip comments
    if (METRIC_LITERAL.test(line)) {
      failures.push(`${rel}:${i + 1}  hardcoded metric literal → ${line.trim()}`);
    }
    if (RAW_DATA.test(line)) {
      failures.push(`${rel}:${i + 1}  t.raw() used as data → ${line.trim()}`);
    }
    if (SEEDED_NAMES.test(line)) {
      failures.push(`${rel}:${i + 1}  seeded org/school name → ${line.trim()}`);
    }
    if (COMING_SOON.test(line)) {
      failures.push(`${rel}:${i + 1}  placeholder promise → ${line.trim()}`);
    }
    if (ZERO_DEFAULT.test(line)) {
      failures.push(`${rel}:${i + 1}  no-data defaulted to zero (render state words, not 0) → ${line.trim()}`);
    }
    if (MOCK_SUCCESS.test(line)) {
      failures.push(`${rel}:${i + 1}  locally fabricated success (re-read the server instead) → ${line.trim()}`);
    }
    if (PLATFORM_COMPLIANCE.test(line)) {
      failures.push(`${rel}:${i + 1}  platform compliance register referenced in customer code → ${line.trim()}`);
    }
  });
}

if (failures.length > 0) {
  console.error("✗ admin anti-mock guardrail failed — render REAL endpoint data, not fixtures:\n");
  for (const f of failures) console.error("  " + f);
  console.error(
    "\nFix: read through lib/admin-dashboard sources and bind values from the view model (state words for failed reads, never zeros).",
  );
  process.exit(1);
}
console.log(`✓ admin anti-mock guardrail passed (${out.files.length} files)`);
