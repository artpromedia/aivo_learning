/**
 * PF01–PF06 historical-impact DRY RUN (read-only).
 *
 * Measures which persisted tutor records were written under the repaired
 * semantics, WITHOUT changing any of them. Old records keep their original
 * meaning; this report scopes what an owner may choose to route through the
 * existing correction machinery (learning-svc F1 incidents) — nothing here
 * reinterprets history automatically.
 *
 *   DATABASE_URL=… npx tsx scripts/pf-historical-impact.ts
 *
 * Lineage is reported as known / unknown: e.g. a legacy outcome row cannot
 * say which activity a receipt scored, so its link is UNKNOWN, not wrong.
 */
import { sql } from "drizzle-orm";
import { createDb, closeDb } from "@aivo/db";

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const db = createDb(url);
  const one = async (q: ReturnType<typeof sql>): Promise<Record<string, unknown>> => {
    const rows = (await db.execute(q)) as unknown as Array<Record<string, unknown>>;
    return rows[0] ?? {};
  };
  try {
    const plans = await one(sql`
      SELECT
        count(*)::int AS plan_versions,
        count(*) FILTER (WHERE document->'provenance'->>'adaptiveStateDigestScheme' IS NULL)::int AS legacy_digest_scheme,
        count(*) FILTER (WHERE status = 'duplicate_root')::int AS duplicate_roots_kept_as_history,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(document->'segments') seg
          WHERE NOT (document->'objective'->'skillIds') ? (seg->>'skillId')
            AND coalesce(seg->>'objectiveRole', '') NOT IN ('prerequisite_bridge', 'prerequisite_probe')
        ))::int AS segments_outside_objective,
        count(*) FILTER (WHERE document->'learnerAccess' IS NULL)::int AS no_learner_access_record
      FROM tutor_learning_plans`);
    const outcomes = await one(sql`
      SELECT
        count(*)::int AS outcome_records,
        count(*) FILTER (WHERE completeness = 'provisional')::int AS provisional,
        count(*) FILTER (WHERE jsonb_array_length(coalesce(document->'masteryEvidence','[]'::jsonb)) = 0
                           AND jsonb_array_length(coalesce(document->'transferEvidence','[]'::jsonb)) = 0)::int AS no_evidence_rows,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(document->'masteryEvidence','[]'::jsonb)) e WHERE e->'linkage' IS NULL
        ))::int AS evidence_link_unknown,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(document->'transferEvidence','[]'::jsonb)) t WHERE t->'novelty' IS NULL
        ))::int AS transfer_novelty_unknown,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(document->'modalityEffectiveness','[]'::jsonb)) m
          WHERE m->>'effect' IN ('helped', 'hindered') AND m->'total' IS NULL
        ))::int AS causal_modality_labels,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(document->'adultRecommendations','[]'::jsonb)) r
          WHERE r->>'kind' = 'representation_change' AND r->>'summary' LIKE '%clearly helped%'
        ))::int AS causal_recommendations_pending_human_approval
      FROM tutor_outcome_records`);
    const receipts = await one(sql`
      SELECT
        count(*)::int AS scoring_receipts,
        count(*) FILTER (WHERE segment_id IS NULL)::int AS without_segment,
        count(*) FILTER (WHERE activity_id IS NULL)::int AS without_activity,
        count(*) FILTER (WHERE content_pack_version IS NULL)::int AS without_content_version
      FROM tutor_scoring_receipts`);
    const claims = await one(sql`SELECT count(*)::int AS receipt_claims FROM tutor_outcome_receipt_claims`);
    const report = {
      generatedAt: new Date().toISOString(),
      mode: "dry_run_read_only",
      plans,
      outcomes,
      receipts,
      claims,
      lineage: {
        known: [
          "plan digest scheme (absent = legacy top-level digest; it never attested nested fields)",
          "segments whose skill is outside the plan objective (pre-PF03 composition)",
          "receipts that recorded segment/activity/content version",
        ],
        unknown: [
          "which activity a legacy receipt or lesson-shell event actually scored (no activity id was recorded)",
          "whether a legacy transfer item was novel to the learner (no exposure check was recorded)",
          "support used on surface submissions (never recorded per submission)",
        ],
        notAffected: [
          "canonical mastery: tutor-svc outcome records never wrote mastery; the old criteriaMet was returned in the HTTP response only and no in-repo consumer persisted or acted on it",
        ],
      },
      nextStep:
        "If an owner decides historical summaries were relied on, open a learning-svc correction incident (F1) scoped by these counts; do not rewrite outcome documents in place.",
    };
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await closeDb(db);
  }
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
