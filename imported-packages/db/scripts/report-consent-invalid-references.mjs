#!/usr/bin/env node
/**
 * C07 — read-only report of `sped_consents` rows whose stored references do
 * not belong to the consent's own learner / plan, plus a REVIEWABLE
 * quarantine procedure (generated SQL, never executed here).
 *
 * What counts as invalid (the same rules services/iep-svc/src/lib/
 * consent-binding.ts enforces at request and decision time, and migration
 * 0285 enforces structurally for new rows):
 *
 *   plan     plan_id set, but no sped_iep_plans row with that id for the
 *            consent's learner_id AND tenant_id
 *            (classified: plan_missing | plan_other_tenant | plan_other_learner)
 *   version  version_id set, but no sped_iep_versions row with that id for
 *            the consent's plan_id (+ learner/tenant), or version_id set with
 *            plan_id NULL
 *            (classified: version_without_plan | version_missing |
 *             version_other_tenant | version_other_learner | version_other_plan)
 *   link     linked_recommendation_id set, but the recommendation is not this
 *            learner's / tenant's, or its plan_id / base_version_id contradict
 *            the consent's own plan_id / version_id (application-level
 *            binding — F11 chain resolution ignores such rows; reported so
 *            staff can re-request a correctly bound consent)
 *   signature linked_signature_id set (the signature a decision cited as
 *            establishing the consent), but the sped_signatures row is
 *            missing, another tenant's / learner's, or was captured on a
 *            different plan / version than the consent binds (the decision
 *            route now refuses such a citation as `linked-signature-not-found`),
 *            or — on the consent's own version — signed at a content hash
 *            other than the one the consent pins (`version_content_hash`,
 *            0289; refused as `linked-signature-stale-content`)
 *            (classified: signature_missing | signature_other_tenant |
 *             signature_other_learner | signature_other_plan |
 *             signature_other_version | signature_other_content)
 *
 * The report also prints whether the 0285 constraints exist and whether
 * they are VALIDATED — after repair, `ALTER TABLE ... VALIDATE CONSTRAINT`
 * is the last step and is printed verbatim.
 *
 * Nothing here deletes, relabels, guesses a binding, or prints consent
 * text / names. Rows are identified by ids only (operators need them).
 *
 * Usage:
 *   DATABASE_URL=postgres://… node scripts/report-consent-invalid-references.mjs
 *       [--json out.json]            machine-readable copy of the findings
 *       [--quarantine-sql out.sql]   write the reviewable repair script
 *       [--strict]                   exit 1 when any invalid row exists (preflight gate)
 *
 * Quarantine procedure (human-reviewed; the generated file is the artifact):
 *   1. Run this report; review every row with the IEP team.
 *   2. For each row the team confirms is NOT this learner's record, the
 *      generated UPDATE clears the offending reference(s), records the
 *      original ids and the reason in `correction_reason` (the legal record
 *      keeps what was referenced and why it was cleared), and moves a still
 *      PENDING request to `expired` — a family cannot be asked to decide
 *      about another record. Granted / declined / revoked rows keep their
 *      decision state (history is never rewritten); a cleared row binds
 *      nothing exact, so it can never satisfy a recommendation's
 *      parent-consent step or transfer any decision. A contradicting
 *      linked_signature_id is cleared the same way (the decision itself —
 *      an explicit `decision` by the authorized decider — stands; only the
 *      citation of a signature captured on another record is removed and
 *      recorded in `correction_reason`). Every UPDATE is guarded by the
 *      exact values this report observed — a row that changed since is
 *      skipped, not overwritten.
 *   3. Re-request consent against the learner's CURRENT plan/version through
 *      POST /api/iep/learners/:learnerId/consents (the route now verifies
 *      ownership for every kind).
 *   4. VALIDATE the 0285 constraints (statements printed below) so the
 *      structural backstop covers historical rows too.
 *
 * Exit 0 always unless --strict (a report, not a gate, by default).
 */
import fs from "node:fs";
import postgres from "postgres";

const args = process.argv.slice(2);
function optionValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}
const jsonOut = optionValue("--json");
const quarantineOut = optionValue("--quarantine-sql");
const strict = args.includes("--strict");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[consent-references] DATABASE_URL is required.");
  process.exit(2);
}

const CONSTRAINTS = [
  "sped_consents_plan_learner_fk",
  "sped_consents_version_plan_fk",
  "sped_consents_version_requires_plan_chk",
];

const sql = postgres(url, { max: 1 });

async function main() {
  const planRows = await sql`
    SELECT c.id::text            AS consent_id,
           c.tenant_id::text     AS tenant_id,
           c.learner_id::text    AS learner_id,
           c.kind, c.state,
           c.plan_id::text       AS plan_id,
           c.version_id::text    AS version_id,
           c.linked_recommendation_id::text AS linked_recommendation_id,
           c.linked_signature_id::text AS linked_signature_id,
           c.requested_at,
           CASE
             WHEN p.id IS NULL THEN 'plan_missing'
             WHEN p.tenant_id <> c.tenant_id THEN 'plan_other_tenant'
             ELSE 'plan_other_learner'
           END AS classification
    FROM sped_consents c
    LEFT JOIN sped_iep_plans p ON p.id = c.plan_id
    WHERE c.plan_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM sped_iep_plans q
        WHERE q.id = c.plan_id AND q.learner_id = c.learner_id AND q.tenant_id = c.tenant_id
      )
    ORDER BY c.tenant_id, c.learner_id, c.requested_at`;

  const versionRows = await sql`
    SELECT c.id::text            AS consent_id,
           c.tenant_id::text     AS tenant_id,
           c.learner_id::text    AS learner_id,
           c.kind, c.state,
           c.plan_id::text       AS plan_id,
           c.version_id::text    AS version_id,
           c.linked_recommendation_id::text AS linked_recommendation_id,
           c.linked_signature_id::text AS linked_signature_id,
           c.requested_at,
           CASE
             WHEN c.plan_id IS NULL THEN 'version_without_plan'
             WHEN v.id IS NULL THEN 'version_missing'
             WHEN v.tenant_id <> c.tenant_id THEN 'version_other_tenant'
             WHEN v.learner_id <> c.learner_id THEN 'version_other_learner'
             ELSE 'version_other_plan'
           END AS classification
    FROM sped_consents c
    LEFT JOIN sped_iep_versions v ON v.id = c.version_id
    WHERE c.version_id IS NOT NULL
      AND (
        c.plan_id IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM sped_iep_versions w
          WHERE w.id = c.version_id AND w.plan_id = c.plan_id
            AND w.learner_id = c.learner_id AND w.tenant_id = c.tenant_id
        )
      )
    ORDER BY c.tenant_id, c.learner_id, c.requested_at`;

  const linkRows = await sql`
    SELECT c.id::text            AS consent_id,
           c.tenant_id::text     AS tenant_id,
           c.learner_id::text    AS learner_id,
           c.kind, c.state,
           c.plan_id::text       AS plan_id,
           c.version_id::text    AS version_id,
           c.linked_recommendation_id::text AS linked_recommendation_id,
           c.linked_signature_id::text AS linked_signature_id,
           c.requested_at,
           CASE
             WHEN r.id IS NULL THEN 'recommendation_missing'
             WHEN r.tenant_id <> c.tenant_id THEN 'recommendation_other_tenant'
             WHEN r.learner_id <> c.learner_id THEN 'recommendation_other_learner'
             WHEN r.plan_id IS DISTINCT FROM c.plan_id THEN 'recommendation_plan_mismatch'
             ELSE 'recommendation_base_version_mismatch'
           END AS classification
    FROM sped_consents c
    LEFT JOIN sped_recommendations r ON r.id = c.linked_recommendation_id
    WHERE c.linked_recommendation_id IS NOT NULL
      AND (
        r.id IS NULL
        OR r.tenant_id <> c.tenant_id
        OR r.learner_id <> c.learner_id
        OR r.plan_id IS DISTINCT FROM c.plan_id
        OR r.base_version_id IS DISTINCT FROM c.version_id
      )
    ORDER BY c.tenant_id, c.learner_id, c.requested_at`;

  const signatureRows = await sql`
    SELECT c.id::text            AS consent_id,
           c.tenant_id::text     AS tenant_id,
           c.learner_id::text    AS learner_id,
           c.kind, c.state,
           c.plan_id::text       AS plan_id,
           c.version_id::text    AS version_id,
           c.linked_recommendation_id::text AS linked_recommendation_id,
           c.linked_signature_id::text AS linked_signature_id,
           c.requested_at,
           CASE
             WHEN s.id IS NULL THEN 'signature_missing'
             WHEN s.tenant_id <> c.tenant_id THEN 'signature_other_tenant'
             WHEN s.learner_id <> c.learner_id THEN 'signature_other_learner'
             WHEN c.plan_id IS NOT NULL AND s.plan_id <> c.plan_id THEN 'signature_other_plan'
             WHEN c.version_id IS NOT NULL AND s.version_id <> c.version_id THEN 'signature_other_version'
             ELSE 'signature_other_content'
           END AS classification
    FROM sped_consents c
    LEFT JOIN sped_signatures s ON s.id = c.linked_signature_id
    WHERE c.linked_signature_id IS NOT NULL
      AND (
        s.id IS NULL
        OR s.tenant_id <> c.tenant_id
        OR s.learner_id <> c.learner_id
        OR (c.plan_id IS NOT NULL AND s.plan_id <> c.plan_id)
        OR (c.version_id IS NOT NULL AND s.version_id <> c.version_id)
        OR (c.version_content_hash IS NOT NULL AND s.version_hash <> c.version_content_hash)
      )
    ORDER BY c.tenant_id, c.learner_id, c.requested_at`;

  const constraintRows = await sql`
    SELECT conname, convalidated
    FROM pg_constraint
    WHERE conname = ANY(${CONSTRAINTS})`;
  const constraintStatus = Object.fromEntries(
    CONSTRAINTS.map((name) => {
      const row = constraintRows.find((r) => r.conname === name);
      return [name, row ? (row.convalidated ? "validated" : "NOT VALID") : "absent (migration 0285 not applied)"];
    }),
  );

  const print = (title, rows) => {
    console.log(`== ${title}: ${rows.length} ==`);
    for (const r of rows) {
      console.log(
        `  consent=${r.consent_id} tenant=${r.tenant_id} learner=${r.learner_id} kind=${r.kind} state=${r.state} ` +
          `plan=${r.plan_id ?? "-"} version=${r.version_id ?? "-"} link=${r.linked_recommendation_id ?? "-"} signature=${r.linked_signature_id ?? "-"} ` +
          `requested_at=${new Date(r.requested_at).toISOString()} -> ${r.classification}`,
      );
    }
  };
  print("1. Consents whose PLAN is not this learner's (in this tenant)", planRows);
  print("2. Consents whose VERSION is not of their plan (or has no plan)", versionRows);
  print("3. Consents whose linked RECOMMENDATION contradicts their own learner / plan / base version", linkRows);
  print("4. Consents whose linked SIGNATURE was captured on another tenant / learner / plan / version (or is missing)", signatureRows);
  console.log("== 5. Structural constraints (migration 0285) ==");
  for (const [name, status] of Object.entries(constraintStatus)) console.log(`  ${name}: ${status}`);

  const invalidReferenceIds = new Set([...planRows, ...versionRows].map((r) => r.consent_id));
  const summary = {
    planMismatches: planRows.length,
    versionMismatches: versionRows.length,
    linkContradictions: linkRows.length,
    signatureContradictions: signatureRows.length,
    consentsWithInvalidReference: invalidReferenceIds.size,
    clean: planRows.length === 0 && versionRows.length === 0 && linkRows.length === 0 && signatureRows.length === 0,
  };
  console.log("== Summary (all zero = clean) ==");
  console.log(`  ${JSON.stringify(summary)}`);

  if (jsonOut) {
    fs.writeFileSync(
      jsonOut,
      JSON.stringify({ generatedAt: new Date().toISOString(), summary, constraints: constraintStatus, plan: planRows, version: versionRows, link: linkRows, signature: signatureRows }, null, 2),
    );
    console.log(`  JSON written to ${jsonOut}`);
  }

  if (quarantineOut) {
    fs.writeFileSync(quarantineOut, buildQuarantineSql({ planRows, versionRows, linkRows, signatureRows }));
    console.log(`  Quarantine SQL written to ${quarantineOut} — REVIEW it with the IEP team, then run it with psql -v ON_ERROR_STOP=1 -f (it opens its own transaction).`);
  }

  if (strict && !summary.clean) process.exitCode = 1;
}

/** SQL literal helpers — ids come from the database, but quote defensively anyway. */
const lit = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const uuidLit = (v) => (v === null || v === undefined ? "NULL" : `${lit(v)}::uuid`);

function buildQuarantineSql({ planRows, versionRows, linkRows, signatureRows }) {
  const stamp = new Date().toISOString();
  const out = [];
  out.push(`-- C07 consent quarantine — generated ${stamp} by report-consent-invalid-references.mjs`);
  out.push(`-- REVIEW EVERY STATEMENT WITH THE IEP TEAM BEFORE RUNNING. The file is one transaction:`);
  out.push(`--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>`);
  out.push(`-- Each UPDATE is guarded by the exact values observed at report time; a row that`);
  out.push(`-- changed since is skipped (0 rows updated) rather than overwritten. Nothing is deleted.`);
  out.push(`BEGIN;`);

  // A row may appear in more than one list — emit ONE update per consent
  // that clears every offending reference it carries.
  const byId = new Map();
  for (const r of [...planRows, ...versionRows]) {
    const entry = byId.get(r.consent_id) ?? { row: r, classifications: new Set(), clearRefs: true, clearLink: !!r.linked_recommendation_id, clearSignature: false };
    entry.classifications.add(r.classification);
    byId.set(r.consent_id, entry);
  }
  for (const r of linkRows) {
    const entry = byId.get(r.consent_id) ?? { row: r, classifications: new Set(), clearRefs: false, clearLink: true, clearSignature: false };
    entry.classifications.add(r.classification);
    entry.clearLink = true;
    byId.set(r.consent_id, entry);
  }
  for (const r of signatureRows) {
    const entry = byId.get(r.consent_id) ?? { row: r, classifications: new Set(), clearRefs: false, clearLink: false, clearSignature: true };
    entry.classifications.add(r.classification);
    entry.clearSignature = true;
    byId.set(r.consent_id, entry);
  }

  for (const { row, classifications, clearRefs, clearLink, clearSignature } of byId.values()) {
    const why = [...classifications].join(", ");
    const cleared = [
      clearRefs ? `plan_id=${row.plan_id ?? "-"} version_id=${row.version_id ?? "-"}` : null,
      clearLink ? `linked_recommendation_id=${row.linked_recommendation_id ?? "-"}` : null,
      clearSignature ? `linked_signature_id=${row.linked_signature_id ?? "-"}` : null,
    ]
      .filter(Boolean)
      .join(" ");
    const reason =
      clearRefs || clearLink
        ? `C07 quarantine ${stamp}: cleared ${cleared} (${why}); this consent never bound this learner's own record — re-request consent against the current plan`
        : `C07 quarantine ${stamp}: cleared ${cleared} (${why}); the cited signature was not captured on this consent's own record (or signed other content than the consent pins) — the explicit decision stands, the citation does not`;
    const sets = [];
    if (clearRefs) sets.push(`plan_id = NULL`, `version_id = NULL`);
    if (clearLink) sets.push(`linked_recommendation_id = NULL`);
    if (clearSignature) sets.push(`linked_signature_id = NULL`);
    // Only a request that bound another record is expired; a signature-only
    // contradiction leaves the decision state untouched.
    if (clearRefs || clearLink) sets.push(`state = CASE WHEN state = 'pending' THEN 'expired' ELSE state END`);
    sets.push(`correction_reason = concat_ws(' | ', correction_reason, ${lit(reason)})`);
    sets.push(`updated_at = now()`);
    out.push(`-- consent ${row.consent_id} (${row.kind}, ${row.state}) learner ${row.learner_id}: ${why}`);
    out.push(
      `UPDATE sped_consents SET ${sets.join(", ")}\n` +
        `  WHERE id = ${uuidLit(row.consent_id)} AND state = ${lit(row.state)}\n` +
        `    AND plan_id IS NOT DISTINCT FROM ${uuidLit(row.plan_id)}\n` +
        `    AND version_id IS NOT DISTINCT FROM ${uuidLit(row.version_id)}\n` +
        `    AND linked_recommendation_id IS NOT DISTINCT FROM ${uuidLit(row.linked_recommendation_id)}\n` +
        `    AND linked_signature_id IS NOT DISTINCT FROM ${uuidLit(row.linked_signature_id)};`,
    );
  }
  if (byId.size === 0) out.push(`-- (no invalid references found — nothing to quarantine)`);

  out.push(`-- Structural backstop: validate the 0285 constraints over historical rows once the table is clean.`);
  for (const name of CONSTRAINTS) {
    out.push(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}' AND NOT convalidated) THEN ` +
        `ALTER TABLE sped_consents VALIDATE CONSTRAINT "${name}"; END IF; END $$;`,
    );
  }
  out.push(`COMMIT;`);
  return out.join("\n") + "\n";
}

main()
  .catch((err) => {
    console.error("[consent-references] failed:", err);
    process.exitCode = 2;
  })
  .finally(() => sql.end({ timeout: 5 }));
