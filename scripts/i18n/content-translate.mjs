#!/usr/bin/env node
/**
 * Content translation pipeline (K-T2).
 *
 * Drafts translations of English learning content (skills, placement items,
 * lesson templates, content packs, scenes) into the nine target locales,
 * checks every draft, and saves the passing ones as `machine_draft`
 * variants (never `reviewed`, never with a reviewer). By default it is a dry
 * run with a deterministic fake provider and writes only reports; `--live`
 * goes through ai-svc's governed generation route and is refused unless its
 * flag, configuration, budget tenant, unit limit and gateway contract are
 * all in place.
 *
 *   node scripts/i18n/content-translate.mjs --plan
 *   node scripts/i18n/content-translate.mjs --limit 20
 *   node scripts/i18n/content-translate.mjs --limit 20 --data-dir /tmp/data-copy --write
 *   node scripts/i18n/content-translate.mjs --live --limit 20     # operator only
 *
 * Exit: 0 run finished (failing drafts are in the report) · 1 refused or
 * failed · 2 usage error.
 *
 * Requires built packages: pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...
 * Design: docs/i18n/kt2-translation-pipeline-design.md.
 */
import { USAGE, parseArgs, runContentTranslate } from "./content-translate-lib.mjs";

const parsed = parseArgs(process.argv.slice(2));
if (parsed.error) {
  console.error(`content-translate: ${parsed.error}\n${USAGE}`);
  process.exit(2);
}

try {
  const result = await runContentTranslate({ options: parsed.options });
  if (!result.ok) {
    console.error("✗ content-translate refused:");
    for (const reason of result.reasons) console.error(`  - ${reason}`);
    for (const issue of (result.issues ?? []).slice(0, 20)) {
      console.error(`    [${issue.code}] ${[issue.locale, issue.domain, issue.unitId, issue.path].filter(Boolean).join(" ")} — ${issue.detail}`);
    }
    process.exitCode = 1;
  } else {
    const { plan } = result;
    console.log(`mode: ${result.mode}`);
    console.log(`queue: ${plan.queued} unit(s) (${Object.entries(plan.queuedByDomain).map(([d, n]) => `${d} ${n}`).join(", ") || "none"})`);
    console.log(`waves: ${plan.waves.map((w) => `${w.wave} (${w.units})`).join(", ") || "none"}`);
    console.log(`skipped: ${Object.entries(plan.skippedByDomain).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
    if (result.summary) {
      const t = result.summary.totals;
      console.log(
        `run ${result.runId}: ${t.units} unit(s), ${t.fieldDrafts} field draft(s): ${t.passed} saved as machine_draft, ${t.failed} failed; ` +
          `${t.markedStale} marked stale; ${t.draftCalls} draft and ${t.backTranslationCalls} back-translation call(s); ` +
          `${t.sourceCharacters} English characters; ${t.promptTokens}+${t.completionTokens} tokens; ${t.costCents} cents; reviews written: ${t.reviewWrites}`,
      );
      if (Object.keys(t.failedByCheck).length > 0) console.log(`failed by check: ${Object.entries(t.failedByCheck).map(([k, n]) => `${k} ${n}`).join(", ")}`);
      if (result.summary.stoppedBy) console.log(`stopped by: ${result.summary.stoppedBy}`);
      console.log(`reports: ${result.outDir}`);
      console.log(result.written.length > 0 ? `wrote ${result.written.length} file(s) under ${result.dataDir}` : "no variant files written (dry run without --write)");
    }
  }
} catch (error) {
  console.error(`content-translate: ${error.message}`);
  process.exitCode = 1;
}
