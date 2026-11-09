#!/usr/bin/env node
/**
 * Manual-review report for the family-adaptive-journey backfills (0233).
 *
 * Two audiences, one honest artifact:
 *
 *   1. CO-PARENT MIGRATION — learner_caregivers rows whose free-text
 *      `relationship` did NOT match the exact parent/guardian token list in
 *      migration 0233 but might still be a co-parent ("grandparent",
 *      "family friend", misspellings, blank). Nothing is guessed: every
 *      candidate is listed for a human decision, with the row ids needed to
 *      promote it manually via the canonical parents/invite flow.
 *
 *   2. LEGACY IEP FUNCTIONING-LEVEL WRITES — learners whose CURRENT
 *      learners.functioning_level was last written by the retired AI-parse
 *      paths (determined_by in iep_parse | ai_iep_parse | ai_iep_pdf_parse).
 *      Those values were model output that skipped human review; the report
 *      flags them for re-derivation from parent-reported access signals.
 *      No value is rewritten here — reporting only.
 *
 * Usage:  DATABASE_URL=postgres://… node scripts/report-family-journey-backfill.mjs [--json out.json]
 * Exit 0 always (a report, not a gate). PII: emails are masked to
 * local-part-initial + domain; learner ids are printed (operators need them),
 * learner names are NOT selected.
 */
import postgres from "postgres";

const MIGRATED_TOKENS = new Set([
  "parent", "co-parent", "coparent", "co parent",
  "mother", "father", "mom", "dad",
  "stepmother", "stepfather", "step-parent", "step parent", "stepparent",
  "step-mother", "step mother", "step-father", "step father",
  "legal guardian", "legal_guardian", "guardian",
]);

/** Tokens that plausibly indicate a parent/guardian but were NOT auto-migrated. */
const REVIEW_HINTS = [
  "grand", "aunt", "uncle", "foster", "custod", "kin", "family", "papa", "mama",
  "madre", "padre", "abuel", "tutor legal", "parental",
];

function maskEmail(email) {
  if (typeof email !== "string" || !email.includes("@")) return "(none)";
  const [local, domain] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[report-family-journey-backfill] DATABASE_URL is required");
    process.exit(2);
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const caregivers = await sql`
      SELECT lc.id, lc.learner_id, lc.tenant_id, lc.caregiver_email, lc.caregiver_user_id,
             lc.relationship, lc.status, lc.accepted_at
      FROM learner_caregivers lc
      WHERE lc.status IN ('PENDING', 'ACCEPTED', 'ACTIVE')
      ORDER BY lc.created_at`;

    const migrated = [];
    const ambiguous = [];
    for (const row of caregivers) {
      const token = (row.relationship ?? "").trim().toLowerCase();
      if (MIGRATED_TOKENS.has(token)) {
        migrated.push(row);
        continue;
      }
      const hinted = token.length > 0 && REVIEW_HINTS.some((h) => token.includes(h));
      const blank = token.length === 0;
      if (hinted || blank) {
        ambiguous.push({
          caregiverRowId: row.id,
          learnerId: row.learner_id,
          tenantId: row.tenant_id,
          email: maskEmail(row.caregiver_email),
          relationship: row.relationship ?? null,
          status: row.status,
          reason: blank ? "relationship_blank" : "relationship_ambiguous",
        });
      }
    }

    const legacyLevels = await sql`
      WITH latest AS (
        SELECT DISTINCT ON (learner_id) learner_id, determined_by, created_at
        FROM learner_functioning_levels
        ORDER BY learner_id, created_at DESC
      )
      SELECT l.id AS learner_id, l.tenant_id, l.functioning_level,
             latest.determined_by, latest.created_at AS determined_at
      FROM latest
      JOIN learners l ON l.id = latest.learner_id
      WHERE latest.determined_by IN ('iep_parse', 'ai_iep_parse', 'ai_iep_pdf_parse')
      ORDER BY latest.created_at DESC`;

    const report = {
      generatedAt: new Date().toISOString(),
      coParentMigration: {
        liveCaregiverRows: caregivers.length,
        autoMigratedByTokenMatch: migrated.length,
        needsManualReview: ambiguous.length,
        manualReviewRows: ambiguous,
        note:
          "Auto-migrated rows were promoted by migration 0233 (source='caregiver_migration', counts_toward_plan=false). " +
          "Manual-review rows were NOT migrated — promote via the canonical team/parents/invite flow after a human confirms the relationship.",
      },
      legacyIepFunctioningLevels: {
        learnersWithAiParsedCurrentLevel: legacyLevels.length,
        rows: legacyLevels.map((r) => ({
          learnerId: r.learner_id,
          tenantId: r.tenant_id,
          functioningLevel: r.functioning_level,
          determinedBy: r.determined_by,
          determinedAt: r.determined_at,
        })),
        note:
          "learners.functioning_level currently reflects an AI-parsed IEP value written by the retired legacy routes. " +
          "No value was rewritten. Re-derive from the parent assessment (deriveLegacyAccessCompatLevel) or a human review.",
      },
    };

    const jsonIdx = process.argv.indexOf("--json");
    if (jsonIdx !== -1 && process.argv[jsonIdx + 1]) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(process.argv[jsonIdx + 1], JSON.stringify(report, null, 2));
      console.log(`[report-family-journey-backfill] wrote ${process.argv[jsonIdx + 1]}`);
    }
    console.log(
      `[report-family-journey-backfill] caregivers live=${caregivers.length} ` +
        `auto-migrated=${migrated.length} manual-review=${ambiguous.length} ` +
        `legacy-iep-levels=${legacyLevels.length}`,
    );
    if (ambiguous.length > 0) {
      console.log("--- manual review (co-parent candidates, NOT migrated) ---");
      for (const row of ambiguous) {
        console.log(
          `  caregiverRow=${row.caregiverRowId} learner=${row.learnerId} email=${row.email} relationship=${JSON.stringify(row.relationship)} (${row.reason})`,
        );
      }
    }
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("[report-family-journey-backfill] failed:", err?.message ?? err);
  process.exit(1);
});
