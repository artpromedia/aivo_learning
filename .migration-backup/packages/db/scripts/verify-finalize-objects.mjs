#!/usr/bin/env node
/**
 * Baseline-finalization database-object verifier (red-team AIVO P0 §H).
 *
 * This repository has hit this exact production failure class before: the
 * baseline runs, every answer saves, and finalize 500s because migrations
 * carrying RLS policies / triggers / functions were partially applied or
 * wrongly journaled as applied. This script proves — against the ACTUAL
 * database, not the repo — that every object the finalize transaction
 * touches exists and is usable:
 *
 *   - every finalization table exists with its load-bearing columns;
 *   - no finalization table has RLS enabled with ZERO policies (the classic
 *     partial-migration wedge: writes fail for every non-owner role);
 *   - triggers/policies on those tables are inventoried for the operator;
 *   - the drizzle migration journal in the repo is fully reflected in
 *     drizzle.__drizzle_migrations (no repo entry newer than the DB head).
 *
 * Read-only: nothing is written. Exit 0 = all checks pass; exit 1 = drift
 * (fix with scripts/backfill-drizzle-journal.mjs --apply --heal-gaps after
 * review). Usage:
 *
 *   DATABASE_URL=postgres://… node packages/db/scripts/verify-finalize-objects.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
const journalPath = path.resolve(here, "..", "drizzle", "meta", "_journal.json");

/** Every table the finalize transaction writes (or reads FOR UPDATE), with
 *  the columns the transaction's statements actually reference — including
 *  the four-area Discovery columns the finalizer writes (migrations 0296,
 *  0297, 0298, 0300): a database missing one of them fails finalize the same
 *  way a missing table does, so it is refused here first. */
const FINALIZE_TABLES = {
  adaptive_baseline_sessions: [
    "id",
    "learner_id",
    "status",
    "state",
    "completed_at",
    "finalized_at",
    "requirement_set_id",
    "updated_at",
    // 0297: the bundle's persisted coverage + break count, written with the
    // finalized state (four-area Discovery sections).
    "coverage",
    "coverage_blueprint_version",
    "breaks_taken",
  ],
  baseline_requirement_sets: ["id", "version", "policy_hash", "status"],
  baseline_requirements: ["id", "requirement_set_id"],
  baseline_readiness_snapshots: [
    "id",
    "tenant_id",
    "learner_id",
    "baseline_session_id",
    "requirement_set_id",
    "requirement_set_version",
    "policy_hash",
    "can_start",
    "can_finalize",
    "blockers",
    "evidence",
    "snapshot_hash",
    "trigger",
    "created_at",
  ],
  baseline_requirement_evidence_links: [
    "id",
    "requirement_id",
    "canonical_source_type",
    "canonical_source_id",
    "validated_at",
  ],
  learner_profiles: [
    "learner_id",
    "tenant_id",
    "theta_placement",
    "subject_thetas",
    "items_administered",
    "baseline_completed_at",
    "rebaseline_requested_at",
    "updated_at",
    // 0298: the per-subject measurement records.
    "subject_estimates",
  ],
  learner_adaptive_profiles: [
    "id",
    "learner_id",
    "tenant_id",
    "profile_version",
    "enrolled_grade",
    "review_status",
    "created_at",
    // 0296: the revision's measurement provenance.
    "assessed_at",
    "assessment_started_at",
    "source_baseline_session_id",
    "measured_from_revision_id",
    "discovery_coverage",
    "estimator_version",
    "measurement_lineage",
    // 0300: the governed Speech / SEL sections the finalizer composes and writes.
    "speech_profile",
    "sel_profile",
  ],
  brain_profile_changes: ["id", "tenant_id", "learner_id", "kind", "fields", "created_at"],
  learner_skill_mastery: [
    "learner_id",
    "tenant_id",
    "skill_id",
    "subject",
    "p_mastery",
    "theta",
    "model_version",
    "updated_at",
  ],
  brain_clone_jobs: [
    "id",
    "tenant_id",
    "learner_id",
    "profile_revision",
    "status",
    "policy_version",
    "source_snapshot_hash",
    "updated_at",
  ],
  brain_clone_job_events: ["id", "job_id", "tenant_id", "learner_id", "status", "created_at"],
  adaptive_event_outbox: [
    "id",
    "event_type",
    "aggregate_id",
    "payload",
    "idempotency_key",
    "audience",
  ],
  audit_events: ["id", "event_type", "resource_id", "details", "created_at"],
};

async function main() {
  const url = process.env.DATABASE_URL || process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL (or AIVO_TEST_DATABASE_URL) is required.");
    process.exit(2);
  }
  const sql = postgres(url, { max: 1, prepare: false });
  const problems = [];
  const notes = [];
  try {
    const tableNames = Object.keys(FINALIZE_TABLES);

    const cols = await sql`
      SELECT table_name, column_name
        FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY(${tableNames})`;
    const byTable = new Map();
    for (const { table_name, column_name } of cols) {
      if (!byTable.has(table_name)) byTable.set(table_name, new Set());
      byTable.get(table_name).add(column_name);
    }

    const rls = await sql`
      SELECT c.relname AS table_name,
             c.relrowsecurity AS rls_enabled,
             c.relforcerowsecurity AS rls_forced,
             (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::int AS policy_count,
             (SELECT coalesce(array_agg(p.polname ORDER BY p.polname), '{}') FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY(${tableNames})`;
    const rlsByTable = new Map(rls.map((r) => [r.table_name, r]));

    const triggers = await sql`
      SELECT event_object_table AS table_name,
             coalesce(array_agg(DISTINCT trigger_name ORDER BY trigger_name), '{}') AS triggers
        FROM information_schema.triggers
       WHERE trigger_schema = 'public' AND event_object_table = ANY(${tableNames})
       GROUP BY event_object_table`;
    const trgByTable = new Map(triggers.map((r) => [r.table_name, r.triggers]));

    for (const [table, requiredCols] of Object.entries(FINALIZE_TABLES)) {
      const present = byTable.get(table);
      if (!present) {
        problems.push(`MISSING TABLE: ${table}`);
        continue;
      }
      for (const col of requiredCols) {
        if (!present.has(col)) problems.push(`MISSING COLUMN: ${table}.${col}`);
      }
      const r = rlsByTable.get(table);
      if (r) {
        if (r.rls_enabled && r.policy_count === 0) {
          problems.push(
            `RLS WEDGE: ${table} has row security ENABLED but ZERO policies — ` +
              `every non-owner write fails (the historical finalize-500 cause).`,
          );
        }
        notes.push(
          `${table}: rls=${r.rls_enabled ? (r.rls_forced ? "forced" : "enabled") : "off"} ` +
            `policies=[${(r.policies ?? []).join(", ")}] triggers=[${(trgByTable.get(table) ?? []).join(", ")}]`,
        );
      }
    }

    // Sequences the finalization inserts depend on (serial/identity columns).
    const seqs = await sql`
      SELECT t.relname AS table_name, s.relname AS sequence_name
        FROM pg_class s
        JOIN pg_depend d ON d.objid = s.oid AND d.deptype IN ('a', 'i')
        JOIN pg_class t ON t.oid = d.refobjid
        JOIN pg_namespace n ON n.oid = s.relnamespace
       WHERE s.relkind = 'S' AND n.nspname = 'public' AND t.relname = ANY(${tableNames})`;
    for (const { table_name, sequence_name } of seqs) {
      notes.push(`${table_name}: sequence ${sequence_name}`);
    }

    // Migration-journal head check (the fail-closed subset of
    // backfill-drizzle-journal --expect-clean): every repo journal entry must
    // be recorded in drizzle.__drizzle_migrations on THIS database.
    if (fs.existsSync(journalPath)) {
      const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
      const entries = journal.entries ?? [];
      let recorded = [];
      try {
        recorded = await sql`SELECT created_at FROM drizzle.__drizzle_migrations`;
      } catch {
        problems.push(
          "MISSING JOURNAL TABLE: drizzle.__drizzle_migrations does not exist — " +
            "migrations have never been journaled on this database.",
        );
      }
      if (recorded.length || entries.length) {
        const recordedAt = new Set(recorded.map((r) => Number(r.created_at)));
        const unrecorded = entries.filter((e) => !recordedAt.has(Number(e.when)));
        if (unrecorded.length) {
          problems.push(
            `JOURNAL GAP: ${unrecorded.length} repo migration(s) not recorded on this database ` +
              `(first: ${unrecorded[0].tag}) — run scripts/backfill-drizzle-journal.mjs (plan first, ` +
              `then --apply --heal-gaps after review).`,
          );
        } else {
          notes.push(`journal: ${entries.length} entries, all recorded on this database`);
        }
      }
    } else {
      notes.push("journal: repo _journal.json not found (skipped)");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  console.log("── finalization object inventory ──");
  for (const n of notes) console.log("  " + n);
  if (problems.length) {
    console.error("\n── PROBLEMS (finalize WILL fail or misbehave) ──");
    for (const p of problems) console.error("  ✗ " + p);
    process.exit(1);
  }
  console.log("\n✓ all finalization tables, columns, RLS states, and the migration journal check out");
}

main().catch((err) => {
  console.error("verify-finalize-objects failed:", err?.message ?? err);
  process.exit(2);
});
