#!/usr/bin/env node
/**
 * Content language variants gate (K-T1).
 *
 * Validates packages/content-variants/data against the current English
 * content: the nine locale manifests, every variant file (shape, locale,
 * status machine, reviewer rule, source hash, never-translate spans), the
 * source markers and the L-1 policy; and fails when any English string is
 * not classified by a role rule.
 *
 * Usage:
 *   node scripts/i18n/content-variants-check.mjs              # check
 *   node scripts/i18n/content-variants-check.mjs --strict     # warnings fail too
 *   node scripts/i18n/content-variants-check.mjs --write-stale  # mark changed-English variants stale
 *   node scripts/i18n/content-variants-check.mjs --inventory  # print field roles per pattern
 *
 * Requires built packages: pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...
 * Design: docs/i18n/kt1-content-variants-design.md.
 */
import { runContentVariantsCheck } from "./content-variants-lib.mjs";

const args = new Set(process.argv.slice(2));
const strict = args.has("--strict");
const writeStale = args.has("--write-stale");
const inventory = args.has("--inventory");

try {
  const result = await runContentVariantsCheck({ strict, writeStale });
  for (const [domain, s] of Object.entries(result.summary)) {
    const roles = Object.entries(s.roles)
      .sort()
      .map(([role, n]) => `${role} ${n}`)
      .join(", ");
    console.log(`${domain}: ${s.units} units (${s.markingRequired} need marking, ${s.draftable} draftable); ${roles}`);
  }
  console.log(`banks: ${result.banks.map((b) => `${b.bankId}@${b.version} (${b.file})`).join(", ")}`);
  for (const [locale, stats] of Object.entries(result.localeStats)) {
    const totals = Object.values(stats).reduce(
      (acc, s) => ({ units: acc.units + s.units, machine_draft: acc.machine_draft + s.machine_draft, reviewed: acc.reviewed + s.reviewed, stale: acc.stale + s.stale }),
      { units: 0, machine_draft: 0, reviewed: 0, stale: 0 },
    );
    console.log(`${locale}: ${totals.units} units with variants; machine_draft ${totals.machine_draft}, reviewed ${totals.reviewed}, stale ${totals.stale}`);
  }
  if (inventory) {
    const patterns = new Map();
    for (const byId of result.units.values()) {
      for (const unit of byId.values()) {
        for (const field of unit.fields) {
          const key = `${unit.domain}\t${field.role}\t${field.reason ?? ""}\t${field.context.pattern}`;
          patterns.set(key, (patterns.get(key) ?? 0) + 1);
        }
      }
    }
    for (const [key, n] of [...patterns].sort()) console.log(`${String(n).padStart(6)}\t${key}`);
  }
  for (const w of result.staleWrites) console.log(`marked stale: ${w.changes} variant(s) in ${w.file}`);
  const show = (issue) =>
    `[${issue.severity}] ${issue.code}: ${[issue.locale, issue.domain, issue.unitId, issue.path].filter(Boolean).join(" ")} — ${issue.detail}`;
  for (const issue of result.errors.slice(0, 60)) console.error(show(issue));
  if (result.errors.length > 60) console.error(`… and ${result.errors.length - 60} more errors`);
  for (const issue of result.warnings.slice(0, 20)) console.warn(show(issue));
  if (result.warnings.length > 20) console.warn(`… and ${result.warnings.length - 20} more warnings`);
  if (!result.ok) {
    console.error(`✗ content variants: ${result.errors.length} error(s), ${result.warnings.length} warning(s)`);
    process.exitCode = 1;
  } else {
    console.log(`✓ content variants: ${result.errors.length} errors, ${result.warnings.length} warnings`);
  }
} catch (error) {
  console.error(`content variants check: ${error.message}`);
  process.exitCode = 1;
}
