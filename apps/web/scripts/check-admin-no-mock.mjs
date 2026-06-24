#!/usr/bin/env node
/**
 * Anti-mock guardrail for admin consoles (ADM-P1-13).
 *
 * The district/school admin landing consoles regressed once to hardcoded KPI
 * cards + i18n `t.raw()` fixtures instead of real, tenant-scoped data. This
 * check fails CI if a guarded admin file reintroduces that smell:
 *
 *   - quoted, pre-formatted metric literals  ("1,240", "78%", "$5.1M", "8,900")
 *     — real metrics come from variables (`fmt(d.x)`, `${d.x}%`), never quoted
 *     formatted constants.
 *   - `t.raw(...)` used to source DATA arrays (support/classes/activity/kpi/…).
 *     `t.raw("steps")` is allowed: it sources localized step COPY, with the
 *     done-state bound to real signals.
 *
 * Scope = the de-mocked role-landing consoles. Expand GUARDED_FILES as the
 * remaining admin pages (learners/billing/reports KPI cards — P2 tickets) are
 * wired to real endpoints.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");

const GUARDED_FILES = [
  "src/components/admin/DistrictOverview.tsx",
  "src/components/admin/SchoolOverview.tsx",
];

// "1,240" | "8,900" | "78%" | "112%" | "$428k" | "$5.1M" | "5.1M"
const METRIC_LITERAL = /"(?:\$?\d{1,3}(?:,\d{3})+|\d{1,3}%|\$?\d+(?:\.\d+)?[kKmM])"/;
// t.raw("support") / t.raw('classes') — data-shaped keys. "steps" is allowlisted.
const RAW_DATA = /\bt\.raw\(\s*["'](?!steps\b)(support|classes|activity|learners|billing|rows|kpi|pilots|tenants)["']/;

const failures = [];
for (const rel of GUARDED_FILES) {
  let text;
  try {
    text = readFileSync(join(webRoot, rel), "utf8");
  } catch {
    failures.push(`${rel}: missing (guarded file moved/renamed — update check-admin-no-mock.mjs)`);
    continue;
  }
  text.split("\n").forEach((line, i) => {
    if (line.trimStart().startsWith("//")) return; // skip comments
    if (METRIC_LITERAL.test(line)) {
      failures.push(`${rel}:${i + 1}  hardcoded metric literal → ${line.trim()}`);
    }
    if (RAW_DATA.test(line)) {
      failures.push(`${rel}:${i + 1}  t.raw() used as data → ${line.trim()}`);
    }
  });
}

if (failures.length > 0) {
  console.error("✗ admin anti-mock guardrail failed — render REAL endpoint data, not fixtures:\n");
  for (const f of failures) console.error("  " + f);
  console.error(
    "\nFix: fetch via lib/api (getDistrictOverview/getSchoolOverview) and bind values to the response.",
  );
  process.exit(1);
}
console.log(`✓ admin anti-mock guardrail passed (${GUARDED_FILES.length} files)`);
