#!/usr/bin/env node
// scripts/run-all-audits.mjs
//
// Release gate CLI: runs every audit gate through the zero-tolerance engine
// in scripts/release-gate/core.mjs, writes .sweep/release-gate-report.json,
// prints a markdown summary, and exits 1 unless EVERY gate:
//   - exits 0,
//   - writes fresh, schema-valid findings evidence during this run, and
//   - reports zero P0, P1, P2 AND P3 findings.
//
// There is no allowlist, baseline or waiver mechanism at this layer, and no
// severity is advisory. The engine's behavior is pinned by meta-tests in
// scripts/release-gate/__tests__/release-gate.test.mjs.

import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runGates, writeReport, renderMarkdownSummary } from "./release-gate/core.mjs";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = dirname(dirname(__filename));
const REPORT_PATH = join(REPO_ROOT, ".sweep", "release-gate-report.json");

// Every configured gate must produce fresh evidence at its findings path on
// every run. Gates without evidence do not exist as far as release
// certification is concerned.
const GATES = [
  { key: "check:no-coming-soon",   findings: ".sweep/findings-check-no-coming-soon.json" },
  { key: "prod:no-demo",           findings: ".sweep/findings-check-prod-no-demo.json" },
  { key: "prod:gaps",              findings: ".sweep/findings-prod-gaps.json" },
  { key: "prod:surface-contract",  findings: ".sweep/findings-prod-surface-contract.json" },
  { key: "persistence:stubs",      findings: ".sweep/findings-persistence-stubs.json" },
  { key: "route:audit",            findings: ".sweep/findings-check-route-audit.json" },
  { key: "admin:separation",       findings: ".sweep/findings-admin-separation.json" },
  { key: "rbac:audit",             findings: ".sweep/findings-rbac-audit.json" },
  { key: "audit-trail:audit",      findings: ".sweep/findings-audit-trail.json" },
  { key: "forms:audit",            findings: ".sweep/findings-check-forms-audit.json" },
  { key: "clicks:audit",           findings: ".sweep/findings-check-clicks-audit.json" },
  { key: "backend:parity",         findings: ".sweep/findings-backend-parity.json" },
  { key: "ux:parity",              findings: ".sweep/findings-ux-parity.json" },
  { key: "onboarding:audit",       findings: ".sweep/findings-check-onboarding-audit.json" },
  { key: "lessonrun:audit",        findings: ".sweep/findings-check-lessonrun-audit.json" },
  { key: "billing:audit",          findings: ".sweep/findings-billing-audit.json" },
  { key: "rostering:audit",        findings: ".sweep/findings-rostering-audit.json" },
  { key: "comms:audit",            findings: ".sweep/findings-comms-audit.json" },
  { key: "feature-flag:audit",     findings: ".sweep/findings-check-feature-flag-audit.json" },
  { key: "mobile:audit",           findings: ".sweep/findings-check-mobile-audit.json" },
  { key: "mobile:role-audit",      findings: ".sweep/findings-check-mobile-role-audit.json" },
  { key: "mobile:parity:strict",   findings: ".sweep/findings-check-mobile-parity-strict.json" },
  { key: "i18n:audit",             findings: ".sweep/findings-i18n-audit.json" },
  { key: "adaptive:no-bypass",     findings: ".sweep/findings-adaptive-no-bypass.json" },
  { key: "platform-admin:no-fixtures", findings: ".sweep/findings-platform-admin-no-fixtures.json" },
];

function main() {
  const results = runGates(GATES, {
    repoRoot: REPO_ROOT,
    onGateStart: (gate) => process.stderr.write(`[release:gate] running ${gate.key}...\n`),
  });

  writeReport(results, REPORT_PATH);
  process.stdout.write(renderMarkdownSummary(results));

  const blocked = results.some((r) => !r.passed);
  process.exit(blocked ? 1 : 0);
}

main();
